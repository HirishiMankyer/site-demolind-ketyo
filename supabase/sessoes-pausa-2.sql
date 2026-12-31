-- =====================================================================
-- Pausa (parte 2): aviso próprio quando só a hora da volta é marcada,
-- "data marcada" quando uma pausa indeterminada ganha dia, e cada tipo
-- de aviso de pausa pode ser ligado/desligado nas preferências
-- (avisos.pausa = { "pausou": true, "mudou": true, "hora": true, "hoje": true, "retomou": true }).
-- (rodar depois do sessoes-pausa.sql)
-- =====================================================================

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
    perform public.notificar_todos('sessao_pausa', '⏸ Sessão pausada: ' || c.rpg || ' · Capítulo ' || c.numero, txt, '/sessoes/' || c.id || '?pausa=pausou', auth.uid());
  elsif c.estado = 'pausado' then
    if c.retorno_dia is not distinct from p_dia and c.retorno_hora is not distinct from p_hora then return; end if;
    update public.capitulos set retorno_dia = p_dia, retorno_hora = p_hora, retorno_avisado = false where id = c.id;
    insert into public.mensagens (capitulo, canal, tipo, autor, texto) values (c.id, 'cena', 'sistema', auth.uid(), case when p_dia is null then 'A data de retorno ficou indeterminada.' when c.retorno_dia is not distinct from p_dia and c.retorno_hora is null then 'Horário da volta definido: ' || txt when c.retorno_dia is null then 'Data de retorno marcada: ' || txt else 'Nova data de retorno: ' || txt end);
    if c.retorno_dia is not distinct from p_dia and p_dia is not null and c.retorno_hora is null then
      -- mesmo dia, só ganhou a hora (o caso de marcar a hora no próprio dia)
      perform public.notificar_todos('sessao_pausa', '🕗 Horário da volta: ' || c.rpg || ' · Capítulo ' || c.numero, txt, '/sessoes/' || c.id || '?pausa=hora', auth.uid());
    elsif c.retorno_dia is null and p_dia is not null then
      perform public.notificar_todos('sessao_pausa', '📅 Data de volta marcada: ' || c.rpg || ' · Capítulo ' || c.numero, txt, '/sessoes/' || c.id || '?pausa=mudou', auth.uid());
    else
      perform public.notificar_todos('sessao_pausa', '📅 Mudou a volta: ' || c.rpg || ' · Capítulo ' || c.numero, txt, '/sessoes/' || c.id || '?pausa=mudou', auth.uid());
    end if;
  end if;
end $$;

create or replace function public.ao_retomar_sessao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.estado = 'pausado' and new.estado = 'ao_vivo' then
    new.retorno_dia := null; new.retorno_hora := null; new.retorno_avisado := false;
    perform public.notificar_todos('sessao_pausa', '▶ Sessão retomada: ' || new.rpg || ' · Capítulo ' || new.numero, 'A cena voltou. Venha assistir!', '/sessoes/' || new.id || '?pausa=retomou', auth.uid());
  elsif new.estado = 'encerrado' then
    new.retorno_dia := null; new.retorno_hora := null;
  end if;
  return new;
end $$;

create or replace function public.avisar_retornos() returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; agora timestamp := now() at time zone 'America/Sao_Paulo';
begin
  for c in select * from public.capitulos where estado = 'pausado' and not retorno_avisado and retorno_dia = agora::date loop
    if (c.retorno_hora is null and agora::time >= time '09:00') or (c.retorno_hora is not null and agora >= (c.retorno_dia + c.retorno_hora) - interval '1 hour') then
      perform public.notificar_todos('sessao_pausa', '📅 Hoje a sessão volta: ' || c.rpg || ' · Capítulo ' || c.numero,
        case when c.retorno_hora is null then 'Fique de olho: o Narrador retoma hoje.' else 'Às ' || to_char(c.retorno_hora, 'HH24:MI') || '.' end, '/sessoes/' || c.id || '?pausa=hoje', null);
      update public.capitulos set retorno_avisado = true where id = c.id;
    end if;
  end loop;
end $$;

-- Filtro: cada pessoa escolhe quais avisos de pausa quer (o que não estiver lá vale como ligado)
create or replace function public.filtrar_aviso_pausa() returns trigger
language plpgsql security definer set search_path = public as $$
declare ev text;
begin
  if new.tipo <> 'sessao_pausa' then return new; end if;
  ev := (regexp_match(coalesce(new.link, ''), '[?&]pausa=([a-z]+)'))[1];
  if ev is not null and coalesce((select (avisos -> 'pausa' ->> ev)::boolean from public.perfis where id = new.perfil), true) = false then return null; end if;
  return new;
end $$;
drop trigger if exists antes_de_avisar_pausa on public.notificacoes;
create trigger antes_de_avisar_pausa before insert on public.notificacoes for each row execute function public.filtrar_aviso_pausa();

notify pgrst, 'reload schema';
