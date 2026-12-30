-- =====================================================================
-- Lixeira: capítulos e versões revisadas apagados ficam guardados e podem
-- voltar com tudo (mensagens, chats, comentários, vistos, datas…).
-- Só o Narrador vê a lixeira e restaura ou apaga de vez.
-- (rodar depois do wiki-datas-e-apagadas.sql)
-- =====================================================================

alter table public.capitulos add column if not exists apagado_em timestamptz;
alter table public.capitulos add column if not exists apagado_por uuid references public.perfis (id) on delete set null;
alter table public.capitulo_versoes add column if not exists apagada_em timestamptz;
alter table public.capitulo_versoes add column if not exists apagada_por uuid references public.perfis (id) on delete set null;
alter table public.capitulo_versoes add column if not exists era_atual boolean not null default false;

-- quem está na lixeira some do site para todos (a lixeira lê pelas funções abaixo)
drop policy if exists "capítulos: fora da lixeira" on public.capitulos;
create policy "capítulos: fora da lixeira" on public.capitulos as restrictive for select using (apagado_em is null);
drop policy if exists "versões: fora da lixeira" on public.capitulo_versoes;
create policy "versões: fora da lixeira" on public.capitulo_versoes as restrictive for select using (apagada_em is null);

-- "Excluir capítulo" agora manda para a lixeira (nada é perdido)
create or replace function public.excluir_capitulo(p_id bigint) returns text[]
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador exclui capítulos.'; end if;
  update public.capitulos set apagado_em = now(), apagado_por = auth.uid() where id = p_id and apagado_em is null;
  if not found then raise exception 'Capítulo não encontrado.'; end if;
  return '{}';   -- nenhum arquivo é apagado do Storage enquanto estiver na lixeira
end $$;

-- Excluir uma versão revisada: vai para a lixeira; se era a atual, passa a valer a anterior
create or replace function public.excluir_versao_capitulo(p_capitulo bigint, p_numero int) returns text
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; outra int;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  select * into c from public.capitulos where id = p_capitulo for update;
  if not exists (select 1 from public.capitulo_versoes where capitulo = p_capitulo and numero = p_numero and apagada_em is null) then raise exception 'Versão não encontrada.'; end if;
  select max(numero) into outra from public.capitulo_versoes where capitulo = p_capitulo and numero <> p_numero and apagada_em is null;
  if outra is null and c.tipo = 'narracao' then raise exception 'É a única versão deste capítulo de narração. Para tirá-lo da Biblioteca, exclua o capítulo.'; end if;
  update public.capitulo_versoes set apagada_em = now(), apagada_por = auth.uid(), era_atual = (c.versao_atual = p_numero)
  where capitulo = p_capitulo and numero = p_numero;
  if c.versao_atual = p_numero then
    update public.capitulos set versao_atual = outra, revisado = outra is not null where id = p_capitulo;
  end if;
  return null;
end $$;

-- O que está na lixeira
create or replace function public.lixeira()
returns table (tipo text, id bigint, numero int, titulo text, rpg text, gaiden_de text, estado text, apagado_em timestamptz, apagado_por uuid, mensagens int, comentarios int, versoes int)
language sql stable security definer set search_path = public as $$
  select 'capitulo', c.id, c.numero, c.titulo, c.rpg, c.gaiden_de, c.estado::text, c.apagado_em, c.apagado_por,
         (select count(*)::int from public.mensagens m where m.capitulo = c.id),
         (select count(*)::int from public.comentarios k where k.alvo_tipo = 'capitulo' and k.alvo = c.id::text),
         (select count(*)::int from public.capitulo_versoes v where v.capitulo = c.id)
  from public.capitulos c where c.apagado_em is not null and public.eh_narrador()
  union all
  select 'versao', v.capitulo, v.numero, c.titulo, c.rpg, c.gaiden_de, null, v.apagada_em, v.apagada_por, null, null, null
  from public.capitulo_versoes v join public.capitulos c on c.id = v.capitulo
  where v.apagada_em is not null and c.apagado_em is null and public.eh_narrador()
  order by 8 desc
$$;
revoke execute on function public.lixeira() from public, anon;
grant execute on function public.lixeira() to authenticated;

-- Restaurar: volta exatamente como estava
create or replace function public.restaurar_da_lixeira(p_tipo text, p_id bigint, p_numero int default null) returns void
language plpgsql security definer set search_path = public as $$
declare c public.capitulos; v public.capitulo_versoes;
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador restaura.'; end if;
  if p_tipo = 'capitulo' then
    update public.capitulos set apagado_em = null, apagado_por = null where id = p_id and apagado_em is not null;
    if not found then raise exception 'Não está na lixeira.'; end if;
  elsif p_tipo = 'versao' then
    select * into v from public.capitulo_versoes where capitulo = p_id and numero = p_numero and apagada_em is not null;
    if not found then raise exception 'Não está na lixeira.'; end if;
    update public.capitulo_versoes set apagada_em = null, apagada_por = null, era_atual = false where capitulo = p_id and numero = p_numero;
    select * into c from public.capitulos where id = p_id;
    -- se era a versão atual (ou o capítulo ficou sem nenhuma), volta a ser a atual
    if v.era_atual or c.versao_atual is null or c.versao_atual < p_numero then
      update public.capitulos set versao_atual = p_numero, revisado = true where id = p_id;
    end if;
  else raise exception 'Tipo inválido.'; end if;
end $$;
revoke execute on function public.restaurar_da_lixeira(text, bigint, int) from public, anon;
grant execute on function public.restaurar_da_lixeira(text, bigint, int) to authenticated;

-- Apagar de vez (sem volta). Devolve os arquivos para tirar do Storage.
create or replace function public.apagar_de_vez(p_tipo text, p_id bigint, p_numero int default null) returns text[]
language plpgsql security definer set search_path = public as $$
declare arquivos text[];
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  if p_tipo = 'capitulo' then
    select coalesce(array_agg(arquivo), '{}') into arquivos from public.capitulo_versoes where capitulo = p_id;
    delete from public.comentarios where alvo_tipo = 'capitulo' and alvo = p_id::text;
    delete from public.capitulos where id = p_id and apagado_em is not null;
    if not found then raise exception 'Não está na lixeira.'; end if;
  elsif p_tipo = 'versao' then
    select array_agg(arquivo) into arquivos from public.capitulo_versoes where capitulo = p_id and numero = p_numero and apagada_em is not null;
    delete from public.capitulo_versoes where capitulo = p_id and numero = p_numero and apagada_em is not null;
    if not found then raise exception 'Não está na lixeira.'; end if;
  else raise exception 'Tipo inválido.'; end if;
  return coalesce(arquivos, '{}');
end $$;
revoke execute on function public.apagar_de_vez(text, bigint, int) from public, anon;
grant execute on function public.apagar_de_vez(text, bigint, int) to authenticated;
notify pgrst, 'reload schema';
