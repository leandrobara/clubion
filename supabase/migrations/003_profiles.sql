create table public.profiles (
 owner_hash text primary key,
 nickname text not null check(char_length(nickname) between 3 and 20),
 avatar text not null default '⚽'
);
create unique index profile_name on public.profiles(lower(nickname));
alter table public.profiles enable row level security;
revoke all on public.profiles from public,anon,authenticated,service_role;
grant select,insert,update on public.profiles to service_role;
alter table public.challenges add column creator_hash text;
alter table public.games add column eligible boolean not null default false;
create index game_history on public.games(owner_hash,finished_at desc);
create view public.standings with (security_invoker=true) as
select g.challenge_id,g.owner_hash,p.nickname,p.avatar,g.score,g.remaining_lives,
 greatest(0,extract(epoch from g.finished_at-g.created_at)) as seconds,
 row_number() over(partition by g.challenge_id order by g.score desc,g.finished_at-g.created_at,g.finished_at,g.id) as place
from public.games g join public.profiles p using(owner_hash)
join public.challenges c on c.id=g.challenge_id
where g.eligible and g.finished_at is not null and g.initial_lives=3 and c.creator_hash is distinct from g.owner_hash;
revoke all on public.standings from public,anon,authenticated;
grant select on public.standings to service_role;
