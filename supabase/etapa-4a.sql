-- =====================================================================
-- Site Demolind Ketyo — Etapa 4A: sessões ao vivo
-- Capítulos, cena (A.N. e A.P.), turnos com "-" e "--", desfazer,
-- ausência, pausar, encerrar e os chats SP, SC e privado com o Narrador.
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

-- ---------- Capítulos ----------
create table if not exists public.capitulos (
  id              bigint generated always as identity primary key,
  rpg             text not null check (rpg in ('RPG D.K.', 'RPG P.S.', 'Gaiden')),
  numero          int  not null check (numero > 0),
  titulo          text not null default '' check (char_length(titulo) <= 160),
  tipo            text not null default 'sessao' check (tipo in ('sessao', 'narracao')),
  estado          text not null default 'ao_vivo' check (estado in ('ao_vivo', 'pausado', 'encerrado')),
  -- [{ "nome": "Rentaro", "perfil": "uuid do jogador" }]
  protagonistas   jsonb not null default '[]',
  turno           text not null default 'narrador' check (turno in ('narrador', 'jogadores')),
  turno_aberto_em timestamptz,
  ausencia_min    int not null default 30 check (ausencia_min between 1 and 1440),
  ausencia_desde  timestamptz,
  pausado_em      timestamptz,
  sc_fecha_em     timestamptz,
  criado_por      uuid references public.perfis (id) on delete set null,
  criado_em       timestamptz not null default now(),
  encerrado_em    timestamptz,
  unique (rpg, numero)
);

-- ---------- Mensagens ----------
-- canal: cena (A.N./A.P./marcas), sp, sc, privada (membro ↔ Narrador)
-- tipo: an, ap, marca, sistema, texto
create table if not exists public.mensagens (
  id            bigint generated always as identity primary key,
  capitulo      bigint not null references public.capitulos (id) on delete cascade,
  canal         text not null check (canal in ('cena', 'sp', 'sc', 'privada')),
  tipo          text not null check (tipo in ('an', 'ap', 'marca', 'sistema', 'texto')),
  autor         uuid references public.perfis (id) on delete set null,
  personagem    text,
  texto         text not null default '' check (char_length(texto) <= 8000),
  marca         text check (marca in ('fim_acao', 'fim_grupo')),
  muda_turno    boolean not null default false,
  desfeita      boolean not null default false,
  conversa_com  uuid references public.perfis (id) on delete cascade,  -- só no canal privada
  criada_em     timestamptz not null default now(),
  alterada_em   timestamptz not null default now()
);
create index if not exists mensagens_capitulo on public.mensagens (capitulo, id);

-- ---------- Ajudantes ----------
create or replace function public.jogadores_do_capitulo(c public.capitulos) returns uuid[]
language sql immutable as $$
  select coalesce(array_agg(distinct (p ->> 'perfil')::uuid), '{}') from jsonb_array_elements(c.protagonistas) p
$$;

create or replace function public.pode_ver_sp(p_capitulo bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.capitulos c where c.id = p_capitulo
      and (c.estado = 'encerrado' or public.eh_equipe() or auth.uid() = any(public.jogadores_do_capitulo(c)))
  )
$$;

create or replace function public.nome_de(p uuid) returns text
language sql stable security definer set search_path = public as $$ select nome from public.perfis where id = p $$;

-- ---------- Criar capítulo ----------
create or replace function public.criar_capitulo(p_rpg text, p_numero int, p_titulo text, p_protagonistas jsonb, p_ausencia int)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  novo bigint;
  p jsonb;
  nomes text[] := '{}';
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador cria capítulos.'; end if;
  if exists (select 1 from public.capitulos where rpg = p_rpg and numero = p_numero) then
    raise exception 'O capítulo % já existe no %', p_numero, p_rpg;
  end if;
  if jsonb_typeof(p_protagonistas) <> 'array' or jsonb_array_length(p_protagonistas) = 0 then
    raise exception 'Escolha pelo menos um protagonista. Capítulos só de narração serão publicados direto na Biblioteca.';
  end if;
  for p in select * from jsonb_array_elements(p_protagonistas) loop
    if not exists (select 1 from public.perfis where id = (p ->> 'perfil')::uuid and (p ->> 'nome') = any(protagonistas)) then
      raise exception 'O protagonista % não pertence ao jogador escolhido.', p ->> 'nome';
    end if;
    nomes := nomes || (p ->> 'nome');
  end loop;
  insert into public.capitulos (rpg, numero, titulo, protagonistas, ausencia_min, criado_por, turno)
  values (p_rpg, p_numero, left(coalesce(p_titulo, ''), 160), p_protagonistas, coalesce(p_ausencia, 30), auth.uid(), 'narrador')
  returning id into novo;
  insert into public.mensagens (capitulo, canal, tipo, autor, texto)
  values (novo, 'cena', 'sistema', auth.uid(), 'Capítulo aberto. Protagonistas: ' || array_to_string(nomes, ', ') || '.');
  perform public.notificar_todos('lembrete_sessao', 'Sessão ao vivo: ' || p_rpg || ' · Capítulo ' || p_numero,
    coalesce(nullif(p_titulo, ''), 'O capítulo começou.'), '/sessoes/' || novo, auth.uid());
  return novo;
