-- =====================================================================
-- Site Demolind Ketyo — Revisão das preferências de notificação
-- 1. Reações no Fórum: aviso quando reagem aos seus tópicos e comentários
--    (desligado até a pessoa ligar; um aviso por tópico ou comentário até ver).
-- 2. O Narrador também recebe tópicos novos, citações e tópicos que segue.
-- 3. Biblioteca: avisar só dos capítulos dos RPGs escolhidos.
-- (rodar depois do forum.sql)
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

-- ---------- 1. Reações no Fórum ----------
create or replace function public.reagir_forum(p_tipo text, p_alvo bigint, p_emoji text) returns boolean
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); dono uuid; topico bigint; titulo text; v_link text; nome text; ja bigint;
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

  -- aviso para o autor (só quem ligou "Reações" nas preferências)
  if p_tipo = 'topico' then
    select t.autor, t.id, t.titulo into dono, topico, titulo from public.forum_topicos t where t.id = p_alvo;
    v_link := '/forum/' || topico || '#topico';
  else
    select c.autor, t.id, t.titulo into dono, topico, titulo from public.forum_comentarios c join public.forum_topicos t on t.id = c.topico where c.id = p_alvo;
    v_link := '/forum/' || topico || '#fc-' || p_alvo;
  end if;
  if dono is not null and dono <> eu
     and coalesce((select (avisos ->> 'forum_reacao')::boolean from public.perfis where id = dono), false) then
    nome := coalesce(public.nome_de(eu), 'Alguém');
    -- já tem um aviso não lido deste mesmo tópico ou comentário: só atualiza (não manda outro)
    select id into ja from public.notificacoes where perfil = dono and tipo = 'forum_reacao' and link = v_link and not lida limit 1;
    if ja is not null then
      update public.notificacoes
         set titulo = p_emoji || ' ' || nome || ' e outras pessoas reagiram ' || case when p_tipo = 'topico' then 'ao seu tópico' else 'ao seu comentário' end
       where id = ja;
    else
      perform public.notificar(array[dono], 'forum_reacao',
        p_emoji || ' ' || nome || ' reagiu ' || case when p_tipo = 'topico' then 'ao seu tópico' else 'ao seu comentário' end,
        left(titulo, 100), v_link);
    end if;
  end if;
  return true;
end $$;
revoke execute on function public.reagir_forum(text, bigint, text) from public, anon;
grant execute on function public.reagir_forum(text, bigint, text) to authenticated;

-- Abrir o tópico marca como vistas também as reações dele
create or replace function public.ver_topico(p_topico bigint) returns void
language plpgsql security definer set search_path = public as $$
declare ult bigint;
begin
  if auth.uid() is null then return; end if;
  select coalesce(max(id), 0) into ult from public.forum_comentarios where topico = p_topico;
  insert into public.forum_vistos (topico, perfil, ultimo) values (p_topico, auth.uid(), ult)
  on conflict (topico, perfil) do update set ultimo = greatest(forum_vistos.ultimo, excluded.ultimo), em = now();
  update public.notificacoes set lida = true where perfil = auth.uid() and not lida
     and tipo in ('forum_resposta', 'forum_mencao', 'forum_seguido', 'forum_reacao') and link like '/forum/' || p_topico || '#%';
end $$;
grant execute on function public.ver_topico(bigint) to authenticated;

-- ---------- 2. Tópicos novos também para o Narrador (menos para quem aprovou) ----------
do $$
declare def text;
begin
  select pg_get_functiondef('public.moderar_topico(bigint, text, text)'::regprocedure) into def;
  if position('id is distinct from t.autor and cargo <> ''narrador''' in def) > 0 then
    def := replace(def, 'id is distinct from t.autor and cargo <> ''narrador''', 'id is distinct from t.autor and id is distinct from eu');
    execute def;
  end if;
end $$;

-- ---------- 3. Biblioteca só dos RPGs escolhidos ----------
-- avisos.biblioteca_modo: 'todas' (padrão) | 'rpgs' (os de avisos.biblioteca_rpgs).
-- Com 'rpgs', ainda avisa dos capítulos em que a pessoa jogou e dos Gaidens com
-- protagonistas dos RPGs escolhidos.
create or replace function public.filtrar_aviso_biblioteca() returns trigger
language plpgsql security definer set search_path = public as $$
declare a jsonb; esc jsonb; cid bigint; c public.capitulos;
begin
  if new.tipo <> 'capitulo_novo' then return new; end if;
  select avisos into a from public.perfis where id = new.perfil;
  if coalesce(a ->> 'biblioteca_modo', 'todas') <> 'rpgs' then return new; end if;
  esc := coalesce(a -> 'biblioteca_rpgs', '[]');
  cid := nullif(substring(coalesce(new.link, '') from '^/biblioteca/([0-9]+)'), '')::bigint;
  if cid is null then return new; end if;
  select * into c from public.capitulos where id = cid;
  if not found then return new; end if;
  if esc ? c.rpg then return new; end if;
  if new.perfil = any(public.jogadores_do_capitulo(c)) then return new; end if;
  if c.rpg = 'Gaiden' and exists (
       select 1 from jsonb_array_elements(coalesce(c.protagonistas, '[]')) p
       join public.protagonistas x on x.nome = p ->> 'nome' where esc ? x.rpg) then return new; end if;
  return null; -- não é dos RPGs escolhidos: o aviso não é criado
end $$;
drop trigger if exists antes_de_avisar_biblioteca on public.notificacoes;
create trigger antes_de_avisar_biblioteca before insert on public.notificacoes
  for each row execute function public.filtrar_aviso_biblioteca();

notify pgrst, 'reload schema';
