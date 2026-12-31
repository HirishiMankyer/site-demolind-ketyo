-- =====================================================================
-- Site Demolind Ketyo — Extras › Especiais
-- Canal novo (antes do SBS) para trailers, teasers e outros conteúdos extras
-- da narrativa: cada publicação é um .docx com só o título. Só o Narrador publica.
-- (rodar depois do noticias-extras.sql)
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

-- 1. o canal "especiais" passa a valer na tabela
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.publicacoes'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%canal%'
  loop
    execute format('alter table public.publicacoes drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.publicacoes add constraint publicacoes_canal_check
  check (canal in ('novidades', 'mudancas', 'enquetes', 'regulamentos', 'curiosidades', 'comentarios', 'especiais', 'sbs'));

-- 2. publicar: só o Narrador publica Especiais (e precisa do .docx)
do $$
declare def text;
begin
  select pg_get_functiondef('public.publicar(text, jsonb, text[])'::regprocedure) into def;
  if position('especiais' in def) = 0 then
    def := replace(def,
      'if p_canal = ''sbs'' and not public.eh_narrador() then raise exception ''Só o Narrador publica SBS.''; end if;',
      'if p_canal = ''sbs'' and not public.eh_narrador() then raise exception ''Só o Narrador publica SBS.''; end if;
  if p_canal = ''especiais'' and not public.eh_narrador() then raise exception ''Só o Narrador publica Especiais.''; end if;
  if p_canal = ''especiais'' and coalesce(p_dados ->> ''arquivo'', '''') = '''' then raise exception ''Escolha o arquivo .docx.''; end if;');
    execute def;
  end if;
end $$;

-- 3. editar: Especiais também só o Narrador
do $$
declare def text;
begin
  select pg_get_functiondef('public.editar_publicacao(bigint, jsonb, text)'::regprocedure) into def;
  if position('especiais' in def) = 0 then
    def := replace(def,
      'if not public.eh_equipe() then raise exception ''Só a equipe edita.''; end if;',
      'if not public.eh_equipe() then raise exception ''Só a equipe edita.''; end if;
  if not public.eh_narrador() and exists (select 1 from public.publicacoes where id = p_id and canal in (''sbs'', ''especiais'')) then
    raise exception ''Só o Narrador edita esta publicação.''; end if;');
    execute def;
  end if;
end $$;

-- 4. contagem de não lidas
do $$
declare def text;
begin
  select pg_get_functiondef('public.publicacoes_nao_lidas()'::regprocedure) into def;
  if position('especiais' in def) = 0 then
    def := replace(def, '''comentarios'', ''sbs'']', '''comentarios'', ''especiais'', ''sbs'']');
    execute def;
  end if;
end $$;

-- 5. aviso para todos: "Especial: título"
do $$
declare def text;
begin
  select pg_get_functiondef('public.avisar_publicacao()'::regprocedure) into def;
  if position('especiais' in def) = 0 then
    def := replace(def, '(''curiosidades'', ''comentarios'', ''sbs'')', '(''curiosidades'', ''comentarios'', ''especiais'', ''sbs'')');
    def := replace(def, '"sbs":"SBS"}', '"sbs":"SBS","especiais":"Especial"}');
    execute def;
  end if;
end $$;

notify pgrst, 'reload schema';