end $$;

-- ---------- Enviar mensagem (todas as regras de turno ficam aqui) ----------
create or replace function public.enviar_mensagem(p_capitulo bigint, p_canal text, p_texto text, p_personagem text, p_conversa_com uuid)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  c public.capitulos;
  narrador boolean := public.eh_narrador();
  jogadores uuid[];
  sou_jogador boolean;
  t text := btrim(coalesce(p_texto, ''));
  meus text[];
  pers text;
  id_novo bigint;
  ha_grupo boolean;
begin
  if eu is null then raise exception 'Entre na sua conta para escrever.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if not found then raise exception 'Capítulo não encontrado.'; end if;
  if t = '' then raise exception 'A mensagem está vazia.'; end if;
  jogadores := public.jogadores_do_capitulo(c);
  sou_jogador := eu = any(jogadores);
  ha_grupo := cardinality(jogadores) > 1;

  -- Chats
  if p_canal = 'sc' then
    if c.estado = 'encerrado' and (c.sc_fecha_em is null or now() > c.sc_fecha_em) then raise exception 'O SC deste capítulo já foi fechado.'; end if;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'sc', 'texto', eu, t) returning id into id_novo;
    return id_novo;
  elsif p_canal = 'sp' then
    if c.estado = 'encerrado' then raise exception 'O SP fecha quando o capítulo é encerrado.'; end if;
    if not (sou_jogador or public.eh_equipe()) then raise exception 'O SP é só dos protagonistas presentes, do Narrador e dos editores.'; end if;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'sp', 'texto', eu, t) returning id into id_novo;
    return id_novo;
  elsif p_canal = 'privada' then
    if c.estado = 'encerrado' then raise exception 'O capítulo foi encerrado.'; end if;
    if narrador then
      if p_conversa_com is null or p_conversa_com = eu then raise exception 'Escolha com quem falar.'; end if;
    else
      p_conversa_com := eu;
    end if;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto, conversa_com) values (c.id, 'privada', 'texto', eu, t, p_conversa_com) returning id into id_novo;
    return id_novo;
  elsif p_canal <> 'cena' then
    raise exception 'Canal inválido.';
  end if;

  -- Cena
  if c.estado = 'encerrado' then raise exception 'O capítulo foi encerrado.'; end if;
  if c.estado = 'pausado' then raise exception 'A sessão está pausada. O SP, o SC e as mensagens privadas continuam liberados.'; end if;

  if narrador then
    if c.turno <> 'narrador' then raise exception 'É a vez dos jogadores. Espere o "--" (ou o "-" do jogador).'; end if;
    if t in ('-', '--') then
      insert into public.mensagens (capitulo, canal, tipo, autor, marca, muda_turno) values (c.id, 'cena', 'marca', eu, 'fim_acao', true) returning id into id_novo;
      update public.capitulos set turno = 'jogadores', turno_aberto_em = now(), ausencia_desde = now() where id = c.id;
      perform public.notificar(jogadores, 'vez', 'Sua vez: ' || c.rpg || ' · Capítulo ' || c.numero, 'O Narrador encerrou a ação dele.', '/sessoes/' || c.id);
      return id_novo;
    end if;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'an', eu, t) returning id into id_novo;
    return id_novo;
  end if;

  if not sou_jogador then raise exception 'Só os protagonistas desta sessão enviam ações. Você pode comentar no SC.'; end if;
  if c.turno <> 'jogadores' then raise exception 'Espere o Narrador encerrar a ação dele com "-".'; end if;

  if t = '--' or (t = '-' and not ha_grupo) then
    insert into public.mensagens (capitulo, canal, tipo, autor, marca, muda_turno)
    values (c.id, 'cena', 'marca', eu, case when ha_grupo then 'fim_grupo' else 'fim_acao' end, true) returning id into id_novo;
    update public.capitulos set turno = 'narrador' where id = c.id;
    perform public.notificar(array(select id from public.perfis where cargo = 'narrador'), 'vez', 'Sua vez: ' || c.rpg || ' · Capítulo ' || c.numero,
      public.nome_de(eu) || case when ha_grupo then ' encerrou o turno do grupo.' else ' encerrou a ação.' end, '/sessoes/' || c.id);
    return id_novo;
  elsif t = '-' then
    insert into public.mensagens (capitulo, canal, tipo, autor, marca) values (c.id, 'cena', 'marca', eu, 'fim_acao') returning id into id_novo;
    update public.capitulos set ausencia_desde = now() where id = c.id;
    return id_novo;
  end if;

  select array_agg(p ->> 'nome') into meus from jsonb_array_elements(c.protagonistas) p where (p ->> 'perfil')::uuid = eu;
  pers := case when p_personagem = any(meus) then p_personagem else meus[1] end;
  insert into public.mensagens (capitulo, canal, tipo, autor, personagem, texto) values (c.id, 'cena', 'ap', eu, pers, t) returning id into id_novo;
  update public.capitulos set ausencia_desde = now() where id = c.id;
  return id_novo;
