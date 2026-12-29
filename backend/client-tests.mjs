// Integration fixture. The Python unittest binds an ephemeral loopback listener.
import assert from "node:assert/strict";
import {
  copyEntry,
  enroll,
  invitationProof,
  queue,
  receive,
  requestFor,
  secret,
  sharedId,
  view,
} from "../src/householdClient.ts";

const origin = "https://fixture.invalid";
const key = process.env.TEST_REGISTRATION;
const route =
  "http://127.0.0.1:" + Number(process.env.TEST_PORT) + "/v1/household";
const sent = [];

async function post(data) {
  const body = JSON.stringify(data);
  sent.push(body);
  const response = await fetch(route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  assert.equal(response.status, 200);
  return response.json();
}
const sync = async (b) => receive(b, await post(requestFor(b)));

await assert.rejects(() => enroll("http://fixture.invalid", "create", key));
await assert.rejects(() => enroll(origin + "/other", "create", key));
for (const badHost of [
  "https://127.0.0.1",
  "https://localhost",
  "https://local.internal",
  "https://other@example.com",
  "https://user.invalid:9000",
  "https://example.com#fragment",
]) {
  await assert.rejects(() => enroll(badHost, "create", key));
}
let alice = await enroll(origin, "create", key);
alice = await sync(await sync(alice));
const invitation = secret() + alice.key;
assert.deepEqual(
  await post({
    action: "invite",
    token: alice.token,
    proof: await invitationProof(origin, invitation),
    target: null,
    role: "editor",
  }),
  { ok: true },
);
let bob = await enroll(origin, "join", invitation);
assert.notEqual(bob.token, alice.token);
await post(requestFor(bob)); // joining succeeds, but the acknowledgement never arrives
bob = await sync(await sync(bob));
assert.equal(bob.members.length, 2);
assert.equal(
  (await post(requestFor(await enroll(origin, "join", invitation)))).error,
  "denied",
);

const account = crypto.randomUUID();
const privateEntry = Object.freeze({
  id: crypto.randomUUID(),
  type: "out",
  date: "2026-08-09",
  amount: 60000,
  currency: "RSD",
  sms: "ignored-raw-SMS",
  description: "unshared-merchant",
  notification: "private-event",
  account: "private-account",
  pin: "private-credential",
});
const projected = copyEntry(privateEntry, account, "RSD");
assert.deepEqual(projected, {
  account,
  amount: 60000,
  kind: "out",
  date: "2026-08-09",
});
assert.throws(() => copyEntry(privateEntry, account, "USD"));
assert.throws(() =>
  copyEntry({ ...privateEntry, type: "move" }, account, "RSD"),
);
const record = await sharedId(alice, "copy", privateEntry.id);
const limit = await sharedId(alice, "budget", account + "2026-08");
assert.equal(record, await sharedId(bob, "copy", privateEntry.id));
alice = await queue(alice, account, {
  kind: "account",
  label: "shared-RSD",
  currency: "RSD",
});
await assert.rejects(() =>
  queue(alice, record, { ...projected, sms: privateEntry.sms }),
);
alice = await queue(alice, record, projected);
alice = await queue(alice, limit, {
  kind: "budget",
  amount: 200000,
  date: "2026-08-01",
  account,
});
assert.equal(Object.keys(view(alice)).length, 3);
assert.equal((await sync(bob)).head, 0); // independent offline outbox
alice = JSON.parse(JSON.stringify(alice)); // restart from persisted state
await post(requestFor(alice)); // write accepted, but the client goes offline
for (let i = 0; i < 3; i++) alice = await sync(alice);
assert.equal(alice.drafts.length, 0);
assert.equal(alice.head, 3);
const response = await post(requestFor(bob));
const tampered = structuredClone(response);
tampered.changes[1].box = response.changes[0].box;
await assert.rejects(() => receive(bob, tampered));
await assert.rejects(() => receive({ ...bob, key: secret() }, response));
assert.equal(bob.since, 0);
bob = await receive(bob, response);
assert.deepEqual(view(alice), view(bob));

// Two offline edits have the same base. First commit wins, losing draft survives.
alice = await queue(alice, record, { ...projected, amount: 65000 });
bob = await queue(bob, record, { ...projected, amount: 70000 });
alice = await sync(alice);
bob = await sync(bob);
assert.equal(view(bob)[record].amount, 65000);
assert.equal(bob.drafts[0].conflict, true);
assert.equal(bob.drafts[0].value.amount, 70000);
bob = await sync(await queue(bob, record, bob.drafts[0].value, true));
alice = await sync(alice);
assert.deepEqual(view(alice), view(bob));
assert.equal(view(alice)[record].amount, 70000);
assert.equal(privateEntry.amount, 60000);
assert.equal(alice.head, 5);
assert.deepEqual(
  await post({ action: "revoke", token: alice.token, target: bob.device }),
  { ok: true },
);
const denied = await post(requestFor(bob));
assert.deepEqual(denied, { ok: false, error: "denied" });
await assert.rejects(() => receive(bob, denied));
for (const text of sent) {
  for (const forbidden of [
    alice.key,
    privateEntry.id,
    privateEntry.sms,
    privateEntry.description,
    privateEntry.notification,
    privateEntry.account,
    privateEntry.pin,
    "shared-RSD",
    '"amount"',
    '"currency"',
  ]) {
    assert.equal(text.includes(forbidden), false);
  }
}
