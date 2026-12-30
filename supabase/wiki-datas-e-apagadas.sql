-- =====================================================================
-- 1) Wiki: data de postagem e de atualização contadas pelo site
--    (quando ficou pública / quando a versão pública mudou) e notas
--    "o que mudou" de cada versão.
-- 2) Histórico das mensagens apagadas (só a equipe vê), com o texto original.
-- (rodar depois do online-10s.sql)
-- =====================================================================

-- ---------- 1) Wiki ----------
alter table public.wiki_paginas add column if not exists publicada_em timestamptz;
alter table public.wiki_paginas add column if not exists atualizada_pub_em timestamptz;
alter table public.wiki_versoes add column if not exists notas text check (char_length(notas) <= 6000);
alter table public.wiki_versoes add column if not exists publicada_em timestamptz;

create or replace function public.datas_wiki() returns trigger
language plpgsql as $$
begin
  if new.estado = 'publicada' then
    if tg_op = 'INSERT' or old.estado is distinct from 'publicada' then
      -- ficou pública agora (a primeira vez conta como postagem; voltar de oculta/rascunho com outra versão conta como atualização)
      if new.publicada_em is null then new.publicada_em := now();
      elsif tg_op = 'UPDATE' and new.versao_atual is distinct from old.versao_atual then new.atualizada_pub_em := now();
      end if;
    elsif new.versao_atual is distinct from old.versao_atual then
      new.atualizada_pub_em := now();   -- a versão pública mudou: é uma atualização
    end if;
  end if;
  return new;
end $$;
drop trigger if exists antes_datas_wiki on public.wiki_paginas;
create trigger antes_datas_wiki before insert or update of estado, versao_atual on public.wiki_paginas
  for each row execute function public.datas_wiki();

-- marca quando cada versão foi para o público
create or replace function public.versao_publica_wiki() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'publicada' and new.versao_atual is not null
     and (tg_op = 'INSERT' or old.estado is distinct from 'publicada' or new.versao_atual is distinct from old.versao_atual) then
    update public.wiki_versoes set publicada_em = coalesce(publicada_em, now()) where slug = new.slug and numero = new.versao_atual;
  end if;
  return null;
end $$;
drop trigger if exists depois_versao_publica_wiki on public.wiki_paginas;
create trigger depois_versao_publica_wiki after insert or update of estado, versao_atual on public.wiki_paginas
  for each row execute function public.versao_publica_wiki();

-- datas das páginas que já existiam (a melhor aproximação possível)
update public.wiki_paginas p set publicada_em = coalesce(
  (select min(v.enviado_em) from public.wiki_versoes v where v.slug = p.slug and not v.rascunho), p.criado_em)
where p.estado = 'publicada' and p.publicada_em is null;
update public.wiki_paginas p set atualizada_pub_em = v.enviado_em
from public.wiki_versoes v
where v.slug = p.slug and v.numero = p.versao_atual and v.numero > 1 and p.estado = 'publicada' and p.atualizada_pub_em is null;
update public.wiki_versoes v set publicada_em = v.enviado_em
from public.wiki_paginas p where p.slug = v.slug and p.versao_atual = v.numero and p.estado = 'publicada' and v.publicada_em is null;

-- notas da versão: o Narrador e os editores escrevem/corrigem depois também
create or replace function public.salvar_notas_wiki(p_slug text, p_numero int, p_notas text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then raise exception 'Só a equipe escreve as notas de atualização.'; end if;
  update public.wiki_versoes set notas = nullif(left(btrim(coalesce(p_notas, '')), 6000), '') where slug = p_slug and numero = p_numero;
  if not found then raise exception 'Versão não encontrada.'; end if;
end $$;
revoke execute on function public.salvar_notas_wiki(text, int, text) from public, anon;
grant execute on function public.salvar_notas_wiki(text, int, text) to authenticated;

-- ---------- 2) Histórico das apagadas ----------
create table if not exists public.apagadas_historico (
  id          bigint generated always as identity primary key,
  origem      text not null check (origem in ('sessao', 'chat', 'comentario')),
  alvo        bigint not null,
  autor       uuid references public.perfis (id) on delete set null,
  texto       text,
  imagem      text,
  onde        text,          -- "RPG P.S. · Cap. 12 · Chat S.C.", "Chat · Público", "Comentário na Wiki Rankagi"…
  link        text,
  escrita_em  timestamptz,
  apagada_por uuid references public.perfis (id) on delete set null,
  apagada_em  timestamptz not null default now()
);
create index if not exists apagadas_historico_em on public.apagadas_historico (apagada_em desc);
alter table public.apagadas_historico enable row level security;
drop policy if exists "apagadas: só a equipe" on public.apagadas_historico;
create policy "apagadas: só a equipe" on public.apagadas_historico for select using (public.eh_equipe());
grant select on public.apagadas_historico to authenticated;
grant all on public.apagadas_historico to service_role;

