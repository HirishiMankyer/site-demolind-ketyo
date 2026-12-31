-- =====================================================================
-- EMERGÊNCIA: alguém pegou a conta do Narrador (ou ela ficou sem acesso).
-- Rode só se precisar, no SQL Editor do Supabase (que exige o SEU login no Supabase).
--
-- Antes de rodar: troque os textos entre aspas marcados com <<< >>>.
-- Rode um bloco de cada vez (selecione o bloco e clique em Run).
-- =====================================================================

-- TRAVA: se alguém clicar em Run com o arquivo inteiro, para aqui e nada muda.
-- Para usar, SELECIONE só o bloco que quer (com o mouse) e aí clique em Run.
do $$ begin raise exception 'PARE: este arquivo é só para emergência. Selecione UM bloco por vez e rode só a seleção.'; end $$;

-- 1) Ver quem é o Narrador hoje e qual e-mail está na conta
select p.id, p.nome, u.email, u.last_sign_in_at
from public.perfis p join auth.users u on u.id = p.id
where p.cargo = 'narrador';

-- 2) Tirar a conta do Narrador de TODOS os aparelhos (quem invadiu cai na hora em que o login dele expirar, em até 1 hora)
delete from auth.refresh_tokens where user_id::uuid in (select id from public.perfis where cargo = 'narrador');
delete from auth.sessions where user_id in (select id from public.perfis where cargo = 'narrador');

-- 3) Pôr de volta o SEU e-mail na conta do Narrador (se quem invadiu trocou o e-mail).
--    Depois, no site, use "Esqueci a senha" com este e-mail para criar uma senha nova.
do $$
declare novo text := '<<<seu-email@gmail.com>>>';   -- troque só aqui
begin
  if novo like '%<<<%' or novo not like '%@%' then raise exception 'Troque o e-mail de exemplo pelo seu antes de rodar.'; end if;
  update auth.users set email = lower(btrim(novo)), email_confirmed_at = now()
  where id in (select id from public.perfis where cargo = 'narrador');
end $$;

-- 3b) Perdeu o celular do app autenticador (2FA) e não tem códigos D.K Guard: desliga o 2FA do Narrador.
--     Depois de entrar com a senha, o site pede para ativar de novo com o celular novo.
delete from auth.mfa_factors where user_id in (select id from public.perfis where cargo = 'narrador');

-- 4) (Só se a conta antiga não tiver mais salvação) Passar o cargo de Narrador para OUTRA conta sua.
--    Crie antes uma conta nova no site e confira o e-mail dela aqui.
-- update public.perfis set cargo = 'leitor' where cargo = 'narrador';
-- update public.perfis set cargo = 'narrador' where id = (select id from auth.users where email = lower('<<<email-da-conta-nova>>>'));
-- insert into public.contas (perfil, situacao) select id, 'ativo' from public.perfis where cargo = 'narrador'
--   on conflict (perfil) do update set situacao = 'ativo', ate = null;

-- 5) Enquanto resolve, deixe o site só para a equipe (e depois volte ao normal)
-- update public.seguranca set modo = 'so_equipe' where id = 1;
-- update public.seguranca set modo = 'normal' where id = 1;
