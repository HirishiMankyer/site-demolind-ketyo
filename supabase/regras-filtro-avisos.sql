-- =====================================================================
-- Site Demolind Ketyo — Regras do site, filtro de palavras e Avisos
-- 1. Regras do site (aceitas no primeiro acesso) e regras do Chat.
-- 2. Filtro automático: termos que bloqueiam a mensagem ou silenciam 5 min,
--    no Chat, no Fórum e nos comentários. Tudo fica registrado para a equipe.
-- 3. Avisos: 1 a 3 por infração, valem 30 dias, silenciam 1 h; com 3 ativos,
--    a equipe decide entre suspender ou banir. O que o filtro pega fica
--    "pendente" até a equipe analisar se vale ou não.
-- (rodar depois do forum.sql e do avisos-revisao.sql)
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

-- ============ 1. REGRAS ============
-- Textos: site_textos 'regras_site' (página Regras) e 'regras_chat' (painel do Chat).
-- {{SILENCIAR}} e {{BLOQUEAR}} viram as listas de termos do filtro na página.
insert into public.site_textos (chave, texto, versao) values ('regras_site', $t$# 📜 REGRAS DO SITE

## 🔹 REGRAS GERAIS
1・❌ É proibido qualquer tipo de discurso ofensivo: mensagens, emojis ou piadas de duplo sentido que contenham conteúdo ameaçador, obsceno, difamatório, racista, religioso, político, sexualmente explícito, adulterado ou fanático contra indivíduos ou grupos.
2・🤝 Mantenha uma convivência respeitosa e amigável. Conflitos que violem a Regra 1 serão tratados com rigor.
3・🚫 É terminantemente proibido o envio de conteúdo violento explícito (Gore) ou sexual (NSFW) em qualquer formato, inclusive nas imagens do Chat, do Fórum, das sessões e da foto de perfil.
4・🗣 O uso de palavrões é permitido com moderação. Ofensas disfarçadas ou uso excessivo serão punidos.
5・🛑 Nomes de conta, fotos de perfil ou descrições ofensivas, sexuais ou impróprias deverão ser alterados mediante notificação da moderação.
6・📵 É proibido divulgar serviços, links promocionais ou solicitar qualquer tipo de ajuda financeira.

## 🔹 REGRAS DE CONDUTA
1・🎯 Agir com respeito é obrigatório em todas as interações.
2・📃 É obrigatório seguir os Regulamentos publicados em Notícias › Regulamentos.
3・📘 Também é obrigatório seguir as regras de cada área do site: as Regras do Chat e as Regras do Fórum.

## 🔹 CHAT, FÓRUM E SESSÕES
・🔇 Ações com o intuito de incomodar, perturbar ou sabotar outros membros são proibidas, como flood, spam de menções ou atrapalhar uma sessão em andamento.
・🚫 Casos de assédio, discriminação, preconceito ou outras formas de ódio devem ser reportados imediatamente a um Editor ou ao Narrador, pelo botão 🚩 Denunciar da mensagem.
❗ Em caso de dúvidas, entre em contato com a moderação. Marcação indevida de cargos será penalizada.

## 🔹 PALAVRAS E TERMOS PROIBIDOS
⚙ O site tem um filtro automático que impede o envio de mensagens com termos inaceitáveis no Chat, no Fórum e nos comentários. Toda mensagem barrada fica registrada para a moderação analisar.
🔕 Termos que causam silenciamento por 5 minutos:
{{SILENCIAR}}
⛔ Termos que bloqueiam o envio da mensagem:
{{BLOQUEAR}}
🔔 Além disso:
・❌ A menção @todos é só da equipe.
⚠ O uso de variações ou substituições nas palavras censuradas também é passível de punição.

## ⚖ SISTEMA DE PUNIÇÕES
### 🔸 Sistema de Avisos
・📌 Cada infração pode gerar de 1 a 3 Avisos, dependendo da gravidade. Toda infração passa pela análise da moderação antes de virar Aviso.
・⏳ Os Avisos têm validade de 30 dias.
・🚫 Ao atingir 3 Avisos ativos, o membro será suspenso ou banido, conforme o caso.
・🔇 Todo Aviso aplicado silencia a conta por 1 hora.

✅ Ao usar o site, você concorda com todas as regras acima. Caso tenha dúvidas, entre em contato com a equipe de moderação.$t$, 1)
on conflict (chave) do nothing;

