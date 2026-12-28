-- =====================================================================
-- Site Demolind Ketyo — Membros off-line na lista de On-line
-- Mostra quem está fora do site e quando saiu. Cada membro pode ocultar
-- esse horário; o Narrador e os editores continuam vendo.
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

alter table public.presenca add column if not exists ocultar_visto boolean not null default false;

create or replace function public.membros_offline()
returns table (id uuid, nome text, cargo public.cargo, foto_url text, protagonistas text[], no_rpg_desde date,
               visto_em timestamptz, visto_oculto boolean, invisivel boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.cargo, p.foto_url, p.protagonistas, p.no_rpg_desde,
         -- o horário aparece para a equipe, para o próprio membro e para todos quando ele não ocultou
         -- (quem está invisível nunca mostra o horário ao público, para não revelar que está no site)
         case when public.eh_equipe() or p.id is not distinct from auth.uid() or not (s.ocultar_visto or s.invisivel) then s.visto_em end,
         s.ocultar_visto or s.invisivel,
         case when public.eh_equipe() then s.invisivel else false end
  from public.perfis p join public.presenca s on s.id = p.id
  where not coalesce(s.visto_em > now() - interval '3 minutes' and (not s.invisivel or public.eh_equipe() or p.id is not distinct from auth.uid()), false)
  order by s.visto_em desc nulls last, p.nome
$$;

grant execute on function public.membros_offline() to anon, authenticated;
