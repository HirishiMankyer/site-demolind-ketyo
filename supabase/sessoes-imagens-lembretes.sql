-- =====================================================================
-- Sessões: SP aberto a todos os jogadores, até 5 imagens nas mensagens
-- da cena e lembrete de encerrar a ação (2 minutos depois da ação).
-- (rodar depois do noticias-extras.sql)
-- =====================================================================

-- ---------- SP: todos os jogadores (além do Narrador e dos editores) ----------
create or replace function public.eh_jogador() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and (cargo = 'jogador' or coalesce(cardinality(protagonistas), 0) > 0))
$$;
revoke execute on function public.eh_jogador() from public, anon;
grant execute on function public.eh_jogador() to authenticated;

create or replace function public.pode_ver_sp(p_capitulo bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.capitulos c where c.id = p_capitulo
      and (c.estado = 'encerrado' or public.eh_equipe() or public.eh_jogador() or auth.uid() = any(public.jogadores_do_capitulo(c)))
  )
$$;

-- troca só a regra do SP dentro do enviar_mensagem (o resto da função continua igual)
do $$
declare d text; novo text;
begin
  d := pg_get_functiondef('public.enviar_mensagem(bigint, text, text, text, uuid)'::regprocedure);
  novo := replace(d,
    'if not (sou_jogador or public.eh_equipe()) then raise exception ''O SP é só dos protagonistas presentes, do Narrador e dos editores.''; end if;',
    'if not (sou_jogador or public.eh_equipe() or public.eh_jogador()) then raise exception ''O SP é só dos jogadores, do Narrador e dos editores.''; end if;');
  if novo = d and position('public.eh_jogador()' in d) = 0 then raise exception 'Não encontrei a regra do SP no enviar_mensagem.'; end if;
  if novo <> d then execute novo; end if;
end $$;

-- ---------- Imagens nas mensagens da cena (até 5) ----------
alter table public.mensagens add column if not exists imagens text[];
alter table public.mensagens drop constraint if exists mensagens_imagens_max;
alter table public.mensagens add constraint mensagens_imagens_max check (imagens is null or cardinality(imagens) <= 5);

-- Define a lista de imagens de uma mensagem da cena (ao enviar ou ao editar). Devolve as que saíram.
create or replace function public.definir_imagens(p_mensagem bigint, p_imagens text[]) returns text[]
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  m public.mensagens;
  c public.capitulos;
  nova text[] := coalesce((select array_agg(distinct x) from unnest(coalesce(p_imagens, '{}')) x where x is not null and x <> ''), '{}');
  x text;
begin
  select * into m from public.mensagens where id = p_mensagem for update;
  if not found or m.apagada or m.canal <> 'cena' or m.tipo not in ('an', 'ap') then raise exception 'Esta mensagem não aceita imagens.'; end if;
  if m.autor is distinct from eu then raise exception 'Só quem escreveu a mensagem muda as imagens dela.'; end if;
  if public.esta_silenciado(eu) then raise exception 'Você está silenciado e não pode mudar mensagens agora.'; end if;
  select * into c from public.capitulos where id = m.capitulo;
  if c.revisado then raise exception 'O capítulo já tem a versão revisada em .docx; as mensagens não podem mais ser mudadas.'; end if;
  if cardinality(nova) > 5 then raise exception 'No máximo 5 imagens por mensagem.'; end if;
  foreach x in array nova loop
    if not (x = any(coalesce(m.imagens, '{}')) or x like 'sessao/' || m.capitulo || '/cena/' || eu || '/%') then raise exception 'Imagem inválida.'; end if;
  end loop;
  update public.mensagens set imagens = nullif(nova, '{}'), alterada_em = now() where id = m.id;
  return coalesce((select array_agg(y) from unnest(coalesce(m.imagens, '{}')) y where not (y = any(nova))), '{}');
end $$;
revoke execute on function public.definir_imagens(bigint, text[]) from public, anon;
grant execute on function public.definir_imagens(bigint, text[]) to authenticated;

-- mensagem apagada perde as imagens
create or replace function public.apagada_sem_imagens() returns trigger
language plpgsql as $$
begin
  if new.apagada then new.imagens := null; end if;
  return new;
end $$;
drop trigger if exists apagada_sem_imagens on public.mensagens;
create trigger apagada_sem_imagens before update on public.mensagens for each row execute function public.apagada_sem_imagens();

