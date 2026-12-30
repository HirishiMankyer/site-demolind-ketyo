-- =====================================================================
-- Segurança: aprovação de contas novas e códigos de convite, limites
-- contra flood, suspender/banir e e-mails bloqueados, registro da equipe,
-- modo de emergência, fotos de perfil privadas e limites de arquivo.
-- (rodar depois do avisos-preferencias.sql)
-- =====================================================================

-- ---------- Configuração (uma linha só) ----------
create table if not exists public.seguranca (
  id              int primary key default 1 check (id = 1),
  aprovar_novos   boolean not null default true,      -- conta nova espera aprovação (menos quem usa convite)
  cadastro_aberto boolean not null default true,      -- fechado: só quem tem convite consegue se cadastrar
  modo            text not null default 'normal' check (modo in ('normal', 'escrita_trancada', 'so_equipe')),
  mudado_em       timestamptz not null default now(),
  mudado_por      uuid references public.perfis (id) on delete set null
);
insert into public.seguranca (id) values (1) on conflict (id) do nothing;
alter table public.seguranca enable row level security;
drop policy if exists "segurança: membros leem" on public.seguranca;
create policy "segurança: membros leem" on public.seguranca for select to authenticated using (true);
grant select on public.seguranca to authenticated;
grant all on public.seguranca to service_role;

-- ---------- Situação de cada conta (sem linha = ativa) ----------
create table if not exists public.contas (
  perfil   uuid primary key references public.perfis (id) on delete cascade,
  situacao text not null check (situacao in ('ativo', 'pendente', 'suspenso', 'banido')),
  ate      timestamptz,                 -- suspensão: até quando
  motivo   text check (char_length(motivo) <= 300),
  convite  text,                        -- código usado no cadastro
  por      uuid references public.perfis (id) on delete set null,
  em       timestamptz not null default now()
);
alter table public.contas enable row level security;
drop policy if exists "contas: a pessoa e a equipe" on public.contas;
create policy "contas: a pessoa e a equipe" on public.contas for select to authenticated using (perfil = auth.uid() or public.eh_equipe());
grant select on public.contas to authenticated;
grant all on public.contas to service_role;

create or replace function public.conta_ativa() returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then true
    when public.eh_narrador() then true
    else not exists (select 1 from public.contas k where k.perfil = auth.uid()
                       and (k.situacao in ('pendente', 'banido') or (k.situacao = 'suspenso' and (k.ate is null or k.ate > now()))))
         and (coalesce((select modo from public.seguranca where id = 1), 'normal') <> 'so_equipe' or public.eh_equipe())
  end
$$;
grant execute on function public.conta_ativa() to authenticated;

-- O que o site precisa saber sobre a própria conta (para mostrar a tela de espera/bloqueio)
create or replace function public.minha_situacao() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'situacao', coalesce((select case when k.situacao = 'suspenso' and k.ate is not null and k.ate <= now() then 'ativo' else k.situacao end from public.contas k where k.perfil = auth.uid()), 'ativo'),
    'ate', (select ate from public.contas where perfil = auth.uid()),
    'motivo', (select motivo from public.contas where perfil = auth.uid()),
    'modo', coalesce((select modo from public.seguranca where id = 1), 'normal'),
    'equipe', public.eh_equipe())
$$;
grant execute on function public.minha_situacao() to authenticated;

-- Para a página de cadastro (sem login)
create or replace function public.situacao_cadastro() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('aberto', coalesce(cadastro_aberto, true), 'aprovacao', coalesce(aprovar_novos, true)) from public.seguranca where id = 1
$$;
grant execute on function public.situacao_cadastro() to anon, authenticated;

-- ---------- Toda tabela: conta pendente, suspensa, banida (ou site só da equipe) não lê nem escreve ----------
do $$
declare t text;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
             and c.relname not in ('seguranca', 'contas', 'perfis', 'config_interna') loop
    execute format('drop policy if exists "conta ativa" on public.%I', t);
    execute format('create policy "conta ativa" on public.%I as restrictive for all to authenticated using ((select public.conta_ativa())) with check ((select public.conta_ativa()))', t);
  end loop;
