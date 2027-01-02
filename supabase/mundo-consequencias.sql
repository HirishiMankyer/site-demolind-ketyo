-- Mundo (etapa 4): consequências.
-- Humor de cada NPC com cada personagem (volta ao normal com o tempo), bloqueio por um tempo,
-- efeitos em falas e respostas, contadores (quantas vezes), falas variantes (substituem outra fala
-- quando as condições valem) e conversas entre NPCs que dá para ouvir, com o tempo até ser notado.

-- ---------- colunas novas ----------
alter table public.mundo_npcs add column if not exists humor_volta int not null default 10 check (humor_volta between 0 and 100); -- pontos por hora que o humor volta ao normal
alter table public.mundo_falas add column if not exists efeitos jsonb not null default '[]'::jsonb;
alter table public.mundo_falas add column if not exists variante_de bigint references public.mundo_falas (id) on delete set null;
alter table public.mundo_respostas add column if not exists efeitos jsonb not null default '[]'::jsonb;
do $$ begin
  alter table public.mundo_falas add constraint mundo_falas_efeitos_lista check (jsonb_typeof(efeitos) = 'array' and jsonb_array_length(efeitos) <= 12);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.mundo_respostas add constraint mundo_respostas_efeitos_lista check (jsonb_typeof(efeitos) = 'array' and jsonb_array_length(efeitos) <= 12);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.mundo_falas add constraint mundo_falas_variante_outra check (variante_de is null or variante_de <> id);
exception when duplicate_object then null; end $$;
create index if not exists mundo_falas_variante on public.mundo_falas (variante_de) where variante_de is not null;

alter table public.mundo_progresso drop constraint if exists mundo_progresso_tipo_check;
alter table public.mundo_progresso add constraint mundo_progresso_tipo_check check (tipo in ('local', 'objeto', 'npc', 'fala', 'resposta', 'conversa', 'notado'));
alter table public.mundo_diario drop constraint if exists mundo_diario_tipo_check;
alter table public.mundo_diario add constraint mundo_diario_tipo_check check (tipo in ('objeto', 'fala', 'conversa'));

-- ---------- humor ----------
create table if not exists public.mundo_humor (
  perfil        uuid   not null references public.perfis (id) on delete cascade,
  como          bigint not null default 0,
  npc           bigint not null references public.mundo_npcs (id) on delete cascade,
  valor         int    not null default 0 check (valor between -100 and 100),
  bloqueado_ate timestamptz,
  atualizado_em timestamptz not null default now(),
  primary key (perfil, como, npc)
);

