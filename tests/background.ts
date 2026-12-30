import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { commit, db } from "../src/db";
import { options } from "../src/inbox";
import { accountBalance, defaultAccount } from "../src/ledger";
import { canPreview, runBackground } from "../src/background";

test("background worker fails closed and replays BPŠ after a lost acknowledgement", async () => {
  const row = {
    source: "sms:direct:POSTED",
    time: Date.now(),
    id: "a".repeat(43) + "=",
    key: "b".repeat(43) + "=",
    text: "Plaćeno kart.br. ****1234 / 23 - Maxi / Beograd / RSD 1.500,00 / Raspoloživo: RSD 48.838",
  };
  let pending = true;
  let granted = false;
  let interrupt = true;
  let broken = false;
  const finished: boolean[] = [];
  const acked: string[] = [];
  const host: Pick<Window, "LedgerVault" | "MonetraPosting" | "dispatchEvent"> =
    {
      dispatchEvent: () => true,
      MonetraPosting: {
        batch: () => JSON.stringify(pending ? [row] : []),
        valid: () => granted,
        ack(id, state, notice, allowPreview) {
          if (interrupt) return false;
          acked.push(id, state, notice, String(allowPreview));
          pending = false;
          return true;
        },
        finish(ok) {
          finished.push(ok);
        },
      },
    };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: host,
  });
  try {
    await runBackground();
    assert.deepEqual(finished, [false]); // missing Vault
    // Test double for the synchronous Android bridge, no real encryption.
    host.LedgerVault = {
      seal: (label, value) => (broken ? null : label + "|" + value),
      open: (label, value) =>
        value.startsWith(label + "|") ? value.slice(label.length + 1) : null,
    };
    const initial = await commit("");
    await commit(initial.revision, (d) => {
      const account = defaultAccount(d, "RSD");
      account.opening = 5033800;
      const inbox = options(d);
      inbox.auto = true;
      inbox.mappings.push({
        source: row.source,
        last: "1234",
        account: account.id,
      });
    });
    await runBackground(); // consent withdrawn while waiting for the ledger
    assert.equal((await commit("")).data.transactions.length, 0);
    granted = true;
    broken = true;
    await runBackground(); // vault failed during write
    broken = false;
    assert.equal((await commit("")).data.transactions.length, 0);
    await runBackground(); // row committed, native ack failed
    assert.deepEqual(finished, [false, false, false, false]);
    assert.equal(pending, true);
    db.close();
    await db.open();
    const posted = (await commit("")).data;
    assert.equal(posted.transactions.length, 1);
    interrupt = false;
    await runBackground();
    const current = (await commit("")).data;
    assert.equal(current.transactions.length, 1);
    assert.equal(current.transactions[0].id, posted.transactions[0].id);
    assert.equal(accountBalance(current, current.accounts[0]), 4883800);
    assert.deepEqual(acked, [
      row.id,
      "automatic",
      "t:" + posted.transactions[0].id,
      "false",
    ]);
    assert.equal(finished.at(-1), true);
  } finally {
    db.close();
    Reflect.deleteProperty(globalThis, "window");
  }
});

test("headless previews honor masking, screen protection and unavailable preferences", () => {
  const values = new Map<string, string>();
  const host = {
    location: { pathname: "/index.html" },
    localStorage: { getItem: (key: string) => values.get(key) },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: host,
  });
  try {
    assert.equal(canPreview(), true);
    for (const key of ["mask", "maskStart", "finance:screen:/index.html", "finance:screen:/index.html:bio"]) {
      values.set(key, "1");
      assert.equal(canPreview(), false);
      values.clear();
    }
    host.localStorage.getItem = () => {
      throw Error("Storage unavailable");
    };
    assert.equal(canPreview(), false);
  } finally {
    Reflect.deleteProperty(globalThis, "window");
  }
});