-- Pasta das imagens: a cena é vista por todos os membros
create or replace function public.pode_arquivo_chat(p_nome text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare p text[] := storage.foldername(p_nome);
begin
  if auth.uid() is null or p is null then return false; end if;
  if p[1] in ('publico', 'protagonistas', 'editores') then return public.pode_sala(p[1]); end if;
  if p[1] = 'privado' and p[2] ~ '^\d+$' then return public.na_conversa(p[2]::bigint); end if;
  if p[1] = 'sessao' and p[2] ~ '^\d+$' then
    if p[3] in ('sc', 'objecao', 'cena') then return true; end if;
    if p[3] = 'sp' then return public.pode_ver_sp(p[2]::bigint); end if;
    if p[3] = 'privada' then return p[4] = auth.uid()::text or public.eh_narrador(); end if;
  end if;
  return false;
end $$;

-- ---------- Lembrete de encerrar a ação ----------
-- Última A.N./A.P. de alguém que ainda não foi encerrada com "-" (ou com o fim do turno).
create or replace function public.acao_sem_fim(p_capitulo bigint, p_perfil uuid) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare c public.capitulos; narr boolean; ult bigint; fim bigint;
begin
  select * into c from public.capitulos where id = p_capitulo;
  if not found or c.estado <> 'ao_vivo' or c.objecao_ativa is not null or c.apagado_em is not null then return null; end if;
  narr := exists (select 1 from public.perfis where id = p_perfil and cargo = 'narrador');
  if narr and c.turno <> 'narrador' then return null; end if;
  if not narr and (c.turno <> 'jogadores' or not p_perfil = any(public.jogadores_do_capitulo(c))) then return null; end if;
  select max(id) into ult from public.mensagens
    where capitulo = c.id and canal = 'cena' and autor = p_perfil and tipo = (case when narr then 'an' else 'ap' end) and not apagada;
  if ult is null then return null; end if;
  select max(id) into fim from public.mensagens
    where capitulo = c.id and canal = 'cena' and tipo = 'marca' and not coalesce(desfeita, false) and id > ult
      and (autor = p_perfil or muda_turno);
  if fim is not null then return null; end if;
  return ult;
end $$;
revoke execute on function public.acao_sem_fim(bigint, uuid) from public, anon, authenticated;

create table if not exists public.lembretes_acao (
  capitulo   bigint not null references public.capitulos (id) on delete cascade,
  perfil     uuid not null references public.perfis (id) on delete cascade,
  mensagem   bigint not null,
  proximo    timestamptz not null,
  avisado_em timestamptz,
  primary key (capitulo, perfil)
);
alter table public.lembretes_acao enable row level security;
drop policy if exists "lembretes: o próprio" on public.lembretes_acao;
create policy "lembretes: o próprio" on public.lembretes_acao for select using (perfil = auth.uid());
grant select on public.lembretes_acao to authenticated;
grant all on public.lembretes_acao to service_role;

-- Roda a cada minuto: avisa quem mandou a ação há 2 minutos e ainda não encerrou.
create or replace function public.lembrar_encerramentos() returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; p uuid; ult bigint; criada timestamptz; l public.lembretes_acao;
begin
  -- quem já encerrou (ou mudou de situação) sai da lista, e o aviso antigo conta como visto
  for l in select * from public.lembretes_acao loop
    if public.acao_sem_fim(l.capitulo, l.perfil) is distinct from l.mensagem then
      delete from public.lembretes_acao where capitulo = l.capitulo and perfil = l.perfil;
      update public.notificacoes set lida = true where perfil = l.perfil and tipo = 'lembrete_acao' and not lida and link = '/sessoes/' || l.capitulo || '?lembrete=1';
    end if;
  end loop;
  for c in select * from public.capitulos where estado = 'ao_vivo' and objecao_ativa is null and apagado_em is null loop
    for p in select unnest(case when c.turno = 'narrador' then array(select id from public.perfis where cargo = 'narrador') else public.jogadores_do_capitulo(c) end) loop
      ult := public.acao_sem_fim(c.id, p);
      if ult is null then continue; end if;
      select criada_em into criada from public.mensagens where id = ult;
      insert into public.lembretes_acao (capitulo, perfil, mensagem, proximo)
      values (c.id, p, ult, greatest(criada + interval '2 minutes', now() + interval '1 minute'))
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
revoke execute on function public.lembrar_encerramentos() from public, anon, authenticated;

-- "Sim, ainda vou enviar": mais 10 minutos antes do próximo lembrete.
create or replace function public.adiar_lembrete(p_capitulo bigint) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); ult bigint; ate timestamptz := now() + interval '10 minutes';
begin
  if eu is null then raise exception 'Entre na sua conta.'; end if;
  ult := public.acao_sem_fim(p_capitulo, eu);
  if ult is null then return null; end if;
  insert into public.lembretes_acao (capitulo, perfil, mensagem, proximo) values (p_capitulo, eu, ult, ate)
  on conflict (capitulo, perfil) do update set mensagem = excluded.mensagem, proximo = excluded.proximo, avisado_em = null;
  update public.notificacoes set lida = true where perfil = eu and tipo = 'lembrete_acao' and not lida and link = '/sessoes/' || p_capitulo || '?lembrete=1';
  return ate;
end $$;
revoke execute on function public.adiar_lembrete(bigint) from public, anon;
grant execute on function public.adiar_lembrete(bigint) to authenticated;

select cron.schedule('dk-lembrete-acao', '* * * * *', 'select public.lembrar_encerramentos()');
select cron.schedule('dk-limpa-lembrete-acao', '29 * * * *', $$delete from public.notificacoes where tipo = 'lembrete_acao' and criada_em < now() - interval '2 days'$$);

notify pgrst, 'reload schema';
