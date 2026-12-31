-- =====================================================================
-- Privacidade dos membros: preferências, cores, tema e idade deixam de
-- ser legíveis por outros membros; a idade só aparece no perfil se a
-- pessoa quiser. (rodar depois do seguranca.sql)
-- =====================================================================

alter table public.perfis add column if not exists mostrar_idade boolean not null default false;

-- Colunas que qualquer membro pode ler. avisos (preferências), cores, tema e idade ficam de fora.
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'perfis' and column_name not in ('avisos', 'cores', 'tema', 'idade');
  execute 'revoke select on public.perfis from anon, authenticated';
  execute format('grant select (%s) on public.perfis to authenticated', cols);
end $$;

-- A própria linha inteira (para o site montar a sua conta)
create or replace function public.meu_perfil() returns setof public.perfis
language sql stable security definer set search_path = public as $$
  select * from public.perfis where id = auth.uid()
$$;
revoke execute on function public.meu_perfil() from public, anon;
grant execute on function public.meu_perfil() to authenticated;

-- Idade de um membro: só se ele deixou mostrar (ou é você, ou é a equipe)
create or replace function public.idade_de(p uuid) returns int
language sql stable security definer set search_path = public as $$
  select idade from public.perfis where id = p and (mostrar_idade or id = auth.uid() or public.eh_equipe())
$$;
create or replace function public.idades_de(p uuid[]) returns table (id uuid, idade int)
language sql stable security definer set search_path = public as $$
  select x.id, x.idade from public.perfis x where x.id = any(p) and x.idade is not null and (x.mostrar_idade or x.id = auth.uid() or public.eh_equipe())
$$;
revoke execute on function public.idade_de(uuid) from public, anon;
revoke execute on function public.idades_de(uuid[]) from public, anon;
grant execute on function public.idade_de(uuid) to authenticated;
grant execute on function public.idades_de(uuid[]) to authenticated;

-- Para a equipe salvar perfis: a regra de quem altera o quê continua no gatilho conferir_perfil
-- (o UPDATE não precisa ler as colunas privadas)

-- Quem quiser pode baixar os próprios dados (LGPD)
create or replace function public.meus_dados() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'perfil', (select to_jsonb(p) from public.perfis p where p.id = auth.uid()),
    'email', (select email from auth.users where id = auth.uid()),
    'presenca', (select to_jsonb(s) from public.presenca s where s.id = auth.uid()),
    'situacao_da_conta', (select to_jsonb(k) - 'por' from public.contas k where k.perfil = auth.uid()),
    'protagonistas', coalesce((select jsonb_agg(to_jsonb(x)) from public.protagonistas x where x.jogador = auth.uid()), '[]'),
    'mensagens_das_sessoes', coalesce((select jsonb_agg(jsonb_build_object('capitulo', m.capitulo, 'canal', m.canal, 'tipo', m.tipo, 'personagem', m.personagem, 'texto', m.texto, 'em', m.criada_em) order by m.id) from public.mensagens m where m.autor = auth.uid() and not m.apagada), '[]'),
    'mensagens_do_chat', coalesce((select jsonb_agg(jsonb_build_object('sala', c.sala, 'conversa', c.conversa, 'texto', c.texto, 'em', c.criada_em) order by c.id) from public.chat_mensagens c where c.autor = auth.uid() and not c.apagada), '[]'),
    'comentarios', coalesce((select jsonb_agg(jsonb_build_object('onde', c.alvo_tipo || ':' || c.alvo, 'texto', c.texto, 'em', c.criado_em) order by c.id) from public.comentarios c where c.autor = auth.uid() and not c.apagado), '[]'),
    'leituras', coalesce((select jsonb_agg(to_jsonb(l) - 'perfil') from public.leituras l where l.perfil = auth.uid()), '[]'),
    'votos_em_enquetes', coalesce((select jsonb_agg(jsonb_build_object('enquete', v.publicacao, 'opcao', o.texto, 'em', v.em)) from public.enquete_votos v join public.enquete_opcoes o on o.id = v.opcao where v.perfil = auth.uid()), '[]'),
    'denuncias_que_fiz', coalesce((select jsonb_agg(jsonb_build_object('tipo', d.tipo, 'motivo', d.motivo, 'status', d.status, 'em', d.criada_em)) from public.denuncias d where d.denunciante = auth.uid()), '[]'),
    'notificacoes', coalesce((select jsonb_agg(jsonb_build_object('titulo', n.titulo, 'texto', n.texto, 'em', n.criada_em) order by n.id desc) from (select * from public.notificacoes where perfil = auth.uid() order by id desc limit 500) n), '[]'),
    'gerado_em', now())
$$;
revoke execute on function public.meus_dados() from public, anon;
grant execute on function public.meus_dados() to authenticated;

notify pgrst, 'reload schema';
