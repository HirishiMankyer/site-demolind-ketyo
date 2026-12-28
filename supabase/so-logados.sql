-- =====================================================================
-- Só quem tem conta vê o conteúdo: tira o acesso de leitura dos visitantes
-- (sem login) direto no banco, além do bloqueio que o site já faz.
-- Para desfazer: rode de novo os "grant ... to anon" dos arquivos das etapas.
-- =====================================================================
revoke select on all tables in schema public from anon;
revoke execute on function public.membros_online() from public, anon;
revoke execute on function public.registrar_visita(text, text) from public, anon;
grant execute on function public.membros_online() to authenticated;
grant execute on function public.registrar_visita(text, text) to authenticated;
do $$ begin
  revoke execute on function public.membros_offline() from public, anon;
  grant execute on function public.membros_offline() to authenticated;
exception when undefined_function then null; end $$;
-- tabelas criadas no futuro também não ficam abertas para visitantes
alter default privileges in schema public revoke select on tables from anon;
notify pgrst, 'reload schema';