-- As regras do Chat: só a parte que vale para o Chat (se ainda estiverem vazias)
do $$
declare t text := $t$📜 REGRAS DO CHAT

🔹 RESPEITO
1・❌ É proibido qualquer tipo de discurso ofensivo: mensagens, emojis ou piadas de duplo sentido que contenham conteúdo ameaçador, obsceno, difamatório, racista, religioso, político, sexualmente explícito, adulterado ou fanático contra indivíduos ou grupos.
2・🤝 Mantenha uma convivência respeitosa e amigável. Conflitos que violem a Regra 1 serão tratados com rigor.
3・🗣 O uso de palavrões é permitido com moderação. Ofensas disfarçadas ou uso excessivo serão punidos.

🔹 O QUE NÃO PODE
4・🚫 Conteúdo violento explícito (Gore) ou sexual (NSFW), em texto ou imagem.
5・📵 Divulgar serviços, links promocionais ou pedir qualquer tipo de ajuda financeira.
6・🔇 Flood, spam de menções ou qualquer ação para incomodar, perturbar ou sabotar outros membros.
7・❌ A menção @todos é só da equipe. Marcação indevida de cargos será penalizada.

🔹 FILTRO E DENÚNCIAS
・⚙ O Chat tem um filtro automático: alguns termos bloqueiam a mensagem e outros silenciam por 5 minutos. A lista completa está em Regras do site.
・⚠ Variações ou substituições das palavras censuradas também são punidas.
・🚩 Assédio, discriminação ou ódio: denuncie pela mensagem (🚩 Denunciar) ou fale com um Editor ou com o Narrador.

🔹 PUNIÇÕES
・📌 Cada infração pode gerar de 1 a 3 Avisos, que valem 30 dias e silenciam por 1 hora. Com 3 Avisos ativos, a conta é suspensa ou banida.

✅ Ao escrever no Chat, você concorda com estas regras e com as Regras do site.$t$;
begin
  if not exists (select 1 from public.site_textos where chave = 'regras_chat') then
    insert into public.site_textos (chave, texto, versao) values ('regras_chat', t, 1);
  elsif exists (select 1 from public.site_textos where chave = 'regras_chat' and btrim(texto) = '') then
    update public.site_textos set texto = t, versao = versao + 1, atualizado_em = now() where chave = 'regras_chat';
  end if;
end $$;

create or replace function public.salvar_regras_site(p_texto text) returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador edita as regras.'; end if;
  insert into public.site_textos (chave, texto, versao, atualizado_por) values ('regras_site', left(coalesce(p_texto, ''), 30000), 1, auth.uid())
  on conflict (chave) do update set texto = excluded.texto, versao = site_textos.versao + 1, atualizado_em = now(), atualizado_por = auth.uid()
  returning versao into v;
  return v;
end $$;

create or replace function public.aceitar_regras_site() returns void
language sql security definer set search_path = public as $$
  update public.perfis set avisos = coalesce(avisos, '{}') || jsonb_build_object('regras_site', (select versao from public.site_textos where chave = 'regras_site'))
  where id = auth.uid()
$$;
revoke execute on function public.salvar_regras_site(text), public.aceitar_regras_site() from public, anon;
grant execute on function public.salvar_regras_site(text), public.aceitar_regras_site() to authenticated;