end $$;

-- ---------- Desfazer "-" e "--" ----------
-- Quem marcou (ou qualquer protagonista, no caso do "--") tem 1 minuto; o Narrador pode desfazer depois.
create or replace function public.desfazer_marca(p_mensagem bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  m public.mensagens;
  c public.capitulos;
  ultima bigint;
begin
  select * into m from public.mensagens where id = p_mensagem;
  if not found or m.tipo <> 'marca' or m.desfeita then raise exception 'Nada para desfazer.'; end if;
  select * into c from public.capitulos where id = m.capitulo for update;
  if c.estado = 'encerrado' then raise exception 'O capítulo foi encerrado.'; end if;
  select max(id) into ultima from public.mensagens where capitulo = c.id and canal = 'cena' and not desfeita and tipo <> 'sistema';
  if ultima <> m.id then raise exception 'Só dá para desfazer a última marca, antes de alguém escrever depois dela.'; end if;
  if not public.eh_narrador() then
    if now() - m.criada_em > interval '1 minute' then raise exception 'Passou 1 minuto. Peça ao Narrador para desfazer.'; end if;
    if not (m.autor = eu or (m.marca = 'fim_grupo' and eu = any(public.jogadores_do_capitulo(c)))) then
      raise exception 'Você não pode desfazer esta marca.';
    end if;
  end if;
  update public.mensagens set desfeita = true, alterada_em = now() where id = m.id;
  if m.muda_turno then
    update public.capitulos set turno = case when turno = 'jogadores' then 'narrador' else 'jogadores' end,
      ausencia_desde = case when turno = 'narrador' then now() else ausencia_desde end
    where id = c.id;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto)
    values (c.id, 'cena', 'sistema', eu, public.nome_de(eu) || ' desfez ' || case when m.marca = 'fim_grupo' then 'o "--"' else 'o "-"' end || '. O turno voltou.');
  end if;
end $$;

-- ---------- Ausência ----------
create or replace function public.encerrar_por_ausencia(p_capitulo bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if c.estado <> 'ao_vivo' or c.turno <> 'jogadores' then raise exception 'Não é a vez dos jogadores.'; end if;
  if now() - coalesce(c.ausencia_desde, c.turno_aberto_em, now()) < make_interval(mins => c.ausencia_min) then
    raise exception 'O tempo máximo de ausência (% min) ainda não passou.', c.ausencia_min;
  end if;
  insert into public.mensagens (capitulo, canal, tipo, autor, marca, muda_turno, texto)
  values (c.id, 'cena', 'marca', auth.uid(), case when cardinality(public.jogadores_do_capitulo(c)) > 1 then 'fim_grupo' else 'fim_acao' end, true,
          'ação encerrada pelo Narrador por ausência');
  update public.capitulos set turno = 'narrador' where id = c.id;
end $$;

-- ---------- Pausar / retomar ----------
create or replace function public.pausar_capitulo(p_capitulo bigint, p_pausar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador pausa a sessão.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if c.estado = 'encerrado' then raise exception 'O capítulo foi encerrado.'; end if;
  if p_pausar and c.estado = 'ao_vivo' then
    update public.capitulos set estado = 'pausado', pausado_em = now() where id = c.id;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'sistema', auth.uid(), 'Sessão pausada pelo Narrador.');
  elsif not p_pausar and c.estado = 'pausado' then
    -- o tempo pausado não conta para a ausência
    update public.capitulos set estado = 'ao_vivo', pausado_em = null,
      ausencia_desde = case when ausencia_desde is not null then ausencia_desde + (now() - c.pausado_em) end
    where id = c.id;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'sistema', auth.uid(), 'Sessão retomada.');
  end if;
end $$;

