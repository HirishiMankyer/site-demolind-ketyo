-- =====================================================================
-- Chat parte 2: conversas privadas, menções (@), avisos do chat, regras,
-- denúncias e silenciar membros. Rode no SQL Editor (New query › colar › Run).
-- =====================================================================

-- ---------- Conversas privadas (2 ou mais pessoas) ----------
create table if not exists public.chat_conversas (
  id         bigint generated always as identity primary key,
  titulo     text check (titulo is null or char_length(titulo) <= 60),
  criado_por uuid references public.perfis (id) on delete set null,
  criado_em  timestamptz not null default now()
);
create table if not exists public.chat_participantes (
  conversa bigint not null references public.chat_conversas (id) on delete cascade,
  perfil   uuid not null references public.perfis (id) on delete cascade,
  entrou_em timestamptz not null default now(),
  primary key (conversa, perfil)
);
create or replace function public.na_conversa(p_conversa bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_participantes where conversa = p_conversa and perfil = auth.uid())
$$;
alter table public.chat_conversas enable row level security;
alter table public.chat_participantes enable row level security;
drop policy if exists "conversas: participantes" on public.chat_conversas;
create policy "conversas: participantes" on public.chat_conversas for select using (public.na_conversa(id));
drop policy if exists "participantes: da conversa" on public.chat_participantes;
create policy "participantes: da conversa" on public.chat_participantes for select using (public.na_conversa(conversa));
grant select on public.chat_conversas, public.chat_participantes to authenticated;
grant all on public.chat_conversas, public.chat_participantes to service_role;

-- Abre (ou reaproveita, se for só você e mais uma pessoa) uma conversa privada
create or replace function public.abrir_conversa(p_membros uuid[], p_titulo text) returns bigint
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); todos uuid[]; existente bigint; nova bigint;
begin
  if eu is null then raise exception 'Entre na sua conta.'; end if;
  todos := array(select distinct x from unnest(coalesce(p_membros, '{}') || eu) x where exists (select 1 from public.perfis where id = x));
  if cardinality(todos) < 2 then raise exception 'Escolha pelo menos uma pessoa.'; end if;
  if cardinality(todos) > 12 then raise exception 'No máximo 12 pessoas por conversa.'; end if;
  if cardinality(todos) = 2 then
    select c.id into existente from public.chat_conversas c
    where (select array_agg(perfil order by perfil) from public.chat_participantes where conversa = c.id) = (select array_agg(x order by x) from unnest(todos) x)
    limit 1;
    if existente is not null then return existente; end if;
  end if;
  insert into public.chat_conversas (titulo, criado_por) values (nullif(btrim(coalesce(p_titulo, '')), ''), eu) returning id into nova;
  insert into public.chat_participantes (conversa, perfil) select nova, x from unnest(todos) x;
  return nova;
