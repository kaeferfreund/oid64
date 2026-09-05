import assert from "node:assert/strict";
import { bench, group, run, summary } from "mitata";
import { Encoder, oid64 } from "../src/index.ts";
import { Encoder as Encoder600, oid64 as oid64v600 } from "./fixtures/oid64-6.0.0.ts";

type Legacy = Pick<
  Encoder,
  | "fromObjectId"
  | "toObjectId"
  | "fromBinObjectId"
  | "toBinObjectId"
  | "fromUUID"
  | "toUUID"
  | "fromBinUUID"
  | "toBinUUID"
  | "fromInt"
  | "toInt"
>;
const legacyModule: { Encoder: new () => Legacy } = await import(
  new URL("./fixtures/oid64-5.2.1.js", import.meta.url).href
);
const legacy = new legacyModule.Encoder();

// Fixed seed, changing inputs. Generate outside the timed region; every run uses the same corpus.
let seed = 0x64;
const next = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed;
};
const inputs = Array.from({ length: 1024 }, () => {
  const uuidBytes = Uint8Array.from({ length: 16 }, () => next() >>> 24);
  const bytes = uuidBytes.slice(0, 12);
  const hex = Buffer.from(bytes).toString("hex");
  const h = Buffer.from(uuidBytes).toString("hex");
  const uuid = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  const encoded = oid64.fromObjectId(hex);
  const uuidEncoded = oid64.fromUUID(uuid);
  const integer = next() & 0x7fffffff; // 5.x is only correct below 2^31.
  const intEncoded = oid64.fromInt(integer);
  const big = BigInt(`0x${hex}`);
  assert.equal(legacy.fromObjectId(hex), encoded);
  assert.equal(encoded, Buffer.from(bytes).toString("base64url"));
  assert.equal(legacy.fromUUID(uuid), uuidEncoded);
  assert.equal(legacy.toUUID(uuidEncoded), uuid);
  // Check the 6.0.0 reference against the corpus before timing any conversions.
  assert.equal(oid64v600.fromObjectId(hex), encoded);
  assert.equal(oid64v600.toObjectId(encoded), hex);
  assert.equal(oid64v600.fromBinObjectId(bytes), encoded);
  assert.deepEqual(oid64v600.toBinObjectId(encoded), bytes);
  assert.equal(oid64v600.fromUUID(uuid), uuidEncoded);
  assert.equal(oid64v600.toUUID(uuidEncoded), uuid);
  assert.equal(oid64v600.fromBinUUID(uuidBytes), uuidEncoded);
  assert.deepEqual(oid64v600.toBinUUID(uuidEncoded), uuidBytes);
  assert.equal(oid64v600.fromInt(integer), intEncoded);
  assert.equal(oid64v600.toInt(intEncoded), integer);
  return {
    hex,
    bytes,
    encoded,
    uuid,
    uuidBytes,
    uuidEncoded,
    integer,
    intEncoded,
    big,
    bigEncoded: oid64.fromBigInt(big),
  };
});
type Input = (typeof inputs)[number];
function sample(name: string, convert: (input: Input) => unknown): void {
  let cursor = 0;
  bench(name, () => convert(inputs[cursor++ & 1023]!));
}
function compare(name: string, convert: (encoder: Legacy, input: Input) => unknown): void {
  summary(() =>
    group(name, () => {
      sample("5.2.1", (input) => convert(legacy, input));
      sample("6.0.0", (input) => convert(oid64v600, input));
      sample("6.1.0", (input) => convert(oid64, input));
    }),
  );
}

compare("ObjectId: hex -> encoded", (e, i) => e.fromObjectId(i.hex));
compare("ObjectId: encoded -> hex", (e, i) => e.toObjectId(i.encoded));
compare("ObjectId: bytes -> encoded", (e, i) => e.fromBinObjectId(i.bytes));
compare("ObjectId: encoded -> bytes", (e, i) => e.toBinObjectId(i.encoded));
compare("UUID: dashed -> encoded", (e, i) => e.fromUUID(i.uuid));
compare("UUID: encoded -> dashed", (e, i) => e.toUUID(i.uuidEncoded));
compare("UUID: bytes -> encoded", (e, i) => e.fromBinUUID(i.uuidBytes));
compare("UUID: encoded -> bytes", (e, i) => e.toBinUUID(i.uuidEncoded));
compare("number: encode below 2^31", (e, i) => e.fromInt(i.integer));
compare("number: decode below 2^31", (e, i) => e.toInt(i.intEncoded));

summary(() =>
  group("ObjectId: hex -> encoded, native baseline (no strict validation)", () => {
    sample("6.1.0", (i) => oid64.fromObjectId(i.hex));
    sample("Buffer", (i) => Buffer.from(i.hex, "hex").toString("base64url"));
  }),
);
for (const size of [12, 16]) {
  const out = new Uint8Array(size);
  summary(() =>
    group(`${size}-byte decode: allocation vs buffer reuse`, () => {
      sample("new buffer", (i) =>
        size === 12 ? oid64.toBinObjectId(i.encoded) : oid64.toBinUUID(i.uuidEncoded),
      );
      sample("reused buffer", (i) =>
        size === 12 ? oid64.toBinObjectId(i.encoded, out) : oid64.toBinUUID(i.uuidEncoded, out),
      );
    }),
  );
}
group("Safe integers and bigints", () => {
  sample("fromInt (large safe integer)", (i) => oid64.fromInt(2 ** 52 + i.integer));
  sample("fromBigInt (up to 96 bits)", (i) => oid64.fromBigInt(i.big));
  sample("toBigInt (up to 96 bits)", (i) => oid64.toBigInt(i.bigEncoded));
});
summary(() =>
  group("Default encoder construction", () => {
    bench("5.2.1", () => new legacyModule.Encoder());
    bench("6.0.0", () => new Encoder600());
    bench("6.1.0", () => new Encoder());
  }),
);

await run();
