import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { emptyData, cashSummary, normalize } from "../src/ledger";
import { aggregate, rows, totals } from "../src/finance";
import { restore } from "../src/db";
import { uid } from "../src/model";
import { encryptBackup, decryptBackup } from "../src/security";
for (const count of [1000, 10000, 50000, 100000]) {
  const d = emptyData(),
    category = d.cats.find((c) => c.type === "out")!.id;
  for (let i = 0; i < count; i++)
    d.transactions.push({
      id: uid(),
      amount: 100,
      type: "out",
      currency: "EUR",
      date: "2025-" + String(1 + (i % 12)).padStart(2, "0") + "-01",
      category,
      description: "Sample " + i,
      tags: "",
      notes: "",
      auto: null,
      method: 0,
      created: i,
    });
  normalize(d);
  const result: Record<string, number> = { count };
  let start = performance.now();
  function mark(key: string) {
    result[key] = Math.round(performance.now() - start);
    start = performance.now();
  }
  assert.equal(cashSummary(d).netWorth, -100 * count);
  mark("summary");
  const ts = rows(d, "2025-01");
  assert.equal(totals(d.settings, ts).expense, Math.ceil(count / 12) * 100);
  assert.equal(aggregate(d, ts).length, 1);
  mark("analytics");
  d.transactions
    .filter((t) => t.description.includes("2"))
    .sort((a, b) => b.created - a.created);
  mark("searchSort");
  const json = JSON.stringify(d);
  mark("export");
  result.bytes = json.length;
  if (json.length <= 50000000) {
    const encrypted = await encryptBackup(json, "synthetic sample");
    mark("backup");
    assert.equal(await decryptBackup(encrypted, "synthetic sample"), json);
    mark("decrypt");
  }
  assert.equal(restore(json).transactions.length, count);
  mark("restore");
  result.rssMiB = Math.round(process.memoryUsage().rss / 1048576);
  console.log(JSON.stringify(result));
}
