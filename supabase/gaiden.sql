-- =====================================================================
-- Gaiden como subcategoria: não é um RPG à parte, mas histórias (eventos
-- anteriores etc.) que podem ter protagonistas de qualquer RPG.
-- Quem escolheu "só os RPGs que marquei" nos avisos passa a receber o
-- Gaiden quando algum protagonista dele é de um desses RPGs.
-- (rodar depois do sessoes-pausa-2.sql)
-- =====================================================================

-- Contextos dos avisos: + os RPGs dos protagonistas
create or replace function public.ctx_capitulo(p_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('rpg', c.rpg, 'gaiden', c.gaiden_de, 'capitulo', c.id,
    'prot', coalesce((select jsonb_agg(p ->> 'perfil') from jsonb_array_elements(c.protagonistas) p), '[]'),
    'rpgs_prot', coalesce((select jsonb_agg(distinct x.rpg) from jsonb_array_elements(c.protagonistas) p join public.protagonistas x on x.nome = p ->> 'nome'), '[]'))
  from public.capitulos c where c.id = p_id
$$;

create or replace function public.ctx_agenda(a public.agenda) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('rpg', a.rpg, 'gaiden', a.gaiden_de, 'agenda', a.id,
    'prot', coalesce((select jsonb_agg(p ->> 'perfil') from jsonb_array_elements(coalesce(a.protagonistas, '[]')) p), '[]'),
    'rpgs_prot', coalesce((select jsonb_agg(distinct x.rpg) from jsonb_array_elements(coalesce(a.protagonistas, '[]')) p join public.protagonistas x on x.nome = p ->> 'nome'), '[]'),
    'seguidores', coalesce((select jsonb_agg(s.perfil::text) from public.sessoes_seguidas s where s.agenda = a.id and s.ativo), '[]'))
$$;

create or replace function public.quer_aviso_sessao(p_perfil uuid, p_ctx jsonb)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  a jsonb := coalesce((select avisos from public.perfis where id = p_perfil), '{}');
  modo text := coalesce(a ->> 'sessoes_modo', 'todas');
  escolhidos jsonb := coalesce(a -> 'sessoes_rpgs', '[]');
  participa boolean;
begin
  if modo = 'todas' or p_ctx is null then return true; end if;
  participa := coalesce(p_ctx -> 'prot', '[]') ? p_perfil::text
            or coalesce(p_ctx -> 'seguidores', '[]') ? p_perfil::text
            or exists (select 1 from public.sessoes_seguidas s where s.perfil = p_perfil and s.ativo
                       and ((p_ctx ->> 'agenda') is not null and s.agenda = (p_ctx ->> 'agenda')::bigint
                         or (p_ctx ->> 'capitulo') is not null and s.capitulo = (p_ctx ->> 'capitulo')::bigint
                         or (p_ctx ->> 'capitulo') is not null and s.agenda in (select id from public.agenda where capitulo = (p_ctx ->> 'capitulo')::bigint)));
  if participa then return true; end if;
  if modo = 'rpgs' then
    if escolhidos ? (p_ctx ->> 'rpg') then return true; end if;
    -- Gaiden: vale se algum protagonista dele é de um RPG escolhido
    if p_ctx ->> 'rpg' = 'Gaiden' then
      return exists (select 1 from jsonb_array_elements_text(coalesce(p_ctx -> 'rpgs_prot', '[]')) r where escolhidos ? r);
    end if;
  end if;
  return false;
end $$;

notify pgrst, 'reload schema';
