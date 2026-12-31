-- =====================================================================
-- Pausa com data de retorno: ao pausar, o Narrador pode dizer o dia
-- (e a hora) em que a sessão volta, ou deixar indeterminado. Todos são
-- avisados da pausa, da mudança de data, do dia da volta e da retomada.
-- (rodar depois do privacidade.sql)
-- =====================================================================

alter table public.capitulos add column if not exists retorno_dia date;
alter table public.capitulos add column if not exists retorno_hora time;
alter table public.capitulos add column if not exists retorno_avisado boolean not null default false;

-- "Volta sexta, 08/01 às 20:00." / "Data de retorno indeterminada."
create or replace function public.texto_retorno(d date, h time) returns text
language sql immutable as $$
  select case when d is null then 'Data de retorno indeterminada.'
    else 'Volta ' || (array['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'])[extract(dow from d)::int + 1]
         || ', ' || to_char(d, 'DD/MM') || coalesce(' às ' || to_char(h, 'HH24:MI'), '') || '.' end
$$;

-- Pausar (ou, já pausada, mudar a data de volta)
create or replace function public.pausar_sessao(p_capitulo bigint, p_dia date, p_hora time) returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; hoje date := (now() at time zone 'America/Sao_Paulo')::date; txt text;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador pausa a sessão.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if not found or c.estado = 'encerrado' then raise exception 'O capítulo foi encerrado.'; end if;
  if p_dia is not null and p_dia < hoje then raise exception 'A data de volta já passou.'; end if;
  if p_dia is null and p_hora is not null then raise exception 'Escolha o dia antes da hora.'; end if;
  txt := public.texto_retorno(p_dia, p_hora);
  if c.estado = 'ao_vivo' then
    update public.capitulos set estado = 'pausado', pausado_em = now(), retorno_dia = p_dia, retorno_hora = p_hora, retorno_avisado = false where id = c.id;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'sistema', auth.uid(), 'Sessão pausada pelo Narrador. ' || txt);
    perform public.notificar_todos('sessao_pausa', '⏸ Sessão pausada: ' || c.rpg || ' · Capítulo ' || c.numero, txt, '/sessoes/' || c.id, auth.uid());
  elsif c.estado = 'pausado' then
    if c.retorno_dia is not distinct from p_dia and c.retorno_hora is not distinct from p_hora then return; end if;
    update public.capitulos set retorno_dia = p_dia, retorno_hora = p_hora, retorno_avisado = false where id = c.id;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'sistema', auth.uid(), case when p_dia is null then 'A data de retorno ficou indeterminada.' else 'Nova data de retorno: ' || txt end);
    perform public.notificar_todos('sessao_pausa', '📅 Mudou a volta: ' || c.rpg || ' · Capítulo ' || c.numero, txt, '/sessoes/' || c.id, auth.uid());
  end if;
end $$;
revoke execute on function public.pausar_sessao(bigint, date, time) from public, anon;
grant execute on function public.pausar_sessao(bigint, date, time) to authenticated;

-- Retomou (pelo botão de sempre): limpa a data e avisa todos
create or replace function public.ao_retomar_sessao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.estado = 'pausado' and new.estado = 'ao_vivo' then
    new.retorno_dia := null; new.retorno_hora := null; new.retorno_avisado := false;
    perform public.notificar_todos('sessao_pausa', '▶ Sessão retomada: ' || new.rpg || ' · Capítulo ' || new.numero, 'A cena voltou. Venha assistir!', '/sessoes/' || new.id, auth.uid());
  elsif new.estado = 'encerrado' then
    new.retorno_dia := null; new.retorno_hora := null;
  end if;
  return new;
end $$;
drop trigger if exists antes_retomar_sessao on public.capitulos;
create trigger antes_retomar_sessao before update of estado on public.capitulos for each row execute function public.ao_retomar_sessao();

-- O aviso de "pausada/retomada" para quem segue a sessão vira o aviso para todos (acima); este fica só com o encerramento
create or replace function public.avisar_estado_sessao() returns trigger
language plpgsql security definer set search_path = public as $$
declare alvos uuid[];
begin
  if new.estado is not distinct from old.estado or new.tipo = 'narracao' or new.estado <> 'encerrado' then return null; end if;
  alvos := array(select x from unnest(public.interessados_capitulo(new)) x where x is distinct from auth.uid());
  perform public.notificar(alvos, 'sessao_estado', 'A sessão foi encerrada. ' || new.rpg || ' · Capítulo ' || new.numero, 'O capítulo vai para a Biblioteca.', '/sessoes/' || new.id);
  return null;
end $$;

-- O aviso de pausa respeita o "De quais sessões avisar" (todas / só dos meus RPGs / só as que participo)
do $$
declare d text; novo text;
begin
  d := pg_get_functiondef('public.filtrar_aviso_sessao()'::regprocedure);
  if position('sessao_pausa' in d) > 0 then return; end if;
  novo := replace(d, '(''sessao_agendada'', ''lembrete_sessao'', ''acao_sessao'')', '(''sessao_agendada'', ''lembrete_sessao'', ''acao_sessao'', ''sessao_pausa'')');
  if novo = d then raise exception 'Não encontrei a lista de avisos no filtrar_aviso_sessao.'; end if;
  execute novo;
end $$;

-- No dia da volta: avisa de manhã (9h) ou 1 hora antes da hora marcada
create or replace function public.avisar_retornos() returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; agora timestamp := now() at time zone 'America/Sao_Paulo';
begin
  for c in select * from public.capitulos where estado = 'pausado' and not retorno_avisado and retorno_dia = agora::date loop
    if (c.retorno_hora is null and agora::time >= time '09:00') or (c.retorno_hora is not null and agora >= (c.retorno_dia + c.retorno_hora) - interval '1 hour') then
      perform public.notificar_todos('sessao_pausa', '📅 Hoje a sessão volta: ' || c.rpg || ' · Capítulo ' || c.numero,
        case when c.retorno_hora is null then 'Fique de olho: o Narrador retoma hoje.' else 'Às ' || to_char(c.retorno_hora, 'HH24:MI') || '.' end, '/sessoes/' || c.id, null);
      update public.capitulos set retorno_avisado = true where id = c.id;
    end if;
  end loop;
end $$;
revoke execute on function public.avisar_retornos() from public, anon, authenticated;
select cron.schedule('dk-avisar-retornos', '*/10 * * * *', 'select public.avisar_retornos()');

notify pgrst, 'reload schema';
