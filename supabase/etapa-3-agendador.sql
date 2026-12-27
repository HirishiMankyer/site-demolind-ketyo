-- =====================================================================
-- Site Demolind Ketyo — Etapa 3 (parte 2): tarefas automáticas
-- Lembretes das sessões e envio dos avisos para o celular.
-- Rode DEPOIS do etapa-3.sql: SQL Editor › New query › colar › Run.
-- =====================================================================

-- ---------- Tarefas automáticas ----------
-- Lembretes a cada 5 minutos e envio para o celular a cada minuto (quando houver aviso pendente).
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function public.chamar_envio_push() returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if exists (
    select 1 from public.notificacoes n
    where not n.push_enviado and n.criada_em > now() - interval '1 day'
      and exists (select 1 from public.push_inscricoes i where i.perfil = n.perfil)
  ) then
    perform net.http_post(
      url := 'https://site-demolind-ketyo.vercel.app/api/push/enviar',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'x-dk-token', (select valor from public.config_interna where chave = 'cron_token')),
      body := '{}'::jsonb
    );
  end if;
end $$;
revoke execute on function public.chamar_envio_push() from public, anon, authenticated;

select cron.schedule('dk-lembretes', '*/5 * * * *', 'select public.gerar_lembretes()');
select cron.schedule('dk-push', '* * * * *', 'select public.chamar_envio_push()');