-- ============ 2. FILTRO DE PALAVRAS ============
create table if not exists public.filtro_termos (
  termo  text primary key check (char_length(btrim(termo)) between 2 and 60),
  acao   text not null check (acao in ('silenciar', 'bloquear')),
  em     timestamptz not null default now()
);
alter table public.filtro_termos enable row level security;
drop policy if exists "termos: membros leem" on public.filtro_termos;
create policy "termos: membros leem" on public.filtro_termos for select to authenticated using (true);
grant select on public.filtro_termos to authenticated;
grant all on public.filtro_termos to service_role;

-- listas que vieram do Discord
insert into public.filtro_termos (termo, acao)
select t, 'silenciar' from unnest(array['kys', 'loli', 'lolicon', 'mussyr', 'nigga', 'niggas', 'nigger', 'piss', 'retardad0', 'r4t4rd',
  's_e_m_a_t_a', 's_e-m4ta', 's.e_m@ta', 's.e m4ta', 'se mata', 's3 mata', 'semata', 's3m4ta', 'se_ma_ta', 'shota', 'shotacon', 'smt',
  'punheta', 'punheiteiro', 'punheteira', 'siririca', 'bater uma']) t
on conflict (termo) do nothing;
insert into public.filtro_termos (termo, acao)
select t, 'bloquear' from unnest(array['boquete', 'goon', 'goonada', 'goonar', 'p0rn0', 'porno', 'sc4t', 'scat', 'scata', 'scate',
  'scateira', 'scateiro', 'scati', 'scato', 'scatu', 'transar']) t
on conflict (termo) do nothing;

-- Deixa o texto comparável: minúsculas, sem acento e sem as trocas comuns (0→o, 4→a, @→a, 3→e, 1→i, 5→s, 7→t, $→s)
create or replace function public.filtro_norm(t text) returns text
language sql immutable as $$
  select translate(lower(coalesce(t, '')),
    'áàâãäéèêëíìîïóòôõöúùûüç04@31$57',
    'aaaaaeeeeiiiiooooouuuucoaaeisst')
$$;

-- Acha um termo proibido. Junta pedaços vizinhos para pegar "s.e m@t@", "s e m a t a", "se-mata"…
-- O termo precisa bater com palavras inteiras (com ou sem "s" no fim), para não pegar pedaço de outra palavra.
create or replace function public.filtro_achar(p_texto text) returns table (termo text, acao text)
language plpgsql stable security definer set search_path = public as $$
declare toks text[]; n int; i int; j int; junto text; alvo record; maior int;
begin
  toks := array_remove(regexp_split_to_array(public.filtro_norm(p_texto), '[^a-z0-9]+'), '');
  n := coalesce(array_length(toks, 1), 0);
  if n = 0 then return; end if;
  select max(char_length(regexp_replace(public.filtro_norm(f.termo), '[^a-z0-9]', '', 'g'))) into maior from public.filtro_termos f;
  for alvo in
    select f.termo t, f.acao a, regexp_replace(public.filtro_norm(f.termo), '[^a-z0-9]', '', 'g') k
    from public.filtro_termos f order by (f.acao = 'silenciar') desc, (f.termo ~ '[^a-z ]'), char_length(f.termo)
  loop
    if alvo.k = '' then continue; end if;
    for i in 1 .. n loop
      junto := '';
      for j in i .. n loop
        junto := junto || toks[j];
        exit when char_length(junto) > maior + 1;
        if junto = alvo.k or junto = alvo.k || 's' then termo := alvo.t; acao := alvo.a; return next; return; end if;
      end loop;
    end loop;
  end loop;
end $$;

