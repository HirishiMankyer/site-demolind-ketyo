-- Mundo (etapa 3): condições, falas especiais, reação a protagonistas, progresso e Diário.
-- Cada pessoa anda como "visitante" (como = 0) ou como um protagonista (como = id do protagonista).
-- O progresso e o Diário ficam separados por personagem. Só as funções abaixo gravam neles.

-- condições: lista de regras; todas precisam valer. Ex.: [{"tipo":"examinou","id":3},{"tipo":"quem","modo":"protagonista","id":2,"nao":true}]
alter table public.mundo_falas add column if not exists condicoes jsonb not null default '[]'::jsonb;
alter table public.mundo_falas add column if not exists saudacao boolean not null default false;   -- começa a conversa no lugar da fala de início, se as condições valerem
alter table public.mundo_falas add column if not exists nota_diario text check (nota_diario is null or length(nota_diario) <= 1000);
alter table public.mundo_respostas add column if not exists condicoes jsonb not null default '[]'::jsonb;
alter table public.mundo_objetos add column if not exists diario boolean not null default true;   -- examinar anota no Diário
do $$ begin
  alter table public.mundo_falas add constraint mundo_falas_condicoes_lista check (jsonb_typeof(condicoes) = 'array' and jsonb_array_length(condicoes) <= 12);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.mundo_respostas add constraint mundo_respostas_condicoes_lista check (jsonb_typeof(condicoes) = 'array' and jsonb_array_length(condicoes) <= 12);
exception when duplicate_object then null; end $$;

create table if not exists public.mundo_progresso (
  perfil     uuid   not null references public.perfis (id) on delete cascade,
  como       bigint not null default 0,          -- 0 = visitante; senão, o id do protagonista
  tipo       text   not null check (tipo in ('local', 'objeto', 'npc', 'fala', 'resposta')),
  alvo       bigint not null,
  vezes      int    not null default 1,          -- quantas vezes (para os contadores da etapa 4)
  primeira_em timestamptz not null default now(),
  ultima_em  timestamptz not null default now(),
  primary key (perfil, como, tipo, alvo)
);

create table if not exists public.mundo_diario (
  id        bigint generated always as identity primary key,
  perfil    uuid   not null references public.perfis (id) on delete cascade,
  como      bigint not null default 0,
  tipo      text   not null check (tipo in ('objeto', 'fala')),
  ref       bigint not null,
  local     bigint references public.mundo_locais (id) on delete set null,
  titulo    text   not null default '',
  texto     text   not null default '',
  criado_em timestamptz not null default now(),
  unique (perfil, como, tipo, ref)
);
create index if not exists mundo_diario_perfil on public.mundo_diario (perfil, como, criado_em desc);

do $$
declare t text;
begin
  foreach t in array array['mundo_progresso', 'mundo_diario'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "conta ativa" on public.%I', t);
    execute format('create policy "conta ativa" on public.%I as restrictive for all to authenticated using ((select public.conta_ativa())) with check ((select public.conta_ativa()))', t);
    execute format('drop policy if exists "o próprio ou a equipe vê" on public.%I', t);
    execute format('create policy "o próprio ou a equipe vê" on public.%I for select to authenticated using (perfil = auth.uid() or public.eh_equipe())', t);
    execute format('drop policy if exists "o próprio zera" on public.%I', t);
    execute format('create policy "o próprio zera" on public.%I for delete to authenticated using (perfil = auth.uid())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update on public.%I from authenticated', t);
    execute format('grant select, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- com quem a pessoa anda: 0 (visitante) ou um protagonista dela. A Equipe pode andar como qualquer um (teste).
create or replace function public.mundo_como(p_como bigint) returns bigint
language plpgsql stable security definer set search_path = public as $$
begin
  if p_como is null or p_como = 0 then return 0; end if;
  if exists (select 1 from public.protagonistas p where p.id = p_como and ((p.jogador = auth.uid() and p.ativo) or public.eh_equipe())) then
    return p_como;
  end if;
  raise exception 'Você não anda com esse personagem.';
end $$;

-- confere uma lista de condições para uma pessoa, andando como alguém, numa certa hora
create or replace function public.mundo_condicoes_ok(p_conds jsonb, p_perfil uuid, p_como bigint, p_hora timestamptz)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  c jsonb;
  ok boolean;
  h int := extract(hour from (p_hora at time zone 'America/Sao_Paulo'))::int;
  turno text := case when h < 5 then 'madrugada' when h < 12 then 'manha' when h < 18 then 'tarde' else 'noite' end;
  v_alvo bigint;
begin
  if p_conds is null or jsonb_typeof(p_conds) <> 'array' then return true; end if;
  for c in select * from jsonb_array_elements(p_conds) loop
    v_alvo := case when (c->>'id') ~ '^\d{1,15}$' then (c->>'id')::bigint end;
    ok := case c->>'tipo'
      when 'examinou'  then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'objeto'   and alvo = v_alvo)
      when 'visitou'   then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'local'    and alvo = v_alvo)
      when 'falou_com' then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'npc'      and alvo = v_alvo)
      when 'ouviu'     then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'fala'     and alvo = v_alvo)
      when 'respondeu' then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'resposta' and alvo = v_alvo)
      when 'leu_wiki'  then exists (select 1 from public.leituras l where l.perfil = p_perfil and l.slug = c->>'slug' and (l.inteira or coalesce(c->>'inteira', '') <> 'true'))
      when 'leu_capitulo' then exists (select 1 from public.capitulo_leituras l where l.perfil = p_perfil and l.capitulo = v_alvo and (l.inteira or coalesce(c->>'inteira', '') <> 'true'))
      when 'quem' then case c->>'modo'
        when 'protagonista' then p_como = v_alvo
        when 'exceto'       then p_como <> v_alvo
        when 'qualquer'     then p_como <> 0
        when 'visitante'    then p_como = 0
        else false end
      when 'turno' then turno = c->>'valor'
      else false end;
    if coalesce(c->>'nao', '') = 'true' then ok := not ok; end if;
    if not coalesce(ok, false) then return false; end if;
  end loop;
  return true;
