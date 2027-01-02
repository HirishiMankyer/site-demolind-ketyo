-- Mundo (etapa 2): objetos para examinar, NPCs, retratos (expressões), falas e respostas.
-- As falas e respostas não ficam abertas para leitura direta: o site as entrega uma por vez
-- pela função mundo_fala, para que as falas escondidas (condições da etapa 3) não vazem.

create table if not exists public.mundo_objetos (
  id         bigint generated always as identity primary key,
  local      bigint not null references public.mundo_locais (id) on delete cascade,
  nome       text not null check (length(trim(nome)) between 1 and 80),
  icone      text not null default '' check (length(icone) <= 8),
  texto      text not null default '' check (length(texto) <= 6000),
  imagem     text,
  wiki       text check (wiki is null or wiki ~ '^[a-z0-9-]{1,120}$'),
  posicao    jsonb,                 -- [x, y] no mapa do lugar (0..1000 × 0..700), opcional
  ordem      int not null default 0,
  estado     text not null default 'rascunho' check (estado in ('rascunho', 'publicado')),
  criado_em  timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists mundo_objetos_local on public.mundo_objetos (local, ordem);

create table if not exists public.mundo_npcs (
  id         bigint generated always as identity primary key,
  local      bigint not null references public.mundo_locais (id) on delete cascade,
  nome       text not null check (length(trim(nome)) between 1 and 80),
  icone      text not null default '' check (length(icone) <= 8),
  descricao  text not null default '' check (length(descricao) <= 600),
  posicao    jsonb,
  fala_inicial bigint,
  ordem      int not null default 0,
  estado     text not null default 'rascunho' check (estado in ('rascunho', 'publicado')),
  criado_em  timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists mundo_npcs_local on public.mundo_npcs (local, ordem);

create table if not exists public.mundo_retratos (
  id       bigint generated always as identity primary key,
  npc      bigint not null references public.mundo_npcs (id) on delete cascade,
  nome     text not null default 'neutro' check (length(trim(nome)) between 1 and 40),
  imagem   text not null,
  ordem    int not null default 0
);
create index if not exists mundo_retratos_npc on public.mundo_retratos (npc, ordem);

create table if not exists public.mundo_falas (
  id        bigint generated always as identity primary key,
  npc       bigint not null references public.mundo_npcs (id) on delete cascade,
  titulo    text not null default '' check (length(titulo) <= 80),   -- nome interno, só para o editor
  texto     text not null default '' check (length(texto) <= 3000),
  retrato   bigint references public.mundo_retratos (id) on delete set null,
  ordem     int not null default 0
);
create index if not exists mundo_falas_npc on public.mundo_falas (npc, ordem);
do $$ begin
  alter table public.mundo_npcs add constraint mundo_npcs_fala_inicial_fkey foreign key (fala_inicial) references public.mundo_falas (id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists public.mundo_respostas (
  id        bigint generated always as identity primary key,
  fala      bigint not null references public.mundo_falas (id) on delete cascade,
  texto     text not null check (length(trim(texto)) between 1 and 400),
  proxima   bigint references public.mundo_falas (id) on delete set null,   -- vazio = encerra a conversa
  ordem     int not null default 0
);
create index if not exists mundo_respostas_fala on public.mundo_respostas (fala, ordem);

-- quem pode ver um NPC ou objeto: publicado num lugar publicado, ou a Equipe
create or replace function public.mundo_local_visivel(p_local bigint) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive sobe as (
    select id, pai, estado from public.mundo_locais where id = p_local
    union all
    select l.id, l.pai, l.estado from public.mundo_locais l join sobe s on l.id = s.pai
  )
  select exists (select 1 from sobe) and not exists (select 1 from sobe where estado <> 'publicado')
$$;

do $$
declare t text;
begin
  foreach t in array array['mundo_objetos', 'mundo_npcs', 'mundo_retratos', 'mundo_falas', 'mundo_respostas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "conta ativa" on public.%I', t);
    execute format('create policy "conta ativa" on public.%I as restrictive for all to authenticated using ((select public.conta_ativa())) with check ((select public.conta_ativa()))', t);
    execute format('drop policy if exists "equipe escreve" on public.%I', t);
    execute format('create policy "equipe escreve" on public.%I for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

drop policy if exists "objetos: publicados para membros" on public.mundo_objetos;
create policy "objetos: publicados para membros" on public.mundo_objetos for select to authenticated
  using (estado = 'publicado' and public.mundo_local_visivel(local));
drop policy if exists "npcs: publicados para membros" on public.mundo_npcs;
create policy "npcs: publicados para membros" on public.mundo_npcs for select to authenticated
  using (estado = 'publicado' and public.mundo_local_visivel(local));
drop policy if exists "retratos: de NPCs visíveis" on public.mundo_retratos;
create policy "retratos: de NPCs visíveis" on public.mundo_retratos for select to authenticated
  using (exists (select 1 from public.mundo_npcs n where n.id = npc and n.estado = 'publicado' and public.mundo_local_visivel(n.local)));
-- falas e respostas: leitura direta só para a Equipe (a política "equipe escreve" já cobre); membros usam mundo_fala

create or replace function public.mundo_tocar2() returns trigger language plpgsql set search_path = public as $$
begin new.atualizado_em := now(); return new; end $$;
drop trigger if exists mundo_tocar on public.mundo_objetos;
create trigger mundo_tocar before update on public.mundo_objetos for each row execute function public.mundo_tocar2();
drop trigger if exists mundo_tocar on public.mundo_npcs;
create trigger mundo_tocar before update on public.mundo_npcs for each row execute function public.mundo_tocar2();

-- Uma fala do NPC (a inicial, se p_fala for nulo) com as respostas que a pessoa pode escolher
create or replace function public.mundo_fala(p_npc bigint, p_fala bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  n public.mundo_npcs;
  f public.mundo_falas;
  equipe boolean := public.eh_equipe();
begin
  if auth.uid() is null or not public.conta_ativa() then raise exception 'Entre na sua conta.'; end if;
  select * into n from public.mundo_npcs where id = p_npc;
  if n.id is null or not (equipe or (n.estado = 'publicado' and public.mundo_local_visivel(n.local))) then
    raise exception 'Essa pessoa não está aqui.';
  end if;
  select * into f from public.mundo_falas where id = coalesce(p_fala, n.fala_inicial) and npc = n.id;
  if f.id is null then
    return jsonb_build_object('npc', n.id, 'nome', n.nome, 'fim', true);
  end if;
  return jsonb_build_object(
    'npc', n.id, 'nome', n.nome, 'fala', f.id, 'texto', f.texto, 'retrato', f.retrato,
    'respostas', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'texto', r.texto, 'proxima', r.proxima) order by r.ordem, r.id)
                           from public.mundo_respostas r where r.fala = f.id), '[]'::jsonb)
  );
end $$;
revoke execute on function public.mundo_fala(bigint, bigint) from public, anon;
grant execute on function public.mundo_fala(bigint, bigint) to authenticated;
revoke execute on function public.mundo_local_visivel(bigint) from public, anon;
grant execute on function public.mundo_local_visivel(bigint) to authenticated;
notify pgrst, 'reload schema';
