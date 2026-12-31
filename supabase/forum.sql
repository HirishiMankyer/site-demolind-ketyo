-- =====================================================================
-- Fórum: seções, tópicos (com aprovação da moderação), comentários com
-- respostas, reações com emojis, aviso de spoiler, seguir tópico, regras
-- do Fórum, moderação (fixar, fechar, mover, apagar) e avisos.
-- Quem posta: editores, jogadores e leitores. O Narrador só modera.
-- Quem modera: o Narrador e os editores.
-- (rodar depois do dk-guard.sql)
-- =====================================================================

-- ---------- Seções ----------
create table if not exists public.forum_secoes (
  slug   text primary key check (slug ~ '^[a-z0-9-]{2,30}$'),
  nome   text not null check (char_length(nome) between 2 and 40),
  icone  text not null default '💬' check (char_length(icone) <= 8),
  descr  text check (char_length(descr) <= 160),
  ordem  int not null default 0,
  ativa  boolean not null default true
);
insert into public.forum_secoes (slug, nome, icone, descr, ordem) values
  ('teorias', 'Teorias', '🔮', 'O que vocês acham que vai acontecer? Ligue os pontos.', 1),
  ('capitulos', 'Discussão dos capítulos', '💬', 'Conversas sobre capítulos e sessões.', 2),
  ('duvidas', 'Dúvidas sobre o universo', '❓', 'Perguntas sobre o mundo, os poderes e os personagens.', 3),
  ('criacoes', 'Criações', '🎨', 'Fanarts, fichas, textos e o que mais vocês criarem.', 4),
  ('sugestoes', 'Sugestões para o site', '💡', 'Ideias para melhorar o Demolind Ketyo.', 5)
on conflict (slug) do nothing;
-- "Assuntos gerais" foi retirada a pedido do Narrador
update public.forum_secoes set ativa = false where slug = 'geral';
alter table public.forum_secoes enable row level security;
drop policy if exists "fórum seções: membros leem" on public.forum_secoes;
create policy "fórum seções: membros leem" on public.forum_secoes for select to authenticated using (true);
grant select on public.forum_secoes to authenticated;
grant all on public.forum_secoes to service_role;

-- ---------- Regras do Fórum (uma linha só) ----------
create table if not exists public.forum_config (
  id      int primary key default 1 check (id = 1),
  regras  text not null default '',
  versao  int not null default 1,
  mudado_em timestamptz not null default now()
);
insert into public.forum_config (id, regras) values (1,
'1. Respeito acima de tudo: nada de ofensas, preconceito, ameaças ou perseguição a ninguém.
2. Marque spoilers: se o tópico fala de um capítulo, marque "spoiler até o capítulo" para quem ainda não leu.
3. Cada tópico na seção certa. Antes de abrir um tópico, veja se já não existe um igual.
4. Nada de conteúdo adulto, violento demais ou ilegal, nem links suspeitos.
5. Nada de divulgação, flood ou mensagens repetidas.
6. Não publique dados pessoais seus ou de outras pessoas (endereço, telefone, documentos).
7. Fanarts e textos: só poste o que é seu, ou dê o crédito a quem fez.
8. Os tópicos novos passam pela moderação antes de aparecer. A moderação pode fechar, mover ou apagar o que quebrar as regras.')
on conflict (id) do nothing;
alter table public.forum_config enable row level security;
drop policy if exists "fórum regras: membros leem" on public.forum_config;
create policy "fórum regras: membros leem" on public.forum_config for select to authenticated using (true);
grant select on public.forum_config to authenticated;
grant all on public.forum_config to service_role;

create or replace function public.eh_moderador_forum() returns boolean
language sql stable security definer set search_path = public as $$ select public.eh_equipe() $$;
grant execute on function public.eh_moderador_forum() to authenticated;

create or replace function public.aceitou_regras_forum(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (avisos ->> 'forum_regras')::int from public.perfis where id = p), 0) >= (select versao from public.forum_config where id = 1)
$$;
grant execute on function public.aceitou_regras_forum(uuid) to authenticated;