end $$;

create or replace function public.mundo_marcar(p_como bigint, p_tipo text, p_alvo bigint) returns void
language sql security definer set search_path = public as $$
  insert into public.mundo_progresso (perfil, como, tipo, alvo) values (auth.uid(), p_como, p_tipo, p_alvo)
  on conflict (perfil, como, tipo, alvo) do update set vezes = public.mundo_progresso.vezes + 1, ultima_em = now();
$$;

create or replace function public.mundo_hora(p_hora timestamptz) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when p_hora is not null and public.eh_equipe() then p_hora else now() end
$$;

-- Conversa: sem resposta, começa (saudação especial que valer, ou a fala de início).
-- Com resposta, segue por ela. Devolve a fala com as respostas que a pessoa pode escolher agora.
drop function if exists public.mundo_fala(bigint, bigint);
create or replace function public.mundo_fala(p_npc bigint, p_resposta bigint default null, p_como bigint default 0, p_hora timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  equipe boolean := public.eh_equipe();
  n public.mundo_npcs;
  f public.mundo_falas;
  r public.mundo_respostas;
  v_como bigint;
  hora timestamptz;
  novo boolean := false;
  encerrou boolean := false;
begin
  if eu is null or not public.conta_ativa() then raise exception 'Entre na sua conta.'; end if;
  select * into n from public.mundo_npcs where id = p_npc;
  if n.id is null or not (equipe or (n.estado = 'publicado' and public.mundo_local_visivel(n.local))) then
    raise exception 'Essa pessoa não está aqui.';
  end if;
  v_como := public.mundo_como(p_como);
  hora := public.mundo_hora(p_hora);

  if p_resposta is null then
    select * into f from public.mundo_falas x
      where x.npc = n.id and x.saudacao and public.mundo_condicoes_ok(x.condicoes, eu, v_como, hora)
      order by x.ordem, x.id limit 1;
    if f.id is null then
      select * into f from public.mundo_falas x where x.id = n.fala_inicial and public.mundo_condicoes_ok(x.condicoes, eu, v_como, hora);
    end if;
    perform public.mundo_marcar(v_como, 'npc', n.id);
  else
    select x.* into r from public.mundo_respostas x join public.mundo_falas y on y.id = x.fala where x.id = p_resposta and y.npc = n.id;
    if r.id is null then raise exception 'Essa resposta não existe.'; end if;
    -- só vale responder a uma fala que a pessoa ouviu, e se a resposta estiver liberada para ela
    if not exists (select 1 from public.mundo_progresso where perfil = eu and como = v_como and tipo = 'fala' and alvo = r.fala)
       or not public.mundo_condicoes_ok(r.condicoes, eu, v_como, hora) then
      raise exception 'Essa resposta não está disponível.';
    end if;
    perform public.mundo_marcar(v_como, 'resposta', r.id);
    if r.proxima is null then
      encerrou := true;
    else
      select * into f from public.mundo_falas x where x.id = r.proxima and public.mundo_condicoes_ok(x.condicoes, eu, v_como, hora);
    end if;
  end if;

  if f.id is null then
    return jsonb_build_object('npc', n.id, 'nome', n.nome, 'fim', true, 'encerrou', encerrou);
  end if;
  perform public.mundo_marcar(v_como, 'fala', f.id);
  if coalesce(trim(f.nota_diario), '') <> '' then
    insert into public.mundo_diario (perfil, como, tipo, ref, local, titulo, texto)
    values (eu, v_como, 'fala', f.id, n.local, n.nome, f.nota_diario)
    on conflict (perfil, como, tipo, ref) do nothing;
    novo := found;
  end if;
  return jsonb_build_object(
    'npc', n.id, 'nome', n.nome, 'fala', f.id, 'texto', f.texto, 'retrato', f.retrato,
    'especial', jsonb_array_length(f.condicoes) > 0, 'diario', novo,
    'respostas', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'texto', x.texto, 'fim', x.proxima is null, 'especial', jsonb_array_length(x.condicoes) > 0) order by x.ordem, x.id)
      from public.mundo_respostas x
      left join public.mundo_falas p on p.id = x.proxima
      where x.fala = f.id
        and public.mundo_condicoes_ok(x.condicoes, eu, v_como, hora)
        and (p.id is null or public.mundo_condicoes_ok(p.condicoes, eu, v_como, hora))
    ), '[]'::jsonb)
  );
