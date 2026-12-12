-- Keep existing games at their original life budget.
alter table public.games
  drop constraint games_initial_lives_check,
  add constraint games_initial_lives_check check (initial_lives in (3, 4, 5)),
  alter column initial_lives set default 4,
  alter column remaining_lives set default 4;
create or replace view public.standings with (security_invoker=true) as
select g.challenge_id,g.owner_hash,p.nickname,p.avatar,g.score,g.remaining_lives,
 greatest(0,extract(epoch from g.finished_at-g.created_at)) as seconds,
 row_number() over(partition by g.challenge_id order by g.score desc,g.finished_at-g.created_at,g.finished_at,g.id) as place
from public.games g join public.profiles p using(owner_hash)
join public.challenges c on c.id=g.challenge_id
where g.eligible and g.finished_at is not null and g.initial_lives in (3, 4) and c.creator_hash is distinct from g.owner_hash;
