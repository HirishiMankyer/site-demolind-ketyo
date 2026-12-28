-- =====================================================================
-- Chat parte 3: responder, reações, editar, fixar e modo lento
-- (rodar depois do chat-2.sql)
-- =====================================================================

alter table public.chat_mensagens add column if not exists resposta bigint references public.chat_mensagens (id) on delete set null;
alter table public.chat_mensagens add column if not exists fixada_em timestamptz;
alter table public.chat_mensagens add column if not exists fixada_por uuid references public.perfis (id) on delete set null;
create index if not exists chat_fixadas on public.chat_mensagens (sala, conversa) where fixada_em is not null;

-- Quem pode ver uma mensagem
create or replace function public.pode_ver_chat(p_id bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_mensagens m where m.id = p_id
    and case when m.sala = 'privado' then public.na_conversa(m.conversa) else public.pode_sala(m.sala) end)
$$;
revoke execute on function public.pode_ver_chat(bigint) from public, anon;
grant execute on function public.pode_ver_chat(bigint) to authenticated;

-- ---------- Modo lento (por sala) ----------
create table if not exists public.chat_config (
  sala  text primary key check (sala in ('publico', 'protagonistas', 'editores')),
  lento int not null default 0 check (lento between 0 and 3600),
  atualizado_por uuid references public.perfis (id) on delete set null
);
alter table public.chat_config enable row level security;
drop policy if exists "chat_config: membros leem" on public.chat_config;
create policy "chat_config: membros leem" on public.chat_config for select using (auth.uid() is not null);
grant select on public.chat_config to authenticated;
grant all on public.chat_config to service_role;
do $$ begin alter publication supabase_realtime add table public.chat_config; exception when duplicate_object then null; when undefined_object then null; end $$;