create or replace function public.aceitar_regras_forum() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  update public.perfis set avisos = avisos || jsonb_build_object('forum_regras', (select versao from public.forum_config where id = 1)) where id = auth.uid();
end $$;
revoke execute on function public.aceitar_regras_forum() from public, anon;
grant execute on function public.aceitar_regras_forum() to authenticated;

-- O Narrador muda as regras; com "pedir de novo", todos precisam aceitar outra vez
create or replace function public.salvar_regras_forum(p_texto text, p_pedir_de_novo boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador muda as regras do Fórum.'; end if;
  update public.forum_config set regras = left(coalesce(p_texto, ''), 20000), versao = versao + case when p_pedir_de_novo then 1 else 0 end, mudado_em = now() where id = 1;
end $$;
revoke execute on function public.salvar_regras_forum(text, boolean) from public, anon;
grant execute on function public.salvar_regras_forum(text, boolean) to authenticated;

-- ---------- Tópicos ----------
create table if not exists public.forum_topicos (
  id            bigint generated always as identity primary key,
  secao         text not null references public.forum_secoes (slug) on update cascade,
  autor         uuid references public.perfis (id) on delete set null,
  titulo        text not null check (char_length(btrim(titulo)) between 3 and 140),
  texto         text not null check (char_length(texto) between 1 and 20000),
  imagens       text[] check (imagens is null or cardinality(imagens) <= 5),
  spoiler_rpg   text,
  spoiler_cap   int check (spoiler_cap is null or spoiler_cap between 0 and 100000),
  estado        text not null default 'pendente' check (estado in ('pendente', 'aprovado', 'recusado')),
  motivo_mod    text check (char_length(motivo_mod) <= 300),
  moderado_por  uuid references public.perfis (id) on delete set null,
  moderado_em   timestamptz,
  fixado        boolean not null default false,
  fechado       boolean not null default false,
  apagado       boolean not null default false,
  apagado_por   uuid references public.perfis (id) on delete set null,
  editado_em    timestamptz,
  criado_em     timestamptz not null default now(),
  ultima_em     timestamptz not null default now(),   -- último comentário (para ordenar)
  n_comentarios int not null default 0
);
create index if not exists forum_topicos_lista on public.forum_topicos (secao, estado, fixado desc, ultima_em desc);
alter table public.forum_topicos enable row level security;
drop policy if exists "fórum tópicos: quem pode ver" on public.forum_topicos;
create policy "fórum tópicos: quem pode ver" on public.forum_topicos for select to authenticated
  using ((estado = 'aprovado' and not apagado) or autor = auth.uid() or public.eh_moderador_forum());
grant select on public.forum_topicos to authenticated;
grant all on public.forum_topicos to service_role;

-- ---------- Comentários (com respostas) ----------
create table if not exists public.forum_comentarios (
  id          bigint generated always as identity primary key,
  topico      bigint not null references public.forum_topicos (id) on delete cascade,
  pai         bigint references public.forum_comentarios (id) on delete cascade,
  autor       uuid references public.perfis (id) on delete set null,
  texto       text not null check (char_length(texto) between 1 and 8000),
  apagado     boolean not null default false,
  apagado_por uuid references public.perfis (id) on delete set null,
  editado_em  timestamptz,
  criado_em   timestamptz not null default now()
);
create index if not exists forum_comentarios_topico on public.forum_comentarios (topico, id);
alter table public.forum_comentarios enable row level security;
drop policy if exists "fórum comentários: de tópico visível" on public.forum_comentarios;
create policy "fórum comentários: de tópico visível" on public.forum_comentarios for select to authenticated
  using (exists (select 1 from public.forum_topicos t where t.id = topico and ((t.estado = 'aprovado' and not t.apagado) or public.eh_moderador_forum())));
grant select on public.forum_comentarios to authenticated;
grant all on public.forum_comentarios to service_role;

-- ---------- Reações (👍 e emojis) ----------
create table if not exists public.forum_reacoes (
  alvo_tipo text not null check (alvo_tipo in ('topico', 'comentario')),
  alvo      bigint not null,
  perfil    uuid not null references public.perfis (id) on delete cascade,
  emoji     text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🔥', '🤔', '👏', '🎉', '👀')),
  em        timestamptz not null default now(),
  primary key (alvo_tipo, alvo, perfil, emoji)
);
create index if not exists forum_reacoes_alvo on public.forum_reacoes (alvo_tipo, alvo);
alter table public.forum_reacoes enable row level security;
drop policy if exists "fórum reações: membros leem" on public.forum_reacoes;
create policy "fórum reações: membros leem" on public.forum_reacoes for select to authenticated using (true);
grant select on public.forum_reacoes to authenticated;
grant all on public.forum_reacoes to service_role;

-- ---------- Seguir e "já vi" ----------
create table if not exists public.forum_seguindo (
  topico bigint not null references public.forum_topicos (id) on delete cascade,
  perfil uuid not null references public.perfis (id) on delete cascade,
  primary key (topico, perfil)
);
create table if not exists public.forum_vistos (
  topico bigint not null references public.forum_topicos (id) on delete cascade,
  perfil uuid not null references public.perfis (id) on delete cascade,
  ultimo bigint not null default 0,                   -- último comentário visto
  em     timestamptz not null default now(),
  primary key (topico, perfil)
);
alter table public.forum_seguindo enable row level security;
alter table public.forum_vistos enable row level security;
drop policy if exists "fórum seguindo: o próprio" on public.forum_seguindo;
create policy "fórum seguindo: o próprio" on public.forum_seguindo for select to authenticated using (perfil = auth.uid());
drop policy if exists "fórum vistos: o próprio" on public.forum_vistos;
create policy "fórum vistos: o próprio" on public.forum_vistos for select to authenticated using (perfil = auth.uid());
grant select on public.forum_seguindo, public.forum_vistos to authenticated;
grant all on public.forum_seguindo, public.forum_vistos to service_role;

-- conta pendente/suspensa/banida não lê nem escreve (igual às outras tabelas)
do $$
declare t text;
begin
  foreach t in array array['forum_secoes', 'forum_config', 'forum_topicos', 'forum_comentarios', 'forum_reacoes', 'forum_seguindo', 'forum_vistos'] loop
    execute format('drop policy if exists "conta ativa" on public.%I', t);
    execute format('create policy "conta ativa" on public.%I as restrictive for all to authenticated using ((select public.conta_ativa())) with check ((select public.conta_ativa()))', t);
  end loop;
end $$;

-- ---------- Regras comuns para escrever ----------
create or replace function public.pode_escrever_forum() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if public.eh_narrador() then raise exception 'O Narrador só modera o Fórum; os tópicos e comentários são dos membros.'; end if;
  if public.esta_silenciado(auth.uid()) then raise exception 'Você está silenciado e não pode escrever agora.'; end if;
  if not public.aceitou_regras_forum(auth.uid()) then raise exception 'Leia e aceite as regras do Fórum antes de escrever.'; end if;
end $$;
revoke execute on function public.pode_escrever_forum() from public, anon, authenticated;

-- ---------- Criar e editar tópico ----------
create or replace function public.criar_topico(p_secao text, p_titulo text, p_texto text, p_imagens text[], p_spoiler_rpg text, p_spoiler_cap int) returns bigint
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); novo bigint; mod boolean := public.eh_moderador_forum(); x text;
begin
  perform public.pode_escrever_forum();
  if not exists (select 1 from public.forum_secoes where slug = p_secao and ativa) then raise exception 'Escolha a seção.'; end if;
  if char_length(btrim(coalesce(p_titulo, ''))) < 3 then raise exception 'O título precisa ter pelo menos 3 letras.'; end if;
  if nullif(btrim(coalesce(p_texto, '')), '') is null then raise exception 'Escreva o texto do tópico.'; end if;
  if (select count(*) from public.forum_topicos where autor = eu and estado = 'pendente') >= 3 then raise exception 'Você já tem 3 tópicos esperando a moderação. Espere a aprovação deles.'; end if;
  foreach x in array coalesce(p_imagens, '{}') loop
    if x not like 'topicos/' || eu || '/%' then raise exception 'Imagem inválida.'; end if;
  end loop;
  insert into public.forum_topicos (secao, autor, titulo, texto, imagens, spoiler_rpg, spoiler_cap, estado, moderado_por, moderado_em)
  values (p_secao, eu, btrim(p_titulo), p_texto, nullif(p_imagens, '{}'), nullif(btrim(coalesce(p_spoiler_rpg, '')), ''), p_spoiler_cap,
          case when mod then 'aprovado' else 'pendente' end, case when mod then eu end, case when mod then now() end)
  returning id into novo;
  insert into public.forum_seguindo (topico, perfil) values (novo, eu) on conflict do nothing;
  insert into public.forum_vistos (topico, perfil) values (novo, eu) on conflict do nothing;
  if not mod then
    perform public.notificar(array(select id from public.perfis where cargo in ('narrador', 'editor')), 'forum_pendente',
      '🗂 Tópico esperando aprovação: ' || left(btrim(p_titulo), 80), coalesce(public.nome_de(eu), 'Um membro') || ' abriu um tópico no Fórum.', '/forum?moderar=1');
  end if;
  return novo;
