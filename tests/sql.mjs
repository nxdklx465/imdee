import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(
  "create role anon;create role authenticated;create role service_role bypassrls;",
);
for (const file of [
  "schema",
  "seed",
  "access",
  "portals",
  "upgrade/04_integrity",
  "rpc_reserve_bag",
  "cancel",
]) {
  await db.exec(await readFile("supabase/" + file + ".sql", "utf8"));
}
const val = async (sql, params = []) =>
  Object.values((await db.query("select " + sql, params)).rows[0])[0];
assert.equal(await val("count(*) from stores"), 4);
const uid = await val("sync_line('a','A',null)");
const bid = await val("id from surprise_bags where quantity_available=1");
const reserve = (n = 1) => val("reserve_surprise_bag($1,$2,$3)", [uid, bid, n]);
// Use an explicit Thai date, independent of the test machine's current time zone.
await db.exec("set time zone 'America/Los_Angeles'");
const open = (time) =>
  val(
    "booking_open(b,(pickup_date+$2::time) at time zone 'Asia/Bangkok') from surprise_bags b where id=$1",
    [bid, time],
  );
assert.equal(await open("19:00"), true);
assert.equal(await open("21:59:59"), true);
assert.equal(await open("22:00"), false);
assert.equal(await open("23:48"), false);
await db.exec("update surprise_bags set pickup_date=pickup_date-1");
await assert.rejects(reserve(), /PICKUP_CLOSED/);
assert.equal(await val("count(*) from orders"), 0);
assert.equal(
  await val("quantity_available from surprise_bags where id=$1", [bid]),
  1,
);
assert.deepEqual((await val("app_snapshot($1)", [uid])).bags, []);
await db.exec("set role anon");
assert.equal(await val("count(*) from surprise_bags"), 0);
await db.exec("reset role");
// Simulate today's pickup ending before a direct RPC call, even just after midnight.
await db.exec(
  "update surprise_bags set pickup_date=pickup_date+1,pickup_start_time='00:00',pickup_end_time='00:00:00.000001'",
);
await assert.rejects(reserve(), /PICKUP_CLOSED/);
await db.exec("update surprise_bags set pickup_end_time='24:00'");
assert.equal((await val("app_snapshot($1)", [uid])).bags.length, 4);
console.log("OK: Bangkok cutoff, no next-day rollover, direct RPC and RLS");
await assert.rejects(reserve(0), /INVALID_QUANTITY/);
await assert.rejects(reserve(3), /INVALID_QUANTITY/);
const attempts = await Promise.allSettled([reserve(), reserve()]);
assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);
const order = await val("id from orders");
assert.match(await val("order_code from orders"), /^#NP-\d{8}-\d{6,}$/);
assert.equal(
  await val("quantity_available from surprise_bags where id=$1", [bid]),
  0,
);
await db.exec("update orders set expires_at=now()-interval '1 second'");
assert.equal(await val("attach_slip($1,$2,'test')", [uid, order]), false);
assert.equal(await val("release_expired_orders()"), 1);
assert.equal(await val("release_expired_orders()"), 0);
assert.equal(
  await val("quantity_available from surprise_bags where id=$1", [bid]),
  1,
);
await db.exec("set role anon");
await assert.rejects(val("count(*) from orders"), /permission denied/);
await assert.rejects(reserve(), /permission denied/);
await db.exec("reset role");
console.log("OK: seed, stock, expiry, permissions");
const oid = await reserve();
const owner = await val(
  "owner_id from stores where id=(select store_id from surprise_bags where id=$1)",
  [bid],
);
assert.equal(await val("attach_slip($1,$2,'test')", [owner, oid]), false);
assert.equal(await val("attach_slip($1,$2,'test')", [uid, oid]), true);
const status = () => val("status from orders where id=$1", [oid]);
assert.equal(await status(), "slip_submitted");
assert.equal(await val("attach_slip($1,$2,'duplicate')", [uid, oid]), false);
const verify = (actor) => val("verify_payment($1,$2)", [actor, oid]);
assert.equal(await verify(uid), false);
const differentOwner = await val(
  "id from users where role='merchant' and id<>$1 limit 1",
  [owner],
);
assert.equal(await verify(differentOwner), false);
const cancel = (actor, id) => val("cancel_pending($1,$2)", [actor, id]);
assert.equal(await cancel(uid, oid), false);
const pickup = (actor) => val("complete_pickup($1,$2)", [actor, oid]);
assert.equal(await pickup(uid), false);
assert.equal(await pickup(owner), false);
assert.equal(await status(), "slip_submitted");
assert.equal(await val("saved_meals_count from users where id=$1", [uid]), 0);
assert.equal(await verify(owner), true);
assert.equal(await verify(owner), false);
assert.equal(await status(), "paid");
assert.equal(
  await val("payment_verified_by from orders where id=$1", [oid]),
  owner,
);
assert.equal(
  await val("payment_verified_at is not null from orders where id=$1", [oid]),
  true,
);
console.log(
  "OK: unverified slip cannot complete, merchant verification required once",
);
assert.equal(await pickup(owner), true);
assert.equal(await pickup(owner), false);
const snapshot = await val("app_snapshot($1)", [uid]);
assert.equal(snapshot.user.saved_meals_count, 1);
assert.equal(snapshot.user.saved_money_total, 55);
assert.deepEqual(await val("payout_summary($1)", [owner]), []);
await db.query("update users set role='admin' where id=$1", [uid]);
const [p] = await val("payout_summary($1)", [uid]);
assert.deepEqual([p.gross, p.gp, p.net], [45, 6.75, 38.25]);
console.log("OK: owner checks, single pickup, impact and payouts");
const second = await val("id from surprise_bags where quantity_available=3");
const other = await val("reserve_surprise_bag($1,$2,2)", [uid, second]);
assert.equal(await cancel(owner, other), false);
assert.equal(await cancel(uid, other), true);
assert.equal(await cancel(uid, other), false);
assert.equal(
  await val("quantity_available from surprise_bags where id=$1", [second]),
  3,
);
assert.equal(await val("attach_slip($1,$2,'test')", [uid, other]), false);
console.log("OK: cancellation, duplicate protection, restored stock");
const store = await val("store_id from surprise_bags where id=$1", [bid]);
const create = (actor, allergens, date, storage) =>
  val(
    "new_bag($1,$2,'demo','food',100,50,1,'10:00','24:00',$3,(now() at time zone 'Asia/Bangkok')::date+$4::int,$5)",
    [actor, store, allergens, date, storage],
  );
assert.equal(await create(uid, "egg", 0, "chilled"), false);
assert.equal(await create(owner, " ", 0, "chilled"), false);
assert.equal(await create(owner, "egg", -1, "chilled"), false);
assert.equal(await create(owner, "egg", 0, ""), false);
assert.equal(await create(owner, "egg", 0, "chilled"), true);
assert.equal(
  await val(
    "count(*) from surprise_bags where title='demo' and allergens='egg' and storage_instructions='chilled' and best_before=pickup_date",
  ),
  1,
);
console.log(
  "OK: listing permissions, required food details and best-before date",
);
await db.close();
