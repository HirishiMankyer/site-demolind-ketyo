-- Apagar uma wiki de vez (só o Narrador).
-- Some tudo o que era dela: versões e arquivos, notificações (lidas ou não), leituras, visitas,
-- comentários e denúncias desses comentários. As páginas que vinham do repositório ficam marcadas
-- em wiki_apagadas para não voltarem; enviar um .docx com o mesmo nome cria a página de novo.

create table if not exists public.wiki_apagadas (
  slug        text primary key,
  nome        text,
  apagada_em  timestamptz not null default now(),
  apagada_por uuid references public.perfis (id) on delete set null
);
alter table public.wiki_apagadas enable row level security;
-- sem políticas: só o servidor (chave secreta) e a função abaixo mexem nela
revoke all on public.wiki_apagadas from anon, authenticated;

create or replace function public.apagar_wiki(p_slug text, p_nome text default null) returns text[]
language plpgsql security definer set search_path = public as $$
declare
  arquivos text[];
  v_link text := '/wiki/' || p_slug;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador apaga wikis.'; end if;
  if coalesce(trim(p_slug), '') = '' or p_slug ~ '[/%_\\]' then raise exception 'Página inválida.'; end if;

  -- arquivos enviados pelo site (os do repositório não ficam no Storage)
  select coalesce(array_agg(arquivo) filter (where arquivo not like 'repo:%'), '{}')
    into arquivos from public.wiki_versoes where slug = p_slug;

  delete from public.denuncias
   where (tipo = 'comentario' and alvo in (select id::text from public.comentarios where alvo_tipo = 'wiki' and alvo = p_slug))
      or link = v_link or link like v_link || '#%' or link like v_link || '?%' or link like v_link || '/%';
  delete from public.comentarios where alvo_tipo = 'wiki' and alvo = p_slug;
  delete from public.notificacoes
   where link = v_link or link like v_link || '#%' or link like v_link || '?%' or link like v_link || '/%';
  delete from public.leituras where slug = p_slug;
  delete from public.visitas where slug = p_slug;
  delete from public.wiki_paginas where slug = p_slug;   -- as versões saem junto (on delete cascade)

  insert into public.wiki_apagadas (slug, nome, apagada_por) values (p_slug, p_nome, auth.uid())
  on conflict (slug) do update set nome = excluded.nome, apagada_em = now(), apagada_por = excluded.apagada_por;

  return coalesce(arquivos, '{}');
end $$;
revoke execute on function public.apagar_wiki(text, text) from public, anon;
grant execute on function public.apagar_wiki(text, text) to authenticated;
notify pgrst, 'reload schema';
