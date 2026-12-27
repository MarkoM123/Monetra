// Transliterate user-facing text only. Bank identifiers and sender allowlists
// are separate trust boundaries and always use the original string.
const alphabet = "абвгдђежзијклљмнњопрстћуфхцчџш";
const latin = "a b v g d đ e ž z i j k l lj m n nj o p r s t ć u f h c č dž š".split(" ");
export function latinText(text: string) {
  return text.normalize("NFKC").replace(/[а-яђјљњћџ]/giu, (ch, offset, input) => {
    const replacement = latin[alphabet.indexOf(ch.toLowerCase())];
    if (!replacement) return ch;
    if (ch === ch.toLowerCase()) return replacement;
    const next = input.charAt(offset + 1);
    return /[а-яђјљњћџa-zčćžšđ]/u.test(next)
      ? replacement[0].toUpperCase() + replacement.slice(1)
      : replacement.toUpperCase();
  });
}
export function bankText(text: string) {
  return latinText(text)
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, "")
    .replace(/−/g, "-")
    .replace(/[ \t]+/g, " ")
    .trim();
}
export function textKey(text: string) {
  return latinText(text).toLowerCase().replace(/\s+/g, " ").trim();
}
// Match only supported merchant spellings, keeping the branch or city suffix.
export function merchantKey(text: string) {
  return textKey(text).replace(/^maksi(?=\s|$)/, "maxi").replace(/^ideja(?=\s|$)/, "idea");
}
// Loose matching is for finding a record, never for identifying its sender.
export function searchKey(text: string) {
  return textKey(text).normalize("NFD").replace(/\p{M}/gu, "")
    .replaceAll("đ", "dj")
    .replace(/\bmaksi\b/g, "maxi")
    .replace(/\bjetel\b/g, "yettel")
    .replace(/\bideja\b/g, "idea");
}