-- sessões
create or replace function public.apagar_mensagem(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare m public.mensagens; c public.capitulos; img text;
begin
  select * into m from public.mensagens where id = p_id;
  if not found or m.apagada then return null; end if;
  if m.tipo in ('marca', 'sistema') then raise exception 'Esse aviso não pode ser apagado (use o Desfazer).'; end if;
  if not public.eh_equipe() and not (m.autor = auth.uid() and m.canal <> 'cena') then
    raise exception 'Você só pode apagar as suas mensagens dos chats.';
  end if;
  select * into c from public.capitulos where id = m.capitulo;
  insert into public.apagadas_historico (origem, alvo, autor, texto, imagem, onde, link, escrita_em, apagada_por)
  values ('sessao', m.id, m.autor, m.texto, m.imagem,
    c.rpg || ' · Cap. ' || c.numero || ' · ' || case m.canal when 'cena' then case when m.tipo = 'an' then 'A.N.' when m.tipo = 'ap' then 'A.P. de ' || coalesce(m.personagem, '?') else 'Cena' end
      when 'sc' then 'Chat S.C.' when 'sp' then 'Chat S.P.' when 'objecao' then 'Chat da Objeção' else 'Privada' end,
    '/sessoes/' || c.id, m.criada_em, auth.uid());
  img := m.imagem;
  update public.mensagens set apagada = true, apagada_por = auth.uid(), apagada_em = now(), texto = '', imagem = null, edicao_pendente = false, alterada_em = now()
  where id = p_id;
  return img;
end $$;

-- aba Chat
create or replace function public.apagar_chat(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare m public.chat_mensagens;
begin
  select * into m from public.chat_mensagens where id = p_id;
  if not found or m.apagada then return null; end if;
  if m.autor is distinct from auth.uid() and not public.eh_equipe() then raise exception 'Sem permissão.'; end if;
  insert into public.apagadas_historico (origem, alvo, autor, texto, imagem, onde, link, escrita_em, apagada_por)
  values ('chat', m.id, m.autor, m.texto, m.imagem,
    'Chat · ' || case m.sala when 'publico' then 'Público' when 'protagonistas' then 'Protagonistas' when 'editores' then 'Editores' else 'Conversa privada' end,
    case when m.sala = 'privado' then '/chat?conversa=' || m.conversa else '/chat?sala=' || m.sala end, m.criada_em, auth.uid());
  update public.chat_mensagens set apagada = true, apagada_por = auth.uid(), apagada_em = now(), texto = '', imagem = null, fixada_em = null, fixada_por = null where id = p_id;
  delete from public.chat_reacoes where mensagem = p_id;
  return m.imagem;
end $$;

-- comentários
create or replace function public.apagar_comentario(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c public.comentarios;
begin
  select * into c from public.comentarios where id = p_id;
  if not found or c.apagado then return; end if;
  if c.autor is distinct from auth.uid() and not public.eh_equipe() then raise exception 'Sem permissão.'; end if;
  insert into public.apagadas_historico (origem, alvo, autor, texto, onde, link, escrita_em, apagada_por)
  values ('comentario', c.id, c.autor, c.texto,
    'Comentário · ' || case when c.alvo_tipo = 'wiki' then 'Wiki ' || c.alvo else 'Capítulo ' || c.alvo end,
    case when c.alvo_tipo = 'wiki' then '/wiki/' || c.alvo else '/biblioteca/' || c.alvo end, c.criado_em, auth.uid());
  update public.comentarios set apagado = true, apagado_por = auth.uid(), apagado_em = now(), texto = '·' where id = p_id;
end $$;
notify pgrst, 'reload schema';
