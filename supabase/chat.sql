-- =====================================================================
-- Aba Chat (Público, Protagonistas, Editores) e imagens nos chats
-- =====================================================================

-- Quem entra em cada sala
create or replace function public.pode_sala(p_sala text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and case p_sala
    when 'publico' then true
    when 'protagonistas' then public.eh_equipe() or exists (select 1 from public.perfis where id = auth.uid() and cardinality(protagonistas) > 0)
    when 'editores' then public.eh_equipe()
    else false end
$$;

create table if not exists public.chat_mensagens (
  id         bigint generated always as identity primary key,
  sala       text not null check (sala in ('publico', 'protagonistas', 'editores')),
  autor      uuid references public.perfis (id) on delete set null,
  texto      text not null default '' check (char_length(texto) <= 4000),
  imagem     text,
  criada_em  timestamptz not null default now(),
  editada_em timestamptz,
  apagada    boolean not null default false
);
create index if not exists chat_sala on public.chat_mensagens (sala, id desc);
alter table public.chat_mensagens enable row level security;
drop policy if exists "chat: quem está na sala lê" on public.chat_mensagens;
create policy "chat: quem está na sala lê" on public.chat_mensagens for select using (public.pode_sala(sala));
grant select on public.chat_mensagens to authenticated;
grant all on public.chat_mensagens to service_role;
do $$ begin alter publication supabase_realtime add table public.chat_mensagens; exception when duplicate_object then null; when undefined_object then null; end $$;

create or replace function public.enviar_chat(p_sala text, p_texto text, p_imagem text) returns bigint
language plpgsql security definer set search_path = public as $$
declare novo bigint; t text := btrim(coalesce(p_texto, ''));
begin
  if not public.pode_sala(p_sala) then raise exception 'Você não tem acesso a esta sala.'; end if;
  if t = '' and p_imagem is null then raise exception 'A mensagem está vazia.'; end if;
  if p_imagem is not null and p_imagem not like p_sala || '/' || auth.uid() || '/%' then raise exception 'Imagem inválida.'; end if;
  if exists (select 1 from public.chat_mensagens where autor = auth.uid() and criada_em > now() - interval '1 second') then raise exception 'Calma, uma mensagem de cada vez.'; end if;
  insert into public.chat_mensagens (sala, autor, texto, imagem) values (p_sala, auth.uid(), left(t, 4000), p_imagem) returning id into novo;
  return novo;
end $$;

create or replace function public.editar_chat(p_id bigint, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.chat_mensagens set texto = left(btrim(coalesce(p_texto, '')), 4000), editada_em = now()
  where id = p_id and autor = auth.uid() and not apagada and (btrim(coalesce(p_texto, '')) <> '' or imagem is not null);
  if not found then raise exception 'Só quem escreveu pode editar.'; end if;
end $$;

drop function if exists public.apagar_chat(bigint);
create or replace function public.apagar_chat(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare m public.chat_mensagens;
begin
  select * into m from public.chat_mensagens where id = p_id;
  if not found then return null; end if;
  if m.autor is distinct from auth.uid() and not public.eh_equipe() then raise exception 'Sem permissão.'; end if;
  update public.chat_mensagens set apagada = true, texto = '', imagem = null where id = p_id;
  return m.imagem;  -- o site apaga o arquivo da imagem
end $$;

revoke execute on function public.enviar_chat(text, text, text) from public, anon;
revoke execute on function public.editar_chat(bigint, text) from public, anon;
revoke execute on function public.apagar_chat(bigint) from public, anon;
grant execute on function public.enviar_chat(text, text, text) to authenticated;
grant execute on function public.editar_chat(bigint, text) to authenticated;
grant execute on function public.apagar_chat(bigint) to authenticated;

-- ---------- Imagens nos chats das sessões (SC, SP, Privada, Objeção) ----------
alter table public.mensagens add column if not exists imagem text;
create or replace function public.anexar_imagem(p_mensagem bigint, p_imagem text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.mensagens;
begin
  select * into m from public.mensagens where id = p_mensagem;
  if not found or m.autor is distinct from auth.uid() or m.canal = 'cena' or m.criada_em < now() - interval '5 minutes' then raise exception 'Não foi possível anexar a imagem.'; end if;
  if p_imagem not like 'sessao/' || m.capitulo || '/%' then raise exception 'Imagem inválida.'; end if;
  update public.mensagens set imagem = p_imagem where id = p_mensagem;
end $$;
revoke execute on function public.anexar_imagem(bigint, text) from public, anon;
grant execute on function public.anexar_imagem(bigint, text) to authenticated;

-- ---------- Pasta das imagens ----------
-- Caminhos: <sala>/<autor>/<arquivo>  ou  sessao/<capítulo>/<canal>[/<membro da privada>]/<autor>/<arquivo>
insert into storage.buckets (id, name, public) values ('chat', 'chat', false) on conflict (id) do nothing;
create or replace function public.pode_arquivo_chat(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare p text[] := storage.foldername(p_nome);
begin
  if auth.uid() is null or p is null then return false; end if;
  if p[1] in ('publico', 'protagonistas', 'editores') then return public.pode_sala(p[1]); end if;
  if p[1] = 'sessao' and p[2] ~ '^\d+$' then
    if p[3] in ('sc', 'objecao') then return true; end if;
    if p[3] = 'sp' then return public.pode_ver_sp(p[2]::bigint); end if;
    if p[3] = 'privada' then return p[4] = auth.uid()::text or public.eh_narrador(); end if;
  end if;
  return false;
end $$;
drop policy if exists "chat: ver imagens" on storage.objects;
create policy "chat: ver imagens" on storage.objects for select to authenticated using (bucket_id = 'chat' and public.pode_arquivo_chat(name));
drop policy if exists "chat: enviar imagens" on storage.objects;
create policy "chat: enviar imagens" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and public.pode_arquivo_chat(name) and name like '%/' || auth.uid() || '/%');
drop policy if exists "chat: apagar imagens" on storage.objects;
create policy "chat: apagar imagens" on storage.objects for delete to authenticated
  using (bucket_id = 'chat' and (owner = auth.uid() or public.eh_equipe()));
notify pgrst, 'reload schema';
