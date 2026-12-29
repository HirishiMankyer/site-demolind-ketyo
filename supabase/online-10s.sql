-- =====================================================================
-- On-line: a pessoa sai da lista 10 segundos depois de sair do site.
-- (rodar depois do espectadores.sql)
-- =====================================================================
create or replace function public.membros_online()
returns table (id uuid, nome text, cargo public.cargo, foto_url text, protagonistas text[],
               no_rpg_desde date, local text, invisivel boolean, local_oculto boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.cargo, p.foto_url, p.protagonistas, p.no_rpg_desde,
         case when s.ocultar_local and not public.eh_equipe() and p.id is distinct from auth.uid()
                   and not (s.local like 'na sessão · %' and (p.cargo = 'narrador' or exists (
                     select 1 from public.capitulos c where c.estado <> 'encerrado' and p.id = any(public.jogadores_do_capitulo(c)))))
              then null else s.local end,
         s.invisivel, s.ocultar_local
  from public.perfis p join public.presenca s on s.id = p.id
  where s.visto_em > now() - interval '10 seconds'
    and (not s.invisivel or public.eh_equipe() or p.id = auth.uid())
  order by array_position(array['narrador','editor','jogador','leitor']::public.cargo[], p.cargo), p.nome
$$;
revoke execute on function public.membros_online() from public, anon;
grant execute on function public.membros_online() to authenticated;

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
  where not coalesce(s.visto_em > now() - interval '10 seconds' and (not s.invisivel or public.eh_equipe() or p.id is not distinct from auth.uid()), false)
  order by s.visto_em desc nulls last, p.nome
$$;
revoke execute on function public.membros_offline() from public, anon;
grant execute on function public.membros_offline() to authenticated;
notify pgrst, 'reload schema';
