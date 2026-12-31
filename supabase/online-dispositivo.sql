-- =====================================================================
-- Site Demolind Ketyo — On-line no celular ou no computador
-- A lista de on-line mostra o desenho de um celular ou de um computador,
-- conforme o aparelho em que a pessoa está. Se estiver nos dois, aparece
-- o computador. (rodar depois do online-10s.sql)
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

alter table public.presenca add column if not exists visto_pc  timestamptz;
alter table public.presenca add column if not exists visto_cel timestamptz;

-- O site agora manda também o aparelho ('computador' ou 'celular').
drop function if exists public.marcar_presenca(text);
create or replace function public.marcar_presenca(p_local text, p_dispositivo text default null) returns void
language sql security definer set search_path = public as $$
  update public.presenca
     set visto_em  = now(),
         local     = left(p_local, 120),
         visto_pc  = case when p_dispositivo = 'computador' then now() else visto_pc end,
         visto_cel = case when p_dispositivo = 'celular' then now() else visto_cel end
   where id = auth.uid()
$$;
revoke execute on function public.marcar_presenca(text, text) from public, anon;
grant execute on function public.marcar_presenca(text, text) to authenticated;

-- A lista de on-line ganha a coluna "dispositivo".
drop function if exists public.membros_online();
create function public.membros_online()
returns table (id uuid, nome text, cargo public.cargo, foto_url text, protagonistas text[],
               no_rpg_desde date, local text, invisivel boolean, local_oculto boolean, dispositivo text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.cargo, p.foto_url, p.protagonistas, p.no_rpg_desde,
         case when s.ocultar_local and not public.eh_equipe() and p.id is distinct from auth.uid()
                   and not (s.local like 'na sessão · %' and (p.cargo = 'narrador' or exists (
                     select 1 from public.capitulos c where c.estado <> 'encerrado' and p.id = any(public.jogadores_do_capitulo(c)))))
              then null else s.local end,
         s.invisivel, s.ocultar_local,
         case when s.visto_pc  > now() - interval '10 seconds' then 'computador'
              when s.visto_cel > now() - interval '10 seconds' then 'celular' end
  from public.perfis p join public.presenca s on s.id = p.id
  where s.visto_em > now() - interval '10 seconds'
    and (not s.invisivel or public.eh_equipe() or p.id = auth.uid())
  order by array_position(array['narrador','editor','jogador','leitor']::public.cargo[], p.cargo), p.nome
$$;
revoke execute on function public.membros_online() from public, anon;
grant execute on function public.membros_online() to authenticated;
notify pgrst, 'reload schema';
