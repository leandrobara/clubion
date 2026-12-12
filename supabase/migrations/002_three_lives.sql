alter table public.games add column initial_lives int not null default 5 check (initial_lives in (3,5));
alter table public.games alter column initial_lives set default 3,
 alter column remaining_lives set default 3,
 drop constraint games_check,
 add constraint games_life_balance check (remaining_lives + wrong_attempts + paid_hints_count = initial_lives);
