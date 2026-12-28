-- =====================================================================
-- Site Demolind Ketyo — Cor padrão dos protagonistas
-- O Narrador escolhe a cor de cada protagonista nas sessões (todos veem;
-- quem tiver escolhido uma cor pessoal continua vendo a sua).
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================
alter table public.protagonistas add column if not exists cor text check (cor is null or cor ~* '^#[0-9a-f]{6}$');