-- ============ 3. AVISOS ============
create table if not exists public.avisos_membro (
  id            bigint generated always as identity primary key,
  perfil        uuid not null references public.perfis (id) on delete cascade,
  quantidade    int not null default 1 check (quantidade between 1 and 3),
  motivo        text not null default '' check (char_length(motivo) <= 400),
  origem        text not null default 'equipe' check (origem in ('filtro', 'equipe')),
  termo         text,
  trecho        text check (char_length(trecho) <= 600),
  onde          text,
  link          text,
  estado        text not null default 'pendente' check (estado in ('pendente', 'valido', 'recusado', 'anulado')),
  criado_em     timestamptz not null default now(),
  proposto_por  uuid references public.perfis (id) on delete set null,
  analisado_por uuid references public.perfis (id) on delete set null,
  analisado_em  timestamptz,
  valido_ate    timestamptz
);
create index if not exists avisos_membro_perfil on public.avisos_membro (perfil, criado_em desc);
create index if not exists avisos_membro_pend on public.avisos_membro (estado) where estado = 'pendente';
alter table public.avisos_membro enable row level security;
drop policy if exists "avisos: equipe e o próprio" on public.avisos_membro;
create policy "avisos: equipe e o próprio" on public.avisos_membro for select
  using (public.eh_equipe() or (perfil = auth.uid() and estado in ('valido', 'anulado')));
grant select on public.avisos_membro to authenticated;
grant all on public.avisos_membro to service_role;

create or replace function public.avisos_ativos(p uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(quantidade), 0)::int from public.avisos_membro where perfil = p and estado = 'valido' and valido_ate > now()
$$;
grant execute on function public.avisos_ativos(uuid) to authenticated;