-- ---------- conversas entre NPCs que dá para ouvir ----------
create table if not exists public.mundo_conversas (
  id         bigint generated always as identity primary key,
  local      bigint not null references public.mundo_locais (id) on delete cascade,
  titulo     text not null default '' check (length(titulo) <= 80),
  linhas     jsonb not null default '[]'::jsonb check (jsonb_typeof(linhas) = 'array' and jsonb_array_length(linhas) <= 60),  -- [{ "npc": id, "texto": "..." }]
  intervalo  int not null default 5 check (intervalo between 1 and 60),     -- segundos entre uma linha e outra
  notar      int not null default 30 check (notar between 0 and 900),       -- segundos ouvindo até ser notado (0 = nunca)
  notado_npc  bigint references public.mundo_npcs (id) on delete set null,
  notado_fala bigint references public.mundo_falas (id) on delete set null,
  notado_efeitos jsonb not null default '[]'::jsonb check (jsonb_typeof(notado_efeitos) = 'array' and jsonb_array_length(notado_efeitos) <= 12),
  nota_diario text check (nota_diario is null or length(nota_diario) <= 1000),
  condicoes  jsonb not null default '[]'::jsonb check (jsonb_typeof(condicoes) = 'array' and jsonb_array_length(condicoes) <= 12),
  posicao    jsonb,
  ordem      int not null default 0,
  estado     text not null default 'rascunho' check (estado in ('rascunho', 'publicado')),
  criado_em  timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists mundo_conversas_local on public.mundo_conversas (local, ordem);
drop trigger if exists mundo_tocar on public.mundo_conversas;
create trigger mundo_tocar before update on public.mundo_conversas for each row execute function public.mundo_tocar2();

-- RLS: humor (o próprio vê e zera; só as funções gravam); conversas (só a Equipe lê direto; membros usam as funções)
alter table public.mundo_humor enable row level security;
drop policy if exists "conta ativa" on public.mundo_humor;
create policy "conta ativa" on public.mundo_humor as restrictive for all to authenticated using ((select public.conta_ativa())) with check ((select public.conta_ativa()));
drop policy if exists "o próprio ou a equipe vê" on public.mundo_humor;
create policy "o próprio ou a equipe vê" on public.mundo_humor for select to authenticated using (perfil = auth.uid() or public.eh_equipe());
drop policy if exists "o próprio zera" on public.mundo_humor;
create policy "o próprio zera" on public.mundo_humor for delete to authenticated using (perfil = auth.uid());
revoke all on public.mundo_humor from anon;
revoke insert, update on public.mundo_humor from authenticated;
grant select, delete on public.mundo_humor to authenticated;

alter table public.mundo_conversas enable row level security;
drop policy if exists "conta ativa" on public.mundo_conversas;
create policy "conta ativa" on public.mundo_conversas as restrictive for all to authenticated using ((select public.conta_ativa())) with check ((select public.conta_ativa()));
drop policy if exists "equipe escreve" on public.mundo_conversas;
create policy "equipe escreve" on public.mundo_conversas for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
revoke all on public.mundo_conversas from anon;
grant select, insert, update, delete on public.mundo_conversas to authenticated;

-- humor de agora (já contando o quanto voltou ao normal com o tempo)
create or replace function public.mundo_humor_de(p_perfil uuid, p_como bigint, p_npc bigint) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when h.valor > 0 then greatest(0, h.valor - floor(extract(epoch from (now() - h.atualizado_em)) / 3600.0 * n.humor_volta)::int)
      when h.valor < 0 then least(0, h.valor + floor(extract(epoch from (now() - h.atualizado_em)) / 3600.0 * n.humor_volta)::int)
      else 0 end
    from public.mundo_humor h join public.mundo_npcs n on n.id = h.npc
    where h.perfil = p_perfil and h.como = p_como and h.npc = p_npc), 0)
$$;
create or replace function public.mundo_bloqueado(p_perfil uuid, p_como bigint, p_npc bigint) returns timestamptz
language sql stable security definer set search_path = public as $$
  select bloqueado_ate from public.mundo_humor where perfil = p_perfil and como = p_como and npc = p_npc and bloqueado_ate > now()
$$;

-- condições (etapa 3 + humor, vezes, bisbilhotou, foi notado)
create or replace function public.mundo_condicoes_ok(p_conds jsonb, p_perfil uuid, p_como bigint, p_hora timestamptz)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  c jsonb;
  ok boolean;
  h int := extract(hour from (p_hora at time zone 'America/Sao_Paulo'))::int;
  turno text := case when h < 5 then 'madrugada' when h < 12 then 'manha' when h < 18 then 'tarde' else 'noite' end;
  v_alvo bigint;
  v_num int;
begin
  if p_conds is null or jsonb_typeof(p_conds) <> 'array' then return true; end if;
  for c in select * from jsonb_array_elements(p_conds) loop
    v_alvo := case when (c->>'id') ~ '^\d{1,15}$' then (c->>'id')::bigint end;
    v_num := case when (c->>'valor') ~ '^-?\d{1,4}$' then (c->>'valor')::int end;
    ok := case c->>'tipo'
      when 'examinou'  then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'objeto'   and alvo = v_alvo)
      when 'visitou'   then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'local'    and alvo = v_alvo)
      when 'falou_com' then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'npc'      and alvo = v_alvo)
      when 'ouviu'     then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'fala'     and alvo = v_alvo)
      when 'respondeu' then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'resposta' and alvo = v_alvo)
      when 'bisbilhotou' then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'conversa' and alvo = v_alvo)
      when 'foi_notado'  then exists (select 1 from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = 'notado'   and alvo = v_alvo)
      when 'vezes' then coalesce((select vezes from public.mundo_progresso where perfil = p_perfil and como = p_como and tipo = c->>'alvo' and alvo = v_alvo), 0) >= coalesce(v_num, 1)
      when 'humor' then case c->>'op'
        when 'menor' then public.mundo_humor_de(p_perfil, p_como, v_alvo) <= coalesce(v_num, 0)
        else public.mundo_humor_de(p_perfil, p_como, v_alvo) >= coalesce(v_num, 0) end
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

