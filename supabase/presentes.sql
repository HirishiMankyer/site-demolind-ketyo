-- =====================================================================
-- Protagonistas presentes em cada capítulo (para a busca da Biblioteca)
-- Só valem nomes cadastrados na aba Protagonistas (atuais ou ex).
-- =====================================================================
alter table public.capitulos add column if not exists presentes text[] not null default '{}';

-- capítulos que já existem: os protagonistas da sessão contam como presentes
update public.capitulos c set presentes = coalesce((select array_agg(p ->> 'nome') from jsonb_array_elements(c.protagonistas) p), '{}')
where cardinality(c.presentes) = 0 and jsonb_array_length(c.protagonistas) > 0;

create or replace function public.conferir_presentes() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if tg_op = 'INSERT' and cardinality(new.presentes) = 0 and jsonb_array_length(coalesce(new.protagonistas, '[]')) > 0 then
    new.presentes := (select array_agg(p ->> 'nome') from jsonb_array_elements(new.protagonistas) p);
  end if;
  if tg_op = 'INSERT' or new.presentes is distinct from old.presentes then
    new.presentes := coalesce((select array_agg(distinct x order by x) from unnest(new.presentes) x where btrim(x) <> ''), '{}');
    foreach n in array new.presentes loop
      if not exists (select 1 from public.protagonistas where nome = n) then
        raise exception 'O protagonista "%" não está cadastrado na aba Protagonistas.', n;
      end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists antes_presentes on public.capitulos;
create trigger antes_presentes before insert or update on public.capitulos
  for each row execute function public.conferir_presentes();

create or replace function public.definir_presentes(p_capitulo bigint, p_nomes text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador.'; end if;
  update public.capitulos set presentes = coalesce(p_nomes, '{}') where id = p_capitulo;
  if not found then raise exception 'Capítulo não encontrado.'; end if;
end $$;
revoke execute on function public.definir_presentes(bigint, text[]) from public, anon;
grant execute on function public.definir_presentes(bigint, text[]) to authenticated;
notify pgrst, 'reload schema';
