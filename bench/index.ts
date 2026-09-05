import { bench, group, run, summary } from "mitata";
import { oid64 } from "../src/index.ts";

const objectIdHex = "581653766c5dbc10f0aceb55";
const objectIdEnc = oid64.fromObjectId(objectIdHex);
const objectIdBin = oid64.toBinObjectId(objectIdEnc);
const uuid = "6d2bb408-3176-42d3-b473-3d251f19569f";
const uuidEnc = oid64.fromUUID(uuid);
const uuidBin = oid64.toBinUUID(uuidEnc);
const int = 6083061;
const intEnc = oid64.fromInt(int);
const big = 27261671373252370877777767253n;
const bigEnc = oid64.fromBigInt(big);
const scratch12 = new Uint8Array(12);
const scratch16 = new Uint8Array(16);

summary(() => {
  group("ObjectId", () => {
    bench("fromObjectId (hex -> b64)", () => oid64.fromObjectId(objectIdHex));
    bench("toObjectId (b64 -> hex)", () => oid64.toObjectId(objectIdEnc));
    bench("fromBinObjectId (bytes -> b64)", () => oid64.fromBinObjectId(objectIdBin));
    bench("toBinObjectId (b64 -> bytes)", () => oid64.toBinObjectId(objectIdEnc));
    bench("toBinObjectId (b64 -> reused buffer)", () =>
      oid64.toBinObjectId(objectIdEnc, scratch12),
    );
    bench("Buffer.from(hex).toString('base64url') [node baseline]", () =>
      Buffer.from(objectIdHex, "hex").toString("base64url"),
    );
  });

  group("UUID", () => {
    bench("fromUUID (dashed -> b64)", () => oid64.fromUUID(uuid));
    bench("toUUID (b64 -> dashed)", () => oid64.toUUID(uuidEnc));
    bench("fromBinUUID (bytes -> b64)", () => oid64.fromBinUUID(uuidBin));
    bench("toBinUUID (b64 -> bytes)", () => oid64.toBinUUID(uuidEnc));
    bench("toBinUUID (b64 -> reused buffer)", () => oid64.toBinUUID(uuidEnc, scratch16));
  });

  group("number / bigint", () => {
    bench("fromInt", () => oid64.fromInt(int));
    bench("toInt", () => oid64.toInt(intEnc));
    bench("fromInt (2^52)", () => oid64.fromInt(2 ** 52));
    bench("toInt (9 chars)", () => oid64.toInt("f________"));
    bench("fromBigInt (96 bit)", () => oid64.fromBigInt(big));
    bench("toBigInt (96 bit)", () => oid64.toBigInt(bigEnc));
  });
});

await run();
