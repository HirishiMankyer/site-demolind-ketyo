-- =====================================================================
-- Site Demolind Ketyo — Ajuste do progresso de leitura
-- A porcentagem passa a ser até onde a pessoa rolou a página (ou a página
-- do modo livro). Chegar ao fim = 100%. Versão nova da wiki = recomeça.
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

alter table public.leituras add column if not exists progresso int not null default 0;

-- leituras antigas: aproveita as seções já contadas
update public.leituras set progresso = case when inteira then 100 else least(99, round(100.0 * cardinality(secoes) / greatest(1, total_secoes))) end
where progresso = 0 and cardinality(secoes) > 0;

create or replace function public.registrar_progresso(p_slug text, p_versao int, p_progresso int, p_secoes text[], p_total int, p_ultima text, p_segundos int)
returns void language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  atual public.leituras;
  novas text[];
begin
  if eu is null then return; end if;
  p_progresso := greatest(0, least(100, coalesce(p_progresso, 0)));
  p_secoes := coalesce(p_secoes, '{}');
  p_total := greatest(1, least(coalesce(p_total, 1), 500));
  p_segundos := greatest(0, least(coalesce(p_segundos, 0), 600));
  select * into atual from public.leituras where perfil = eu and slug = p_slug;
  if not found then
    insert into public.leituras (perfil, slug, versao, secoes, total_secoes, ultima_secao, segundos, progresso, inteira)
    values (eu, p_slug, p_versao, p_secoes, p_total, p_ultima, p_segundos, p_progresso, p_progresso >= 100);
  elsif p_versao > atual.versao then
    -- a wiki foi atualizada: a leitura recomeça
    update public.leituras set versao = p_versao, secoes = p_secoes, total_secoes = p_total, ultima_secao = p_ultima,
      segundos = segundos + p_segundos, progresso = p_progresso, inteira = p_progresso >= 100, atualizado_em = now()
    where perfil = eu and slug = p_slug;
  elsif p_versao = atual.versao then
    select coalesce(array_agg(distinct s), '{}') into novas from unnest(atual.secoes || p_secoes) s;
    update public.leituras set secoes = novas, total_secoes = p_total, ultima_secao = coalesce(p_ultima, ultima_secao),
      segundos = segundos + p_segundos, progresso = greatest(progresso, p_progresso),
      inteira = greatest(progresso, p_progresso) >= 100, atualizado_em = now()
    where perfil = eu and slug = p_slug;
  end if;
end $$;

revoke execute on function public.registrar_progresso(text, int, int, text[], int, text, int) from public, anon;
grant execute on function public.registrar_progresso(text, int, int, text[], int, text, int) to authenticated;
