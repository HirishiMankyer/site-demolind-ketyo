-- =====================================================================
-- Site Demolind Ketyo — Funções fechadas para quem não está logado
-- O site só funciona logado, então visitantes (papel "anon") não precisam
-- chamar nenhuma função do banco, menos as duas que o cadastro usa antes
-- do login. Quem está logado continua podendo exatamente o que já podia.
-- Também fixa o search_path das funções que ainda não tinham.
-- (já aplicado pelo Claude no Supabase em 31/12/2026; guardado aqui como registro)
-- =====================================================================
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura, p.oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')  -- não mexe em extensões
  loop
    -- mantém o que os logados e o servidor já podiam (antes vinha do PUBLIC)
    if has_function_privilege('authenticated', f.oid, 'EXECUTE') then
      execute format('grant execute on function %s to authenticated', f.assinatura);
    end if;
    if has_function_privilege('service_role', f.oid, 'EXECUTE') then
      execute format('grant execute on function %s to service_role', f.assinatura);
    end if;
    execute format('revoke execute on function %s from public, anon', f.assinatura);
  end loop;
end $$;

-- o cadastro (antes do login) ainda precisa destas duas
grant execute on function public.pode_cadastrar(text, text) to anon;
grant execute on function public.situacao_cadastro() to anon;

-- funções novas também nascem fechadas para visitantes
alter default privileges for role postgres in schema public revoke execute on functions from public, anon;

-- search_path fixo nas funções que não tinham
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = public', f.assinatura);
  end loop;
end $$;

notify pgrst, 'reload schema';