end $$;
-- o próprio perfil continua visível (para a tela de espera), mas não muda
drop policy if exists "conta ativa (ver)" on public.perfis;
create policy "conta ativa (ver)" on public.perfis as restrictive for select to authenticated using (id = auth.uid() or (select public.conta_ativa()));
drop policy if exists "conta ativa (mudar)" on public.perfis;
create policy "conta ativa (mudar)" on public.perfis as restrictive for update to authenticated using ((select public.conta_ativa())) with check ((select public.conta_ativa()));

-- ---------- Limites contra flood ----------
create table if not exists public.limites_uso (
  perfil uuid not null,
  balde  text not null,
  minuto timestamptz not null,
  n      int not null default 0,
  primary key (perfil, balde, minuto)
);
alter table public.limites_uso enable row level security;
grant all on public.limites_uso to service_role;

-- Antes de gravar: conta ativa, modo de emergência e limite por minuto (a equipe não tem limite)
create or replace function public.guarda_escrita() returns trigger
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); modo text; v_balde text; lim int; total int;
begin
  if eu is null then return coalesce(new, old); end if;
  if not public.conta_ativa() then raise exception 'Sua conta não pode fazer isso agora.'; end if;
  if tg_op <> 'INSERT' or public.eh_equipe() then return coalesce(new, old); end if;
  modo := coalesce((select s.modo from public.seguranca s where s.id = 1), 'normal');
  if modo = 'escrita_trancada' and (tg_table_name in ('chat_mensagens', 'chat_reacoes', 'chat_conversas', 'comentarios', 'enquete_opcoes')
      or (tg_table_name = 'mensagens' and to_jsonb(new) ->> 'canal' = 'sc')) then
    raise exception 'A equipe trancou a escrita por enquanto. Volte daqui a pouco.';
  end if;
  if tg_table_name = 'mensagens' and to_jsonb(new) ->> 'tipo' in ('marca', 'sistema') then return new; end if;
  v_balde := case tg_table_name when 'denuncias' then 'denuncia' when 'enquete_votos' then 'voto' when 'chat_reacoes' then 'reacao'
                              when 'chat_conversas' then 'conversa' when 'enquete_opcoes' then 'opcao' else 'mensagem' end;
  lim := case v_balde when 'denuncia' then 3 when 'voto' then 30 when 'reacao' then 40 when 'conversa' then 5 when 'opcao' then 5 else 20 end;
  insert into public.limites_uso (perfil, balde, minuto, n) values (eu, v_balde, date_trunc('minute', now()), 1)
  on conflict (perfil, balde, minuto) do update set n = limites_uso.n + 1 returning n into total;
  if total > lim then raise exception 'Calma! Você está enviando rápido demais. Espere um minuto e tente de novo.'; end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['chat_mensagens', 'chat_reacoes', 'chat_conversas', 'mensagens', 'comentarios', 'denuncias', 'enquete_opcoes', 'enquete_votos', 'publicacoes', 'edicoes', 'objecoes'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists a_guarda_escrita on public.%I', t);
      execute format('create trigger a_guarda_escrita before insert or update on public.%I for each row execute function public.guarda_escrita()', t);
    end if;
  end loop;
end $$;
select cron.schedule('dk-limpa-limites', '*/30 * * * *', $$delete from public.limites_uso where minuto < now() - interval '10 minutes'$$);

-- Arquivos: conta ativa e no máximo 30 envios a cada 10 minutos (a equipe não tem limite)
create or replace function public.pode_enviar_arquivo() returns boolean
language sql stable security definer set search_path = public, storage as $$
  select public.conta_ativa() and (public.eh_equipe()
    or (select count(*) from storage.objects o where o.owner = auth.uid() and o.created_at > now() - interval '10 minutes') < 30)
$$;
grant execute on function public.pode_enviar_arquivo() to authenticated;
drop policy if exists "envios: conta ativa e limite" on storage.objects;
create policy "envios: conta ativa e limite" on storage.objects as restrictive for insert to authenticated with check (public.pode_enviar_arquivo());

-- Tamanho e tipo dos arquivos por pasta
update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'] where id = 'fotos';
update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'] where id = 'chat';
update storage.buckets set file_size_limit = 52428800 where id in ('wiki', 'capitulos', 'extras');

-- ---------- Fotos de perfil: só membros logados veem ----------
update storage.buckets set public = false where id = 'fotos';
drop policy if exists "fotos: todos leem" on storage.objects;
drop policy if exists "fotos: membros leem" on storage.objects;
create policy "fotos: membros leem" on storage.objects for select to authenticated using (bucket_id = 'fotos');
-- o endereço público antigo passa a ser servido pelo próprio site (que exige login)
update public.perfis set foto_url = '/api/avatar/' || substring(foto_url from '/fotos/(.*)$')
where foto_url like '%/storage/v1/object/public/fotos/%';

-- ---------- E-mails bloqueados ----------
create table if not exists public.emails_bloqueados (
  padrao text primary key check (padrao = lower(padrao) and char_length(padrao) between 3 and 200),  -- "nome@site.com" ou "@site.com"
  motivo text check (char_length(motivo) <= 300),
  por    uuid references public.perfis (id) on delete set null,
  em     timestamptz not null default now()
);
alter table public.emails_bloqueados enable row level security;
drop policy if exists "bloqueios: a equipe" on public.emails_bloqueados;
create policy "bloqueios: a equipe" on public.emails_bloqueados for select to authenticated using (public.eh_equipe());
grant select on public.emails_bloqueados to authenticated;
grant all on public.emails_bloqueados to service_role;

create or replace function public.email_bloqueado(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.emails_bloqueados b where b.padrao = lower(btrim(p_email)) or (b.padrao like '@%' and lower(btrim(p_email)) like '%' || b.padrao))
$$;
revoke execute on function public.email_bloqueado(text) from public, anon, authenticated;

-- ---------- Códigos de convite ----------
create table if not exists public.convites (
  codigo     text primary key,
  nota       text check (char_length(nota) <= 120),
  usos_max   int check (usos_max between 1 and 1000),   -- vazio = sem limite
  usos       int not null default 0,
  expira_em  timestamptz,
  ativo      boolean not null default true,
  criado_por uuid references public.perfis (id) on delete set null,
  criado_em  timestamptz not null default now()
);
alter table public.convites enable row level security;
drop policy if exists "convites: a equipe" on public.convites;
create policy "convites: a equipe" on public.convites for select to authenticated using (public.eh_equipe());
grant select on public.convites to authenticated;
grant all on public.convites to service_role;

create or replace function public.convite_ok(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.convites where codigo = upper(btrim(coalesce(p, ''))) and ativo
                   and (expira_em is null or expira_em > now()) and (usos_max is null or usos < usos_max))
$$;
revoke execute on function public.convite_ok(text) from public, anon, authenticated;

create or replace function public.criar_convite(p_usos int, p_dias int, p_nota text) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.eh_equipe() then raise exception 'Só a equipe cria convites.'; end if;
  loop
    c := 'DK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.convites where codigo = c);
  end loop;
  insert into public.convites (codigo, nota, usos_max, expira_em, criado_por)
  values (c, nullif(left(btrim(coalesce(p_nota, '')), 120), ''), nullif(p_usos, 0), case when coalesce(p_dias, 0) > 0 then now() + make_interval(days => p_dias) end, auth.uid());
  return c;
end $$;
create or replace function public.desativar_convite(p_codigo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then raise exception 'Só a equipe.'; end if;
  update public.convites set ativo = false where codigo = p_codigo;
end $$;
revoke execute on function public.criar_convite(int, int, text) from public, anon;
revoke execute on function public.desativar_convite(text) from public, anon;
grant execute on function public.criar_convite(int, int, text) to authenticated;
grant execute on function public.desativar_convite(text) to authenticated;

-- Para o cadastro avisar antes de tentar (não diz se o e-mail está bloqueado, só que não dá)
create or replace function public.pode_cadastrar(p_email text, p_convite text) returns text
language plpgsql stable security definer set search_path = public as $$
declare cfg public.seguranca;
begin
  select * into cfg from public.seguranca where id = 1;
  if public.email_bloqueado(p_email) then return 'Este e-mail não pode se cadastrar no site.'; end if;
  if nullif(btrim(coalesce(p_convite, '')), '') is not null and not public.convite_ok(p_convite) then return 'Este código de convite não vale (confira, ou peça outro à equipe).'; end if;
  if not coalesce(cfg.cadastro_aberto, true) and not public.convite_ok(p_convite) then return 'Os cadastros estão fechados no momento. Só dá para entrar com um código de convite.'; end if;
  return null;
end $$;
grant execute on function public.pode_cadastrar(text, text) to anon, authenticated;

-- No banco: barra o cadastro de e-mail bloqueado ou com cadastros fechados
create or replace function public.antes_de_cadastrar() returns trigger
language plpgsql security definer set search_path = public as $$
declare motivo text;
begin
  if not exists (select 1 from public.perfis where cargo = 'narrador') then return new; end if; -- a primeira conta (o Narrador)
  motivo := public.pode_cadastrar(new.email, new.raw_user_meta_data ->> 'convite');
  if motivo is not null then raise exception '%', motivo; end if;
  return new;
end $$;
drop trigger if exists a_antes_de_cadastrar on auth.users;
create trigger a_antes_de_cadastrar before insert on auth.users for each row execute function public.antes_de_cadastrar();

-- Perfil novo: com convite entra direto; sem convite espera aprovação (se estiver ligado)
create or replace function public.situacao_do_novo() returns trigger
language plpgsql security definer set search_path = public as $$
declare conv text; cfg public.seguranca;
begin
  if new.cargo = 'narrador' then return null; end if;
  select upper(btrim(raw_user_meta_data ->> 'convite')) into conv from auth.users where id = new.id;
  select * into cfg from public.seguranca where id = 1;
  if conv is not null and public.convite_ok(conv) then
    update public.convites set usos = usos + 1 where codigo = conv;
    insert into public.contas (perfil, situacao, convite) values (new.id, 'ativo', conv) on conflict (perfil) do nothing;
  elsif coalesce(cfg.aprovar_novos, true) then
    insert into public.contas (perfil, situacao) values (new.id, 'pendente') on conflict (perfil) do nothing;
    perform public.notificar(array(select id from public.perfis where cargo in ('narrador', 'editor')), 'conta_nova',
      'Conta nova esperando aprovação: ' || new.nome, 'Aprove ou recuse em Equipe › Membros.', '/equipe/membros?aba=pendentes');
  end if;
  return null;
end $$;
drop trigger if exists depois_perfil_novo on public.perfis;
create trigger depois_perfil_novo after insert on public.perfis for each row execute function public.situacao_do_novo();

-- ---------- Aprovar, suspender, banir, reativar ----------
create or replace function public.pode_moderar(p_alvo uuid) returns void
language plpgsql stable security definer set search_path = public as $$
declare c public.cargo := (select cargo from public.perfis where id = p_alvo);
begin
  if not public.eh_equipe() then raise exception 'Só a equipe.'; end if;
  if c is null then raise exception 'Membro não encontrado.'; end if;
  if c = 'narrador' then raise exception 'O Narrador não pode ser suspenso nem banido.'; end if;
  if c = 'editor' and not public.eh_narrador() then raise exception 'Só o Narrador mexe na conta de um editor.'; end if;
  if p_alvo = auth.uid() then raise exception 'Você não pode fazer isso com a própria conta.'; end if;
end $$;
revoke execute on function public.pode_moderar(uuid) from public, anon, authenticated;

create or replace function public.aprovar_conta(p_perfil uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pode_moderar(p_perfil);
  update public.contas set situacao = 'ativo', ate = null, motivo = null, por = auth.uid(), em = now() where perfil = p_perfil and situacao = 'pendente';
  if not found then raise exception 'Esta conta não está esperando aprovação.'; end if;
  perform public.notificar(array[p_perfil], 'conta', '✅ Sua conta foi aprovada', 'Boas-vindas ao Demolind Ketyo!', '/');
end $$;

create or replace function public.suspender_conta(p_perfil uuid, p_horas int, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pode_moderar(p_perfil);
  if coalesce(p_horas, 0) < 1 or p_horas > 24 * 365 then raise exception 'Escolha de 1 hora a 1 ano.'; end if;
  insert into public.contas (perfil, situacao, ate, motivo, por) values (p_perfil, 'suspenso', now() + make_interval(hours => p_horas), left(p_motivo, 300), auth.uid())
  on conflict (perfil) do update set situacao = 'suspenso', ate = excluded.ate, motivo = excluded.motivo, por = excluded.por, em = now();
end $$;

create or replace function public.banir_conta(p_perfil uuid, p_motivo text, p_bloquear_email boolean) returns void
language plpgsql security definer set search_path = public as $$
declare mail text;
begin
  perform public.pode_moderar(p_perfil);
  if not public.eh_narrador() then raise exception 'Só o Narrador bane.'; end if;
  insert into public.contas (perfil, situacao, ate, motivo, por) values (p_perfil, 'banido', null, left(p_motivo, 300), auth.uid())
  on conflict (perfil) do update set situacao = 'banido', ate = null, motivo = excluded.motivo, por = excluded.por, em = now();
  if p_bloquear_email then
    select lower(email) into mail from auth.users where id = p_perfil;
    if mail is not null then insert into public.emails_bloqueados (padrao, motivo, por) values (mail, left(p_motivo, 300), auth.uid()) on conflict (padrao) do nothing; end if;
  end if;
end $$;

create or replace function public.reativar_conta(p_perfil uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pode_moderar(p_perfil);
  if exists (select 1 from public.contas where perfil = p_perfil and situacao = 'banido') and not public.eh_narrador() then raise exception 'Só o Narrador tira um banimento.'; end if;
  update public.contas set situacao = 'ativo', ate = null, motivo = null, por = auth.uid(), em = now() where perfil = p_perfil;
end $$;

create or replace function public.bloquear_email(p_padrao text, p_motivo text, p_bloquear boolean) returns void
language plpgsql security definer set search_path = public as $$
declare x text := lower(btrim(coalesce(p_padrao, '')));
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  if p_bloquear then
    if x !~ '^([^@\s]+)?@[^@\s]+\.[^@\s]+$' then raise exception 'Use um e-mail (nome@site.com) ou um domínio inteiro (@site.com).'; end if;
    insert into public.emails_bloqueados (padrao, motivo, por) values (x, left(p_motivo, 300), auth.uid()) on conflict (padrao) do update set motivo = excluded.motivo;
  else
    delete from public.emails_bloqueados where padrao = x;
  end if;
end $$;

create or replace function public.mudar_seguranca(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador muda isso.'; end if;
  update public.seguranca set
    aprovar_novos = coalesce((p ->> 'aprovar_novos')::boolean, aprovar_novos),
    cadastro_aberto = coalesce((p ->> 'cadastro_aberto')::boolean, cadastro_aberto),
    modo = coalesce(p ->> 'modo', modo),
    mudado_em = now(), mudado_por = auth.uid()
  where id = 1;
end $$;

do $$
declare f text;
begin
  foreach f in array array['aprovar_conta(uuid)', 'suspender_conta(uuid, int, text)', 'banir_conta(uuid, text, boolean)', 'reativar_conta(uuid)', 'bloquear_email(text, text, boolean)', 'mudar_seguranca(jsonb)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- ---------- Registro das ações da equipe ----------
create table if not exists public.registro_equipe (
  id     bigint generated always as identity primary key,
  em     timestamptz not null default now(),
  quem   uuid references public.perfis (id) on delete set null,
  tabela text not null,
  op     text not null,
  alvo   text,
  dono   uuid,                -- de quem era o item (autor, membro)
  mudou  jsonb               -- { campo: [antes, depois] }
);
create index if not exists registro_equipe_em on public.registro_equipe (em desc);
alter table public.registro_equipe enable row level security;
drop policy if exists "registro: só o Narrador" on public.registro_equipe;
create policy "registro: só o Narrador" on public.registro_equipe for select to authenticated using (public.eh_narrador());
grant select on public.registro_equipe to authenticated;
grant all on public.registro_equipe to service_role;

create or replace function public.registrar_mudanca() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  n jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  o jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  r jsonb := coalesce(n, o);
  campos text[] := tg_argv;   -- campos que interessam (vazio = todos)
  mudou jsonb := '{}';
  k text;
  dono uuid;
begin
  if eu is null then return null; end if;
  dono := coalesce(nullif(r ->> 'autor', ''), nullif(r ->> 'perfil', ''), nullif(r ->> 'jogador', ''), case when tg_table_name = 'perfis' then nullif(r ->> 'id', '') end)::uuid;
  -- mensagens e perfis: só quando é a equipe mexendo no que é de outra pessoa
  if tg_table_name in ('mensagens', 'chat_mensagens', 'comentarios', 'perfis') and (dono = eu or not public.eh_equipe()) then return null; end if;
  for k in select key from jsonb_each(coalesce(n, o)) loop
    if cardinality(campos) > 0 and not k = any(campos) then continue; end if;
    if tg_op = 'UPDATE' and (n -> k) is not distinct from (o -> k) then continue; end if;
    mudou := mudou || jsonb_build_object(k, jsonb_build_array(left((o -> k)::text, 160), left((n -> k)::text, 160)));
  end loop;
  if tg_op = 'UPDATE' and mudou = '{}' then return null; end if;
  insert into public.registro_equipe (quem, tabela, op, alvo, dono, mudou)
  values (eu, tg_table_name, tg_op, coalesce(r ->> 'id', r ->> 'slug', r ->> 'codigo', r ->> 'perfil', r ->> 'padrao'), dono, mudou);
  return null;
end $$;

do $$
declare x record;
begin
  for x in select * from (values
    ('perfis', 'insert or update or delete', array['cargo', 'nome', 'nome_travado', 'protagonistas', 'no_rpg_desde', 'descricao', 'foto_url']),
    ('contas', 'insert or update or delete', array[]::text[]),
    ('moderacao', 'insert or update or delete', array[]::text[]),
    ('convites', 'insert or update or delete', array['codigo', 'nota', 'usos_max', 'expira_em', 'ativo']),
    ('emails_bloqueados', 'insert or update or delete', array[]::text[]),
    ('seguranca', 'update', array['aprovar_novos', 'cadastro_aberto', 'modo']),
    ('capitulos', 'insert or update or delete', array['rpg', 'numero', 'titulo', 'apagado_em', 'revisado', 'versao_atual']),
    ('capitulo_versoes', 'insert or update or delete', array['numero', 'nome_arquivo', 'apagada_em']),
    ('mensagens', 'update or delete', array['apagada', 'texto']),
    ('chat_mensagens', 'update or delete', array['apagada', 'texto', 'fixada_em']),
    ('comentarios', 'update or delete', array['apagado', 'texto']),
    ('publicacoes', 'insert or update or delete', array['canal', 'titulo', 'numero', 'personagem', 'tema', 'apagada', 'encerrada_em', 'fecha_em']),
    ('wiki_paginas', 'insert or update or delete', array['nome', 'estado', 'versao_atual', 'categoria']),
    ('protagonistas', 'insert or update or delete', array['nome', 'rpg', 'jogador', 'ativo']),
    ('denuncias', 'update', array['status']),
    ('site_textos', 'insert or update or delete', array['chave'])
  ) as t(tabela, ops, campos) loop
    if to_regclass('public.' || x.tabela) is not null then
      execute format('drop trigger if exists z_registrar on public.%I', x.tabela);
      execute format('create trigger z_registrar after %s on public.%I for each row execute function public.registrar_mudanca(%s)',
        x.ops, x.tabela, coalesce((select string_agg(quote_literal(c), ', ') from unnest(x.campos) c), ''));
    end if;
  end loop;
end $$;
select cron.schedule('dk-limpa-registro', '13 5 * * *', $$delete from public.registro_equipe where em < now() - interval '1 year'$$);

-- ---------- Para a cópia de segurança: todas as tabelas (menos as chaves internas) ----------
create or replace function public.tabelas_do_backup() returns text[]
language sql stable security definer set search_path = public as $$
  select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relname not in ('config_interna', 'push_inscricoes', 'limites_uso')
$$;
revoke execute on function public.tabelas_do_backup() from public, anon, authenticated;
grant execute on function public.tabelas_do_backup() to service_role;

notify pgrst, 'reload schema';