end $$;

create or replace function public.editar_topico(p_id bigint, p_titulo text, p_texto text, p_imagens text[], p_spoiler_rpg text, p_spoiler_cap int) returns void
language plpgsql security definer set search_path = public as $$
declare t public.forum_topicos; x text;
begin
  select * into t from public.forum_topicos where id = p_id for update;
  if not found or t.apagado then raise exception 'Tópico não encontrado.'; end if;
  if t.autor is distinct from auth.uid() then raise exception 'Só quem abriu o tópico pode editá-lo.'; end if;
  perform public.pode_escrever_forum();
  if char_length(btrim(coalesce(p_titulo, ''))) < 3 or nullif(btrim(coalesce(p_texto, '')), '') is null then raise exception 'Preencha o título e o texto.'; end if;
  foreach x in array coalesce(p_imagens, '{}') loop
    if not (x = any(coalesce(t.imagens, '{}')) or x like 'topicos/' || auth.uid() || '/%') then raise exception 'Imagem inválida.'; end if;
  end loop;
  update public.forum_topicos set titulo = btrim(p_titulo), texto = p_texto, imagens = nullif(p_imagens, '{}'),
    spoiler_rpg = nullif(btrim(coalesce(p_spoiler_rpg, '')), ''), spoiler_cap = p_spoiler_cap, editado_em = now(),
    -- recusado e editado: volta para a fila da moderação
    estado = case when t.estado = 'recusado' then 'pendente' else t.estado end
  where id = p_id;
