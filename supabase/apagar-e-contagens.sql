-- =====================================================================
-- Apagar mensagens sem deixar rastro (só a equipe vê o aviso),
-- dono atual do protagonista nas sessões e contagem de não lidas das sessões.
-- (rodar depois do chat-4.sql)
-- =====================================================================

-- ---------- Colunas de "apagada" ----------
alter table public.mensagens add column if not exists apagada boolean not null default false;
alter table public.mensagens add column if not exists apagada_por uuid references public.perfis (id) on delete set null;
alter table public.mensagens add column if not exists apagada_em timestamptz;
alter table public.chat_mensagens add column if not exists apagada_por uuid references public.perfis (id) on delete set null;
alter table public.chat_mensagens add column if not exists apagada_em timestamptz;
alter table public.comentarios add column if not exists apagado_por uuid references public.perfis (id) on delete set null;
alter table public.comentarios add column if not exists apagado_em timestamptz;

-- ---------- Sessões: apagar mensagem ----------
-- Quem escreveu apaga as próprias mensagens dos chats (SC, SP, privadas, Objeção).
-- Editores e o Narrador apagam qualquer mensagem, inclusive A.N. e A.P. da cena.
create or replace function public.apagar_mensagem(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare m public.mensagens; img text;
begin
  select * into m from public.mensagens where id = p_id;
  if not found or m.apagada then return null; end if;
  if m.tipo in ('marca', 'sistema') then raise exception 'Esse aviso não pode ser apagado (use o Desfazer).'; end if;
  if not public.eh_equipe() and not (m.autor = auth.uid() and m.canal <> 'cena') then
    raise exception 'Você só pode apagar as suas mensagens dos chats.';
  end if;
  img := m.imagem;
  update public.mensagens set apagada = true, apagada_por = auth.uid(), apagada_em = now(), texto = '', imagem = null, edicao_pendente = false, alterada_em = now()
  where id = p_id;
  return img;
end $$;
revoke execute on function public.apagar_mensagem(bigint) from public, anon;
grant execute on function public.apagar_mensagem(bigint) to authenticated;

-- Mensagem apagada não pode ser editada nem receber imagem
create or replace function public.barrar_apagada() returns trigger
language plpgsql as $$
begin
  if old.apagada and (new.texto is distinct from old.texto or new.imagem is distinct from old.imagem) and new.apagada then
    new.texto := old.texto; new.imagem := old.imagem;
  end if;
  return new;
end $$;
drop trigger if exists antes_apagada on public.mensagens;
create trigger antes_apagada before update on public.mensagens for each row execute function public.barrar_apagada();

-- ---------- Aba Chat: registrar quem apagou ----------
create or replace function public.apagar_chat(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare m public.chat_mensagens;
begin
  select * into m from public.chat_mensagens where id = p_id;
  if not found or m.apagada then return null; end if;
  if m.autor is distinct from auth.uid() and not public.eh_equipe() then raise exception 'Sem permissão.'; end if;
  update public.chat_mensagens set apagada = true, apagada_por = auth.uid(), apagada_em = now(), texto = '', imagem = null, fixada_em = null, fixada_por = null where id = p_id;
  delete from public.chat_reacoes where mensagem = p_id;
  return m.imagem;
end $$;

-- ---------- Comentários: sempre "apagado" (a equipe vê o aviso) ----------
create or replace function public.apagar_comentario(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c public.comentarios;
begin
  select * into c from public.comentarios where id = p_id;
  if not found or c.apagado then return; end if;
  if c.autor is distinct from auth.uid() and not public.eh_equipe() then raise exception 'Sem permissão.'; end if;
  update public.comentarios set apagado = true, apagado_por = auth.uid(), apagado_em = now(), texto = '·' where id = p_id;
end $$;

-- ---------- Avisos de "mensagem apagada" que a equipe dispensou ----------
create table if not exists public.apagadas_dispensadas (
  perfil uuid not null references public.perfis (id) on delete cascade,
  origem text not null check (origem in ('sessao', 'chat', 'comentario')),
  alvo   bigint not null,
  primary key (perfil, origem, alvo)
);
alter table public.apagadas_dispensadas enable row level security;
drop policy if exists "dispensadas: as minhas" on public.apagadas_dispensadas;
create policy "dispensadas: as minhas" on public.apagadas_dispensadas for select using (perfil = auth.uid());
grant select on public.apagadas_dispensadas to authenticated;
grant all on public.apagadas_dispensadas to service_role;

create or replace function public.dispensar_apagadas(p_origem text, p_ids bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_origem not in ('sessao', 'chat', 'comentario') then return; end if;
  insert into public.apagadas_dispensadas (perfil, origem, alvo)
  select auth.uid(), p_origem, x from unnest(coalesce(p_ids, '{}')) x limit 2000
  on conflict do nothing;
end $$;
revoke execute on function public.dispensar_apagadas(text, bigint[]) from public, anon;
grant execute on function public.dispensar_apagadas(text, bigint[]) to authenticated;

-- ---------- Protagonista trocou de dono: as sessões abertas passam para o novo dono ----------
create or replace function public.passar_protagonista_nas_sessoes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.jogador is not distinct from old.jogador and new.nome = old.nome then return null; end if;
  update public.capitulos c set protagonistas = (
    select coalesce(jsonb_agg(case when p ->> 'nome' = old.nome
      then jsonb_set(jsonb_set(p, '{nome}', to_jsonb(new.nome)), '{perfil}', coalesce(to_jsonb(new.jogador::text), 'null'::jsonb))
      else p end), '[]'::jsonb)
    from jsonb_array_elements(c.protagonistas) p)
  where c.estado <> 'encerrado' and exists (select 1 from jsonb_array_elements(c.protagonistas) p where p ->> 'nome' = old.nome);
  update public.agenda a set protagonistas = (
    select coalesce(jsonb_agg(case when p ->> 'nome' = old.nome
      then jsonb_set(jsonb_set(p, '{nome}', to_jsonb(new.nome)), '{perfil}', coalesce(to_jsonb(new.jogador::text), 'null'::jsonb))
      else p end), '[]'::jsonb)
    from jsonb_array_elements(a.protagonistas) p)
  where jsonb_typeof(a.protagonistas) = 'array' and exists (select 1 from jsonb_array_elements(a.protagonistas) p where p ->> 'nome' = old.nome);
  return null;
end $$;
drop trigger if exists depois_dono_protagonista on public.protagonistas;
create trigger depois_dono_protagonista after update of jogador, nome on public.protagonistas
  for each row execute function public.passar_protagonista_nas_sessoes();

-- Arruma as sessões abertas que já estavam com o dono antigo
update public.capitulos c set protagonistas = (
  select coalesce(jsonb_agg(case when pr.id is not null
    then jsonb_set(p, '{perfil}', coalesce(to_jsonb(pr.jogador::text), 'null'::jsonb)) else p end), '[]'::jsonb)
  from jsonb_array_elements(c.protagonistas) p left join public.protagonistas pr on pr.nome = p ->> 'nome')
where c.estado <> 'encerrado';

-- ---------- Não lidas das sessões abertas ----------
-- Roda com as permissões de quem pergunta: só conta o que a pessoa pode ver.
drop function if exists public.sessoes_nao_lidas();
create or replace function public.sessoes_nao_lidas() returns table (capitulo bigint, rotulo text, chave text, n int)
language sql stable security invoker set search_path = public as $$
  with abertos as (select id, (case when rpg = 'Gaiden' and gaiden_de is not null then 'Gaiden de ' || gaiden_de else rpg end) || ' · Cap. ' || numero rotulo
    from public.capitulos where estado <> 'encerrado' and coalesce(tipo, 'sessao') <> 'narracao'),
  meus as (
    select v.capitulo, coalesce(v.canal, '*') canal, max(v.ate) ate from public.vistos v
    where v.perfil = auth.uid() and v.capitulo in (select id from abertos) group by 1, 2
  ),
  msgs as (
    select m.capitulo, m.id, m.tipo,
      case when m.canal = 'privada' then 'privada:' || m.conversa_com else m.canal end chave_vista,
      case when m.canal = 'cena' then 'cena_' || m.tipo when m.canal = 'privada' then 'privada:' || m.conversa_com else m.canal end chave
    from public.mensagens m
    where m.capitulo in (select id from abertos) and m.autor is distinct from auth.uid() and not m.desfeita and not m.apagada
      and (m.canal <> 'cena' or m.tipo in ('an', 'ap'))
      and (m.canal <> 'objecao' or m.objecao = (select c.objecao_ativa from public.capitulos c where c.id = m.capitulo))
  )
  select x.capitulo, (select a.rotulo from abertos a where a.id = x.capitulo), x.chave, least(count(*), 1000)::int from msgs x
  where x.id > greatest(
    coalesce((select ate from meus where meus.capitulo = x.capitulo and meus.canal = x.chave_vista), 0),
    coalesce((select ate from meus where meus.capitulo = x.capitulo and meus.canal = '*'), 0))
  group by x.capitulo, x.chave
$$;
grant execute on function public.sessoes_nao_lidas() to authenticated;
revoke execute on function public.sessoes_nao_lidas() from anon;
notify pgrst, 'reload schema';
