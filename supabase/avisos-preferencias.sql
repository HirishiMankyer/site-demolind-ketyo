-- =====================================================================
-- Preferências de notificação: edições separadas (pedidos x respostas),
-- Notícias e Extras por canal, enquetes perto de encerrar e encerradas,
-- tempo do lembrete de encerrar a ação, chats das sessões (privada e SP)
-- e andamento das sessões (pausada, retomada, encerrada, Objeção concluída).
-- (rodar depois do sessoes-imagens-lembretes.sql)
-- =====================================================================

-- ---------- Edições: o pedido para o Narrador vira um aviso próprio ----------
do $$
declare d text; novo text;
begin
  d := pg_get_functiondef('public.editar_mensagem(bigint, text, text)'::regprocedure);
  novo := regexp_replace(d, '''edicao'',(\s*)''Edição para aprovar', '''edicao_pedido'',\1''Edição para aprovar');
  if novo = d and position('edicao_pedido' in d) = 0 then raise exception 'Não encontrei o aviso de edição no editar_mensagem.'; end if;
  if novo <> d then execute novo; end if;
end $$;
-- quem já tinha desligado as edições continua sem os pedidos
update public.perfis set avisos = avisos || jsonb_build_object('edicao_pedido', avisos -> 'edicao')
where avisos ? 'edicao' and not avisos ? 'edicao_pedido';

-- ---------- Filtro: Notícias e Extras por canal ----------
-- avisos.canais = { "novidades": false, "sbs": false, … } (o que não estiver lá vale como ligado)
create or replace function public.filtrar_aviso_canal() returns trigger
language plpgsql security definer set search_path = public as $$
declare canal text;
begin
  if new.tipo not in ('noticias', 'extras') then return new; end if;
  canal := (regexp_match(coalesce(new.link, ''), 'canal=([a-z]+)'))[1];
  if canal is not null and coalesce((select (avisos -> 'canais' ->> canal)::boolean from public.perfis where id = new.perfil), true) = false then return null; end if;
  return new;
end $$;
drop trigger if exists antes_de_avisar_canal on public.notificacoes;
create trigger antes_de_avisar_canal before insert on public.notificacoes for each row execute function public.filtrar_aviso_canal();

-- ---------- Enquetes: 1 hora antes de encerrar e quando encerram ----------
alter table public.publicacoes add column if not exists aviso_perto boolean not null default false;
alter table public.publicacoes add column if not exists aviso_fim boolean not null default false;
-- as enquetes que já existem não avisam do passado
update public.publicacoes set aviso_fim = true where canal = 'enquetes' and (encerrada_em is not null or fecha_em <= now());
update public.publicacoes set aviso_perto = true where canal = 'enquetes' and fecha_em <= now() + interval '1 hour';

create or replace function public.avisar_enquetes() returns void
language plpgsql security definer set search_path = public as $$
declare e public.publicacoes; venc text; tot int;
begin
  -- reaberta: volta a avisar
  update public.publicacoes set aviso_fim = false, aviso_perto = (fecha_em is not null and fecha_em <= now() + interval '1 hour')
  where canal = 'enquetes' and aviso_fim and encerrada_em is null and (fecha_em is null or fecha_em > now());
  for e in select * from public.publicacoes where canal = 'enquetes' and not apagada and not aviso_perto
             and encerrada_em is null and fecha_em > now() and fecha_em <= now() + interval '1 hour' loop
    perform public.notificar_todos('enquete_fim', 'Enquete perto de encerrar: ' || coalesce(e.titulo, ''),
      'Fecha às ' || to_char(e.fecha_em at time zone 'America/Sao_Paulo', 'HH24:MI') || '. Ainda dá para votar.',
      '/noticias?canal=enquetes#p-' || e.id, null);
    update public.publicacoes set aviso_perto = true where id = e.id;
  end loop;
  for e in select * from public.publicacoes where canal = 'enquetes' and not apagada and not aviso_fim
             and (encerrada_em is not null or fecha_em <= now()) loop
    select count(*) into tot from public.enquete_votos where publicacao = e.id;
    select string_agg(texto, ', ') into venc from (
      select o.texto, count(v.perfil) n, max(count(v.perfil)) over () mx
      from public.enquete_opcoes o left join public.enquete_votos v on v.opcao = o.id
      where o.publicacao = e.id group by o.id, o.texto) x where n = mx and n > 0;
    perform public.notificar_todos('enquete_fim', 'Enquete encerrada: ' || coalesce(e.titulo, ''),
      case when tot = 0 then 'Ninguém votou.' else 'Mais votada: ' || venc || ' · ' || tot || case when tot = 1 then ' voto.' else ' votos.' end end,
      '/noticias?canal=enquetes#p-' || e.id, null);
    update public.publicacoes set aviso_fim = true, aviso_perto = true where id = e.id;
  end loop;
end $$;
revoke execute on function public.avisar_enquetes() from public, anon, authenticated;
select cron.schedule('dk-avisar-enquetes', '*/5 * * * *', 'select public.avisar_enquetes()');

-- ---------- Lembrete de encerrar a ação: 2, 5 ou 10 minutos (avisos.lembrete_min) ----------
create or replace function public.minutos_lembrete(p uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when (avisos ->> 'lembrete_min') in ('2', '5', '10') then (avisos ->> 'lembrete_min')::int else 2 end
  from public.perfis where id = p
$$;
revoke execute on function public.minutos_lembrete(uuid) from public, anon, authenticated;

create or replace function public.lembrar_encerramentos() returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; p uuid; ult bigint; criada timestamptz; l public.lembretes_acao;
begin
  for l in select * from public.lembretes_acao loop
    if public.acao_sem_fim(l.capitulo, l.perfil) is distinct from l.mensagem then
      delete from public.lembretes_acao where capitulo = l.capitulo and perfil = l.perfil;
      update public.notificacoes set lida = true where perfil = l.perfil and tipo = 'lembrete_acao' and not lida and link = '/sessoes/' || l.capitulo || '?lembrete=1';
    end if;
  end loop;
  for c in select * from public.capitulos where estado = 'ao_vivo' and objecao_ativa is null and apagado_em is null loop
    for p in select unnest(case when c.turno = 'narrador' then array(select id from public.perfis where cargo = 'narrador') else public.jogadores_do_capitulo(c) end) loop
      if coalesce((select (avisos ->> 'lembrete_acao')::boolean from public.perfis where id = p), true) = false then continue; end if;
      ult := public.acao_sem_fim(c.id, p);
      if ult is null then continue; end if;
      select criada_em into criada from public.mensagens where id = ult;
      insert into public.lembretes_acao (capitulo, perfil, mensagem, proximo)
      values (c.id, p, ult, greatest(criada + make_interval(mins => public.minutos_lembrete(p)), now() + interval '1 minute'))
      on conflict (capitulo, perfil) do update set mensagem = excluded.mensagem, proximo = excluded.proximo, avisado_em = null
        where lembretes_acao.mensagem <> excluded.mensagem;
      select * into l from public.lembretes_acao where capitulo = c.id and perfil = p;
      if now() >= l.proximo and l.avisado_em is null then
        perform public.notificar(array[p], 'lembrete_acao', 'Você ainda não encerrou sua ação: ' || c.rpg || ' · Capítulo ' || c.numero,
          'Se já terminou, envie o "-" para passar a vez.', '/sessoes/' || c.id || '?lembrete=1');
        update public.lembretes_acao set avisado_em = now() where capitulo = c.id and perfil = p;
      end if;
    end loop;
  end loop;
end $$;

-- ---------- Chats das sessões: privada e SP ----------
-- Um aviso por conversa até a pessoa ver (não enche o sino a cada mensagem).
create or replace function public.avisar_chat_sessao() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; alvos uuid[]; v_tipo text; titulo text; base text;
begin
  if new.canal not in ('privada', 'sp') or new.tipo <> 'texto' then return null; end if;
  select * into c from public.capitulos where id = new.capitulo;
  if not found or c.estado = 'encerrado' then return null; end if;
  base := '/sessoes/' || c.id;
  if new.canal = 'privada' then
    v_tipo := 'sessao_privada';
    if exists (select 1 from public.perfis where id = new.autor and cargo = 'narrador') then
      alvos := array[new.conversa_com];
      titulo := 'Mensagem privada do Narrador: ' || c.rpg || ' · Capítulo ' || c.numero;
    else
      alvos := array(select id from public.perfis where cargo = 'narrador');
      titulo := 'Mensagem privada de ' || coalesce(public.nome_de(new.autor), 'um membro') || ': ' || c.rpg || ' · Capítulo ' || c.numero;
    end if;
  else
    v_tipo := 'sessao_sp';
    alvos := public.jogadores_do_capitulo(c);
    titulo := 'SP: ' || coalesce(public.nome_de(new.autor), 'Alguém') || ' escreveu · ' || c.rpg || ' · Capítulo ' || c.numero;
  end if;
  alvos := array(select x from unnest(alvos) x where x is distinct from new.autor
    and not exists (select 1 from public.notificacoes n where n.perfil = x and n.tipo = v_tipo and not n.lida and n.link like base || '?m=%'));
  if cardinality(alvos) > 0 then
    perform public.notificar(alvos, v_tipo, titulo, left(regexp_replace(coalesce(new.texto, ''), '[*_]', '', 'g'), 140), base || '?m=' || new.id);
  end if;
  return null;
end $$;
drop trigger if exists depois_chat_sessao on public.mensagens;
create trigger depois_chat_sessao after insert on public.mensagens for each row execute function public.avisar_chat_sessao();

-- ---------- Andamento da sessão ----------
-- Quem participa (protagonistas) ou segue o capítulo (ou a sessão marcada dele)
create or replace function public.interessados_capitulo(c public.capitulos) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct x), '{}') from (
    select unnest(public.jogadores_do_capitulo(c)) x
    union select s.perfil from public.sessoes_seguidas s where s.ativo and (s.capitulo = c.id or s.agenda in (select id from public.agenda where capitulo = c.id))
  ) t where x is not null
