-- =====================================================================
-- Site Demolind Ketyo — Etapa 4B: recursos da sessão
-- Objeção/Conclusão, edição de mensagens com aprovação, "Visto por",
-- wikis ocultas citadas e cores pessoais das mensagens.
-- Rode DEPOIS do etapa-4a.sql: SQL Editor › New query › colar › Run.
-- =====================================================================

-- ---------- Colunas novas ----------
alter table public.mensagens drop constraint if exists mensagens_canal_check;
alter table public.mensagens add constraint mensagens_canal_check check (canal in ('cena', 'sp', 'sc', 'privada', 'objecao'));
alter table public.mensagens add column if not exists objecao bigint;
alter table public.mensagens add column if not exists editada boolean not null default false;
alter table public.mensagens add column if not exists edicao_pendente boolean not null default false;

alter table public.capitulos add column if not exists objecao_ativa bigint;
alter table public.capitulos add column if not exists revisado boolean not null default false;  -- vira true com o .docx revisado (etapa 5)
alter table public.capitulos add column if not exists ocultas_citadas text[] not null default '{}';

alter table public.perfis add column if not exists cores jsonb not null default '{}';

-- ---------- Objeções ----------
create table if not exists public.objecoes (
  id            bigint generated always as identity primary key,
  capitulo      bigint not null references public.capitulos (id) on delete cascade,
  levantada_por uuid references public.perfis (id) on delete set null,
  mensagem      bigint references public.mensagens (id) on delete set null,
  participantes uuid[] not null,
  aberta        boolean not null default true,
  criada_em     timestamptz not null default now(),
  concluida_em  timestamptz,
  concluida_por uuid references public.perfis (id) on delete set null
);

