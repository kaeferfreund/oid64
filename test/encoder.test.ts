import { describe, expect, test } from "bun:test";
import { DEFAULT_BASE, Encoder, Oid64Error, oid64 } from "../src/index.ts";

// ---------------------------------------------------------------------------
// Fixtures (kept from the original test-suite so the wire format stays stable)
// ---------------------------------------------------------------------------

const objectIds: Array<[hex: string, encoded: string, big: bigint, bytes: Uint8Array]> = [
  [
    "581653766c5dbc10f0aceb55",
    "WBZTdmxdvBDwrOtV",
    27261671373252370877777767253n,
    Uint8Array.from([88, 22, 83, 118, 108, 93, 188, 16, 240, 172, 235, 85]),
  ],
  [
    "581653766c5dbc10f0acefff",
    "WBZTdmxdvBDwrO__",
    27261671373252370877777768447n,
    Uint8Array.from([88, 22, 83, 118, 108, 93, 188, 16, 240, 172, 239, 255]),
  ],
  [
    "581653766c5dbc10f0ace000",
    "WBZTdmxdvBDwrOAA",
    27261671373252370877777764352n,
    Uint8Array.from([88, 22, 83, 118, 108, 93, 188, 16, 240, 172, 224, 0]),
  ],
  ["000000000000000000000000", "AAAAAAAAAAAAAAAA", 0n, new Uint8Array(12)],
  ["ffffffffffffffffffffffff", "________________", (1n << 96n) - 1n, new Uint8Array(12).fill(255)],
];

const uuids: Array<[canonical: string, encoded: string, bytes: Uint8Array]> = [
  [
    "6d2bb408-3176-42d3-b473-3d251f19569f",
    "bSu0CDF2QtO0cz0lHxlWCf",
    Uint8Array.from([
      0x6d, 0x2b, 0xb4, 0x08, 0x31, 0x76, 0x42, 0xd3, 0xb4, 0x73, 0x3d, 0x25, 0x1f, 0x19, 0x56,
      0x9f,
    ]),
  ],
  [
    "ca0b7075-5ca6-44c7-a707-8add4a4a87d2",
    "ygtwdVymRMenB4rdSkqHDS",
    Uint8Array.from([
      0xca, 0x0b, 0x70, 0x75, 0x5c, 0xa6, 0x44, 0xc7, 0xa7, 0x07, 0x8a, 0xdd, 0x4a, 0x4a, 0x87,
      0xd2,
    ]),
  ],
  [
    "b4fc0f24-19fc-40f5-a0e9-f70ddeec78e1",
    "tPwPJBn8QPWg6fcN3ux4Dh",
    Uint8Array.from([
      0xb4, 0xfc, 0x0f, 0x24, 0x19, 0xfc, 0x40, 0xf5, 0xa0, 0xe9, 0xf7, 0x0d, 0xde, 0xec, 0x78,
      0xe1,
    ]),
  ],
  [
    "76955caf-eff1-4eb5-84e0-689737909150",
    "dpVcr-_xTrWE4GiXN5CRBQ",
    Uint8Array.from([
      0x76, 0x95, 0x5c, 0xaf, 0xef, 0xf1, 0x4e, 0xb5, 0x84, 0xe0, 0x68, 0x97, 0x37, 0x90, 0x91,
      0x50,
    ]),
  ],
  [
    "0abb80ef-d7a2-4095-b35a-af8f67b09555",
    "CruA79eiQJWzWq-PZ7CVBV",
    Uint8Array.from([
      0x0a, 0xbb, 0x80, 0xef, 0xd7, 0xa2, 0x40, 0x95, 0xb3, 0x5a, 0xaf, 0x8f, 0x67, 0xb0, 0x95,
      0x55,
    ]),
  ],
  ["00000000-0000-0000-0000-000000000000", "AAAAAAAAAAAAAAAAAAAAAA", new Uint8Array(16)],
  ["ffffffff-ffff-ffff-ffff-ffffffffffff", "____________________D_", new Uint8Array(16).fill(255)],
];