-- aplica uma lista de efeitos; p_vezes = quantas vezes a pessoa já passou por ali (efeitos "só na primeira vez")
create or replace function public.mundo_aplicar_efeitos(p_efeitos jsonb, p_como bigint, p_npc bigint, p_vezes int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  e jsonb;
  v_npc bigint;
  v_num int;
  base int;
  expulsar boolean := false;
begin
  if p_efeitos is null or jsonb_typeof(p_efeitos) <> 'array' then return '{}'::jsonb; end if;
  for e in select * from jsonb_array_elements(p_efeitos) loop
    if coalesce(e->>'uma_vez', '') = 'true' and coalesce(p_vezes, 1) > 1 then continue; end if;
    v_npc := coalesce(case when (e->>'npc') ~ '^\d{1,15}$' then (e->>'npc')::bigint end, p_npc);
    v_num := case when (e->>'valor') ~ '^-?\d{1,5}$' then (e->>'valor')::int end;
    if e->>'tipo' = 'expulsar' then expulsar := true; continue; end if;
    if v_npc is null or not exists (select 1 from public.mundo_npcs where id = v_npc) then continue; end if;
    base := public.mundo_humor_de(eu, p_como, v_npc);
    if e->>'tipo' = 'humor' then
      base := greatest(-100, least(100, case when e->>'modo' = 'definir' then coalesce(v_num, 0) else base + coalesce(v_num, 0) end));
      insert into public.mundo_humor (perfil, como, npc, valor, atualizado_em) values (eu, p_como, v_npc, base, now())
      on conflict (perfil, como, npc) do update set valor = excluded.valor, atualizado_em = now();
    elsif e->>'tipo' = 'bloquear' then
      insert into public.mundo_humor (perfil, como, npc, valor, bloqueado_ate, atualizado_em)
      values (eu, p_como, v_npc, base, now() + make_interval(mins => greatest(1, least(coalesce(v_num, 30), 10080))), now())
      on conflict (perfil, como, npc) do update set valor = excluded.valor, bloqueado_ate = excluded.bloqueado_ate, atualizado_em = now();
    elsif e->>'tipo' = 'desbloquear' then
      update public.mundo_humor set bloqueado_ate = null where perfil = eu and como = p_como and npc = v_npc;
    end if;
  end loop;
  return jsonb_build_object('expulsar', expulsar);
end $$;

-- a fala que vale: uma variante dela (a primeira que valer, pela ordem) ou ela mesma, se valer
create or replace function public.mundo_resolver_fala(p_fala bigint, p_perfil uuid, p_como bigint, p_hora timestamptz) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select v.id from public.mundo_falas v where v.variante_de = p_fala and public.mundo_condicoes_ok(v.condicoes, p_perfil, p_como, p_hora) order by v.ordem, v.id limit 1),
    (select f.id from public.mundo_falas f where f.id = p_fala and public.mundo_condicoes_ok(f.condicoes, p_perfil, p_como, p_hora))
  )
$$;

