import { test } from "node:test";
import assert from "node:assert/strict";
import { detect, amount } from "../src/detect";
const parse = (text: string) =>
  detect({ text, time: Date.now(), id: "a", key: "k", source: "bank" });
test("mixed formats, currency, last four, merchant evidence", () => {
  for (const [s, n, c, name] of [
    ["Your card was charged EUR 24.50 at Lidl.", 2450, "EUR", "Lidl"],
    [
      "Transakcija od 2.850,00 RSD na POS TERMINALU MAXI je uspešna.",
      285000,
      "RSD",
      "Maxi",
    ],
    [
      "Purchase approved: RSD 1,200.00. Merchant: NIS PETROL 123.",
      120000,
      "RSD",
      "NIS Petrol",
    ],
    ["Payment of 45,00 CHF completed.", 4500, "CHF", ""],
    ["Kartica ****1234, iznos 1500 GBP.", 150000, "GBP", ""],
    ["2,850.00 USD", 285000, "USD", ""],
  ] as const) {
    const e = parse(s);
    assert.deepEqual([e.amount, e.currency, e.merchant], [n, c, name]);
  }
  assert.equal(parse("Kartica ****1234").last, "1234");
});
test("ambiguous and missing amounts", () => {
  for (const a of ["1.000", "1,000", "1,2.34", "0"])
    assert.equal(amount(a), undefined);
  for (const s of ["EUR 12 EUR 11", "Payment completed", "$25", "EUR 1.000"])
    assert.equal(parse(s).amount, undefined);
});
test("status precedence", () => {
  for (const [s, t] of Object.entries({
    "Payment failed": "failed",
    odbijeno: "failed",
    "pending purchase approved": "pending",
    refund: "refund",
    storno: "reversal",
    "card-to-card": "cardTransfer",
    "bank transfer": "transfer",
    ATM: "withdrawal",
    "credit card payment": "repayment",
    deposit: "deposit",
    stanje: "balance",
    iznos: "unknown",
  }))
    assert.equal(parse(s + " 100 EUR").type, t);
});