$$;
revoke execute on function public.interessados_capitulo(public.capitulos) from public, anon, authenticated;

create or replace function public.avisar_estado_sessao() returns trigger
language plpgsql security definer set search_path = public as $$
declare txt text; alvos uuid[];
begin
  if new.estado is not distinct from old.estado or new.tipo = 'narracao' then return null; end if;
  txt := case
    when new.estado = 'pausado' then 'A sessão foi pausada.'
    when new.estado = 'ao_vivo' and old.estado = 'pausado' then 'A sessão foi retomada.'
    when new.estado = 'encerrado' then 'A sessão foi encerrada.'
  end;
  if txt is null then return null; end if;
  alvos := array(select x from unnest(public.interessados_capitulo(new)) x where x is distinct from auth.uid());
  perform public.notificar(alvos, 'sessao_estado', txt || ' ' || new.rpg || ' · Capítulo ' || new.numero,
    case when new.estado = 'encerrado' then 'O capítulo vai para a Biblioteca.' else '' end, '/sessoes/' || new.id);
  return null;
end $$;
drop trigger if exists depois_estado_sessao on public.capitulos;
create trigger depois_estado_sessao after update of estado on public.capitulos for each row execute function public.avisar_estado_sessao();

create or replace function public.avisar_objecao_concluida() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; alvos uuid[];
begin
  if not (old.aberta and not new.aberta) then return null; end if;
  select * into c from public.capitulos where id = new.capitulo;
  alvos := array(select distinct x from unnest(coalesce(new.participantes, '{}') || public.jogadores_do_capitulo(c)) x where x is distinct from new.concluida_por);
  perform public.notificar(alvos, 'objecao', 'Objeção concluída: ' || c.rpg || ' · Capítulo ' || c.numero,
    coalesce(public.nome_de(new.concluida_por), 'O Narrador') || ' deu a Conclusão. A cena voltou.', '/sessoes/' || c.id);
  return null;
end $$;
drop trigger if exists depois_objecao_concluida on public.objecoes;
create trigger depois_objecao_concluida after update of aberta on public.objecoes for each row execute function public.avisar_objecao_concluida();

notify pgrst, 'reload schema';
