import type { StatementReader } from "./statement";
// Narrow OOXML adapter. Never resolve external links, formulas or macros.
export const workbook: StatementReader = {
  async read(file) {
    const data = await file.arrayBuffer(),
      v = new DataView(data),
      u16 = (i: number) => v.getUint16(i, true),
      u32 = (i: number) => v.getUint32(i, true);
    let end = data.byteLength - 22;
    while (end >= 0 && u32(end) !== 0x06054b50) end--;
    if (end < 0 || u16(end + 10) > 256) throw Error("ZIP");
    let ptr = u32(end + 16),
      remaining = 4_000_000;
    const decoder = new TextDecoder("utf-8", { fatal: true }),
      docs = new Map<string, Document>();
    for (let i = 0; i < u16(end + 10); i++) {
      if (u32(ptr) !== 0x02014b50) throw Error("ZIP");
      const name = decoder.decode(
          data.slice(ptr + 46, ptr + 46 + u16(ptr + 28)),
        ),
        start = u32(ptr + 42),
        size = u32(ptr + 20),
        method = u16(ptr + 10),
        expected = u32(ptr + 24);
      ptr += 46 + u16(ptr + 28) + u16(ptr + 30) + u16(ptr + 32);
      if (!["xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"].includes(name))
        continue;
      if (docs.has(name) || expected > remaining || ![0, 8].includes(method))
        throw Error("ZIP");
      const pos = start + 30 + u16(start + 26) + u16(start + 28);
      const bytes = new Blob([data.slice(pos, pos + size)]).stream();
      const reader = (
        method
          ? bytes.pipeThrough(new DecompressionStream("deflate-raw"))
          : bytes
      ).getReader();
      const output = new Uint8Array(expected);
      let offset = 0;
      for (;;) {
        const r = await reader.read();
        if (r.done) break;
        output.set(r.value, offset);
        offset += r.value.length;
      }
      if (offset !== expected) throw Error("ZIP");
      remaining -= offset;
      const text = decoder.decode(output);
      if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error("XML");
      const xml = new DOMParser().parseFromString(text, "application/xml");
      if (xml.querySelector("parsererror,f")) throw Error("XML/formula");
      docs.set(name, xml);
    }
    const strings = Array.from(
      docs.get("xl/sharedStrings.xml")?.querySelectorAll("si") || [],
      (s) => s.textContent || "",
    );
    const sheet = docs.get("xl/worksheets/sheet1.xml");
    if (!sheet) throw Error("sheet1");
    const rows = Array.from(sheet.querySelectorAll("row"), (row) => {
      const out: string[] = [];
      for (const cell of row.querySelectorAll("c")) {
        const ref = cell.getAttribute("r") || "";
        if (!/^[A-Z]\d+$/.test(ref)) throw Error("A–Z");
        const raw = cell.textContent || "";
        out[ref.charCodeAt(0) - 65] =
          cell.getAttribute("t") === "s" ? strings[Number(raw)] : raw;
      }
      return out;
    });
    return rows.map((r) =>
      Array.from(
        { length: Math.max(r.length, rows[0].length) },
        (_, i) => r[i] || "",
      ),
    );
  },
};