end $$;
create or replace function public.convidar_conversa(p_conversa bigint, p_membros uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.na_conversa(p_conversa) then raise exception 'Você não está nesta conversa.'; end if;
  insert into public.chat_participantes (conversa, perfil) select p_conversa, x from unnest(p_membros) x
  where exists (select 1 from public.perfis where id = x) on conflict do nothing;
  if (select count(*) from public.chat_participantes where conversa = p_conversa) > 12 then raise exception 'No máximo 12 pessoas por conversa.'; end if;
end $$;
create or replace function public.sair_conversa(p_conversa bigint) returns void
language sql security definer set search_path = public as $$
  delete from public.chat_participantes where conversa = p_conversa and perfil = auth.uid()
$$;

-- ---------- Mensagens do chat: privado e menções ----------
alter table public.chat_mensagens drop constraint if exists chat_mensagens_sala_check;
alter table public.chat_mensagens add constraint chat_mensagens_sala_check check (sala in ('publico', 'protagonistas', 'editores', 'privado'));
alter table public.chat_mensagens add column if not exists conversa bigint references public.chat_conversas (id) on delete cascade;
alter table public.chat_mensagens add column if not exists mencoes uuid[] not null default '{}';
alter table public.chat_mensagens add column if not exists todos boolean not null default false;  -- @todos
create index if not exists chat_conversa on public.chat_mensagens (conversa, id desc) where conversa is not null;
drop policy if exists "chat: quem está na sala lê" on public.chat_mensagens;
create policy "chat: quem está na sala lê" on public.chat_mensagens for select
  using (case when sala = 'privado' then public.na_conversa(conversa) else public.pode_sala(sala) end);

-- ---------- Regras do chat ----------
create table if not exists public.site_textos (
  chave text primary key,
  texto text not null default '',
  versao int not null default 1,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references public.perfis (id) on delete set null
);
alter table public.site_textos enable row level security;
drop policy if exists "textos: membros leem" on public.site_textos;
create policy "textos: membros leem" on public.site_textos for select using (auth.uid() is not null);
grant select on public.site_textos to authenticated;
grant all on public.site_textos to service_role;
create or replace function public.salvar_regras(p_texto text) returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador edita as regras.'; end if;
  insert into public.site_textos (chave, texto, versao, atualizado_por) values ('regras_chat', left(coalesce(p_texto, ''), 8000), 1, auth.uid())
  on conflict (chave) do update set texto = excluded.texto, versao = site_textos.versao + 1, atualizado_em = now(), atualizado_por = auth.uid()
  returning versao into v;
  return v;
end $$;
create or replace function public.aceitou_regras() returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_equipe()
      or not exists (select 1 from public.site_textos where chave = 'regras_chat' and btrim(texto) <> '')
      or coalesce((select (p.avisos ->> 'regras_aceitas')::int from public.perfis p where p.id = auth.uid()), 0)
         >= (select versao from public.site_textos where chave = 'regras_chat')
$$;

-- ---------- Silenciar (moderação) ----------
create table if not exists public.moderacao (
  perfil         uuid primary key references public.perfis (id) on delete cascade,
  silenciado_ate timestamptz,
  motivo         text,
  por            uuid references public.perfis (id) on delete set null,
  em             timestamptz not null default now()
);
alter table public.moderacao enable row level security;
drop policy if exists "moderação: a pessoa e a equipe" on public.moderacao;
create policy "moderação: a pessoa e a equipe" on public.moderacao for select using (perfil = auth.uid() or public.eh_equipe());
grant select on public.moderacao to authenticated;
grant all on public.moderacao to service_role;
create or replace function public.silenciar(p_perfil uuid, p_horas int, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then raise exception 'Só a equipe silencia membros.'; end if;
  if exists (select 1 from public.perfis where id = p_perfil and cargo = 'narrador') then raise exception 'O Narrador não pode ser silenciado.'; end if;
  insert into public.moderacao (perfil, silenciado_ate, motivo, por) values (p_perfil, case when coalesce(p_horas, 0) > 0 then now() + make_interval(hours => p_horas) end, left(p_motivo, 300), auth.uid())
  on conflict (perfil) do update set silenciado_ate = excluded.silenciado_ate, motivo = excluded.motivo, por = excluded.por, em = now();
  if coalesce(p_horas, 0) > 0 then
    perform public.notificar(array[p_perfil], 'conta', '🔇 Você foi silenciado por ' || p_horas || ' h', coalesce(nullif(p_motivo, ''), 'Você não pode escrever nos chats e comentários por enquanto.'), '/conta');
  end if;
end $$;
create or replace function public.esta_silenciado(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.moderacao where perfil = p_perfil and silenciado_ate > now())
$$;
-- bloqueia escrever em chats, comentários e chats das sessões enquanto silenciado
create or replace function public.barrar_silenciado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'mensagens' then
    if new.canal = 'cena' then return new; end if;
  end if;
  if public.esta_silenciado(coalesce(new.autor, auth.uid())) then
    raise exception 'Você está silenciado até %.', (select to_char(silenciado_ate at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') from public.moderacao where perfil = coalesce(new.autor, auth.uid()));
  end if;
  return new;
end $$;
drop trigger if exists antes_silenciado on public.chat_mensagens;
create trigger antes_silenciado before insert on public.chat_mensagens for each row execute function public.barrar_silenciado();
drop trigger if exists antes_silenciado on public.comentarios;
create trigger antes_silenciado before insert on public.comentarios for each row execute function public.barrar_silenciado();
drop trigger if exists antes_silenciado on public.mensagens;
create trigger antes_silenciado before insert on public.mensagens for each row execute function public.barrar_silenciado();

-- ---------- Enviar no chat (agora com privado, menções e regras) ----------
drop function if exists public.enviar_chat(text, text, text);
create or replace function public.enviar_chat(p_sala text, p_texto text, p_imagem text, p_conversa bigint default null, p_mencoes uuid[] default '{}', p_todos boolean default false)
returns bigint language plpgsql security definer set search_path = public as $$
declare novo bigint; t text := btrim(coalesce(p_texto, '')); pasta text;
begin
  if p_sala = 'privado' then
    if p_conversa is null or not public.na_conversa(p_conversa) then raise exception 'Você não está nesta conversa.'; end if;
    pasta := 'privado/' || p_conversa || '/' || auth.uid() || '/';
  else
    if not public.pode_sala(p_sala) then raise exception 'Você não tem acesso a esta sala.'; end if;
    if not public.aceitou_regras() then raise exception 'Leia e aceite as regras do Chat antes de escrever.'; end if;
    p_conversa := null;
    pasta := p_sala || '/' || auth.uid() || '/';
  end if;
  if t = '' and p_imagem is null then raise exception 'A mensagem está vazia.'; end if;
  if p_imagem is not null and p_imagem not like pasta || '%' then raise exception 'Imagem inválida.'; end if;
  if exists (select 1 from public.chat_mensagens where autor = auth.uid() and criada_em > now() - interval '1 second') then raise exception 'Calma, uma mensagem de cada vez.'; end if;
  insert into public.chat_mensagens (sala, conversa, autor, texto, imagem, mencoes, todos)
  values (p_sala, p_conversa, auth.uid(), left(t, 4000), p_imagem,
          array(select distinct x from unnest(coalesce(p_mencoes, '{}')) x where x <> auth.uid() limit 20),
          coalesce(p_todos, false) and public.eh_equipe() and p_sala <> 'privado')
  returning id into novo;
  return novo;
end $$;
revoke execute on function public.enviar_chat(text, text, text, bigint, uuid[], boolean) from public, anon;
grant execute on function public.enviar_chat(text, text, text, bigint, uuid[], boolean) to authenticated;
revoke execute on function public.abrir_conversa(uuid[], text) from public, anon;
revoke execute on function public.convidar_conversa(bigint, uuid[]) from public, anon;
revoke execute on function public.sair_conversa(bigint) from public, anon;
revoke execute on function public.salvar_regras(text) from public, anon;
revoke execute on function public.silenciar(uuid, int, text) from public, anon;
grant execute on function public.abrir_conversa(uuid[], text) to authenticated;
grant execute on function public.convidar_conversa(bigint, uuid[]) to authenticated;
grant execute on function public.sair_conversa(bigint) to authenticated;
grant execute on function public.salvar_regras(text) to authenticated;
grant execute on function public.silenciar(uuid, int, text) to authenticated;

-- ---------- Imagens das conversas privadas ----------
create or replace function public.pode_arquivo_chat(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare p text[] := storage.foldername(p_nome);
begin
  if auth.uid() is null or p is null then return false; end if;
  if p[1] in ('publico', 'protagonistas', 'editores') then return public.pode_sala(p[1]); end if;
  if p[1] = 'privado' and p[2] ~ '^\d+$' then return public.na_conversa(p[2]::bigint); end if;
  if p[1] = 'sessao' and p[2] ~ '^\d+$' then
    if p[3] in ('sc', 'objecao') then return true; end if;
    if p[3] = 'sp' then return public.pode_ver_sp(p[2]::bigint); end if;
    if p[3] = 'privada' then return p[4] = auth.uid()::text or public.eh_narrador(); end if;
  end if;
  return false;
end $$;

-- ---------- Avisos do chat ----------
-- avisos.chat = { "publico": "todas" | "mencoes" | "nada", "protagonistas": …, "editores": …, "privado": … }
-- Padrão: Público e Protagonistas só quando citam você; Editores e Privado, todas.
create or replace function public.avisar_chat() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare nome_sala text; quem text; local_sala text; trecho text; link text; n int;
begin
  nome_sala := case new.sala when 'publico' then 'Chat Público' when 'protagonistas' then 'Chat Protagonistas' when 'editores' then 'Chat Editores'
               else coalesce((select titulo from public.chat_conversas where id = new.conversa), 'conversa privada') end;
  quem := public.nome_de(new.autor);
  local_sala := case when new.sala = 'privado' then 'no Chat · conversa ' || new.conversa else 'no Chat · ' || new.sala end;
  trecho := case when btrim(new.texto) = '' then '🖼 imagem' else left(regexp_replace(new.texto, '[*_]+', '', 'g'), 140) end;
  link := '/chat?' || case when new.sala = 'privado' then 'conversa=' || new.conversa else 'sala=' || new.sala end || '#m-' || new.id;
  insert into public.notificacoes (perfil, tipo, titulo, texto, link, lida)
  select p.id,
         case when citado then 'chat_mencao' else 'chat_msg' end,
         case when citado then '💬 ' || quem || ' citou você no ' || nome_sala else '💬 ' || quem || ' · ' || nome_sala end,
         trecho, link, not citado
  from (
    select p.id, (p.id = any(new.mencoes) or new.todos) as citado,
           coalesce(p.avisos -> 'chat' ->> new.sala, case when new.sala in ('publico', 'protagonistas') then 'mencoes' else 'todas' end) as pref
    from public.perfis p
    where p.id is distinct from new.autor
      and case new.sala
            when 'publico' then true
            when 'protagonistas' then p.cargo in ('narrador', 'editor') or cardinality(p.protagonistas) > 0
            when 'editores' then p.cargo in ('narrador', 'editor')
            else exists (select 1 from public.chat_participantes x where x.conversa = new.conversa and x.perfil = p.id) end
      and not exists (select 1 from public.presenca s where s.id = p.id and s.local = local_sala and s.visto_em > now() - interval '2 minutes')
  ) p
  where p.pref <> 'nada' and (p.citado or p.pref = 'todas');
  get diagnostics n = row_count;
  if n > 0 then begin perform public.chamar_envio_push(); exception when others then null; end; end if;
  return new;
end $$;
drop trigger if exists depois_de_chat on public.chat_mensagens;
create trigger depois_de_chat after insert on public.chat_mensagens for each row execute function public.avisar_chat();
select cron.schedule('dk-limpa-chat', '23 * * * *', $$delete from public.notificacoes where tipo = 'chat_msg' and criada_em < now() - interval '1 day'$$);

-- ---------- Denúncias ----------
create table if not exists public.denuncias (
  id            bigint generated always as identity primary key,
  tipo          text not null check (tipo in ('chat', 'comentario', 'sessao', 'perfil')),
  alvo          text not null,
  autor_alvo    uuid references public.perfis (id) on delete set null,
  trecho        text,
  link          text,
  motivo        text not null,
  detalhe       text,
  denunciante   uuid references public.perfis (id) on delete set null,
  criada_em     timestamptz not null default now(),
  status        text not null default 'aberta' check (status in ('aberta', 'resolvida', 'descartada')),
  resolvida_por uuid references public.perfis (id) on delete set null,
  resolvida_em  timestamptz,
  nota          text
);
alter table public.denuncias enable row level security;
drop policy if exists "denúncias: equipe e quem denunciou" on public.denuncias;
create policy "denúncias: equipe e quem denunciou" on public.denuncias for select using (public.eh_equipe() or denunciante = auth.uid());
grant select on public.denuncias to authenticated;
grant all on public.denuncias to service_role;

create or replace function public.denunciar(p_tipo text, p_alvo text, p_motivo text, p_detalhe text) returns bigint
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); autor uuid; tr text; lk text; nova bigint; m public.mensagens;
begin
  if eu is null then raise exception 'Entre na sua conta.'; end if;
  if nullif(btrim(coalesce(p_motivo, '')), '') is null then raise exception 'Escolha o motivo.'; end if;
  if p_tipo = 'chat' then
    select c.autor, c.texto, '/chat?' || case when c.sala = 'privado' then 'conversa=' || c.conversa else 'sala=' || c.sala end || '#m-' || c.id into autor, tr, lk
    from public.chat_mensagens c where c.id = p_alvo::bigint and (case when c.sala = 'privado' then public.na_conversa(c.conversa) else public.pode_sala(c.sala) end);
  elsif p_tipo = 'comentario' then
    select c.autor, c.texto, case when c.alvo_tipo = 'wiki' then '/wiki/' || c.alvo else '/biblioteca/' || c.alvo end || '#comentario-' || c.id into autor, tr, lk
    from public.comentarios c where c.id = p_alvo::bigint and public.pode_ver_alvo(c.alvo_tipo, c.alvo);
  elsif p_tipo = 'sessao' then
    select * into m from public.mensagens where id = p_alvo::bigint;
    if found and (m.canal in ('cena', 'sc') or (m.canal = 'sp' and public.pode_ver_sp(m.capitulo)) or (m.canal = 'privada' and (m.conversa_com = eu or m.autor = eu))) then
      autor := m.autor; tr := m.texto; lk := '/sessoes/' || m.capitulo;
    end if;
  elsif p_tipo = 'perfil' then
    select id, nome, '/membros/' || id into autor, tr, lk from public.perfis where id = p_alvo::uuid;
  end if;
  if lk is null then raise exception 'Não encontrei o que você quer denunciar.'; end if;
  if autor = eu then raise exception 'Você não pode denunciar a si mesmo.'; end if;
  if exists (select 1 from public.denuncias where denunciante = eu and tipo = p_tipo and alvo = p_alvo and status = 'aberta') then raise exception 'Você já denunciou isto. A equipe vai analisar.'; end if;
  insert into public.denuncias (tipo, alvo, autor_alvo, trecho, link, motivo, detalhe, denunciante)
  values (p_tipo, p_alvo, autor, left(tr, 1000), lk, left(p_motivo, 60), left(p_detalhe, 1000), eu) returning id into nova;
  perform public.notificar(array(select id from public.perfis where cargo in ('narrador', 'editor')), 'denuncia',
    '🚩 Nova denúncia: ' || p_motivo, coalesce(public.nome_de(autor), 'membro') || ': ' || left(coalesce(tr, ''), 120), '/equipe/denuncias');
  return nova;
end $$;

create or replace function public.resolver_denuncia(p_id bigint, p_status text, p_nota text, p_remover boolean) returns void
language plpgsql security definer set search_path = public as $$
declare d public.denuncias;
begin
  if not public.eh_equipe() then raise exception 'Apenas a equipe.'; end if;
  if p_status not in ('resolvida', 'descartada', 'aberta') then raise exception 'Situação inválida.'; end if;
  select * into d from public.denuncias where id = p_id;
  if not found then raise exception 'Denúncia não encontrada.'; end if;
  if p_remover then
    if d.tipo = 'chat' then update public.chat_mensagens set apagada = true, texto = '', imagem = null where id = d.alvo::bigint;
    elsif d.tipo = 'comentario' then update public.comentarios set apagado = true, texto = '·' where id = d.alvo::bigint;
    elsif d.tipo = 'sessao' then update public.mensagens set texto = '[mensagem removida pela moderação]', imagem = null where id = d.alvo::bigint and canal <> 'cena';
    end if;
  end if;
  update public.denuncias set status = p_status, nota = left(p_nota, 1000), resolvida_por = case when p_status = 'aberta' then null else auth.uid() end,
    resolvida_em = case when p_status = 'aberta' then null else now() end where id = p_id;
  if p_status <> 'aberta' and d.denunciante is not null then
    perform public.notificar(array[d.denunciante], 'conta', case when p_status = 'resolvida' then '✅ Sua denúncia foi resolvida' else 'Sua denúncia foi analisada' end,
      coalesce(nullif(p_nota, ''), 'Obrigado por ajudar a manter o Demolind Ketyo um lugar legal.'), null);
  end if;
end $$;
revoke execute on function public.denunciar(text, text, text, text) from public, anon;
revoke execute on function public.resolver_denuncia(bigint, text, text, boolean) from public, anon;
grant execute on function public.denunciar(text, text, text, text) to authenticated;
grant execute on function public.resolver_denuncia(bigint, text, text, boolean) to authenticated;
notify pgrst, 'reload schema';