create or replace function public.levantar_objecao(p_capitulo bigint, p_mensagem bigint, p_motivo text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  c public.capitulos;
  narrador uuid;
  parts uuid[];
  nova bigint;
begin
  select * into c from public.capitulos where id = p_capitulo for update;
  if not found then raise exception 'Capítulo não encontrado.'; end if;
  if c.estado = 'encerrado' then raise exception 'O capítulo foi encerrado.'; end if;
  if c.objecao_ativa is not null then raise exception 'Já há uma Objeção em andamento.'; end if;
  select id into narrador from public.perfis where cargo = 'narrador' limit 1;
  if public.eh_narrador() then
    parts := array_append(public.jogadores_do_capitulo(c), eu);           -- Narrador + todos os protagonistas presentes
  elsif eu = any(public.jogadores_do_capitulo(c)) then
    parts := array[eu, narrador];                                         -- só o jogador e o Narrador
  else
    raise exception 'Só o Narrador e os protagonistas da sessão levantam Objeção.';
  end if;
  if p_mensagem is not null and not exists (select 1 from public.mensagens where id = p_mensagem and capitulo = c.id and canal = 'cena') then
    p_mensagem := null;
  end if;
  insert into public.objecoes (capitulo, levantada_por, mensagem, participantes) values (c.id, eu, p_mensagem, parts) returning id into nova;
  update public.capitulos set objecao_ativa = nova where id = c.id;
  insert into public.mensagens (capitulo, canal, tipo, autor, texto)
  values (c.id, 'cena', 'sistema', eu, 'Objeção levantada por ' || public.nome_de(eu) || '. A cena está parada até a Conclusão.');
  if nullif(btrim(coalesce(p_motivo, '')), '') is not null then
    insert into public.mensagens (capitulo, canal, tipo, autor, texto, objecao) values (c.id, 'objecao', 'texto', eu, left(btrim(p_motivo), 8000), nova);
  end if;
  perform public.notificar(array_remove(parts, eu), 'objecao', 'Objeção levantada: ' || c.rpg || ' · Capítulo ' || c.numero,
    public.nome_de(eu) || ' levantou uma Objeção.', '/sessoes/' || c.id);
  return nova;
end $$;

create or replace function public.concluir_objecao(p_capitulo bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  c public.capitulos;
  o public.objecoes;
begin
  select * into c from public.capitulos where id = p_capitulo for update;
  if c.objecao_ativa is null then raise exception 'Não há Objeção aberta.'; end if;
  select * into o from public.objecoes where id = c.objecao_ativa;
  if not (public.eh_narrador() or o.levantada_por = eu) then raise exception 'Só quem levantou a Objeção (ou o Narrador) aperta Conclusão.'; end if;
  update public.objecoes set aberta = false, concluida_em = now(), concluida_por = eu where id = o.id;
  update public.capitulos set objecao_ativa = null where id = c.id;
  insert into public.mensagens (capitulo, canal, tipo, autor, texto)
  values (c.id, 'cena', 'sistema', eu, 'Conclusão: a Objeção foi resolvida por ' || public.nome_de(eu) || '. A cena continua.');
end $$;

-- ---------- Envio (agora respeita a Objeção) ----------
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

  -- Chat da Objeção (só os participantes, enquanto estiver aberta)
  if p_canal = 'objecao' then
    if c.objecao_ativa is null then raise exception 'Não há Objeção aberta.'; end if;
    if not exists (select 1 from public.objecoes o where o.id = c.objecao_ativa and eu = any(o.participantes)) then
      raise exception 'Só os participantes da Objeção escrevem neste chat.';
    end if;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto, objecao) values (c.id, 'objecao', 'texto', eu, t, c.objecao_ativa) returning id into id_novo;
    return id_novo;
  end if;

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
  if c.objecao_ativa is not null then raise exception 'Há uma Objeção em andamento. A cena volta depois da Conclusão.'; end if;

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


-- ---------- Edição de mensagens ----------
create table if not exists public.edicoes (
  id             bigint generated always as identity primary key,
  mensagem       bigint not null references public.mensagens (id) on delete cascade,
  autor          uuid references public.perfis (id) on delete set null,
  texto_anterior text not null,
  texto_novo     text not null check (char_length(texto_novo) <= 8000),
  estado         text not null default 'pendente' check (estado in ('pendente', 'aprovada', 'recusada')),
  criada_em      timestamptz not null default now(),
  decidida_em    timestamptz
);

-- O Narrador edita direto; os demais pedem aprovação. Vale até o .docx revisado do capítulo.
create or replace function public.editar_mensagem(p_mensagem bigint, p_texto text) returns text
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  m public.mensagens;
  c public.capitulos;
  t text := btrim(coalesce(p_texto, ''));
begin
  select * into m from public.mensagens where id = p_mensagem for update;
  if not found or m.tipo not in ('an', 'ap', 'texto') or m.canal = 'objecao' then raise exception 'Esta mensagem não pode ser editada.'; end if;
  if m.autor is distinct from eu then raise exception 'Só quem escreveu edita a própria mensagem.'; end if;
  select * into c from public.capitulos where id = m.capitulo;
  if c.revisado then raise exception 'O capítulo já tem a versão revisada em .docx; as mensagens não podem mais ser editadas.'; end if;
  if t = '' then raise exception 'A mensagem não pode ficar vazia.'; end if;
  if t = m.texto then return 'igual'; end if;
  if public.eh_narrador() then
    insert into public.edicoes (mensagem, autor, texto_anterior, texto_novo, estado, decidida_em) values (m.id, eu, m.texto, t, 'aprovada', now());
    update public.mensagens set texto = t, editada = true, alterada_em = now() where id = m.id;
    return 'aplicada';
  end if;
  delete from public.edicoes where mensagem = m.id and estado = 'pendente';   -- a mais recente substitui
  insert into public.edicoes (mensagem, autor, texto_anterior, texto_novo) values (m.id, eu, m.texto, t);
  update public.mensagens set edicao_pendente = true, alterada_em = now() where id = m.id;
  perform public.notificar(array(select id from public.perfis where cargo = 'narrador'), 'edicao',
    'Edição para aprovar: ' || c.rpg || ' · Capítulo ' || c.numero, public.nome_de(eu) || ' editou uma mensagem.', '/sessoes/' || c.id || '?edicoes=1');
  return 'pendente';
end $$;

create or replace function public.decidir_edicao(p_edicao bigint, p_aprovar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  e public.edicoes;
  m public.mensagens;
  c public.capitulos;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador aprova edições nas sessões.'; end if;
  select * into e from public.edicoes where id = p_edicao for update;
  if not found or e.estado <> 'pendente' then raise exception 'Esta edição já foi decidida.'; end if;
  select * into m from public.mensagens where id = e.mensagem for update;
  select * into c from public.capitulos where id = m.capitulo;
  if c.revisado then raise exception 'O capítulo já tem a versão revisada em .docx.'; end if;
  update public.edicoes set estado = case when p_aprovar then 'aprovada' else 'recusada' end, decidida_em = now(),
    texto_anterior = m.texto where id = e.id;
  update public.mensagens set
    texto = case when p_aprovar then e.texto_novo else texto end,
    editada = editada or p_aprovar, edicao_pendente = false, alterada_em = now()
  where id = m.id;
  perform public.notificar(array[e.autor], 'edicao', case when p_aprovar then 'Sua edição foi aprovada' else 'Sua edição foi recusada' end,
    c.rpg || ' · Capítulo ' || c.numero, '/sessoes/' || c.id);
end $$;

-- ---------- Visto por ----------
-- Cada linha diz: esta pessoa já viu tudo até a mensagem "ate", neste momento.
create table if not exists public.vistos (
  id       bigint generated always as identity primary key,
  capitulo bigint not null references public.capitulos (id) on delete cascade,
  perfil   uuid not null references public.perfis (id) on delete cascade,
  ate      bigint not null,
  em       timestamptz not null default now()
);
create index if not exists vistos_capitulo on public.vistos (capitulo, perfil, ate);

create or replace function public.marcar_visto(p_capitulo bigint, p_ate bigint) returns void
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); maior bigint;
begin
  if eu is null then return; end if;
  select max(ate) into maior from public.vistos where capitulo = p_capitulo and perfil = eu;
  if maior is not null and p_ate <= maior then return; end if;
  if not exists (select 1 from public.mensagens where id = p_ate and capitulo = p_capitulo) then return; end if;
  insert into public.vistos (capitulo, perfil, ate) values (p_capitulo, eu, p_ate);
end $$;

-- ---------- Wikis ocultas citadas num A.N. ----------
create or replace function public.registrar_oculta_citada(p_capitulo bigint, p_slug text, p_nome text) returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos;
begin
  if not public.eh_narrador() then return; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if p_slug = any(c.ocultas_citadas) then return; end if;
  if not exists (select 1 from public.wiki_paginas where slug = p_slug and estado <> 'publicada') then return; end if;
  update public.capitulos set ocultas_citadas = array_append(ocultas_citadas, p_slug) where id = c.id;
  perform public.notificar(array[auth.uid()], 'wiki_oculta', 'Wiki oculta citada: ' || coalesce(p_nome, p_slug),
    'Ela foi citada no seu A.N. do Capítulo ' || c.numero || '. Quer publicá-la?', '/wiki/' || p_slug);
end $$;

create or replace function public.resolver_oculta_citada(p_capitulo bigint, p_slug text) returns void
language sql security definer set search_path = public as $$
  update public.capitulos set ocultas_citadas = array_remove(ocultas_citadas, p_slug)
  where id = p_capitulo and public.eh_narrador()
$$;

-- ---------- Acesso (RLS) ----------
alter table public.objecoes enable row level security;
alter table public.edicoes  enable row level security;
alter table public.vistos   enable row level security;

drop policy if exists "objeções: todos veem o aviso" on public.objecoes;
create policy "objeções: todos veem o aviso" on public.objecoes for select using (true);
drop policy if exists "edições: o autor e o Narrador" on public.edicoes;
create policy "edições: o autor e o Narrador" on public.edicoes for select using (autor = auth.uid() or public.eh_narrador());
drop policy if exists "vistos: todos na sessão" on public.vistos;
create policy "vistos: todos na sessão" on public.vistos for select using (true);

create or replace function public.participa_objecao(p_objecao bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.objecoes where id = p_objecao and (auth.uid() = any(participantes)))
$$;

drop policy if exists "mensagens: quem pode ver" on public.mensagens;
create policy "mensagens: quem pode ver" on public.mensagens for select using (
  canal in ('cena', 'sc')
  or (canal = 'sp' and public.pode_ver_sp(capitulo))
  or (canal = 'privada' and (conversa_com = auth.uid() or public.eh_narrador()))
  or (canal = 'objecao' and public.participa_objecao(objecao))
);

grant select on public.objecoes, public.vistos to anon, authenticated;
grant select on public.edicoes to authenticated;
grant all on public.objecoes, public.edicoes, public.vistos to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

revoke execute on function public.levantar_objecao(bigint, bigint, text) from public, anon;
revoke execute on function public.concluir_objecao(bigint) from public, anon;
revoke execute on function public.editar_mensagem(bigint, text) from public, anon;
revoke execute on function public.decidir_edicao(bigint, boolean) from public, anon;
revoke execute on function public.marcar_visto(bigint, bigint) from public, anon;
revoke execute on function public.registrar_oculta_citada(bigint, text, text) from public, anon;
revoke execute on function public.resolver_oculta_citada(bigint, text) from public, anon;
grant execute on function public.levantar_objecao(bigint, bigint, text) to authenticated;
grant execute on function public.concluir_objecao(bigint) to authenticated;
grant execute on function public.editar_mensagem(bigint, text) to authenticated;
grant execute on function public.decidir_edicao(bigint, boolean) to authenticated;
grant execute on function public.marcar_visto(bigint, bigint) to authenticated;
grant execute on function public.registrar_oculta_citada(bigint, text, text) to authenticated;
grant execute on function public.resolver_oculta_citada(bigint, text) to authenticated;

do $$ begin alter publication supabase_realtime add table public.objecoes; exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.vistos; exception when duplicate_object then null; when undefined_object then null; end $$;
