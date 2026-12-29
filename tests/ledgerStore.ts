import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { commit, db } from "../src/db";
import { emptyData, defaultAccount, accountBalance } from "../src/ledger";
import { today } from "../src/finance";
import { uid, type Data, type Tx } from "../src/model";
import { recordNotices, withHistory } from "../src/journal";
import { notices } from "../src/experience";
import { options, ingest } from "../src/inbox";
import { postBatch } from "../src/posting";

function payment(d: Data): Tx {
  return {
    id: uid(),
    currency: "RSD",
    account: d.accounts[0].id,
    category: d.cats.find((c) => c.type === "out")!.id,
    type: "out",
    amount: 33800,
    description: "Private merchant",
    method: 0,
    auto: null,
    tags: "",
    notes: "",
    created: Date.now(),
    date: today(),
  };
}

test("sealed 10014 migration is atomic and validates identity and completeness of reused pages", async () => {
  let fail = false;
  const host = {
    LedgerVault: {
      seal: (label: string, text: string) =>
        fail && text.includes('"format":2') ? null : label + "|" + text,
      open: (label: string, token: string) =>
        token.startsWith(label + "|") ? token.slice(label.length + 1) : null,
    },
  };
  Object.defineProperty(globalThis, "window", {
    value: host,
    configurable: true,
  });
  try {
    await db.delete();
    await db.open();
    const data = emptyData(),
      a = defaultAccount(data, "RSD");
    data.settings.trackingFrom = today();
    data.transactions = Array.from({ length: 1026 }, () => payment(data));
    const revision = uid(),
      table = db.table("sealed");
    const legacy = {
      id: "ledger",
      cipher: "ledger|" + JSON.stringify({ revision, data }),
    };
    await table.put(legacy);
    await db.table("meta").put({ id: "state", revision, encrypted: true });
    const read = await commit("");
    assert.equal(read.data.transactions.length, 1026);
    assert.deepEqual(await table.toArray(), [legacy]);
    fail = true;
    await assert.rejects(
      commit(revision, (d) => {
        d.transactions.push(payment(d));
      }),
      /Secure write/,
    );
    assert.deepEqual(await table.toArray(), [legacy]);
    fail = false;
    const next = await commit(revision, (d) => {
      d.transactions.push(payment(d));
    });
    assert.equal(accountBalance(next.data, a), -1027 * 33800);
    const parts = async () =>
      JSON.parse((await table.get("ledger")).cipher.slice(7)).index
        .transactions as string[];
    const before = await parts();
    assert.equal(before.length, 3);
    const plus = await commit(next.revision, (d) => {
      d.transactions.push(payment(d));
    });
    const after = await parts();
    assert.deepEqual(before.slice(0, 2), after.slice(0, 2));
    assert.notEqual(before[2], after[2]);
    assert.equal(await table.get(before[2]), undefined);
    assert.equal(await db.table("transactions").count(), 0);
    await assert.rejects(
      commit(next.revision, (d) => {
        d.transactions = [];
      }),
      /Reload/,
    );
    const [first, second] = await table.bulkGet(after);
    await table.put({ ...first, cipher: second.cipher });
    await assert.rejects(commit(""), /Invalid ledger page/);
    await table.delete(first.id);
    await assert.rejects(commit(""), /Missing ledger page/);
    await table.put(first);
    db.close();
    await db.open();
    const recovered = await commit("");
    assert.equal(recovered.revision, plus.revision);
    assert.equal(accountBalance(recovered.data, a), -1028 * 33800);
  } finally {
    await db.delete();
    Reflect.deleteProperty(globalThis, "window");
  }
});

test("receipt and ledger share a transaction across simultaneous deliveries, aborted consent and history deletion", async () => {
  await db.open();
  const initial = await commit("");
  const row = {
    source: "sms:direct:POSTED",
    id: uid(),
    key: uid(),
    time: Date.now(),
    text: "Plaćeno kart.br. ****1234 / 23 - Maxi / Beograd / RSD 1.500,00 / Raspoloživo: RSD 48.838",
  };
  const base = await commit(initial.revision, (d) => {
    const account = defaultAccount(d, "RSD");
    const inbox = options(d);
    account.opening = 5033800;
    inbox.auto = true;
    inbox.mappings.push({
      source: row.source,
      last: "1234",
      account: account.id,
    });
  });
  let checks = 0;
  await assert.rejects(
    postBatch([row], () => ++checks === 1),
    /permission changed/,
  );
  assert.equal((await commit("")).revision, base.revision);
  assert.equal(await db.table("processed").count(), 0);
  await Promise.all([postBatch([row]), postBatch([row, row])]);
  const posted = await commit("");
  assert.equal(posted.data.transactions.length, 1);
  assert.equal(posted.journal.filter((r) => r.status === "posted").length, 1);
  await commit(posted.revision, (d) => {
    options(d).events = [];
  });
  const replay = await postBatch([row]);
  assert.equal(replay.data.transactions.length, 1);
  assert.deepEqual(replay.data.inbox?.events, []);
  assert.equal(accountBalance(replay.data, replay.data.accounts[0]), 4883800);
  await db.delete();
});

test("journal records decisions without copying financial text, honors history and leaves transactions unchanged", () => {
  const d = emptyData();
  defaultAccount(d, "RSD");
  const t = payment(d);
  d.transactions.push(t);
  const now = Date.now();
  for (const text of [
    "Payment declined",
    "Pending authorization",
    "Uplata RSD 200",
  ]) {
    ingest(d, { text, source: "bank", time: now, key: uid(), id: uid() });
  }
  const history = recordNotices(d, [], now);
  for (const status of ["received", "failed", "awaiting", "posted"])
    assert.ok(history.some((r) => r.status === status));
  assert.equal(JSON.stringify(history).includes("Private merchant"), false);
  const view = withHistory(notices(d, "", 30, now), history, true, 30, now);
  view.splice(0);
  assert.equal(d.transactions[0].amount, 33800);
  d.transactions = [];
  const resolved = recordNotices(d, history, now);
  const id = "t:" + t.id;
  const archived = withHistory([], resolved, true, 30, now).find(
    (x) => x.id === id,
  )!;
  assert.equal(archived.status, "resolved");
  assert.equal(archived.tx, undefined);
  assert.equal(
    withHistory([], resolved, true, 7, now + 8 * 86400000).some(
      (x) => x.id === id,
    ),
    false,
  );
  assert.equal(
    recordNotices(d, resolved, now + 366 * 86400000).some((x) => x.id === id),
    false,
  );
});
