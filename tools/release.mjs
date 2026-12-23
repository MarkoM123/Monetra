// Offline signer. Pass an encrypted EC private key through a path outside the checkout.
import { readFileSync, writeFileSync } from "node:fs";
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
} from "node:crypto";
const [mode, apk, publicFile, metadata] = process.argv.slice(2);
const publicKey = createPublicKey({
  format: "der",
  type: "spki",
  key: readFileSync(publicFile),
});
function requireValid(ok) {
  if (!ok) throw Error("Release verification failed");
}
requireValid(publicKey.asymmetricKeyDetails?.namedCurve === "prime256v1");
const body = readFileSync(apk),
  digest = createHash("sha256").update(body).digest("hex");
const {
  VERSION_NAME: v,
  VERSION_CODE: n,
  MINIMUM_CODE: min,
  MANDATORY: flag,
  RELEASE_NOTES: notes,
} = process.env;
const now = Math.floor(Date.now() / 1000);
function validate(bytes, sig) {
  requireValid(verify("sha256", bytes, publicKey, sig));
  const fields = bytes.toString().split("\n");
  const [
    tag,
    id,
    name,
    code,
    floor,
    start,
    end,
    mandatory,
    size,
    hash,
    url,
    message,
  ] = fields;
  requireValid(
    fields.length === 12 &&
      tag === "monetra-v1" &&
      id === "rs.monetra.personal" &&
      name === v &&
      code === n,
  );
  requireValid(
    /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(name) &&
      [code, floor].every((x) => /^[1-9]\d{0,8}$/.test(x)) &&
      +floor <= +code,
  );
  requireValid(
    [start, end].every((x) => /^\d{10}$/.test(x)) &&
      +start <= now &&
      +end > now &&
      end - start <= 31 * 86400,
  );
  requireValid(
    ["true", "false"].includes(mandatory) &&
      size === String(body.length) &&
      body.length > 0 &&
      body.length <= 100000000 &&
      digest === hash,
  );
  requireValid(
    url ===
      "https://github.com/MarkoM123/Monetra/releases/download/v" +
        name +
        "/Monetra.apk" && /^[^\p{Cc}\p{Cf}]{1,512}$/u.test(message),
  );
}
if (mode === "sign") {
  const key = createPrivateKey({
    key: readFileSync(process.env.METADATA_KEY_FILE),
    passphrase: process.env.METADATA_PASSPHRASE,
  });
  const payload = Buffer.from(
    [
      "monetra-v1",
      "rs.monetra.personal",
      v,
      n,
      min,
      now,
      now + 30 * 86400,
      flag,
      body.length,
      digest,
      "https://github.com/MarkoM123/Monetra/releases/download/v" +
        v +
        "/Monetra.apk",
      notes,
    ].join("\n"),
  );
  const signature = sign("sha256", payload, key);
  validate(payload, signature);
  writeFileSync(
    metadata,
    payload.toString("base64") + "." + signature.toString("base64"),
    { flag: "wx" },
  );
} else {
  requireValid(mode === "verify");
  const parts = readFileSync(metadata, "ascii").split(".");
  requireValid(
    parts.length === 2 &&
      parts.every((x) => x === Buffer.from(x, "base64").toString("base64")),
  );
  validate(...parts.map((x) => Buffer.from(x, "base64")));
}