end $$;

-- Examinar um objeto: marca no progresso e anota no Diário
create or replace function public.mundo_examinar(p_objeto bigint, p_como bigint default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  o public.mundo_objetos;
  v_como bigint;
  novo boolean := false;
begin
  if eu is null or not public.conta_ativa() then raise exception 'Entre na sua conta.'; end if;
  select * into o from public.mundo_objetos where id = p_objeto;
  if o.id is null or not (public.eh_equipe() or (o.estado = 'publicado' and public.mundo_local_visivel(o.local))) then
    raise exception 'Isso não está aqui.';
  end if;
  v_como := public.mundo_como(p_como);
  perform public.mundo_marcar(v_como, 'objeto', o.id);
  if o.diario and coalesce(trim(o.texto), '') <> '' then
    insert into public.mundo_diario (perfil, como, tipo, ref, local, titulo, texto)
    values (eu, v_como, 'objeto', o.id, o.local, o.nome, o.texto)
    on conflict (perfil, como, tipo, ref) do nothing;
    novo := found;
  end if;
  return jsonb_build_object('ok', true, 'diario', novo);
end $$;

-- Entrar num lugar: marca a visita (a geral, do ✓, e a do personagem)
create or replace function public.mundo_visitar(p_local bigint, p_como bigint default 0)
returns void language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); v_como bigint;
begin
  if eu is null or not public.conta_ativa() then return; end if;
  if not (public.eh_equipe() or exists (select 1 from public.mundo_locais where id = p_local and estado = 'publicado' and public.mundo_local_visivel(id))) then return; end if;
  v_como := public.mundo_como(p_como);
  insert into public.mundo_visitas (perfil, local) values (eu, p_local) on conflict do nothing;
  perform public.mundo_marcar(v_como, 'local', p_local);
end $$;

revoke execute on function public.mundo_como(bigint) from public, anon;
revoke execute on function public.mundo_condicoes_ok(jsonb, uuid, bigint, timestamptz) from public, anon, authenticated;
revoke execute on function public.mundo_marcar(bigint, text, bigint) from public, anon, authenticated;
revoke execute on function public.mundo_hora(timestamptz) from public, anon, authenticated;
revoke execute on function public.mundo_fala(bigint, bigint, bigint, timestamptz) from public, anon;
revoke execute on function public.mundo_examinar(bigint, bigint) from public, anon;
revoke execute on function public.mundo_visitar(bigint, bigint) from public, anon;
grant execute on function public.mundo_como(bigint) to authenticated;
grant execute on function public.mundo_fala(bigint, bigint, bigint, timestamptz) to authenticated;
grant execute on function public.mundo_examinar(bigint, bigint) to authenticated;
grant execute on function public.mundo_visitar(bigint, bigint) to authenticated;
notify pgrst, 'reload schema';
