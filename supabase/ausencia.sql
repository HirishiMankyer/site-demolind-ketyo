-- =====================================================================
-- Tempo de ausência: pode ser 0 (sem limite), definido ao marcar a sessão,
-- ao abrir o capítulo e mudado durante o ao vivo.
-- =====================================================================
alter table public.capitulos drop constraint if exists capitulos_ausencia_min_check;
alter table public.capitulos add constraint capitulos_ausencia_min_check check (ausencia_min between 0 and 1440);
alter table public.agenda add column if not exists ausencia_min int not null default 30 check (ausencia_min between 0 and 1440);

create or replace function public.mudar_ausencia(p_capitulo bigint, p_min int) returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; n int := greatest(0, least(coalesce(p_min, 30), 1440));
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador muda o tempo de ausência.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if not found or c.estado = 'encerrado' then raise exception 'O capítulo já foi encerrado.'; end if;
  if c.ausencia_min = n then return; end if;
  update public.capitulos set ausencia_min = n where id = c.id;
  insert into public.mensagens (capitulo, canal, tipo, autor, texto)
  values (c.id, 'cena', 'sistema', auth.uid(), case when n = 0 then 'O Narrador tirou o limite de ausência.' else 'O Narrador mudou o tempo de ausência para ' || n || ' min.' end);
end $$;
revoke execute on function public.mudar_ausencia(bigint, int) from public, anon;
grant execute on function public.mudar_ausencia(bigint, int) to authenticated;

create or replace function public.encerrar_por_ausencia(p_capitulo bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if c.estado <> 'ao_vivo' or c.turno <> 'jogadores' then raise exception 'Não é a vez dos jogadores.'; end if;
  if c.ausencia_min = 0 then raise exception 'Esta sessão não tem limite de ausência.'; end if;
  if now() - coalesce(c.ausencia_desde, c.turno_aberto_em, now()) < make_interval(mins => c.ausencia_min) then
    raise exception 'O tempo máximo de ausência (% min) ainda não passou.', c.ausencia_min;
  end if;
  insert into public.mensagens (capitulo, canal, tipo, autor, marca, muda_turno, texto)
  values (c.id, 'cena', 'marca', auth.uid(), case when cardinality(public.jogadores_do_capitulo(c)) > 1 then 'fim_grupo' else 'fim_acao' end, true,
          'ação encerrada pelo Narrador por ausência');
  update public.capitulos set turno = 'narrador' where id = c.id;
end $$;
notify pgrst, 'reload schema';
