import test from "node:test";
import assert from "node:assert/strict";
import { incomeAmount } from "../src/entry";

test("manual income preserves cents and accepts grouped amounts in the display locale", () => {
  const sr = { lang: "sr", locale: "sr-RS" } as const;
  const us = { lang: "en", locale: "en-US" } as const;
  for (const raw of ["5.000", "5.000,00", "5000", "5000.00", "5000,00"])
    assert.equal(incomeAmount(raw, sr), 500000);
  assert.equal(incomeAmount("1.234.567,89", sr), 123456789);
  assert.equal(incomeAmount("5,000.05", us), 500005);
  assert.equal(incomeAmount("5.000,05", {lang:"en", locale:"de-DE"}), 500005);
  for (const raw of ["", "0", "0.005", "5.00.0", "5,000.00", "-10", "5.000,999", "1.000.000.000.000"])
    assert.throws(() => incomeAmount(raw, sr), /pozitivan iznos/);
  assert.throws(() => incomeAmount("5.000,50", us), /positive amount/);
});
