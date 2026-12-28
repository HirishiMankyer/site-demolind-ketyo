-- Protagonistas escolhidos ao marcar a sessão (mesmo formato do capítulo: [{perfil, nome}]).
alter table public.agenda add column if not exists protagonistas jsonb not null default '[]'::jsonb;
notify pgrst, 'reload schema';
