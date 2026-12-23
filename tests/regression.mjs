import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { productionIssues } from "../lib/environment.mjs";

const db = new PGlite();
const sql = (f) => readFile("supabase/" + f + ".sql", "utf8");
const val = async (q, ...args) =>
  Object.values((await db.query("select " + q, args)).rows[0])[0];
try {
  assert.equal(
    productionIssues({ NEXT_PUBLIC_DEV_BYPASS_LIFF: "true" }).length,
    7,
  );
  await db.exec(
    "create role anon;create role authenticated;create role service_role bypassrls;",
  );
  await db.exec((await sql("schema")).replace("'slip_rejected',", ""));
  for (const f of ["seed", "portals", "access"]) await db.exec(await sql(f));
  const owner = await val("id from users where line_user_id='demo-owner-1'");
  const buyer = await val("id from users where line_user_id='demo-owner-2'");
  const admin = await val("sync_line('qa-admin','QA',null)");
  await db.query("update users set role='admin' where id=$1", [admin]);
  const bag = await val("id from surprise_bags where quantity_available=3");
  const shop = await val("store_id from surprise_bags where id=$1", bag);
  await db.exec(
    "create sequence public.order_codes minvalue 0 maxvalue 9999 start 9999;select nextval('public.order_codes');",
  );
  await db.query(
    `insert into orders(user_id,order_code,store_id,bag_id,total_price,original_total,quantity,status,slip_image_url,expires_at,completed_at)
 values($1,'#NP-0001',$2,$3,69,159,1,'completed','legacy/path',now(),now()),($4,'#NP-9999',$2,$3,69,159,1,'slip_submitted','legacy/own',now(),null)`,
    [buyer, shop, bag, owner],
  );
  const before = await val("payout_summary($1)", admin);
  for (const f of [
    "upgrade/03_status",
    "upgrade/04_integrity",
    "rpc_reserve_bag",
    "cancel",
  ])
    await db.exec(await sql(f));
  assert.deepEqual(before, await val("payout_summary($1)", admin));
  assert.equal(await val("count(*) from slip_attempts"), 2);
  assert.equal(await val("count(*) from orders where pickup_inferred"), 2);
  assert.equal(
    await val("status from orders where order_code='#NP-0001'"),
    "completed",
  );
  assert.equal(
    await val(
      "verify_payment($1,(select id from orders where order_code='#NP-9999'))",
      owner,
    ),
    false,
  );
  console.log("PASS upgrade: legacy codes, payout and self-order protected");
  const stock = () =>
    val("quantity_available from surprise_bags where id=$1", bag);
  const book = (actor, request) =>
    val("reserve_once($1,$2,1,$3)", actor, bag, request);
  const window = (start, end) =>
    val("inventory($1,$2,$3,0,$4,$5,null)", owner, shop, bag, start, end);
  await db.query(
    "update surprise_bags set pickup_start_time='09:00',pickup_end_time='24:00' where id=$1",
    [bag],
  );
  await assert.rejects(book(owner, crypto.randomUUID()), /OWN_STORE/);
  assert.equal(await stock(), 3);
  const request = crypto.randomUUID();
  const id = await book(buyer, request);
  assert.equal(await book(buyer, request), id);
  assert.equal(await stock(), 2);
  assert.match(
    await val("order_code from orders where id=$1", id),
    /^#NP-\d{8}-010000$/,
  );
  assert.equal(await window("00:00", "00:00:00.000001"), false);
  assert.equal(await window("12:00", "12:00"), false);
  assert.equal(await window("12:00", "10:00"), false);
  assert.equal(await window("10:00", "24:00"), false);
  assert.equal(await window("08:00", "24:00"), true);
  assert.equal(
    await val("pickup_start_time from orders where id=$1", id),
    "09:00:00",
  );
  await assert.rejects(
    db.query("update orders set pickup_start_time='08:00' where id=$1", [id]),
    /FIXED_PICKUP/,
  );
  assert.equal(await val("checkout_state($1,$2)", owner, id), null);
  assert.equal((await val("checkout_state($1,$2)", buyer, id)).allowed, true);
  assert.equal(await val("reservation_shop($1)", bag), owner);
  assert.equal(
    (await val("app_snapshot($1)", buyer)).orders.some(
      (o) => "slip_image_url" in o,
    ),
    false,
  );
  console.log(
    "PASS ownership, cross-store purchase, idempotency, immutable window and schedule validation",
  );
  const submit = (path, prior = null) =>
    val("submit_evidence($1,$2,$3,$4)", buyer, id, path, prior);
  const review = (who, attempt, approve, reason) =>
    val("review_slip($1,$2,$3,$4,$5)", who, id, attempt, approve, reason);
  const attempt = () => val("current_attempt from orders where id=$1", id);
  assert.equal(await submit("wrong"), true);
  const a = await attempt();
  assert.equal(await review(buyer, a, false, "wrong"), false);
  assert.equal(await review(owner, a, false, "  "), false);
  assert.equal(await review(owner, a, false, "wrong amount"), true);
  assert.equal(await review(owner, a, false, "other"), false);
  assert.equal(await val("complete_pickup($1,$2)", owner, id), false);
  assert.equal(await submit("new", a), true);
  const b = await attempt();
  assert.notEqual(a, b);
  assert.equal(await review(owner, a, true, ""), false);
  assert.equal(await val("verify_payment($1,$2)", owner, id), false);
  assert.equal(await val("slip_path($1,$2,$3)", buyer, id, b), null);
  assert.equal(await val("slip_path($1,$2,$3)", owner, id, b), "new");
  assert.equal(await val("slip_path($1,$2,$3)", owner, id, a), null);
  assert.equal(await val("slip_path($1,$2,$3)", admin, id, a), "wrong");
  assert.deepEqual(await val("attempt_log($1,$2)", buyer, id), []);
  const history = await val("attempt_log($1,$2)", admin, id);
  assert.equal(history.length, 2);
  assert.ok(
    history.some(
      (v) =>
        v.reason === "wrong amount" && v.reviewed_by === owner && v.reviewed_at,
    ),
  );
  assert.ok(history.every((v) => !("storage_path" in v)));
  assert.equal(await review(owner, b, true, ""), true);
  assert.equal(await review(owner, b, false, "again"), false);
  assert.equal(await review(owner, b, true, ""), false);
  assert.equal(await val("complete_pickup($1,$2)", owner, id), true);
  assert.equal(await val("complete_pickup($1,$2)", owner, id), false);
  const [p] = await val("payout_summary($1)", admin);
  assert.deepEqual([p.gross, p.gp, p.net], [138, 20.7, 117.3]);
  console.log(
    "PASS evidence audit, stale review, duplicate pickup, 15% payout",
  );
  const disputed = await book(buyer, crypto.randomUUID());
  assert.equal(
    await val("attach_slip($1,$2,'receipt')", buyer, disputed),
    true,
  );
  const latest = await val("current_attempt from orders where id=$1", disputed);
  assert.equal(
    await val("review_slip($1,$2,$3,false,'bad')", owner, disputed, latest),
    true,
  );
  await db.query(
    "update orders set expires_at=clock_timestamp()-interval '1 minute' where id=$1",
    [disputed],
  );
  assert.equal(
    (await val("checkout_state($1,$2)", buyer, disputed)).allowed,
    false,
  );
  assert.equal(
    await val("submit_evidence($1,$2,'retry',$3)", buyer, disputed, latest),
    false,
  );
  assert.equal(await val("release_expired_orders()"), 0);
  assert.equal(await val("cancel_pending($1,$2)", buyer, disputed), false);
  assert.equal(await stock(), 1);
  const resolve = (who) =>
    val("resolve_unpaid($1,$2,$3,'bank checked')", who, disputed, latest);
  assert.equal(await resolve(owner), false);
  assert.equal(await resolve(admin), true);
  assert.equal(await resolve(admin), false);
  assert.equal(await stock(), 2);
  assert.equal(
    await val(
      "count(distinct next_order_code(now())) from generate_series(1,10001)",
    ),
    10001,
  );
  await db.exec("select setval('public.order_codes',999999)");
  assert.match(await val("next_order_code(now())"), /-1000000$/);
  // Exercise the Storage SQL in a disposable schema with a competing permissive policy.
  await db.exec(`
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text);
    insert into storage.objects values('payment-slips','private'),('other','visible');
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon,authenticated,service_role;
    grant all on storage.objects to anon,authenticated,service_role;
    create policy other_objects on storage.objects for all using(true) with check(true);
  `);
  await db.exec(await sql("storage"));
  assert.equal(
    await val(
      "not public and file_size_limit=5242880 from storage.buckets where id='payment-slips'",
    ),
    true,
  );
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    assert.equal(
      await val(
        "count(*) from storage.objects where bucket_id='payment-slips'",
      ),
      0,
    );
    assert.equal(
      await val("count(*) from storage.objects where bucket_id='other'"),
      1,
    );
    await assert.rejects(
      db.exec("insert into storage.objects values('payment-slips','blocked')"),
      /row-level security/,
    );
    await assert.rejects(
      val("slip_path($1,$2,$3)", admin, id, b),
      /permission denied/,
    );
    await assert.rejects(
      val("count(*) from slip_attempts"),
      /permission denied/,
    );
    await assert.rejects(resolve(admin), /permission denied/);
    await assert.rejects(review(owner, b, true, ""), /permission denied/);
    await db.exec("reset role");
  }
  console.log(
    "PASS unresolved evidence hold, manual reconciliation, Storage SQL, RLS, long order codes",
  );
} finally {
  await db.close();
}
