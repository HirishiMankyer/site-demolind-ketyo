-- =====================================================================
-- Avisos das ações ao vivo (A.N. do Narrador e A.P. dos protagonistas)
-- Só para quem ligar a opção em Notificações. Os avisos não enchem o sino:
-- vão direto para o celular/computador e são apagados depois de 1 dia.
-- =====================================================================
create or replace function public.avisar_acao_ao_vivo() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  c public.capitulos;
  quem text;
  local_cap text;
  n int;
begin
  if new.canal <> 'cena' or new.tipo not in ('an', 'ap') then return new; end if;
  select * into c from public.capitulos where id = new.capitulo;
  if not found or c.estado = 'encerrado' then return new; end if;
  quem := case when new.tipo = 'an' then 'Narrador' else coalesce(new.personagem, public.nome_de(new.autor)) end;
  local_cap := 'na sessão · ' || public.rotulo_rpg(c.rpg, c.gaiden_de) || ' cap. ' || c.numero;
  insert into public.notificacoes (perfil, tipo, titulo, texto, link, lida)
  select p.id, 'acao_sessao',
         '🔴 Ao vivo · ' || public.rotulo_rpg(c.rpg, c.gaiden_de) || ' · Capítulo ' || c.numero,
         quem || ': ' || left(regexp_replace(new.texto, '[*_]+', '', 'g'), 160) || case when char_length(new.texto) > 160 then '…' else '' end,
         '/sessoes/' || c.id, true
  from public.perfis p
  where coalesce((p.avisos ->> 'acao_sessao')::boolean, false)
    and p.id is distinct from new.autor
    -- quem já está com o capítulo aberto não precisa do aviso
    and not exists (select 1 from public.presenca s where s.id = p.id and s.local = local_cap and s.visto_em > now() - interval '2 minutes');
  get diagnostics n = row_count;
  if n > 0 then
    begin perform public.chamar_envio_push(); exception when others then null; end;
  end if;
  return new;
end $$;

drop trigger if exists depois_de_acao_ao_vivo on public.mensagens;
create trigger depois_de_acao_ao_vivo after insert on public.mensagens
  for each row execute function public.avisar_acao_ao_vivo();

-- Limpeza: avisos de ação ao vivo com mais de 1 dia
select cron.schedule('dk-limpa-acoes', '17 * * * *', $$delete from public.notificacoes where tipo = 'acao_sessao' and criada_em < now() - interval '1 day'$$);
notify pgrst, 'reload schema';
