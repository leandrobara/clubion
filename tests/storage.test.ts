import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { session } from "../src/lib/session";
test("migración, permisos, concurrencia y recuperación por sesión", async (t) => {
  process.env.SESSION_SECRET = crypto.randomUUID();
  const a = session(),
    b = session();
  assert.notEqual(a.owner, b.owner);
  assert.equal(session(a.token).owner, a.owner);
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  await db.exec(readFileSync("supabase/migrations/001_clubion.sql", "utf8"));
  await db.exec(
    readFileSync("supabase/migrations/002_three_lives.sql", "utf8"),
  );
  await db.exec(readFileSync("supabase/migrations/003_profiles.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/004_four_lives.sql", "utf8"));
  await db.exec("set role anon");
  await assert.rejects(db.query("select * from challenges"));
  await assert.rejects(db.query("select * from games"));
  await db.exec("set role service_role");
  const challenge = (
    await db.query<{ id: string }>(
      "insert into challenges(wikipedia_url,player_data) values('https://es.wikipedia.org/wiki/Test','{}') returning id",
    )
  ).rows[0].id;
  await assert.rejects(db.query("update challenges set player_data='{}'"));
  const start = (owner: string) =>
    db.query<{ id: string }>(
      "insert into games(challenge_id,owner_hash,shuffled_club_ids) values ($1,$2,'[1,2]') returning id",
      [challenge, owner],
    );
  const id = (await start(a.owner)).rows[0].id;
  assert.notEqual((await start(b.owner)).rows[0].id, id);
  await assert.rejects(start(a.owner));
  const load = (owner: string) =>
    db.query(
      "select remaining_lives,shuffled_club_ids from games where owner_hash=$1 and id=$2",
      [owner, id],
    );
  assert.equal((await load(b.owner)).rows.length, 0);
  const move = () =>
    db.query(
      "update games set remaining_lives=remaining_lives-1, wrong_attempts=wrong_attempts+1,version=version+1 where id=$1 and owner_hash=$2 and version=0 returning id",
      [id, a.owner],
    );
  const results = await Promise.all([move(), move()]);
  assert.equal(results.flatMap((r) => r.rows).length, 1);
  assert.deepEqual((await load(session(a.token).owner)).rows, [
    { remaining_lives: 3, shuffled_club_ids: [1, 2] },
  ]);
  await assert.rejects(db.query("update games set remaining_lives=-1"));
  for (const expected of [true, false])
    assert.equal(
      (await db.query<{ ok: boolean }>("select consume('test',1) as ok"))
        .rows[0].ok,
      expected,
    );
});
test("ranking, privacidad y primer intento", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  for (const file of [
    "001_clubion",
    "002_three_lives",
    "003_profiles",
    "004_four_lives",
  ])
    await db.exec(readFileSync("supabase/migrations/" + file + ".sql", "utf8"));
  await db.exec("set role anon");
  await assert.rejects(db.query("select * from standings"));
  await assert.rejects(db.query("select * from profiles"));
  await db.exec(`set role service_role;
 insert into profiles(owner_hash,nickname) values ('a','Lean'),('b','Nico'),('c','Fede');
 insert into challenges(wikipedia_url,player_data,creator_hash) values('test','{}','c');
 insert into games(owner_hash,challenge_id,shuffled_club_ids,eligible,created_at,finished_at,status,score)
 select k,id,'[]',true,now()-n*interval '1 second',now(),'won',125 from challenges cross join (values ('guest',12),('b',9),('c',2),('other',1)) x(k,n);
 update games set initial_lives=3, remaining_lives=3 where owner_hash='b';
 update games set owner_hash='a' where owner_hash='guest';`);
  await assert.rejects(
    db.query("update games set owner_hash='a' where owner_hash='other'"),
  );
  await assert.rejects(
    db.query("update profiles set nickname='lean' where owner_hash='b'"),
  );
  assert.deepEqual(
    (await db.query("select nickname from standings order by place")).rows,
    [{ nickname: "Nico" }, { nickname: "Lean" }],
  );
});