end $$;

-- ---------- Comentar ----------
create or replace function public.comentar_forum(p_topico bigint, p_pai bigint, p_texto text) returns bigint
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); t public.forum_topicos; pai public.forum_comentarios; novo bigint; alvos uuid[]; nome text := public.nome_de(auth.uid()); citados uuid[];
begin
  perform public.pode_escrever_forum();
  select * into t from public.forum_topicos where id = p_topico;
  if not found or t.apagado or t.estado <> 'aprovado' then raise exception 'Tópico não encontrado.'; end if;
  if t.fechado and not public.eh_moderador_forum() then raise exception 'Este tópico foi fechado pela moderação.'; end if;
  if nullif(btrim(coalesce(p_texto, '')), '') is null then raise exception 'Escreva o comentário.'; end if;
  if p_pai is not null then
    select * into pai from public.forum_comentarios where id = p_pai and topico = p_topico;
    if not found then raise exception 'Comentário não encontrado.'; end if;
  end if;
  insert into public.forum_comentarios (topico, pai, autor, texto) values (p_topico, p_pai, eu, p_texto) returning id into novo;
  update public.forum_topicos set ultima_em = now(), n_comentarios = n_comentarios + 1 where id = p_topico;
  insert into public.forum_seguindo (topico, perfil) values (p_topico, eu) on conflict do nothing;
  insert into public.forum_vistos (topico, perfil, ultimo) values (p_topico, eu, novo) on conflict (topico, perfil) do update set ultimo = excluded.ultimo, em = now();
  -- @menções (nome exato, sem diferenciar maiúsculas)
  citados := array(select p.id from public.perfis p where p.id <> eu and position('@' || lower(p.nome) in lower(p_texto)) > 0);
  if cardinality(citados) > 0 then
    perform public.notificar(citados, 'forum_mencao', '@ ' || coalesce(nome, 'Alguém') || ' citou você no Fórum', left(t.titulo, 100), '/forum/' || t.id || '#fc-' || novo);
  end if;
  -- resposta direta: avisa o autor do comentário (ou do tópico)
  alvos := array(select x from unnest(array[case when p_pai is not null then pai.autor else t.autor end]) x where x is not null and x <> eu and not (x = any(citados)));
  if cardinality(alvos) > 0 then
    perform public.notificar(alvos, 'forum_resposta', '↩ ' || coalesce(nome, 'Alguém') || case when p_pai is not null then ' respondeu seu comentário' else ' comentou no seu tópico' end,
      left(t.titulo, 100), '/forum/' || t.id || '#fc-' || novo);
  end if;
  -- quem segue: um aviso por tópico até ver
  alvos := array(select s.perfil from public.forum_seguindo s where s.topico = t.id and s.perfil <> eu and not (s.perfil = any(alvos)) and not (s.perfil = any(citados))
    and not exists (select 1 from public.notificacoes n where n.perfil = s.perfil and n.tipo = 'forum_seguido' and not n.lida and n.link like '/forum/' || t.id || '#%'));
  if cardinality(alvos) > 0 then
    perform public.notificar(alvos, 'forum_seguido', '💬 Comentário novo num tópico que você segue', left(t.titulo, 100), '/forum/' || t.id || '#fc-' || novo);
  end if;
  return novo;