create or replace function public.definir_lento(p_sala text, p_segundos int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then raise exception 'Só a equipe muda o modo lento.'; end if;
  insert into public.chat_config (sala, lento, atualizado_por) values (p_sala, greatest(0, least(coalesce(p_segundos, 0), 3600)), auth.uid())
  on conflict (sala) do update set lento = excluded.lento, atualizado_por = auth.uid();
end $$;
revoke execute on function public.definir_lento(text, int) from public, anon;
grant execute on function public.definir_lento(text, int) to authenticated;

-- ---------- Enviar (agora com resposta e modo lento) ----------
drop function if exists public.enviar_chat(text, text, text, bigint, uuid[], boolean);
create or replace function public.enviar_chat(p_sala text, p_texto text, p_imagem text, p_conversa bigint default null, p_mencoes uuid[] default '{}', p_todos boolean default false, p_resposta bigint default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare novo bigint; t text := btrim(coalesce(p_texto, '')); pasta text; lento int; ultima timestamptz; orig public.chat_mensagens; ments uuid[];
begin
  if p_sala = 'privado' then
    if p_conversa is null or not public.na_conversa(p_conversa) then raise exception 'Você não está nesta conversa.'; end if;
    pasta := 'privado/' || p_conversa || '/' || auth.uid() || '/';
  else
    if not public.pode_sala(p_sala) then raise exception 'Você não tem acesso a esta sala.'; end if;
    if not public.aceitou_regras() then raise exception 'Leia e aceite as regras do Chat antes de escrever.'; end if;
    p_conversa := null;
    pasta := p_sala || '/' || auth.uid() || '/';
    if not public.eh_equipe() then
      select c.lento into lento from public.chat_config c where c.sala = p_sala;
      if coalesce(lento, 0) > 0 then
        select max(criada_em) into ultima from public.chat_mensagens where autor = auth.uid() and sala = p_sala;
        if ultima is not null and ultima > now() - make_interval(secs => lento) then
          raise exception 'Modo lento: espere % s para mandar outra mensagem.', ceil(extract(epoch from (ultima + make_interval(secs => lento) - now())))::int;
        end if;
      end if;
    end if;
  end if;
  if t = '' and p_imagem is null then raise exception 'A mensagem está vazia.'; end if;
  if p_imagem is not null and p_imagem not like pasta || '%' then raise exception 'Imagem inválida.'; end if;
  if exists (select 1 from public.chat_mensagens where autor = auth.uid() and criada_em > now() - interval '1 second') then raise exception 'Calma, uma mensagem de cada vez.'; end if;
  ments := coalesce(p_mencoes, '{}');
  if p_resposta is not null then
    select * into orig from public.chat_mensagens where id = p_resposta;
    if not found or orig.sala <> p_sala or orig.conversa is distinct from p_conversa then p_resposta := null;
    elsif orig.autor is not null then ments := ments || orig.autor;  -- quem foi respondido é avisado como se fosse citado
    end if;
  end if;
  insert into public.chat_mensagens (sala, conversa, autor, texto, imagem, mencoes, todos, resposta)
  values (p_sala, p_conversa, auth.uid(), left(t, 4000), p_imagem,
          array(select distinct x from unnest(ments) x where x <> auth.uid() limit 20),
          coalesce(p_todos, false) and public.eh_equipe() and p_sala <> 'privado', p_resposta)
  returning id into novo;
  return novo;
end $$;
revoke execute on function public.enviar_chat(text, text, text, bigint, uuid[], boolean, bigint) from public, anon;
grant execute on function public.enviar_chat(text, text, text, bigint, uuid[], boolean, bigint) to authenticated;

-- ---------- Editar a própria mensagem (com novas menções) ----------
drop function if exists public.editar_chat(bigint, text);
create or replace function public.editar_chat(p_id bigint, p_texto text, p_mencoes uuid[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare t text := btrim(coalesce(p_texto, ''));
begin
  if public.esta_silenciado(auth.uid()) then raise exception 'Você está silenciado e não pode editar mensagens agora.'; end if;
  update public.chat_mensagens set texto = left(t, 4000), editada_em = now(),
    mencoes = array(select distinct x from unnest(mencoes || coalesce(p_mencoes, '{}')) x where x <> auth.uid() limit 20)
  where id = p_id and autor = auth.uid() and not apagada and (t <> '' or imagem is not null);
  if not found then raise exception 'Só quem escreveu pode editar.'; end if;
end $$;
revoke execute on function public.editar_chat(bigint, text, uuid[]) from public, anon;
grant execute on function public.editar_chat(bigint, text, uuid[]) to authenticated;

-- ---------- Fixar mensagens ----------
create or replace function public.fixar_chat(p_id bigint, p_fixar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare m public.chat_mensagens;
begin
  select * into m from public.chat_mensagens where id = p_id;
  if not found or m.apagada then raise exception 'Mensagem não encontrada.'; end if;
  if m.sala = 'privado' then
    if not public.na_conversa(m.conversa) then raise exception 'Sem permissão.'; end if;
  elsif not public.eh_equipe() then raise exception 'Só a equipe fixa mensagens nas salas.'; end if;
  if p_fixar and (select count(*) from public.chat_mensagens where sala = m.sala and conversa is not distinct from m.conversa and fixada_em is not null) >= 50 then
    raise exception 'Já há 50 mensagens fixadas aqui. Desafixe alguma primeiro.';
  end if;
  update public.chat_mensagens set fixada_em = case when p_fixar then now() end, fixada_por = case when p_fixar then auth.uid() end where id = p_id;
end $$;
revoke execute on function public.fixar_chat(bigint, boolean) from public, anon;
grant execute on function public.fixar_chat(bigint, boolean) to authenticated;

-- apagar tira a mensagem dos fixados
create or replace function public.apagar_chat(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare m public.chat_mensagens;
begin
  select * into m from public.chat_mensagens where id = p_id;
  if not found then return null; end if;
  if m.autor is distinct from auth.uid() and not public.eh_equipe() then raise exception 'Sem permissão.'; end if;
  update public.chat_mensagens set apagada = true, texto = '', imagem = null, fixada_em = null, fixada_por = null where id = p_id;
  delete from public.chat_reacoes where mensagem = p_id;
  return m.imagem;
end $$;

-- ---------- Reações com emoji ----------
create table if not exists public.chat_reacoes (
  mensagem  bigint not null references public.chat_mensagens (id) on delete cascade,
  perfil    uuid not null references public.perfis (id) on delete cascade,
  emoji     text not null check (char_length(emoji) between 1 and 16),
  criada_em timestamptz not null default now(),
  primary key (mensagem, perfil, emoji)
);
create index if not exists chat_reacoes_msg on public.chat_reacoes (mensagem);
alter table public.chat_reacoes enable row level security;
drop policy if exists "reações: quem vê a mensagem" on public.chat_reacoes;
create policy "reações: quem vê a mensagem" on public.chat_reacoes for select using (public.pode_ver_chat(mensagem));
grant select on public.chat_reacoes to authenticated;
grant all on public.chat_reacoes to service_role;
do $$ begin alter publication supabase_realtime add table public.chat_reacoes; exception when duplicate_object then null; when undefined_object then null; end $$;

create or replace function public.reagir_chat(p_mensagem bigint, p_emoji text) returns boolean
language plpgsql security definer set search_path = public as $$
declare e text := btrim(coalesce(p_emoji, ''));
begin
  if e = '' or char_length(e) > 16 then raise exception 'Emoji inválido.'; end if;
  if not public.pode_ver_chat(p_mensagem) or exists (select 1 from public.chat_mensagens where id = p_mensagem and apagada) then raise exception 'Mensagem não encontrada.'; end if;
  if public.esta_silenciado(auth.uid()) then raise exception 'Você está silenciado.'; end if;
  delete from public.chat_reacoes where mensagem = p_mensagem and perfil = auth.uid() and emoji = e;
  if found then return false; end if;
  if (select count(distinct emoji) from public.chat_reacoes where mensagem = p_mensagem) >= 20 then raise exception 'Esta mensagem já tem reações demais.'; end if;
  insert into public.chat_reacoes (mensagem, perfil, emoji) values (p_mensagem, auth.uid(), e);
  return true;
end $$;
revoke execute on function public.reagir_chat(bigint, text) from public, anon;
grant execute on function public.reagir_chat(bigint, text) to authenticated;
