-- =====================================================================
-- Na sessão, o Narrador e os protagonistas das sessões abertas aparecem em
-- "Acompanhando agora" mesmo com "Ocultar onde estou no site" ligado.
-- Fora das sessões, o local deles continua oculto.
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
  where s.visto_em > now() - interval '3 minutes'
    and (not s.invisivel or public.eh_equipe() or p.id = auth.uid())
  order by array_position(array['narrador','editor','jogador','leitor']::public.cargo[], p.cargo), p.nome
$$;
revoke execute on function public.membros_online() from public, anon;
grant execute on function public.membros_online() to authenticated;
notify pgrst, 'reload schema';
