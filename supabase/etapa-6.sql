-- =====================================================================
-- Site Demolind Ketyo — Etapa 6: cópia de segurança diária e estatísticas
-- Rode no SQL Editor (New query › colar › Run).
-- =====================================================================

-- ---------- Cópias de segurança ----------
-- Pasta privada: só o servidor do site grava e lê (o Narrador baixa por link temporário).
insert into storage.buckets (id, name, public) values ('backups', 'backups', false) on conflict (id) do nothing;

create extension if not exists pg_net with schema extensions;
create or replace function public.chamar_backup() returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://site-demolind-ketyo.vercel.app/api/backup',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-dk-token', (select valor from public.config_interna where chave = 'cron_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end $$;
revoke execute on function public.chamar_backup() from public, anon, authenticated;

-- Todo dia às 4h da manhã (Brasília) = 7h UTC
select cron.schedule('dk-backup', '0 7 * * *', 'select public.chamar_backup()');

-- ---------- Estatísticas (só a equipe) ----------
create or replace function public.estatisticas_gerais(p_desde timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.eh_equipe() then raise exception 'Apenas a equipe.'; end if;
  select jsonb_build_object(
    'membros', (select coalesce(jsonb_object_agg(cargo, n), '{}') from (select cargo::text, count(*) n from public.perfis group by cargo) x),
    'novos_membros', (select count(*) from public.perfis where criado_em >= p_desde),
    'capitulos', (select count(*) from public.capitulos),
    'capitulos_periodo', (select count(*) from public.capitulos where criado_em >= p_desde),
    'mensagens_periodo', (select count(*) from public.mensagens where criada_em >= p_desde and tipo in ('an', 'ap', 'texto')),
    'jogadores', (select coalesce(jsonb_agg(j order by j->>'capitulos' desc), '[]') from (
        select jsonb_build_object(
          'id', p.id, 'nome', p.nome,
          'capitulos', (select count(*) from public.capitulos c where c.criado_em >= p_desde and exists (select 1 from jsonb_array_elements(c.protagonistas) x where (x->>'perfil')::uuid = p.id)),
          'aps', (select count(*) from public.mensagens m where m.autor = p.id and m.tipo = 'ap' and not m.desfeita and m.criada_em >= p_desde),
          'dados', (select count(*) from public.mensagens m where m.autor = p.id and m.tipo = 'dado' and m.criada_em >= p_desde),
          'ultimo', (select max(c.criado_em) from public.capitulos c where exists (select 1 from jsonb_array_elements(c.protagonistas) x where (x->>'perfil')::uuid = p.id))
        ) j from public.perfis p where cardinality(p.protagonistas) > 0 or p.cargo = 'jogador'
      ) y),
    'chat', (select coalesce(jsonb_agg(jsonb_build_object('id', autor, 'nome', public.nome_de(autor), 'n', n) order by n desc), '[]') from (
        select autor, count(*) n from public.mensagens where canal = 'sc' and tipo = 'texto' and criada_em >= p_desde and autor is not null group by autor order by n desc limit 10) z),
    'leitores', (select coalesce(jsonb_agg(jsonb_build_object('id', perfil, 'nome', public.nome_de(perfil), 'inteiras', inteiras, 'paginas', paginas, 'minutos', minutos) order by inteiras desc, minutos desc), '[]') from (
        select perfil, count(*) filter (where inteira) inteiras, count(*) paginas, round(sum(segundos) / 60.0) minutos
        from public.leituras where atualizado_em >= p_desde group by perfil order by 2 desc, 4 desc limit 10) w),
    'wikis', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'n', n) order by n desc), '[]') from (
        select slug, count(*) n from public.visitas where em >= p_desde group by slug order by n desc limit 10) v),
    'por_dia', (select coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'visitas', vis, 'mensagens', msg) order by dia), '[]') from (
        select d::date dia,
               (select count(*) from public.visitas where (em at time zone 'America/Sao_Paulo')::date = d::date) vis,
               (select count(*) from public.mensagens where tipo in ('an', 'ap', 'texto') and (criada_em at time zone 'America/Sao_Paulo')::date = d::date) msg
        from generate_series(greatest(p_desde, now() - interval '60 days') at time zone 'America/Sao_Paulo', now() at time zone 'America/Sao_Paulo', interval '1 day') d) dd)
  ) into r;
  return r;
end $$;
revoke execute on function public.estatisticas_gerais(timestamptz) from public, anon;
grant execute on function public.estatisticas_gerais(timestamptz) to authenticated;
notify pgrst, 'reload schema';