-- Quem a pessoa pode avisar: ninguém avisa o Narrador; editor só o Narrador avisa.
create or replace function public.pode_avisar(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_equipe() and p is distinct from auth.uid()
     and coalesce((select cargo from public.perfis where id = p) <> 'narrador', false)
     and (public.eh_narrador() or coalesce((select cargo from public.perfis where id = p) <> 'editor', false))
$$;

-- Aplica um aviso: vale 30 dias, silencia 1 h, avisa a pessoa e, com 3 ativos, avisa a equipe para decidir.
create or replace function public.aplicar_aviso(p_id bigint) returns int
language plpgsql security definer set search_path = public as $$
declare a public.avisos_membro; ativos int; nome text;
begin
  update public.avisos_membro set estado = 'valido', analisado_por = auth.uid(), analisado_em = now(), valido_ate = now() + interval '30 days'
   where id = p_id returning * into a;
  insert into public.moderacao (perfil, silenciado_ate, motivo, por) values (a.perfil, now() + interval '1 hour', left('Aviso: ' || a.motivo, 300), auth.uid())
  on conflict (perfil) do update set silenciado_ate = greatest(coalesce(moderacao.silenciado_ate, now()), excluded.silenciado_ate), motivo = excluded.motivo, por = excluded.por, em = now();
  ativos := public.avisos_ativos(a.perfil);
  perform public.notificar(array[a.perfil], 'seguranca',
    '⚠ Você recebeu ' || a.quantidade || case when a.quantidade = 1 then ' Aviso' else ' Avisos' end || ' (' || ativos || ' de 3 ativos)',
    coalesce(nullif(a.motivo, ''), 'Infração das regras.') || ' Vale por 30 dias. Sua conta fica silenciada por 1 hora.', '/conta#avisos');
  if ativos >= 3 then
    select p.nome into nome from public.perfis p where p.id = a.perfil;
    perform public.notificar(array(select id from public.perfis where cargo in ('narrador', 'editor') and id is distinct from auth.uid()), 'automod',
      '🚫 ' || nome || ' chegou a ' || ativos || ' Avisos ativos', 'Decida entre suspender ou banir a conta.', '/equipe/avisos?membro=' || a.perfil);
  end if;
  return ativos;
end $$;
revoke execute on function public.aplicar_aviso(bigint) from public, anon, authenticated;

-- A equipe dá um aviso direto (já analisado)
create or replace function public.dar_aviso(p_perfil uuid, p_quantidade int, p_motivo text) returns int
language plpgsql security definer set search_path = public as $$
declare novo bigint;
begin
  if not public.pode_avisar(p_perfil) then raise exception 'Você não pode dar Avisos a este membro.'; end if;
  if coalesce(btrim(p_motivo), '') = '' then raise exception 'Escreva o motivo (a pessoa vê).'; end if;
  insert into public.avisos_membro (perfil, quantidade, motivo, origem, proposto_por)
  values (p_perfil, greatest(1, least(3, coalesce(p_quantidade, 1))), left(btrim(p_motivo), 400), 'equipe', auth.uid()) returning id into novo;
  return public.aplicar_aviso(novo);
end $$;

-- A equipe analisa o que o filtro pegou: vale (com 1 a 3 avisos) ou não vale
create or replace function public.analisar_aviso(p_id bigint, p_valer boolean, p_quantidade int default 1, p_motivo text default null) returns int
language plpgsql security definer set search_path = public as $$
declare a public.avisos_membro;
begin
  select * into a from public.avisos_membro where id = p_id and estado = 'pendente';
  if not found then raise exception 'Este registro já foi analisado.'; end if;
  if not public.pode_avisar(a.perfil) then raise exception 'Você não pode analisar Avisos deste membro.'; end if;
  if not p_valer then
    update public.avisos_membro set estado = 'recusado', analisado_por = auth.uid(), analisado_em = now() where id = p_id;
    return public.avisos_ativos(a.perfil);
  end if;
  update public.avisos_membro set quantidade = greatest(1, least(3, coalesce(p_quantidade, 1))),
    motivo = left(coalesce(nullif(btrim(p_motivo), ''), motivo), 400) where id = p_id;
  return public.aplicar_aviso(p_id);
end $$;

-- Tirar um aviso dado por engano
create or replace function public.anular_aviso(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare a public.avisos_membro;
begin
  select * into a from public.avisos_membro where id = p_id and estado = 'valido';
  if not found then raise exception 'Aviso não encontrado.'; end if;
  if not public.pode_avisar(a.perfil) then raise exception 'Você não pode mexer nos Avisos deste membro.'; end if;
  update public.avisos_membro set estado = 'anulado', analisado_por = auth.uid(), analisado_em = now() where id = p_id;
  perform public.notificar(array[a.perfil], 'seguranca', '✅ Um Aviso seu foi retirado', 'A moderação retirou o Aviso: ' || coalesce(nullif(a.motivo, ''), 'infração'), '/conta#avisos');
end $$;
revoke execute on function public.dar_aviso(uuid, int, text), public.analisar_aviso(bigint, boolean, int, text), public.anular_aviso(bigint) from public, anon;
grant execute on function public.dar_aviso(uuid, int, text), public.analisar_aviso(bigint, boolean, int, text), public.anular_aviso(bigint) to authenticated;

-- ============ O FILTRO EM AÇÃO ============
-- O site chama antes de enviar: registra para a equipe, silencia 5 min se for o caso e devolve o motivo.
-- (O registro fica salvo mesmo com a mensagem barrada, porque esta função não dá erro.)
create or replace function public.filtro_conferir(p_onde text, p_texto text, p_link text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare achou record; eu uuid := auth.uid(); ja bigint; nome text;
begin
  if eu is null or public.eh_equipe() then return null; end if;
  select * into achou from public.filtro_achar(p_texto) limit 1;
  if achou.termo is null then return null; end if;
  insert into public.avisos_membro (perfil, origem, termo, trecho, onde, link, motivo)
  values (eu, 'filtro', achou.termo, left(p_texto, 600), left(p_onde, 60), left(p_link, 300), 'Termo proibido pelo filtro: ' || achou.termo);
  if achou.acao = 'silenciar' then
    insert into public.moderacao (perfil, silenciado_ate, motivo) values (eu, now() + interval '5 minutes', 'Filtro automático: termo proibido')
    on conflict (perfil) do update set silenciado_ate = greatest(coalesce(moderacao.silenciado_ate, now()), excluded.silenciado_ate), motivo = excluded.motivo, em = now();
  end if;
  -- um aviso só para a equipe até ela abrir a página (os seguintes só mudam o número)
  select p.nome into nome from public.perfis p where p.id = eu;
  select id into ja from public.notificacoes where tipo = 'automod' and not lida and link = '/equipe/avisos' limit 1;
  if ja is not null then
    update public.notificacoes set titulo = '🛡 Filtro: ' || (select count(*) from public.avisos_membro where estado = 'pendente') || ' registros para analisar'
     where tipo = 'automod' and not lida and link = '/equipe/avisos';
  else
    perform public.notificar(array(select id from public.perfis where cargo in ('narrador', 'editor')), 'automod',
      '🛡 Filtro: ' || nome || ' usou um termo proibido', 'No ' || p_onde || '. Veja e decida se vale Aviso.', '/equipe/avisos');
  end if;
  return jsonb_build_object('acao', achou.acao, 'termo', achou.termo,
    'msg', case when achou.acao = 'silenciar'
      then 'Sua mensagem tem um termo proibido pelas regras ("' || achou.termo || '") e não foi enviada. Você ficou silenciado por 5 minutos.'
      else 'Sua mensagem tem um termo proibido pelas regras ("' || achou.termo || '") e não foi enviada.' end);
end $$;
revoke execute on function public.filtro_conferir(text, text, text) from public, anon;
grant execute on function public.filtro_conferir(text, text, text) to authenticated;

-- Garantia no banco: mesmo que alguém pule a conferência do site, a mensagem não entra.
create or replace function public.barrar_termos() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new); t text;
begin
  if public.eh_equipe() then return new; end if;
  t := coalesce(j ->> 'titulo', '') || ' ' || coalesce(j ->> 'texto', '');
  if tg_op = 'UPDATE' and coalesce((to_jsonb(old) ->> 'titulo'), '') || ' ' || coalesce((to_jsonb(old) ->> 'texto'), '') = t then return new; end if;
  if exists (select 1 from public.filtro_achar(t)) then
    raise exception 'Sua mensagem tem um termo proibido pelas regras e não foi enviada.';
  end if;
  return new;
end $$;
drop trigger if exists antes_termos on public.chat_mensagens;
create trigger antes_termos before insert or update of texto on public.chat_mensagens for each row execute function public.barrar_termos();
drop trigger if exists antes_termos on public.comentarios;
create trigger antes_termos before insert or update of texto on public.comentarios for each row execute function public.barrar_termos();
drop trigger if exists antes_termos on public.forum_topicos;
create trigger antes_termos before insert or update of titulo, texto on public.forum_topicos for each row execute function public.barrar_termos();
drop trigger if exists antes_termos on public.forum_comentarios;
create trigger antes_termos before insert or update of texto on public.forum_comentarios for each row execute function public.barrar_termos();

-- O Narrador edita as listas
create or replace function public.salvar_termos_filtro(p_silenciar text[], p_bloquear text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador edita as listas do filtro.'; end if;
  delete from public.filtro_termos;
  insert into public.filtro_termos (termo, acao)
  select distinct on (lower(btrim(t))) lower(btrim(t)), 'silenciar' from unnest(coalesce(p_silenciar, '{}')) t where char_length(btrim(t)) between 2 and 60
  on conflict (termo) do nothing;
  insert into public.filtro_termos (termo, acao)
  select distinct on (lower(btrim(t))) lower(btrim(t)), 'bloquear' from unnest(coalesce(p_bloquear, '{}')) t where char_length(btrim(t)) between 2 and 60
  on conflict (termo) do nothing;
end $$;
revoke execute on function public.salvar_termos_filtro(text[], text[]) from public, anon;
grant execute on function public.salvar_termos_filtro(text[], text[]) to authenticated;

-- Os registros do filtro que ninguém analisou somem depois de 90 dias
do $$ begin perform cron.unschedule('dk-limpa-filtro'); exception when others then null; end $$;
select cron.schedule('dk-limpa-filtro', '23 5 * * *', $$delete from public.avisos_membro where estado in ('pendente', 'recusado') and criado_em < now() - interval '90 days'$$);

notify pgrst, 'reload schema';
