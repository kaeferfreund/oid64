import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { Encoder, Oid64Error, oid64 } from "oid64";

assert.equal(createRequire(import.meta.url)("oid64").oid64, oid64);
const hex = "581653766c5dbc10f0aceb55";
assert.equal(oid64.fromObjectId(hex), Buffer.from(hex, "hex").toString("base64url"));
const uuid = "6d2bb408-3176-42d3-b473-3d251f19569f";
assert.equal(oid64.fromUUID(uuid), "bSu0CDF2QtO0cz0lHxlWCf");
assert.equal(oid64.toUUID(oid64.fromUUID(uuid)), uuid);
assert.equal(oid64.toInt(oid64.fromInt(Number.MAX_SAFE_INTEGER)), Number.MAX_SAFE_INTEGER);
assert.equal(oid64.toBigInt(oid64.fromBigInt(2n ** 128n - 1n)), 2n ** 128n - 1n);
const custom = new Encoder("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_");
assert.equal(custom.toObjectId(custom.fromObjectId(hex)), hex);
assert.equal(Reflect.set(custom, "base", "invalid"), false);
assert.throws(() => oid64.fromInt(Object.create(null)), Oid64Error);
for (const [decode, invalid, size] of [
  [oid64.toBinObjectId.bind(oid64), "WBZTdmxdvBDwrOt!", 12],
  [oid64.toBinUUID.bind(oid64), "bSu0CDF2QtO0cz0lHxlWE_", 16],
]) {
  const out = new Uint8Array(size).fill(77);
  assert.throws(() => decode(invalid, out), Oid64Error);
  assert.deepEqual(out, new Uint8Array(size).fill(77));
}
// Deterministic bytes exercise both binary paths and the native ObjectId reference on Node.
let seed = 0x64;
for (let i = 0; i < 1000; i++) {
  const bytes = new Uint8Array(16);
  for (let j = 0; j < bytes.length; j++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    bytes[j] = seed >>> 24;
  }
  const objectId = bytes.subarray(0, 12);
  const encoded = oid64.fromBinObjectId(objectId);
  assert.equal(encoded, Buffer.from(objectId).toString("base64url"));
  assert.deepEqual(oid64.toBinObjectId(encoded), objectId);
  assert.equal(oid64.toObjectId(encoded), Buffer.from(objectId).toString("hex"));
  assert.deepEqual(oid64.toBinUUID(oid64.fromBinUUID(bytes)), bytes);
}
console.log(
  `Installed package ESM, require(), conversions and validation OK on ${process.version}.`,
);