-- a pessoa ouve uma fala: marca, anota no Diário, aplica os efeitos da fala e monta o que o site mostra
create or replace function public.mundo_ouvir_fala(p_npc bigint, p_fala bigint, p_como bigint, p_hora timestamptz, p_extra jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  n public.mundo_npcs;
  f public.mundo_falas;
  novo boolean := false;
  ef jsonb;
  v_vezes int;
  pai bigint;
  expulsar boolean := coalesce((p_extra->>'expulsar')::boolean, false);
  bloqueado boolean;
begin
  select * into n from public.mundo_npcs where id = p_npc;
  select * into f from public.mundo_falas where id = p_fala and npc = p_npc;
  if f.id is null then
    return jsonb_build_object('npc', n.id, 'nome', n.nome, 'fim', true) || p_extra;
  end if;
  perform public.mundo_marcar(p_como, 'fala', f.id);
  select vezes into v_vezes from public.mundo_progresso where perfil = eu and como = p_como and tipo = 'fala' and alvo = f.id;
  if coalesce(trim(f.nota_diario), '') <> '' then
    insert into public.mundo_diario (perfil, como, tipo, ref, local, titulo, texto)
    values (eu, p_como, 'fala', f.id, n.local, n.nome, f.nota_diario)
    on conflict (perfil, como, tipo, ref) do nothing;
    novo := found;
  end if;
  ef := public.mundo_aplicar_efeitos(f.efeitos, p_como, n.id, v_vezes);
  expulsar := expulsar or coalesce((ef->>'expulsar')::boolean, false);
  bloqueado := public.mundo_bloqueado(eu, p_como, n.id) is not null;
  if expulsar then select l.pai into pai from public.mundo_locais l where l.id = n.local; end if;
  return (jsonb_build_object(
    'npc', n.id, 'nome', n.nome, 'fala', f.id, 'texto', f.texto, 'retrato', f.retrato,
    'especial', jsonb_array_length(f.condicoes) > 0 or f.variante_de is not null, 'diario', novo,
    'humor', public.mundo_humor_de(eu, p_como, n.id),
    'bloqueou', bloqueado,
    'respostas', case when bloqueado or expulsar then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'texto', x.texto, 'fim', x.proxima is null, 'especial', jsonb_array_length(x.condicoes) > 0) order by x.ordem, x.id)
      from public.mundo_respostas x
      where x.fala = f.id
        and public.mundo_condicoes_ok(x.condicoes, eu, p_como, p_hora)
        and (x.proxima is null or public.mundo_resolver_fala(x.proxima, eu, p_como, p_hora) is not null)
    ), '[]'::jsonb) end
  ) || p_extra) || case when expulsar then jsonb_build_object('expulsar', true, 'expulsar_para', coalesce(pai, 0)) else '{}'::jsonb end;
end $$;

-- Conversa (substitui a da etapa 3): agora com variantes, efeitos, humor e bloqueio
create or replace function public.mundo_fala(p_npc bigint, p_resposta bigint default null, p_como bigint default 0, p_hora timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  equipe boolean := public.eh_equipe();
  n public.mundo_npcs;
  r public.mundo_respostas;
  v_como bigint;
  hora timestamptz;
  v_fala bigint;
  v_vezes int;
  ef jsonb := '{}'::jsonb;
  ate timestamptz;
begin
  if eu is null or not public.conta_ativa() then raise exception 'Entre na sua conta.'; end if;
  select * into n from public.mundo_npcs where id = p_npc;
  if n.id is null or not (equipe or (n.estado = 'publicado' and public.mundo_local_visivel(n.local))) then
    raise exception 'Essa pessoa não está aqui.';
  end if;
  v_como := public.mundo_como(p_como);
  hora := public.mundo_hora(p_hora);

  if p_resposta is null then
    ate := public.mundo_bloqueado(eu, v_como, n.id);
    if ate is not null then
      return jsonb_build_object('npc', n.id, 'nome', n.nome, 'fim', true, 'bloqueado', true, 'ate', ate, 'humor', public.mundo_humor_de(eu, v_como, n.id));
    end if;
    select public.mundo_resolver_fala(x.id, eu, v_como, hora) into v_fala from public.mundo_falas x
      where x.npc = n.id and x.saudacao and x.variante_de is null and public.mundo_resolver_fala(x.id, eu, v_como, hora) is not null
      order by x.ordem, x.id limit 1;
    if v_fala is null and n.fala_inicial is not null then
      v_fala := public.mundo_resolver_fala(n.fala_inicial, eu, v_como, hora);
    end if;
    perform public.mundo_marcar(v_como, 'npc', n.id);
  else
    select x.* into r from public.mundo_respostas x join public.mundo_falas y on y.id = x.fala where x.id = p_resposta and y.npc = n.id;
    if r.id is null then raise exception 'Essa resposta não existe.'; end if;
    if public.mundo_bloqueado(eu, v_como, n.id) is not null
       or not exists (select 1 from public.mundo_progresso where perfil = eu and como = v_como and tipo = 'fala' and alvo = r.fala)
       or not public.mundo_condicoes_ok(r.condicoes, eu, v_como, hora) then
      raise exception 'Essa resposta não está disponível.';
    end if;
    perform public.mundo_marcar(v_como, 'resposta', r.id);
    select vezes into v_vezes from public.mundo_progresso where perfil = eu and como = v_como and tipo = 'resposta' and alvo = r.id;
    ef := public.mundo_aplicar_efeitos(r.efeitos, v_como, n.id, v_vezes);
    if r.proxima is null then
      return public.mundo_ouvir_fala(n.id, null, v_como, hora, jsonb_build_object('encerrou', true) || ef)
        || jsonb_build_object('humor', public.mundo_humor_de(eu, v_como, n.id), 'bloqueou', public.mundo_bloqueado(eu, v_como, n.id) is not null);
    end if;
    v_fala := public.mundo_resolver_fala(r.proxima, eu, v_como, hora);
  end if;
  return public.mundo_ouvir_fala(n.id, v_fala, v_como, hora, ef);
end $$;

-- Conversas entre NPCs que a pessoa vê neste lugar
create or replace function public.mundo_conversas_do_local(p_local bigint, p_como bigint default 0, p_hora timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  equipe boolean := public.eh_equipe();
  v_como bigint;
  hora timestamptz;
begin
  if eu is null or not public.conta_ativa() then return '[]'::jsonb; end if;
  v_como := public.mundo_como(p_como);
  hora := public.mundo_hora(p_hora);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'titulo', c.titulo, 'posicao', c.posicao, 'estado', c.estado,
      'condicional', jsonb_array_length(c.condicoes) > 0,
      'ouvida', exists (select 1 from public.mundo_progresso p where p.perfil = eu and p.como = v_como and p.tipo = 'conversa' and p.alvo = c.id),
      'npcs', (select coalesce(jsonb_agg(distinct n.nome), '[]'::jsonb) from jsonb_array_elements(c.linhas) l join public.mundo_npcs n on n.id = case when (l->>'npc') ~ '^\d{1,15}$' then (l->>'npc')::bigint end)
    ) order by c.ordem, c.id)
    from public.mundo_conversas c
    where c.local = p_local
      and (equipe or (c.estado = 'publicado' and public.mundo_local_visivel(c.local)))
      and public.mundo_condicoes_ok(c.condicoes, eu, v_como, hora)
  ), '[]'::jsonb);
