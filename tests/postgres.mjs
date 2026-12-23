// Never use a connection string from the environment. Create a private, disposable cluster.
import { Client } from "pg";
import { mkdtemp, readFile, mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const bin = resolve("node_modules/@embedded-postgres/windows-x64/native/bin");
await mkdir(".demo", { recursive: true });
const root = await mkdtemp(resolve(".demo", "pgtest-"));
const dir = resolve(root, "data");
const host = "127.0.0.1";
const probe = createServer();
await new Promise((ok) => probe.listen(0, host, ok));
const { port } = probe.address();
await new Promise((ok) => probe.close(ok));
const password = randomBytes(32).toString("hex");
function run(name, args, input) {
  const res = spawnSync(resolve(bin, name + ".exe"), args, {
    input,
    encoding: "utf8",
    windowsHide: true,
    timeout: 45000,
  });
  if (res.status !== 0)
    throw Error(
      name +
        " " +
        (res.error?.message ||
          res.stderr?.replaceAll(password, "[redacted]") ||
          "failed"),
    );
}
const clients = [];
let running = false;
try {
  const pwfile = resolve(root, "pw");
  await writeFile(pwfile, password + "\n", { mode: 0o600 });
  run("initdb", [
    "-D",
    dir,
    "-U",
    "postgres",
    "--auth=scram-sha-256",
    "--pwfile=" + pwfile,
    "--locale=C",
    "--encoding=UTF8",
  ]);
  await rm(pwfile);
  run("pg_ctl", [
    "-D",
    dir,
    "-w",
    "-t",
    "25",
    "-l",
    resolve(root, "postgres.log"),
    "-o",
    "-h " + host + " -p " + port,
    "start",
  ]);
  running = true;
  for (let i = 0; i < 6; i++) {
    const client = new Client({
      host,
      port,
      user: "postgres",
      password,
      database: "postgres",
      statement_timeout: 30000,
    });
    await client.connect();
    clients.push(client);
  }
  const [db, second] = clients;
  const val = async (q, args = [], c = db) =>
    Object.values((await c.query("select " + q, args)).rows[0])[0];
  await db.query(
    "create role anon;create role authenticated;create role service_role bypassrls",
  );
  for (const f of [
    "schema",
    "seed",
    "access",
    "portals",
    "upgrade/04_integrity",
    "rpc_reserve_bag",
    "cancel",
  ]) {
    await db.query(await readFile("supabase/" + f + ".sql", "utf8"));
  }
  await db.query(
    "update surprise_bags set pickup_start_time='10:00',pickup_end_time='24:00'",
  );
  const user = await val("sync_line('pgtest','QA',null)");
  const bid = await val("id from surprise_bags where quantity_available=1");
  const reserve = (c) => val("reserve_surprise_bag($1,$2,1)", [user, bid], c);
  const race = await Promise.allSettled(clients.map(reserve));
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(race.filter((r) => r.reason?.message === "LOW_STOCK").length, 5);
  const oid = race.find((r) => r.status === "fulfilled").value;
  const cancel = await Promise.all(
    clients.map((c) => val("cancel_pending($1,$2)", [user, oid], c)),
  );
  assert.equal(cancel.filter(Boolean).length, 1);
  assert.equal(
    await val("quantity_available from surprise_bags where id=$1", [bid]),
    1,
  );
  const owner = await val(
    "owner_id from stores where id=(select store_id from surprise_bags where id=$1)",
    [bid],
  );
  await db.query("begin");
  const held = await reserve(db);
  const reschedule = val(
    "inventory($1,(select store_id from surprise_bags where id=$2),$2,0,'11:00','24:00',null)",
    [owner, bid],
    second,
  );
  await db.query("commit");
  assert.equal(await reschedule, false);
  assert.equal(await val("attach_slip($1,$2,'private')", [user, held]), true);
  const attempt = await val("current_attempt from orders where id=$1", [held]);
  const reviews = await Promise.all(
    clients.map((c, i) =>
      val(
        "review_slip($1,$2,$3,$4,'reason')",
        [owner, held, attempt, i % 2 === 0],
        c,
      ),
    ),
  );
  assert.equal(reviews.filter(Boolean).length, 1);
  console.log(
    "PASS PostgreSQL: six connections, last bag, cancellation, schedule lock and review race",
  );
  await db.query(
    "update surprise_bags set quantity_available=10002 where id=$1",
    [bid],
  );
  await db.query(
    "select reserve_surprise_bag($1,$2,1) from generate_series(1,10002)",
    [user, bid],
  );
  assert.equal(await val("count(distinct order_code)::int from orders"), 10004);
  assert.equal(
    await val("quantity_available from surprise_bags where id=$1", [bid]),
    0,
  );
  console.log("PASS PostgreSQL: 10004 distinct reservations");
} finally {
  await Promise.all(clients.map((c) => c.end()));
  if (running) run("pg_ctl", ["-D", dir, "-m", "fast", "-w", "stop"]);
  if (root.startsWith(resolve(".demo", "pgtest-")))
    await rm(root, { recursive: true, force: true, maxRetries: 4 });
}
