create table challenges (
 id uuid primary key default gen_random_uuid(),
 wikipedia_url text not null,
 player_data jsonb not null check(jsonb_typeof(player_data)='object'),
 created_at timestamptz not null default now()
);
create table games (
 id uuid primary key default gen_random_uuid(),
 challenge_id uuid not null references challenges(id),
 owner_hash text not null,
 unique(challenge_id,owner_hash),
 remaining_lives int not null default 5 check(remaining_lives between 0 and 5),
 shuffled_club_ids jsonb not null,
 chronological_order_revealed boolean not null default false,
 revealed_hints jsonb not null default '{}',
 wrong_attempts int not null default 0 check(wrong_attempts between 0 and 5),
 paid_hints_count int not null default 0 check(paid_hints_count between 0 and 4),
 score int,
 status text not null default 'in_progress',
 version int not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 finished_at timestamptz,
 check(remaining_lives+wrong_attempts+paid_hints_count=5),
 check((status='in_progress' and remaining_lives>0 and score is null and finished_at is null)
 or (status='lost' and remaining_lives=0 and score is not null and score=0 and finished_at is not null)
 or (status='won' and remaining_lives>0 and score is not null and score=100-10*paid_hints_count-15*wrong_attempts+case when paid_hints_count=0 then 25 else 0 end and finished_at is not null))
);
create table request_limits(bucket text primary key,expires timestamptz not null,hits int not null);
create index request_expiration on request_limits(expires);
create function consume(key_hash text, ceiling_hits int) returns boolean language plpgsql as $$
declare n int;
begin
 delete from request_limits where expires<=now();
 insert into request_limits values(key_hash,now()+interval '1 minute',1)
 on conflict(bucket) do update set hits=request_limits.hits+1 returning hits into n;
 return n<=ceiling_hits;
end $$;
alter table games enable row level security;
alter table challenges enable row level security;
alter table request_limits enable row level security;
revoke all on games,challenges,request_limits from public,anon,authenticated,service_role;
grant select,insert on challenges to service_role;
grant select,insert,update on games,request_limits to service_role;
grant delete on request_limits to service_role;
revoke all on function consume(text,int) from public,anon,authenticated;
grant execute on function consume(text,int) to service_role;