const ints: Array<[value: number, encoded: string]> = [
  [0, "A"],
  [1, "B"],
  [63, "_"],
  [64, "BA"],
  [257, "EB"],
  [325, "FF"],
  [402, "GS"],
  [2104809, "IB3p"],
  [6083061, "XNH1"],
  [2 ** 30 - 1, "_____"],
  [2 ** 30, "BAAAAA"],
  [2 ** 31 - 1, "B_____"],
  [2 ** 31, "CAAAAA"],
  [2 ** 32, "EAAAAA"],
  [2 ** 53 - 1, "f________"],
];

// ---------------------------------------------------------------------------
// Reference implementations used as oracles for randomized tests
// ---------------------------------------------------------------------------

/** Canonical big-endian base-64 encoding of an arbitrary non-negative bigint. */
function refEncodeBig(n: bigint, base = DEFAULT_BASE): string {
  let out = "";
  do {
    out = base[Number(n & 63n)] + out;
    n >>= 6n;
  } while (n > 0n);
  return out;
}

function bytesToBig(bytes: Uint8Array): bigint {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  return n;
}

function bytesToHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

function bytesToUUID(bytes: Uint8Array): string {
  const h = bytesToHex(bytes);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

function randomSafeInt(): number {
  // Bias towards interesting magnitudes: spread exponent uniformly over 0..53 bits.
  const bits = Math.floor(Math.random() * 54);
  const max = 2 ** bits;
  return Math.floor(Math.random() * Math.min(max, Number.MAX_SAFE_INTEGER + 1));
}

function randomBig(): bigint {
  const len = 1 + Math.floor(Math.random() * 40);
  return bytesToBig(randomBytes(len));
}

const ROUNDS = 20_000;

// ---------------------------------------------------------------------------
// Constructor
// ---------------------------------------------------------------------------

describe("Encoder constructor", () => {
  test("uses the URL-safe base64 alphabet by default", () => {
    expect(new Encoder().base).toBe(DEFAULT_BASE);
    expect(oid64.base).toBe(DEFAULT_BASE);
  });

  test("accepts a custom 64-character ASCII alphabet", () => {
    const custom = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
    const encoder = new Encoder(custom);
    expect(encoder.base).toBe(custom);
    expect(encoder.fromObjectId("000000000000000000000000")).toBe("aaaaaaaaaaaaaaaa");
  });

  test.each([
    ["not a string", 123 as unknown as string, "must be a string"],
    ["null", null as unknown as string, "must be a string"],
    ["too short", "abc", "exactly 64 characters"],
    ["too long", `${DEFAULT_BASE}x`, "exactly 64 characters"],
    ["duplicate characters", `A${DEFAULT_BASE.slice(1, 63)}A`, "must not repeat"],
    ["non-ASCII characters", `é${DEFAULT_BASE.slice(1)}`, "must be ASCII"],
  ])("rejects an alphabet that is %s", (_label, base, message) => {
    expect(() => new Encoder(base)).toThrow(Oid64Error);
    expect(() => new Encoder(base)).toThrow(message);
  });
});

// ---------------------------------------------------------------------------
// ObjectId
// ---------------------------------------------------------------------------

describe("ObjectId", () => {
  test.each(objectIds)("fromObjectId(%s) -> %s", (hex, encoded) => {
    expect(oid64.fromObjectId(hex)).toBe(encoded);
  });

  test.each(objectIds)("fromObjectId accepts uppercase hex for %s", (hex, encoded) => {
    expect(oid64.fromObjectId(hex.toUpperCase())).toBe(encoded);
  });

  test.each(objectIds)("toObjectId(%s) -> %s", (hex, encoded) => {
    expect(oid64.toObjectId(encoded)).toBe(hex);
  });

  test.each(objectIds)("fromBinObjectId / toBinObjectId for %s", (_hex, encoded, _big, bytes) => {
    expect(oid64.fromBinObjectId(bytes)).toBe(encoded);
    expect(oid64.toBinObjectId(encoded)).toEqual(bytes);
  });

  test("fromBinObjectId accepts a Node Buffer", () => {
    expect(oid64.fromBinObjectId(Buffer.from(objectIds[0]![0], "hex"))).toBe(objectIds[0]![1]);
  });

  test("toBinObjectId writes into a provided buffer and returns it", () => {
    const out = new Uint8Array(20).fill(7);
    const result = oid64.toBinObjectId(objectIds[0]![1], out);
    expect(result).toBe(out);
    expect<Uint8Array>(out.subarray(0, 12)).toEqual(objectIds[0]![3]);
    expect(out.subarray(12)).toEqual(new Uint8Array(8).fill(7));
  });

  test("encoding matches standard base64url (12 bytes = 16 chars, no padding)", () => {
    for (let i = 0; i < ROUNDS; i++) {
      const bytes = randomBytes(12);
      const expected = Buffer.from(bytes).toString("base64url");
      expect(oid64.fromBinObjectId(bytes)).toBe(expected);
      expect(oid64.fromObjectId(bytesToHex(bytes))).toBe(expected);
    }
  });

  test("round-trips random ObjectIds through all four methods", () => {
    for (let i = 0; i < ROUNDS; i++) {
      const bytes = randomBytes(12);
      const hex = bytesToHex(bytes);
      const encoded = oid64.fromObjectId(hex);
      expect(encoded).toHaveLength(16);
      expect(oid64.toObjectId(encoded)).toBe(hex);
      expect(oid64.fromBinObjectId(bytes)).toBe(encoded);
      expect(oid64.toBinObjectId(encoded)).toEqual(bytes);
    }
  });

  test("decoding matches standard base64url for every 16-char alphabet string", () => {
    for (let i = 0; i < ROUNDS; i++) {
      const encoded = Buffer.from(randomBytes(12)).toString("base64url");
      const expected = Uint8Array.from(Buffer.from(encoded, "base64url"));
      expect(oid64.toBinObjectId(encoded)).toEqual(expected);
      expect(oid64.toObjectId(encoded)).toBe(bytesToHex(expected));
    }
  });

  describe("rejects invalid input", () => {
    test.each([
      ["a number", 42 as unknown as string],
      ["undefined", undefined as unknown as string],
      ["null", null as unknown as string],
      ["an object", {} as unknown as string],
    ])("fromObjectId with %s", (_label, value) => {
      expect(() => oid64.fromObjectId(value)).toThrow(Oid64Error);
    });

    test.each([
      ["empty", ""],
      ["too short", "581653766c5dbc10f0aceb5"],
      ["too long", "581653766c5dbc10f0aceb555"],
      ["non-hex ASCII", "581653766c5dbc10f0aceb5g"],
      ["a dash", "581653766c5dbc10f0aceb5-"],
      ["a space", "581653766c5dbc10f0aceb5 "],
      ["a latin-1 char", "581653766c5dbc10f0aceb5é"],
      ["a CJK char", "581653766c5dbc10f0aceb5中"],
      ["a surrogate pair", "581653766c5dbc10f0aceb😀"],
      ["a NUL char", "581653766c5dbc10f0aceb5\0"],
    ])("fromObjectId with %s", (_label, value) => {
      expect(() => oid64.fromObjectId(value)).toThrow(Oid64Error);
    });

    test.each([
      ["empty", ""],
      ["too short", "WBZTdmxdvBDwrOt"],
      ["too long", "WBZTdmxdvBDwrOtVV"],
      ["standard base64 plus", "WBZTdmxdvBDwrOt+"],
      ["standard base64 slash", "WBZTdmxdvBDwrOt/"],
      ["padding", "WBZTdmxdvBDwrOt="],
      ["a space", "WBZTdmxdvBDwrOt "],
      ["a latin-1 char", "WBZTdmxdvBDwrOté"],
      ["a CJK char", "WBZTdmxdvBDwrOt中"],
      ["a surrogate pair", "WBZTdmxdvBDwrO😀"],
      ["a NUL char", "WBZTdmxdvBDwrOt\0"],
      ["char code 128 + 'A' (aliasing guard)", `WBZTdmxdvBDwrOt${String.fromCharCode(0x141)}`],
    ])("toObjectId / toBinObjectId with %s", (_label, value) => {
      expect(() => oid64.toObjectId(value)).toThrow(Oid64Error);
      expect(() => oid64.toBinObjectId(value)).toThrow(Oid64Error);
    });

    test.each([
      ["a string", "581653766c5dbc10f0aceb55" as unknown as Uint8Array],
      ["a plain array", [1, 2, 3] as unknown as Uint8Array],
      ["an Int8Array", new Int8Array(12) as unknown as Uint8Array],
      ["11 bytes", new Uint8Array(11)],
      ["13 bytes", new Uint8Array(13)],
    ])("fromBinObjectId with %s", (_label, value) => {
      expect(() => oid64.fromBinObjectId(value)).toThrow(Oid64Error);
    });

    test("toBinObjectId with an unsuitable output buffer", () => {
      expect(() => oid64.toBinObjectId(objectIds[0]![1], new Uint8Array(11))).toThrow(Oid64Error);
      expect(() => oid64.toBinObjectId(objectIds[0]![1], [] as unknown as Uint8Array)).toThrow(
        Oid64Error,
      );
    });
  });
});

// ---------------------------------------------------------------------------
// UUID
// ---------------------------------------------------------------------------

describe("UUID", () => {
  test.each(uuids)("fromUUID(%s) -> %s", (uuid, encoded) => {
    expect(oid64.fromUUID(uuid)).toBe(encoded);
  });

  test.each(uuids)("fromUUID accepts uppercase and raw hex for %s", (uuid, encoded) => {
    expect(oid64.fromUUID(uuid.toUpperCase())).toBe(encoded);
    expect(oid64.fromUUID(uuid.replaceAll("-", ""))).toBe(encoded);
    expect(oid64.fromUUID(uuid.replaceAll("-", "").toUpperCase())).toBe(encoded);
  });

  test.each(uuids)("toUUID(%s) -> canonical lowercase dashed", (uuid, encoded) => {
    expect(oid64.toUUID(encoded)).toBe(uuid);
  });

  test.each(uuids)("fromBinUUID / toBinUUID for %s", (_uuid, encoded, bytes) => {
    expect(oid64.fromBinUUID(bytes)).toBe(encoded);
    expect(oid64.toBinUUID(encoded)).toEqual(bytes);
  });

  test("toBinUUID writes into a provided buffer and returns it", () => {
    const out = new Uint8Array(32).fill(9);
    const result = oid64.toBinUUID(uuids[0]![1], out);
    expect(result).toBe(out);
    expect<Uint8Array>(out.subarray(0, 16)).toEqual(uuids[0]![2]);
    expect(out.subarray(16)).toEqual(new Uint8Array(16).fill(9));
  });

  test("first 20 chars match standard base64url of the first 15 bytes", () => {
    for (let i = 0; i < ROUNDS; i++) {
      const bytes = randomBytes(16);
      const encoded = oid64.fromBinUUID(bytes);
      expect(encoded).toHaveLength(22);
      expect(encoded.slice(0, 20)).toBe(Buffer.from(bytes.subarray(0, 15)).toString("base64url"));
      const last = bytes[15]!;
      expect(encoded.slice(20)).toBe(DEFAULT_BASE[last >> 6]! + DEFAULT_BASE[last & 63]);
    }
  });

  test("round-trips random UUIDs through all four methods", () => {
    for (let i = 0; i < ROUNDS; i++) {
      const bytes = randomBytes(16);
      const uuid = bytesToUUID(bytes);
      const encoded = oid64.fromUUID(uuid);
      expect(oid64.toUUID(encoded)).toBe(uuid);
      expect(oid64.fromBinUUID(bytes)).toBe(encoded);
      expect(oid64.toBinUUID(encoded)).toEqual(bytes);
      expect(oid64.fromUUID(bytesToHex(bytes))).toBe(encoded);
    }
  });

  test("round-trips crypto.randomUUID() output", () => {
    for (let i = 0; i < ROUNDS; i++) {
      const uuid = crypto.randomUUID();
      expect(oid64.toUUID(oid64.fromUUID(uuid))).toBe(uuid);
    }
  });

  describe("rejects invalid input", () => {
    test.each([
      ["a number", 42 as unknown as string],
      ["null", null as unknown as string],
      ["empty", ""],
      ["35 chars", "6d2bb408-3176-42d3-b473-3d251f19569"],
      ["37 chars", "6d2bb408-3176-42d3-b473-3d251f19569ff"],
      ["31 raw chars", "6d2bb408317642d3b4733d251f19569"],
      ["33 raw chars", "6d2bb408317642d3b4733d251f19569ff"],
      ["misplaced dashes", "6d2bb4083-176-42d3-b473-3d251f19569f"],
      ["underscores instead of dashes", "6d2bb408_3176_42d3_b473_3d251f19569f"],
      ["braces", "{6d2bb408-3176-42d3-b473-3d251f1956}"],
      ["non-hex ASCII", "6d2bb408-3176-42d3-b473-3d251f19569g"],
      ["non-hex in raw form", "6d2bb408317642d3b4733d251f19569g"],
      ["a latin-1 char", "6d2bb408-3176-42d3-b473-3d251f19569é"],
      ["a surrogate pair", "6d2bb408-3176-42d3-b473-3d251f1956😀"],
      ["dash inside raw form", "6d2bb408317642d3b4733d251f1956-f"],
    ])("fromUUID with %s", (_label, value) => {
      expect(() => oid64.fromUUID(value)).toThrow(Oid64Error);
    });

    test.each([
      ["a number", 42 as unknown as string],
      ["empty", ""],
      ["21 chars", "bSu0CDF2QtO0cz0lHxlWC"],
      ["23 chars", "bSu0CDF2QtO0cz0lHxlWCff"],
      ["standard base64 plus", "bSu0CDF2QtO0cz0lHxlWC+"],
      ["a space", "bSu0CDF2QtO0cz0lHxlWC "],
      ["a latin-1 char", "bSu0CDF2QtO0cz0lHxlWCé"],
      ["a surrogate pair", "bSu0CDF2QtO0cz0lHxlW😀"],
      ["non-canonical final pair (E_)", "bSu0CDF2QtO0cz0lHxlWE_"],
      ["non-canonical final pair (__)", "bSu0CDF2QtO0cz0lHxlW__"],
      [
        "char code 128 + 'A' (aliasing guard)",
        `bSu0CDF2QtO0cz0lHxlWC${String.fromCharCode(0x141)}`,
      ],
    ])("toUUID / toBinUUID with %s", (_label, value) => {
      expect(() => oid64.toUUID(value)).toThrow(Oid64Error);
      expect(() => oid64.toBinUUID(value)).toThrow(Oid64Error);
    });

    test("final pair must encode a single byte (first char A..D)", () => {
      for (const c of "ABCD") expect(() => oid64.toUUID(`AAAAAAAAAAAAAAAAAAAA${c}A`)).not.toThrow();
      for (const c of "EFZaz09-_") {
        expect(() => oid64.toUUID(`AAAAAAAAAAAAAAAAAAAA${c}A`)).toThrow("non-canonical");
      }
    });

    test.each([
      ["a string", "x" as unknown as Uint8Array],
      ["15 bytes", new Uint8Array(15)],
      ["17 bytes", new Uint8Array(17)],
    ])("fromBinUUID with %s", (_label, value) => {
      expect(() => oid64.fromBinUUID(value)).toThrow(Oid64Error);
    });

    test("toBinUUID with an unsuitable output buffer", () => {
      expect(() => oid64.toBinUUID(uuids[0]![1], new Uint8Array(15))).toThrow(Oid64Error);
    });
  });
});

// ---------------------------------------------------------------------------
// number
// ---------------------------------------------------------------------------

describe("number", () => {
  test.each(ints)("fromInt(%d) -> %s", (value, encoded) => {
    expect(oid64.fromInt(value)).toBe(encoded);
  });

  test.each(ints)("toInt(%s) -> %d", (value, encoded) => {
    expect(oid64.toInt(encoded)).toBe(value);
  });

  test("toInt accepts leading zero characters", () => {
    expect(oid64.toInt("AAAB")).toBe(1);
    expect(oid64.toInt("AAAAAAAAA")).toBe(0);
  });

  test("random safe integers match the bigint reference and round-trip", () => {
    for (let i = 0; i < ROUNDS; i++) {
      const n = randomSafeInt();
      const encoded = oid64.fromInt(n);
      expect(encoded).toBe(refEncodeBig(BigInt(n)));
      expect(oid64.toInt(encoded)).toBe(n);
      expect(oid64.toBigInt(encoded)).toBe(BigInt(n));
    }
  });

  test("boundaries around 2^30, 2^31, 2^32 and MAX_SAFE_INTEGER", () => {
    for (const b of [2 ** 30, 2 ** 31, 2 ** 32, 2 ** 48, Number.MAX_SAFE_INTEGER]) {
      for (const n of [b - 1, b, b + 1]) {
        if (!Number.isSafeInteger(n)) continue;
        expect(oid64.toInt(oid64.fromInt(n))).toBe(n);
        expect(oid64.fromInt(n)).toBe(refEncodeBig(BigInt(n)));
      }
    }
  });

  test.each([
    ["negative", -1],
    ["negative zero is fine but -5 is not", -5],
    ["a float", 1.5],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["MAX_SAFE_INTEGER + 1", Number.MAX_SAFE_INTEGER + 1],
    ["2^60", 2 ** 60],
    ["a string", "42" as unknown as number],
    ["a bigint", 42n as unknown as number],
    ["null", null as unknown as number],
  ])("fromInt rejects %s", (_label, value) => {
    expect(() => oid64.fromInt(value)).toThrow(Oid64Error);
  });

  test("fromInt(-0) encodes as zero", () => {
    expect(oid64.fromInt(-0)).toBe("A");
  });

  test.each([
    ["a number", 42 as unknown as string],
    ["empty", ""],
    ["10 chars", "AAAAAAAAAA"],
    ["invalid char", "XN+1"],
    ["a space", "XN 1"],
    ["a latin-1 char", "XNé1"],
    ["a surrogate pair", "XN😀"],
    ["9 chars above MAX_SAFE_INTEGER", "gAAAAAAAA"],
    ["9 chars all max", "_________"],
  ])("toInt rejects %s", (_label, value) => {
    expect(() => oid64.toInt(value)).toThrow(Oid64Error);
  });
});

// ---------------------------------------------------------------------------
// bigint
// ---------------------------------------------------------------------------

describe("bigint", () => {
  test.each(objectIds)("fromBigInt / toBigInt for ObjectId %s", (_hex, encoded, big) => {
    expect(oid64.fromBigInt(big)).toBe(encoded.replace(/^A+(?=.)/, ""));
    expect(oid64.toBigInt(encoded)).toBe(big);
  });

  test("small values and boundaries", () => {
    expect(oid64.fromBigInt(0n)).toBe("A");
    expect(oid64.fromBigInt(1n)).toBe("B");
    expect(oid64.fromBigInt(63n)).toBe("_");
    expect(oid64.fromBigInt(64n)).toBe("BA");
    expect(oid64.fromBigInt(2n ** 30n - 1n)).toBe("_____");
    expect(oid64.fromBigInt(2n ** 30n)).toBe("BAAAAA");
    expect(oid64.fromBigInt(2n ** 60n)).toBe("BAAAAAAAAAA");
    expect(oid64.fromBigInt(2n ** 64n - 1n)).toBe("P__________");
    expect(oid64.toBigInt("P__________")).toBe(2n ** 64n - 1n);
  });

  test("toBigInt accepts leading zero characters", () => {
    expect(oid64.toBigInt("AAAAAAAAAAAAAAAB")).toBe(1n);
  });

  test("random bigints of 1..40 bytes match the reference and round-trip", () => {
    for (let i = 0; i < ROUNDS; i++) {
      const n = randomBig();
      const encoded = oid64.fromBigInt(n);
      expect(encoded).toBe(refEncodeBig(n));
      expect(oid64.toBigInt(encoded)).toBe(n);
    }
  });

  test("every string length from 1 to 60 decodes correctly", () => {
    for (let len = 1; len <= 60; len++) {
      const chars = Array.from({ length: len }, () => DEFAULT_BASE[Math.floor(Math.random() * 64)]);
      const encoded = chars.join("");
      let expected = 0n;
      for (const c of chars) expected = (expected << 6n) | BigInt(DEFAULT_BASE.indexOf(c!));
      expect(oid64.toBigInt(encoded)).toBe(expected);
    }
  });

  test("agrees with fromInt for every safe integer it is given", () => {
    for (const [value, encoded] of ints) {
      expect(oid64.fromBigInt(BigInt(value))).toBe(encoded);
      expect(oid64.toBigInt(encoded)).toBe(BigInt(value));
    }
  });

  test.each([
    ["negative", -1n],
    ["a number", 42 as unknown as bigint],
    ["a string", "42" as unknown as bigint],
    ["null", null as unknown as bigint],
  ])("fromBigInt rejects %s", (_label, value) => {
    expect(() => oid64.fromBigInt(value)).toThrow(Oid64Error);
  });

  test.each([
    ["a number", 42 as unknown as string],
    ["empty", ""],
    ["invalid char in head chunk", "+AAAAA"],
    ["invalid char in body chunk", "AAAAA+AAAA"],
    ["a latin-1 char", "AAé"],
    ["a surrogate pair", "AA😀"],
  ])("toBigInt rejects %s", (_label, value) => {
    expect(() => oid64.toBigInt(value)).toThrow(Oid64Error);
  });
});

// ---------------------------------------------------------------------------
// Custom alphabet
// ---------------------------------------------------------------------------

describe("custom alphabet", () => {
  const custom = "zyxwvutsrqponmlkjihgfedcbaZYXWVUTSRQPONMLKJIHGFEDCBA9876543210_-";
  const encoder = new Encoder(custom);

  test("round-trips everything and matches the bigint reference", () => {
    for (let i = 0; i < 2_000; i++) {
      const oid = randomBytes(12);
      const uuid = randomBytes(16);
      const n = randomSafeInt();
      const big = randomBig();

      const oidEnc = encoder.fromBinObjectId(oid);
      expect(oidEnc).toBe(refEncodeBig(bytesToBig(oid), custom).padStart(16, custom[0]));
      expect(encoder.fromObjectId(bytesToHex(oid))).toBe(oidEnc);
      expect(encoder.toBinObjectId(oidEnc)).toEqual(oid);
      expect(encoder.toObjectId(oidEnc)).toBe(bytesToHex(oid));

      const uuidEnc = encoder.fromBinUUID(uuid);
      expect(encoder.fromUUID(bytesToUUID(uuid))).toBe(uuidEnc);
      expect(encoder.toBinUUID(uuidEnc)).toEqual(uuid);
      expect(encoder.toUUID(uuidEnc)).toBe(bytesToUUID(uuid));

      expect(encoder.fromInt(n)).toBe(refEncodeBig(BigInt(n), custom));
      expect(encoder.toInt(encoder.fromInt(n))).toBe(n);
      expect(encoder.fromBigInt(big)).toBe(refEncodeBig(big, custom));
      expect(encoder.toBigInt(encoder.fromBigInt(big))).toBe(big);
    }
  });

  test("rejects characters from the default alphabet that are not in the custom one", () => {
    const withPlus = `${custom.slice(0, 63)}+`;
    const plusEncoder = new Encoder(withPlus);
    expect(() => plusEncoder.toObjectId("zzzzzzzzzzzzzzz-")).toThrow(Oid64Error);
    expect(plusEncoder.toObjectId("zzzzzzzzzzzzzzz+")).toBe("00000000000000000000003f");
  });

  test("encoders are independent of each other", () => {
    expect(oid64.fromInt(0)).toBe("A");
    expect(encoder.fromInt(0)).toBe("z");
    expect(new Encoder().fromInt(0)).toBe("A");
  });
});

// ---------------------------------------------------------------------------
// Error type
// ---------------------------------------------------------------------------

describe("Oid64Error", () => {
  test("is an Error with a stable name and a helpful message", () => {
    let caught: unknown;
    try {
      oid64.toObjectId("nope");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Oid64Error);
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Oid64Error).name).toBe("Oid64Error");
    expect((caught as Oid64Error).message).toBe(
      "encoded ObjectId must be 16 characters, received 4",
    );
  });
});