end $$;

create or replace function public.editar_comentario_forum(p_id bigint, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare c public.forum_comentarios;
begin
  select * into c from public.forum_comentarios where id = p_id;
  if not found or c.apagado then raise exception 'Comentário não encontrado.'; end if;
  if c.autor is distinct from auth.uid() then raise exception 'Só quem escreveu pode editar.'; end if;
  perform public.pode_escrever_forum();
  if nullif(btrim(coalesce(p_texto, '')), '') is null then raise exception 'Escreva o comentário.'; end if;
  update public.forum_comentarios set texto = p_texto, editado_em = now() where id = p_id;
end $$;

create or replace function public.apagar_comentario_forum(p_id bigint, p_apagar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c public.forum_comentarios; mod boolean := public.eh_moderador_forum();
begin
  select * into c from public.forum_comentarios where id = p_id;
  if not found then raise exception 'Comentário não encontrado.'; end if;
  if not (mod or (c.autor = auth.uid() and p_apagar)) then raise exception 'Só quem escreveu (ou a moderação) pode apagar.'; end if;
  update public.forum_comentarios set apagado = p_apagar, apagado_por = case when p_apagar then auth.uid() end where id = p_id;
  update public.forum_topicos set n_comentarios = greatest(0, n_comentarios + case when p_apagar and not c.apagado then -1 when not p_apagar and c.apagado then 1 else 0 end) where id = c.topico;
end $$;

-- ---------- Reagir (toca de novo para tirar) ----------
create or replace function public.reagir_forum(p_tipo text, p_alvo bigint, p_emoji text) returns boolean
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta.'; end if;
  if public.esta_silenciado(eu) then raise exception 'Você está silenciado agora.'; end if;
  if p_tipo = 'topico' and not exists (select 1 from public.forum_topicos where id = p_alvo and estado = 'aprovado' and not apagado) then raise exception 'Tópico não encontrado.'; end if;
  if p_tipo = 'comentario' and not exists (select 1 from public.forum_comentarios c join public.forum_topicos t on t.id = c.topico where c.id = p_alvo and not c.apagado and t.estado = 'aprovado' and not t.apagado) then raise exception 'Comentário não encontrado.'; end if;
  if exists (select 1 from public.forum_reacoes where alvo_tipo = p_tipo and alvo = p_alvo and perfil = eu and emoji = p_emoji) then
    delete from public.forum_reacoes where alvo_tipo = p_tipo and alvo = p_alvo and perfil = eu and emoji = p_emoji;
    return false;
  end if;
  insert into public.forum_reacoes (alvo_tipo, alvo, perfil, emoji) values (p_tipo, p_alvo, eu, p_emoji);
  return true;
end $$;

-- ---------- Seguir / já vi ----------
create or replace function public.seguir_topico(p_topico bigint, p_seguir boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if p_seguir then insert into public.forum_seguindo (topico, perfil) values (p_topico, auth.uid()) on conflict do nothing;
  else delete from public.forum_seguindo where topico = p_topico and perfil = auth.uid(); end if;
end $$;

create or replace function public.ver_topico(p_topico bigint) returns void
language plpgsql security definer set search_path = public as $$
declare ult bigint;
begin
  if auth.uid() is null then return; end if;
  select coalesce(max(id), 0) into ult from public.forum_comentarios where topico = p_topico;
  insert into public.forum_vistos (topico, perfil, ultimo) values (p_topico, auth.uid(), ult)
  on conflict (topico, perfil) do update set ultimo = greatest(forum_vistos.ultimo, excluded.ultimo), em = now();
  update public.notificacoes set lida = true where perfil = auth.uid() and not lida and tipo in ('forum_resposta', 'forum_mencao', 'forum_seguido') and link like '/forum/' || p_topico || '#%';
end $$;

-- Não lidos: tópicos novos (dos últimos 30 dias) que a pessoa não abriu + tópicos seguidos com comentário novo;
-- para a moderação, também os que esperam aprovação.
create or replace function public.forum_nao_lidos() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'novos', (select count(*) from public.forum_topicos t where t.estado = 'aprovado' and not t.apagado and t.criado_em > now() - interval '30 days'
               and t.autor is distinct from auth.uid() and not exists (select 1 from public.forum_vistos v where v.topico = t.id and v.perfil = auth.uid())),
    'comentarios', (select count(*) from public.forum_seguindo s join public.forum_topicos t on t.id = s.topico
               where s.perfil = auth.uid() and t.estado = 'aprovado' and not t.apagado
                 and exists (select 1 from public.forum_comentarios c where c.topico = t.id and not c.apagado and c.autor is distinct from auth.uid()
                             and c.id > coalesce((select v.ultimo from public.forum_vistos v where v.topico = t.id and v.perfil = auth.uid()), 0))),
    'pendentes', case when public.eh_moderador_forum() then (select count(*) from public.forum_topicos where estado = 'pendente' and not apagado) else 0 end)
$$;

-- ---------- Moderação ----------
create or replace function public.moderar_topico(p_id bigint, p_acao text, p_valor text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.forum_topicos; eu uuid := auth.uid();
begin
  if not public.eh_moderador_forum() then raise exception 'Só a moderação (Narrador e editores).'; end if;
  select * into t from public.forum_topicos where id = p_id for update;
  if not found then raise exception 'Tópico não encontrado.'; end if;
  if p_acao = 'aprovar' then
    update public.forum_topicos set estado = 'aprovado', motivo_mod = null, moderado_por = eu, moderado_em = now(), criado_em = case when t.estado <> 'aprovado' then now() else criado_em end, ultima_em = greatest(ultima_em, now()) where id = p_id;
    perform public.notificar(array[t.autor], 'forum_moderacao', '✅ Seu tópico foi aprovado', left(t.titulo, 100), '/forum/' || t.id);
    perform public.notificar(array(select id from public.perfis where id is distinct from t.autor and cargo <> 'narrador'), 'forum_novo',
      '🗂 Tópico novo no Fórum: ' || left(t.titulo, 80), coalesce(public.nome_de(t.autor), 'Um membro') || ' · ' || (select nome from public.forum_secoes where slug = t.secao), '/forum/' || t.id);
  elsif p_acao = 'recusar' then
    update public.forum_topicos set estado = 'recusado', motivo_mod = left(nullif(btrim(coalesce(p_valor, '')), ''), 300), moderado_por = eu, moderado_em = now() where id = p_id;
    perform public.notificar(array[t.autor], 'forum_moderacao', 'Seu tópico não foi aprovado', coalesce(nullif(btrim(coalesce(p_valor, '')), ''), 'Veja as regras do Fórum.') || ' Dá para editar e enviar de novo.', '/forum/' || t.id);
  elsif p_acao = 'fixar' then update public.forum_topicos set fixado = not t.fixado where id = p_id;
  elsif p_acao = 'fechar' then
    update public.forum_topicos set fechado = not t.fechado where id = p_id;
    if not t.fechado then perform public.notificar(array[t.autor], 'forum_moderacao', '🔒 Seu tópico foi fechado', left(t.titulo, 100) || coalesce(' · ' || nullif(btrim(coalesce(p_valor, '')), ''), ''), '/forum/' || t.id); end if;
  elsif p_acao = 'mover' then
    if not exists (select 1 from public.forum_secoes where slug = p_valor) then raise exception 'Seção inválida.'; end if;
    update public.forum_topicos set secao = p_valor where id = p_id;
  elsif p_acao = 'apagar' then
    update public.forum_topicos set apagado = true, apagado_por = eu where id = p_id;
    if t.autor is distinct from eu then perform public.notificar(array[t.autor], 'forum_moderacao', 'Seu tópico foi apagado pela moderação', left(t.titulo, 100) || coalesce(' · ' || nullif(btrim(coalesce(p_valor, '')), ''), ''), null); end if;
  elsif p_acao = 'restaurar' then update public.forum_topicos set apagado = false, apagado_por = null where id = p_id;
  else raise exception 'Ação inválida.';
  end if;
end $$;

-- O autor também pode apagar o próprio tópico
create or replace function public.apagar_meu_topico(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.forum_topicos set apagado = true, apagado_por = auth.uid() where id = p_id and autor = auth.uid();
  if not found then raise exception 'Só quem abriu o tópico (ou a moderação) pode apagá-lo.'; end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['criar_topico(text, text, text, text[], text, int)', 'editar_topico(bigint, text, text, text[], text, int)', 'comentar_forum(bigint, bigint, text)',
    'editar_comentario_forum(bigint, text)', 'apagar_comentario_forum(bigint, boolean)', 'reagir_forum(text, bigint, text)', 'seguir_topico(bigint, boolean)',
    'ver_topico(bigint)', 'forum_nao_lidos()', 'moderar_topico(bigint, text, text)', 'apagar_meu_topico(bigint)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- ---------- Limites contra flood e "escrita trancada" valem no Fórum ----------
do $$
declare d text; novo text; t text;
begin
  d := pg_get_functiondef('public.guarda_escrita()'::regprocedure);
  if position('forum_comentarios' in d) = 0 then
    novo := replace(d, 'tg_table_name in (''chat_mensagens'', ''chat_reacoes'', ''chat_conversas'', ''comentarios'', ''enquete_opcoes'')',
                       'tg_table_name in (''chat_mensagens'', ''chat_reacoes'', ''chat_conversas'', ''comentarios'', ''enquete_opcoes'', ''forum_topicos'', ''forum_comentarios'', ''forum_reacoes'')');
    novo := replace(novo, 'when ''chat_reacoes'' then ''reacao''', 'when ''chat_reacoes'' then ''reacao'' when ''forum_reacoes'' then ''reacao'' when ''forum_topicos'' then ''topico''');
    novo := replace(novo, 'when ''opcao'' then 5 else 20 end', 'when ''opcao'' then 5 when ''topico'' then 3 else 20 end');
    if novo = d then raise exception 'Não encontrei o guarda_escrita para incluir o Fórum.'; end if;
    execute novo;
  end if;
  foreach t in array array['forum_topicos', 'forum_comentarios', 'forum_reacoes'] loop
    execute format('drop trigger if exists a_guarda_escrita on public.%I', t);
    execute format('create trigger a_guarda_escrita before insert or update on public.%I for each row execute function public.guarda_escrita()', t);
  end loop;
end $$;

-- ---------- Registro da equipe: moderação do Fórum ----------
drop trigger if exists z_registrar on public.forum_topicos;
create trigger z_registrar after update or delete on public.forum_topicos for each row
  execute function public.registrar_mudanca('estado', 'fixado', 'fechado', 'secao', 'apagado', 'motivo_mod');
drop trigger if exists z_registrar on public.forum_config;
create trigger z_registrar after update on public.forum_config for each row execute function public.registrar_mudanca('versao', 'regras');

-- ---------- Denúncias de tópicos e comentários ----------
alter table public.denuncias drop constraint if exists denuncias_tipo_check;
alter table public.denuncias add constraint denuncias_tipo_check check (tipo in ('chat', 'comentario', 'sessao', 'perfil', 'forum_topico', 'forum_comentario'));
do $$
declare d text; novo text;
begin
  d := pg_get_functiondef('public.denunciar(text, text, text, text)'::regprocedure);
  if position('forum_topico' in d) = 0 then
    novo := replace(d, '  elsif p_tipo = ''perfil'' then', '  elsif p_tipo = ''forum_topico'' then
    select t.autor, t.titulo || '': '' || t.texto, ''/forum/'' || t.id into autor, tr, lk from public.forum_topicos t where t.id = p_alvo::bigint and t.estado = ''aprovado'' and not t.apagado;
  elsif p_tipo = ''forum_comentario'' then
    select c.autor, c.texto, ''/forum/'' || c.topico || ''#fc-'' || c.id into autor, tr, lk from public.forum_comentarios c where c.id = p_alvo::bigint and not c.apagado;
  elsif p_tipo = ''perfil'' then');
    if novo = d then raise exception 'Não encontrei o denunciar para incluir o Fórum.'; end if;
    execute novo;
  end if;
  d := pg_get_functiondef('public.resolver_denuncia(bigint, text, text, boolean)'::regprocedure);
  if position('forum_topico' in d) = 0 then
    novo := replace(d, '    end if;
  end if;
  update public.denuncias', '    elsif d.tipo = ''forum_topico'' then update public.forum_topicos set apagado = true, apagado_por = auth.uid() where id = d.alvo::bigint;
    elsif d.tipo = ''forum_comentario'' then
      update public.forum_topicos set n_comentarios = greatest(0, n_comentarios - 1) where id = (select topico from public.forum_comentarios where id = d.alvo::bigint and not apagado);
      update public.forum_comentarios set apagado = true, apagado_por = auth.uid() where id = d.alvo::bigint;
    end if;
  end if;
  update public.denuncias');
    if novo = d then raise exception 'Não encontrei o resolver_denuncia para incluir o Fórum.'; end if;
    execute novo;
  end if;
end $$;

-- ---------- Imagens dos tópicos ----------
insert into storage.buckets (id, name, public) values ('forum', 'forum', false) on conflict (id) do nothing;
update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'] where id = 'forum';
drop policy if exists "fórum: membros veem" on storage.objects;
create policy "fórum: membros veem" on storage.objects for select to authenticated using (bucket_id = 'forum');
drop policy if exists "fórum: enviar as próprias" on storage.objects;
create policy "fórum: enviar as próprias" on storage.objects for insert to authenticated
  with check (bucket_id = 'forum' and name like 'topicos/' || auth.uid() || '/%' and not public.eh_narrador());
drop policy if exists "fórum: apagar as próprias" on storage.objects;
create policy "fórum: apagar as próprias" on storage.objects for delete to authenticated
  using (bucket_id = 'forum' and (name like 'topicos/' || auth.uid() || '/%' or public.eh_equipe()));

notify pgrst, 'reload schema';
