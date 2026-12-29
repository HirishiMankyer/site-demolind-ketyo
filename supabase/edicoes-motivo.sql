-- =====================================================================
-- Edições com dia, horário e motivo (sessões, Chat e comentários)
-- (rodar depois do apagar-e-contagens.sql)
-- =====================================================================

alter table public.mensagens add column if not exists editada_em timestamptz;
alter table public.mensagens add column if not exists edit_motivo text check (char_length(edit_motivo) <= 200);
alter table public.edicoes add column if not exists motivo text check (char_length(motivo) <= 200);
alter table public.chat_mensagens add column if not exists edit_motivo text check (char_length(edit_motivo) <= 200);
alter table public.comentarios add column if not exists edit_motivo text check (char_length(edit_motivo) <= 200);

-- data das edições antigas já aprovadas (a melhor aproximação que existe)
update public.mensagens m set editada_em = (select max(coalesce(e.decidida_em, e.criada_em)) from public.edicoes e where e.mensagem = m.id and e.estado = 'aprovada')
where m.editada and m.editada_em is null;

-- ---------- Sessões ----------
drop function if exists public.editar_mensagem(bigint, text);
create or replace function public.editar_mensagem(p_mensagem bigint, p_texto text, p_motivo text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  m public.mensagens;
  c public.capitulos;
  t text := btrim(coalesce(p_texto, ''));
  mot text := nullif(left(btrim(coalesce(p_motivo, '')), 200), '');
begin
  select * into m from public.mensagens where id = p_mensagem for update;
  if not found or m.apagada or m.tipo not in ('an', 'ap', 'texto') or m.canal = 'objecao' then raise exception 'Esta mensagem não pode ser editada.'; end if;
  if m.autor is distinct from eu then raise exception 'Só quem escreveu edita a própria mensagem.'; end if;
  if public.esta_silenciado(eu) then raise exception 'Você está silenciado e não pode editar mensagens agora.'; end if;
  select * into c from public.capitulos where id = m.capitulo;
  if c.revisado then raise exception 'O capítulo já tem a versão revisada em .docx; as mensagens não podem mais ser editadas.'; end if;
  if t = '' then raise exception 'A mensagem não pode ficar vazia.'; end if;
  if t = m.texto then return 'igual'; end if;
  if public.eh_narrador() then
    insert into public.edicoes (mensagem, autor, texto_anterior, texto_novo, estado, decidida_em, motivo) values (m.id, eu, m.texto, t, 'aprovada', now(), mot);
    update public.mensagens set texto = t, editada = true, editada_em = now(), edit_motivo = mot, alterada_em = now() where id = m.id;
    return 'aplicada';
  end if;
  delete from public.edicoes where mensagem = m.id and estado = 'pendente';   -- a mais recente substitui
  insert into public.edicoes (mensagem, autor, texto_anterior, texto_novo, motivo) values (m.id, eu, m.texto, t, mot);
  update public.mensagens set edicao_pendente = true, alterada_em = now() where id = m.id;
  perform public.notificar(array(select id from public.perfis where cargo = 'narrador'), 'edicao',
    'Edição para aprovar: ' || c.rpg || ' · Capítulo ' || c.numero,
    public.nome_de(eu) || ' editou uma mensagem.' || coalesce(' Motivo: ' || mot, ''), '/sessoes/' || c.id || '?edicoes=1');
  return 'pendente';
end $$;
revoke execute on function public.editar_mensagem(bigint, text, text) from public, anon;
grant execute on function public.editar_mensagem(bigint, text, text) to authenticated;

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
  if m.apagada then p_aprovar := false; end if;
  update public.edicoes set estado = case when p_aprovar then 'aprovada' else 'recusada' end, decidida_em = now(),
    texto_anterior = m.texto where id = e.id;
  update public.mensagens set
    texto = case when p_aprovar then e.texto_novo else texto end,
    editada = editada or p_aprovar,
    editada_em = case when p_aprovar then now() else editada_em end,
    edit_motivo = case when p_aprovar then e.motivo else edit_motivo end,
    edicao_pendente = false, alterada_em = now()
  where id = m.id;
  perform public.notificar(array[e.autor], 'edicao', case when p_aprovar then 'Sua edição foi aprovada' else 'Sua edição foi recusada' end,
    c.rpg || ' · Capítulo ' || c.numero, '/sessoes/' || c.id);
end $$;

-- ---------- Aba Chat ----------
drop function if exists public.editar_chat(bigint, text, uuid[]);
create or replace function public.editar_chat(p_id bigint, p_texto text, p_mencoes uuid[] default '{}', p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare t text := btrim(coalesce(p_texto, '')); mot text := nullif(left(btrim(coalesce(p_motivo, '')), 200), '');
begin
  if public.esta_silenciado(auth.uid()) then raise exception 'Você está silenciado e não pode editar mensagens agora.'; end if;
  update public.chat_mensagens set texto = left(t, 4000), editada_em = now(), edit_motivo = mot,
    mencoes = array(select distinct x from unnest(mencoes || coalesce(p_mencoes, '{}')) x where x <> auth.uid() limit 20)
  where id = p_id and autor = auth.uid() and not apagada and (t <> '' or imagem is not null) and texto is distinct from left(t, 4000);
  if not found and not exists (select 1 from public.chat_mensagens where id = p_id and autor = auth.uid() and texto = left(t, 4000)) then
    raise exception 'Só quem escreveu pode editar.';
  end if;
end $$;
revoke execute on function public.editar_chat(bigint, text, uuid[], text) from public, anon;
grant execute on function public.editar_chat(bigint, text, uuid[], text) to authenticated;

-- ---------- Comentários ----------
drop function if exists public.editar_comentario(bigint, text);
create or replace function public.editar_comentario(p_id bigint, p_texto text, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare t text := btrim(coalesce(p_texto, '')); mot text := nullif(left(btrim(coalesce(p_motivo, '')), 200), '');
begin
  if t = '' then raise exception 'O comentário não pode ficar vazio.'; end if;
  if public.esta_silenciado(auth.uid()) then raise exception 'Você está silenciado e não pode editar agora.'; end if;
  update public.comentarios set texto = left(t, 4000), editado_em = now(), edit_motivo = mot
  where id = p_id and autor = auth.uid() and not apagado and texto is distinct from left(t, 4000);
  if not found and not exists (select 1 from public.comentarios where id = p_id and autor = auth.uid() and texto = left(t, 4000)) then
    raise exception 'Só quem escreveu pode editar.';
  end if;
end $$;
revoke execute on function public.editar_comentario(bigint, text, text) from public, anon;
grant execute on function public.editar_comentario(bigint, text, text) to authenticated;
notify pgrst, 'reload schema';
