-- =====================================================================
-- Sincronização das wikis com uma pasta do Google Drive
-- =====================================================================
create table if not exists public.drive_arquivos (
  arquivo_id      text primary key,          -- id do arquivo no Google Drive
  nome            text not null,
  slug            text,
  md5             text,
  modificado_em   timestamptz,
  sincronizado_em timestamptz,
  versao          int,
  situacao        text not null default 'ok', -- ok | importado | novo | erro | ignorado
  erro            text
);
alter table public.drive_arquivos enable row level security;
drop policy if exists "drive: equipe lê" on public.drive_arquivos;
create policy "drive: equipe lê" on public.drive_arquivos for select using (public.eh_equipe());
grant select on public.drive_arquivos to authenticated;
grant all on public.drive_arquivos to service_role;

create extension if not exists pg_net with schema extensions;
create or replace function public.chamar_drive() returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://site-demolind-ketyo.vercel.app/api/drive/sincronizar',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-dk-token', (select valor from public.config_interna where chave = 'cron_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end $$;
revoke execute on function public.chamar_drive() from public, anon, authenticated;

-- A cada 10 minutos
select cron.schedule('dk-drive', '*/10 * * * *', 'select public.chamar_drive()');
notify pgrst, 'reload schema';