-- ---------- Encerrar ----------
create or replace function public.encerrar_capitulo(p_capitulo bigint, p_sc_minutos int) returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador encerra o capítulo.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if c.estado = 'encerrado' then return; end if;
  update public.capitulos set estado = 'encerrado', encerrado_em = now(), pausado_em = null,
    sc_fecha_em = now() + make_interval(mins => greatest(0, least(coalesce(p_sc_minutos, 0), 43200)))
  where id = c.id;
  insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'sistema', auth.uid(), 'Capítulo encerrado pelo Narrador.');
end $$;

-- ---------- Protagonistas durante a sessão (casos raros) ----------
create or replace function public.ajustar_protagonistas(p_capitulo bigint, p_protagonistas jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  c public.capitulos;
  p jsonb;
  antes text[]; depois text[]; entrou text[]; saiu text[];
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if c.estado = 'encerrado' then raise exception 'O capítulo foi encerrado.'; end if;
  if jsonb_typeof(p_protagonistas) <> 'array' or jsonb_array_length(p_protagonistas) = 0 then raise exception 'Deixe pelo menos um protagonista.'; end if;
  for p in select * from jsonb_array_elements(p_protagonistas) loop
    if not exists (select 1 from public.perfis where id = (p ->> 'perfil')::uuid and (p ->> 'nome') = any(protagonistas)) then
      raise exception 'O protagonista % não pertence ao jogador escolhido.', p ->> 'nome';
    end if;
  end loop;
  select coalesce(array_agg(x ->> 'nome'), '{}') into antes from jsonb_array_elements(c.protagonistas) x;
  select coalesce(array_agg(x ->> 'nome'), '{}') into depois from jsonb_array_elements(p_protagonistas) x;
  select coalesce(array_agg(n), '{}') into entrou from unnest(depois) n where not n = any(antes);
  select coalesce(array_agg(n), '{}') into saiu from unnest(antes) n where not n = any(depois);
  update public.capitulos set protagonistas = p_protagonistas where id = c.id;
  if cardinality(entrou) > 0 then
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'sistema', auth.uid(), array_to_string(entrou, ', ') || case when cardinality(entrou) > 1 then ' entraram' else ' entrou' end || ' como protagonista.');
  end if;
  if cardinality(saiu) > 0 then
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'sistema', auth.uid(), array_to_string(saiu, ', ') || case when cardinality(saiu) > 1 then ' saíram' else ' saiu' end || ' da sessão.');
  end if;
end $$;

-- ---------- Acesso (RLS) ----------
alter table public.capitulos enable row level security;
alter table public.mensagens enable row level security;

drop policy if exists "capítulos: todos leem" on public.capitulos;
create policy "capítulos: todos leem" on public.capitulos for select using (true);

drop policy if exists "mensagens: quem pode ver" on public.mensagens;
create policy "mensagens: quem pode ver" on public.mensagens for select using (
  canal in ('cena', 'sc')  -- marcas desfeitas chegam marcadas e o site as esconde
  or (canal = 'sp' and public.pode_ver_sp(capitulo))
  or (canal = 'privada' and (conversa_com = auth.uid() or public.eh_narrador()))
);

-- Ninguém grava direto nas tabelas: tudo passa pelas funções acima.
grant select on public.capitulos, public.mensagens to anon, authenticated;
grant all on public.capitulos, public.mensagens to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

revoke execute on function public.criar_capitulo(text, int, text, jsonb, int) from public, anon;
revoke execute on function public.enviar_mensagem(bigint, text, text, text, uuid) from public, anon;
revoke execute on function public.desfazer_marca(bigint) from public, anon;
revoke execute on function public.encerrar_por_ausencia(bigint) from public, anon;
revoke execute on function public.pausar_capitulo(bigint, boolean) from public, anon;
revoke execute on function public.encerrar_capitulo(bigint, int) from public, anon;
revoke execute on function public.ajustar_protagonistas(bigint, jsonb) from public, anon;
grant execute on function public.criar_capitulo(text, int, text, jsonb, int) to authenticated;
grant execute on function public.enviar_mensagem(bigint, text, text, text, uuid) to authenticated;
grant execute on function public.desfazer_marca(bigint) to authenticated;
grant execute on function public.encerrar_por_ausencia(bigint) to authenticated;
grant execute on function public.pausar_capitulo(bigint, boolean) to authenticated;
grant execute on function public.encerrar_capitulo(bigint, int) to authenticated;
grant execute on function public.ajustar_protagonistas(bigint, jsonb) to authenticated;

-- ---------- Tempo real ----------
do $$ begin
  alter publication supabase_realtime add table public.mensagens;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.capitulos;
exception when duplicate_object then null; when undefined_object then null; end $$;