describe("runtime guarantees", () => {
  test("JavaScript cannot change the alphabet or reach internal tables", () => {
    const encoder = new Encoder();
    expect(Reflect.set(encoder, "base", DEFAULT_BASE.split("").reverse().join(""))).toBe(false);
    expect(() => Object.defineProperty(encoder, "base", { value: "changed" })).toThrow(TypeError);
    expect(Object.keys(encoder)).toEqual(["base"]);
    // Ordinary properties with the old internal names cannot affect private state.
    Object.assign(encoder, { pairs: [], rev: new Int8Array(128) });
    expect(encoder.fromObjectId(objectIds[0]![0])).toBe(objectIds[0]![1]);
    expect(encoder.toInt(encoder.fromInt(63))).toBe(63);
    expect(new Encoder().toObjectId(objectIds[0]![1])).toBe(objectIds[0]![0]);
  });

  test("formatting errors never invokes properties or coercion on invalid objects", () => {
    const hostile = {
      get constructor(): never {
        throw new Error("constructor accessed");
      },
      [Symbol.toPrimitive](): never {
        throw new Error("coercion invoked");
      },
    };
    for (const value of [Object.create(null), hostile]) {
      expect(() => oid64.fromInt(value as number)).toThrow(Oid64Error);
      expect(() => oid64.fromBigInt(value as bigint)).toThrow(Oid64Error);
      expect(() => oid64.fromObjectId(value as string)).toThrow(Oid64Error);
      expect(() => oid64.fromBinObjectId(value as Uint8Array)).toThrow(Oid64Error);
      expect(() => new Encoder(value as string)).toThrow(Oid64Error);
    }
  });

  test("binary decode errors leave the entire caller buffer unchanged", () => {
    for (const [encoded, decode, size] of [
      [objectIds[0]![1], oid64.toBinObjectId.bind(oid64), 12],
      [uuids[0]![1], oid64.toBinUUID.bind(oid64), 16],
    ] as const) {
      // Use a nonzero byteOffset and protect both sides of the target region.
      const backing = new Uint8Array(size + 10).fill(77);
      const out = backing.subarray(3, size + 6);
      for (let i = 0; i < encoded.length; i++) {
        for (const char of ["!", "é", "中", "\ud800"]) {
          expect(() => decode(encoded.slice(0, i) + char + encoded.slice(i + 1), out)).toThrow(
            Oid64Error,
          );
          expect(backing).toEqual(new Uint8Array(size + 10).fill(77));
        }
      }
      expect(() => decode(encoded.slice(1), out)).toThrow(Oid64Error);
      expect(backing).toEqual(new Uint8Array(size + 10).fill(77));
      const expected = decode(encoded);
      expect(decode(encoded, out)).toBe(out);
      expect<Uint8Array>(out.subarray(0, size)).toEqual(expected);
      expect(backing.subarray(0, 3)).toEqual(new Uint8Array(3).fill(77));
      expect(backing.subarray(size + 3)).toEqual(new Uint8Array(7).fill(77));
    }
    const out = new Uint8Array(20).fill(77);
    expect(() => oid64.toBinUUID(`${uuids[0]![1].slice(0, 20)}E_`, out)).toThrow(Oid64Error);
    expect(out).toEqual(new Uint8Array(20).fill(77));
  });

  test("UUID legacy final byte layout is explicit for every possible byte", () => {
    for (let last = 0; last < 256; last++) {
      const bytes = new Uint8Array(16);
      bytes[15] = last;
      const encoded = "A".repeat(20) + DEFAULT_BASE[last >> 6]! + DEFAULT_BASE[last & 63];
      expect(oid64.fromBinUUID(bytes)).toBe(encoded);
      expect(oid64.toBinUUID(encoded)).toEqual(bytes);
    }
  });
});
