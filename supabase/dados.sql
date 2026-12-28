-- Rolagem de dados nas sessões (só quando o Narrador libera; o Narrador rola sempre).
alter table public.capitulos add column if not exists dados_liberados boolean not null default false;
alter table public.mensagens drop constraint if exists mensagens_tipo_check;
alter table public.mensagens add constraint mensagens_tipo_check check (tipo in ('an', 'ap', 'marca', 'sistema', 'texto', 'dado'));

create or replace function public.liberar_dados(p_capitulo bigint, p_liberar boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador libera os dados.'; end if;
  update public.capitulos set dados_liberados = p_liberar where id = p_capitulo and estado <> 'encerrado';
  if not found then raise exception 'Capítulo não encontrado ou encerrado.'; end if;
  insert into public.mensagens (capitulo, canal, tipo, autor, texto)
  values (p_capitulo, 'cena', 'sistema', auth.uid(), case when p_liberar then '🎲 O Narrador liberou os dados.' else '🎲 O Narrador bloqueou os dados.' end);
end $$;

-- Expressão: [N]dF[+/-M], ex.: d20, 2d6+3, 1d100-5. Até 20 dados de 2 a 1000 faces.
create or replace function public.rolar_dados(p_capitulo bigint, p_expr text, p_personagem text, p_motivo text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  c public.capitulos;
  e text := lower(regexp_replace(coalesce(p_expr, ''), '\s', '', 'g'));
  m text[];
  qtd int; faces int; mod int; total int := 0; r int; i int;
  saidas int[] := '{}';
  quem text;
  meus text[];
  txt text;
  novo bigint;
begin
  if eu is null then raise exception 'Entre na sua conta para rolar.'; end if;
  select * into c from public.capitulos where id = p_capitulo;
  if not found then raise exception 'Capítulo não encontrado.'; end if;
  if c.estado <> 'ao_vivo' then raise exception 'O capítulo não está ao vivo.'; end if;
  if public.eh_narrador() then
    quem := coalesce(nullif(btrim(p_personagem), ''), 'Narrador');
  else
    select array_agg(p ->> 'nome') into meus from jsonb_array_elements(c.protagonistas) p where (p ->> 'perfil')::uuid = eu;
    if meus is null then raise exception 'Só os protagonistas do capítulo rolam dados.'; end if;
    if not c.dados_liberados then raise exception 'O Narrador ainda não liberou os dados.'; end if;
    quem := case when p_personagem = any(meus) then p_personagem else meus[1] end;
    if exists (select 1 from public.mensagens where capitulo = c.id and tipo = 'dado' and autor = eu and criada_em > now() - interval '2 seconds') then
      raise exception 'Espere um instante para rolar de novo.';
    end if;
  end if;
  m := regexp_match(e, '^(\d{0,2})d(\d{1,4})([+-]\d{1,4})?$');
  if m is null then raise exception 'Use o formato d20, 2d6 ou 2d6+3.'; end if;
  qtd := coalesce(nullif(m[1], '')::int, 1); faces := m[2]::int; mod := coalesce(m[3]::int, 0);
  if qtd < 1 or qtd > 20 then raise exception 'Role de 1 a 20 dados por vez.'; end if;
  if faces < 2 or faces > 1000 then raise exception 'O dado precisa ter de 2 a 1000 faces.'; end if;
  for i in 1..qtd loop
    r := floor(random() * faces)::int + 1;
    saidas := saidas || r; total := total + r;
  end loop;
  total := total + mod;
  txt := quem || ' rolou ' || qtd || 'd' || faces || case when mod > 0 then '+' || mod when mod < 0 then mod::text else '' end
      || ': ' || case when qtd > 1 or mod <> 0 then '[' || array_to_string(saidas, ', ') || ']' || case when mod > 0 then ' + ' || mod when mod < 0 then ' − ' || abs(mod) else '' end || ' = ' else '' end
      || '**' || total || '**'
      || case when nullif(btrim(coalesce(p_motivo, '')), '') is not null then ' · ' || left(btrim(p_motivo), 120) else '' end;
  insert into public.mensagens (capitulo, canal, tipo, autor, personagem, texto)
  values (c.id, 'cena', 'dado', eu, quem, txt) returning id into novo;
  return novo;
end $$;

revoke execute on function public.liberar_dados(bigint, boolean) from public, anon;
revoke execute on function public.rolar_dados(bigint, text, text, text) from public, anon;
grant execute on function public.liberar_dados(bigint, boolean) to authenticated;
grant execute on function public.rolar_dados(bigint, text, text, text) to authenticated;
notify pgrst, 'reload schema';