end $$;

-- Começar a ouvir: devolve as linhas e marca a hora em que a pessoa começou (para o tempo de ser notado)
create or replace function public.mundo_ouvir(p_conversa bigint, p_como bigint default 0, p_hora timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  c public.mundo_conversas;
  v_como bigint;
  hora timestamptz;
  novo boolean := false;
begin
  if eu is null or not public.conta_ativa() then raise exception 'Entre na sua conta.'; end if;
  select * into c from public.mundo_conversas where id = p_conversa;
  v_como := public.mundo_como(p_como);
  hora := public.mundo_hora(p_hora);
  if c.id is null or not (public.eh_equipe() or (c.estado = 'publicado' and public.mundo_local_visivel(c.local)))
     or not public.mundo_condicoes_ok(c.condicoes, eu, v_como, hora) then
    raise exception 'Não há ninguém conversando aqui.';
  end if;
  perform public.mundo_marcar(v_como, 'conversa', c.id);
  if coalesce(trim(c.nota_diario), '') <> '' then
    insert into public.mundo_diario (perfil, como, tipo, ref, local, titulo, texto)
    values (eu, v_como, 'conversa', c.id, c.local, coalesce(nullif(c.titulo, ''), 'Conversa ouvida'), c.nota_diario)
    on conflict (perfil, como, tipo, ref) do nothing;
    novo := found;
  end if;
  return jsonb_build_object(
    'id', c.id, 'titulo', c.titulo, 'intervalo', c.intervalo, 'notar', c.notar, 'diario', novo,
    'linhas', coalesce((
      select jsonb_agg(jsonb_build_object('nome', coalesce(n.nome, '…'), 'icone', coalesce(n.icone, ''), 'texto', l.x->>'texto') order by l.i)
      from jsonb_array_elements(c.linhas) with ordinality as l(x, i)
      left join public.mundo_npcs n on n.id = case when (l.x->>'npc') ~ '^\d{1,15}$' then (l.x->>'npc')::bigint end
    ), '[]'::jsonb)
  );
end $$;

-- A pessoa ficou tempo demais ouvindo: os NPCs notam. Aplica os efeitos e, se houver, abre a conversa de confronto.
create or replace function public.mundo_notado(p_conversa bigint, p_como bigint default 0, p_hora timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  c public.mundo_conversas;
  v_como bigint;
  hora timestamptz;
  inicio timestamptz;
  v_vezes int;
  ef jsonb;
  v_fala bigint;
begin
  if eu is null or not public.conta_ativa() then raise exception 'Entre na sua conta.'; end if;
  select * into c from public.mundo_conversas where id = p_conversa;
  v_como := public.mundo_como(p_como);
  hora := public.mundo_hora(p_hora);
  if c.id is null or c.notar = 0 then raise exception 'Ninguém notou você.'; end if;
  select ultima_em into inicio from public.mundo_progresso where perfil = eu and como = v_como and tipo = 'conversa' and alvo = c.id;
  -- precisa ter começado a ouvir há pelo menos quase todo o tempo (e não há mais de uma hora)
  if inicio is null or now() - inicio < make_interval(secs => c.notar * 0.8) or now() - inicio > interval '1 hour' then
    raise exception 'Ninguém notou você.';
  end if;
  perform public.mundo_marcar(v_como, 'notado', c.id);
  select vezes into v_vezes from public.mundo_progresso where perfil = eu and como = v_como and tipo = 'notado' and alvo = c.id;
  ef := public.mundo_aplicar_efeitos(c.notado_efeitos, v_como, c.notado_npc, v_vezes);
  if c.notado_npc is null then
    return jsonb_build_object('notado', true, 'fim', true) || ef;
  end if;
  perform public.mundo_marcar(v_como, 'npc', c.notado_npc);
  v_fala := case when c.notado_fala is not null then public.mundo_resolver_fala(c.notado_fala, eu, v_como, hora) end;
  return public.mundo_ouvir_fala(c.notado_npc, v_fala, v_como, hora, jsonb_build_object('notado', true) || ef);
end $$;

-- Painel de teste: mudar o próprio humor com um NPC, ou desbloquear
create or replace function public.mundo_teste_humor(p_npc bigint, p_como bigint, p_valor int default null, p_desbloquear boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); v_como bigint;
begin
  if not public.eh_equipe() then raise exception 'Só a Equipe usa o painel de teste.'; end if;
  v_como := public.mundo_como(p_como);
  if p_valor is not null then
    insert into public.mundo_humor (perfil, como, npc, valor, atualizado_em) values (eu, v_como, p_npc, greatest(-100, least(100, p_valor)), now())
    on conflict (perfil, como, npc) do update set valor = excluded.valor, atualizado_em = now();
  end if;
  if p_desbloquear then update public.mundo_humor set bloqueado_ate = null where perfil = eu and como = v_como and npc = p_npc; end if;
  return jsonb_build_object('humor', public.mundo_humor_de(eu, v_como, p_npc), 'ate', public.mundo_bloqueado(eu, v_como, p_npc));
end $$;

-- o próprio humor com um NPC (para o editor e o diálogo)
create or replace function public.mundo_meu_humor(p_npc bigint, p_como bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_como bigint;
begin
  if auth.uid() is null then return null; end if;
  v_como := public.mundo_como(p_como);
  return jsonb_build_object('humor', public.mundo_humor_de(auth.uid(), v_como, p_npc), 'ate', public.mundo_bloqueado(auth.uid(), v_como, p_npc));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'mundo_humor_de(uuid, bigint, bigint)', 'mundo_bloqueado(uuid, bigint, bigint)', 'mundo_condicoes_ok(jsonb, uuid, bigint, timestamptz)',
    'mundo_aplicar_efeitos(jsonb, bigint, bigint, int)', 'mundo_resolver_fala(bigint, uuid, bigint, timestamptz)',
    'mundo_ouvir_fala(bigint, bigint, bigint, timestamptz, jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'mundo_fala(bigint, bigint, bigint, timestamptz)', 'mundo_conversas_do_local(bigint, bigint, timestamptz)',
    'mundo_ouvir(bigint, bigint, timestamptz)', 'mundo_notado(bigint, bigint, timestamptz)',
    'mundo_teste_humor(bigint, bigint, int, boolean)', 'mundo_meu_humor(bigint, bigint)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
