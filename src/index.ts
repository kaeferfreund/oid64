/**
 * oid64 - fast, strict, URL-safe base64 for MongoDB ObjectIds, UUIDs and integers.
 *
 * Every method validates its input completely and throws {@link Oid64Error}
 * instead of ever returning garbage. Hot paths use flat typed-array lookup
 * tables to keep validation and conversion overhead low.
 */

/** URL-safe base64 alphabet (RFC 4648 §5). */
export const DEFAULT_BASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Thrown for every invalid input: wrong type, wrong length, unknown character, out of range. */
export class Oid64Error extends Error {
  override readonly name = "Oid64Error";
}

// ---------------------------------------------------------------------------
// Shared, alphabet-independent tables (built once per process)
// ---------------------------------------------------------------------------

/** hex char code -> nibble value, -1 for anything else. Accepts upper and lower case. */
const HEX_VAL: Int8Array = new Int8Array(128).fill(-1);
for (let i = 0; i < 16; i++) {
  HEX_VAL["0123456789abcdef".charCodeAt(i)] = i;
  HEX_VAL["0123456789ABCDEF".charCodeAt(i)] = i;
}

/** 12-bit value -> 3 lowercase hex chars. */
const HEX3: string[] = new Array<string>(4096);
/** 8-bit value -> 2 lowercase hex chars. */
const HEX2: string[] = new Array<string>(256);
/** 4-bit value -> 1 lowercase hex char. */
const HEX1: string[] = new Array<string>(16);
for (let i = 0; i < 4096; i++) HEX3[i] = i.toString(16).padStart(3, "0");
for (let i = 0; i < 256; i++) HEX2[i] = i.toString(16).padStart(2, "0");
for (let i = 0; i < 16; i++) HEX1[i] = i.toString(16);

/** Nibble index (0..31) -> char index inside a dashed UUID string. */
const UUID_DASHED_POS: Uint8Array = new Uint8Array(32);
/** Nibble index (0..31) -> char index inside a raw 32-char hex string (identity). */
const UUID_RAW_POS: Uint8Array = new Uint8Array(32);
{
  let p = 0;
  for (let i = 0; i < 32; i++) {
    if (i === 8 || i === 12 || i === 16 || i === 20) p++; // skip the dash
    UUID_DASHED_POS[i] = p++;
    UUID_RAW_POS[i] = i;
  }
}

const DASH = 45; // "-".charCodeAt(0)
const TWO_POW_30 = 0x40000000;
const MASK_30 = 0x3fffffff;
const TWO_POW_30_BIG = 0x40000000n;
const MASK_30_BIG = 0x3fffffffn;
const SHIFT_30_BIG = 30n;

// ---------------------------------------------------------------------------
// Helpers (module-level so V8 can inline them into the hot paths)
// ---------------------------------------------------------------------------

/**
 * Reads one hex nibble. Branchless: code points >= 128 are forced negative via
 * the sign trick, unknown ASCII hits -1 in the table. Any negative result
 * means "invalid", which propagates through `<<` and `|` on the caller side.
 */
function hexAt(s: string, i: number): number {
  const c = s.charCodeAt(i);
  return HEX_VAL[c & 127]! | -(c >> 7);
}

/** Reads one alphabet character with the same negative-on-invalid contract as {@link hexAt}. */
function b64At(rev: Int8Array, s: string, i: number): number {
  const c = s.charCodeAt(i);
  return rev[c & 127]! | -(c >> 7);
}

/** Encodes n in [0, 2^30) without leading zero characters ("A" for 0). */
function encodeSmall(base: string, n: number): string {
  let out = base[n & 63] as string;
  n >>= 6;
  while (n > 0) {
    out = base[n & 63] + out;
    n >>= 6;
  }
  return out;
}

/** Encodes n in [0, 2^30) as exactly 5 characters. */
function encodeSmallPadded(base: string, n: number): string {
  return (
    base[(n >> 24) & 63]! +
    base[(n >> 18) & 63] +
    base[(n >> 12) & 63] +
    base[(n >> 6) & 63] +
    base[n & 63]
  );
}

function typeName(value: unknown): string {
  if (value === null) return "null";
  return typeof value;
}

function assertString(value: unknown, what: string): asserts value is string {
  if (typeof value !== "string") {
    throw new Oid64Error(`${what} must be a string, received ${typeName(value)}`);
  }
}

function assertBytes(value: unknown, what: string, length: number): asserts value is Uint8Array {
  if (!(value instanceof Uint8Array)) {
    throw new Oid64Error(`${what} must be a Uint8Array, received ${typeName(value)}`);
  }
  if (value.length !== length) {
    throw new Oid64Error(`${what} must be ${length} bytes long, received ${value.length}`);
  }
}

function assertOut(value: unknown, length: number): asserts value is Uint8Array {
  if (!(value instanceof Uint8Array)) {
    throw new Oid64Error(`output buffer must be a Uint8Array, received ${typeName(value)}`);
  }
  if (value.length < length) {
    throw new Oid64Error(
      `output buffer must hold at least ${length} bytes, received ${value.length}`,
    );
  }
}

function invalidChars(what: string): Oid64Error {
  return new Oid64Error(`${what} contains characters outside the alphabet`);
}

interface Tables {
  readonly pairs: readonly string[];
  readonly rev: Int8Array;
}

let defaultTables: Tables | undefined;

function createTables(base: string): Tables {
  const rev = new Int8Array(128).fill(-1);
  for (let i = 0; i < 64; i++) {
    const c = base.charCodeAt(i);
    if (c > 127) {
      throw new Oid64Error(
        `alphabet must be ASCII, found U+${c.toString(16).toUpperCase()} at index ${i}`,
      );
    }
    if (rev[c] !== -1) {
      throw new Oid64Error(`alphabet must not repeat characters, found "${base[i]}" twice`);
    }
    rev[c] = i;
  }
  const pairs = new Array<string>(4096);
  for (let i = 0; i < 4096; i++) pairs[i] = base[i >> 6]! + base[i & 63];
  return { pairs, rev };
}

// ---------------------------------------------------------------------------
// Encoder
// ---------------------------------------------------------------------------

/**
 * Encodes and decodes ObjectIds, UUIDs, safe integers and bigints to and from
 * a 64-character alphabet. Instances are immutable and safe to share.
 */
export class Encoder {
  /** The 64-character alphabet used by this encoder. */
  readonly base: string;

  /** 12-bit value -> two alphabet characters. */
  readonly #pairs: readonly string[];

  /** ASCII code -> 6-bit value, -1 for characters outside the alphabet. */
  readonly #rev: Int8Array;

  /**
   * @param base 64 unique ASCII characters. Defaults to the URL-safe base64 alphabet.
   * @throws {Oid64Error} if the alphabet is not a string of 64 unique ASCII characters
   */
  constructor(base: string = DEFAULT_BASE) {
    assertString(base, "alphabet");
    if (base.length !== 64) {
      throw new Oid64Error(`alphabet must contain exactly 64 characters, received ${base.length}`);
    }
    // Only the default alphabet is cached; custom alphabets cannot grow a global cache.
    let tables: Tables;
    if (base === DEFAULT_BASE) {
      defaultTables ??= createTables(base);
      tables = defaultTables;
    } else {
      tables = createTables(base);
    }
    this.base = base;
    Object.defineProperty(this, "base", { writable: false, configurable: false });
    this.#pairs = tables.pairs;
    this.#rev = tables.rev;
  }

  // ----- ObjectId ----------------------------------------------------------

  /**
   * Encodes a 24-character ObjectId hex string (either case) into 16 characters.
   * @throws {Oid64Error} on wrong type, wrong length or non-hex characters
   */
  fromObjectId(hex: string): string {
    assertString(hex, "ObjectId");
    if (hex.length !== 24) {
      throw new Oid64Error(`ObjectId must be 24 hex characters, received ${hex.length}`);
    }
    const p = this.#pairs;
    const v0 = (hexAt(hex, 0) << 8) | (hexAt(hex, 1) << 4) | hexAt(hex, 2);
    const v1 = (hexAt(hex, 3) << 8) | (hexAt(hex, 4) << 4) | hexAt(hex, 5);
    const v2 = (hexAt(hex, 6) << 8) | (hexAt(hex, 7) << 4) | hexAt(hex, 8);
    const v3 = (hexAt(hex, 9) << 8) | (hexAt(hex, 10) << 4) | hexAt(hex, 11);
    const v4 = (hexAt(hex, 12) << 8) | (hexAt(hex, 13) << 4) | hexAt(hex, 14);
    const v5 = (hexAt(hex, 15) << 8) | (hexAt(hex, 16) << 4) | hexAt(hex, 17);
    const v6 = (hexAt(hex, 18) << 8) | (hexAt(hex, 19) << 4) | hexAt(hex, 20);
    const v7 = (hexAt(hex, 21) << 8) | (hexAt(hex, 22) << 4) | hexAt(hex, 23);
    if ((v0 | v1 | v2 | v3 | v4 | v5 | v6 | v7) < 0) throw invalidChars("ObjectId");
    return p[v0]! + p[v1] + p[v2] + p[v3] + p[v4] + p[v5] + p[v6] + p[v7];
  }

  /**
   * Decodes a 16-character string into a lowercase 24-character ObjectId hex string.
   * @throws {Oid64Error} on wrong type, wrong length or characters outside the alphabet
   */
  toObjectId(id: string): string {
    assertString(id, "encoded ObjectId");
    if (id.length !== 16) {
      throw new Oid64Error(`encoded ObjectId must be 16 characters, received ${id.length}`);
    }
    const r = this.#rev;
    const v0 = (b64At(r, id, 0) << 6) | b64At(r, id, 1);
    const v1 = (b64At(r, id, 2) << 6) | b64At(r, id, 3);
    const v2 = (b64At(r, id, 4) << 6) | b64At(r, id, 5);
    const v3 = (b64At(r, id, 6) << 6) | b64At(r, id, 7);
    const v4 = (b64At(r, id, 8) << 6) | b64At(r, id, 9);
    const v5 = (b64At(r, id, 10) << 6) | b64At(r, id, 11);
    const v6 = (b64At(r, id, 12) << 6) | b64At(r, id, 13);
    const v7 = (b64At(r, id, 14) << 6) | b64At(r, id, 15);
    if ((v0 | v1 | v2 | v3 | v4 | v5 | v6 | v7) < 0) throw invalidChars("encoded ObjectId");
    return HEX3[v0]! + HEX3[v1] + HEX3[v2] + HEX3[v3] + HEX3[v4] + HEX3[v5] + HEX3[v6] + HEX3[v7];
  }

  /**
   * Encodes 12 raw ObjectId bytes into 16 characters.
   * @throws {Oid64Error} if `bytes` is not a Uint8Array of length 12
   */
  fromBinObjectId(bytes: Uint8Array): string {
    assertBytes(bytes, "ObjectId", 12);
    const p = this.#pairs;
    return (
      p[(bytes[0]! << 4) | (bytes[1]! >> 4)]! +
      p[((bytes[1]! & 15) << 8) | bytes[2]!] +
      p[(bytes[3]! << 4) | (bytes[4]! >> 4)] +
      p[((bytes[4]! & 15) << 8) | bytes[5]!] +
      p[(bytes[6]! << 4) | (bytes[7]! >> 4)] +
      p[((bytes[7]! & 15) << 8) | bytes[8]!] +
      p[(bytes[9]! << 4) | (bytes[10]! >> 4)] +
      p[((bytes[10]! & 15) << 8) | bytes[11]!]
    );
  }

  /**
   * Decodes a 16-character string into 12 raw ObjectId bytes.
   * Leaves a supplied buffer unchanged on invalid input. Bytes after the result are untouched.
   * @param out optional target buffer (at least 12 bytes); a new one is allocated otherwise
   * @throws {Oid64Error} on invalid input or an unsuitable `out` buffer
   */
  toBinObjectId(id: string, out?: Uint8Array): Uint8Array {
    assertString(id, "encoded ObjectId");
    if (id.length !== 16) {
      throw new Oid64Error(`encoded ObjectId must be 16 characters, received ${id.length}`);
    }
    if (out !== undefined) assertOut(out, 12);
    const r = this.#rev;
    // Keep fixed-size groups inline; validate before any caller-buffer writes.
    const v0 =
      (b64At(r, id, 0) << 18) | (b64At(r, id, 1) << 12) | (b64At(r, id, 2) << 6) | b64At(r, id, 3);
    const v1 =
      (b64At(r, id, 4) << 18) | (b64At(r, id, 5) << 12) | (b64At(r, id, 6) << 6) | b64At(r, id, 7);
    const v2 =
      (b64At(r, id, 8) << 18) |
      (b64At(r, id, 9) << 12) |
      (b64At(r, id, 10) << 6) |
      b64At(r, id, 11);
    const v3 =
      (b64At(r, id, 12) << 18) |
      (b64At(r, id, 13) << 12) |
      (b64At(r, id, 14) << 6) |
      b64At(r, id, 15);
    if ((v0 | v1 | v2 | v3) < 0) throw invalidChars("encoded ObjectId");
    if (out === undefined) out = new Uint8Array(12);
    out[0] = v0 >> 16;
    out[1] = v0 >> 8;
    out[2] = v0;
    out[3] = v1 >> 16;
    out[4] = v1 >> 8;
    out[5] = v1;
    out[6] = v2 >> 16;
    out[7] = v2 >> 8;
    out[8] = v2;
    out[9] = v3 >> 16;
    out[10] = v3 >> 8;
    out[11] = v3;
    return out;
  }

  // ----- UUID --------------------------------------------------------------

  /**
   * Encodes a UUID into 22 characters. Accepts the canonical dashed form
   * (36 chars) or raw hex (32 chars), either case.
   * @throws {Oid64Error} on wrong type, wrong length, misplaced dashes or non-hex characters
   */
  fromUUID(uuid: string): string {
    assertString(uuid, "UUID");
    let pos: Uint8Array;
    if (uuid.length === 36) {
      if (
        uuid.charCodeAt(8) !== DASH ||
        uuid.charCodeAt(13) !== DASH ||
        uuid.charCodeAt(18) !== DASH ||
        uuid.charCodeAt(23) !== DASH
      ) {
        throw new Oid64Error("UUID must have dashes at positions 8, 13, 18 and 23");
      }
      pos = UUID_DASHED_POS;
    } else if (uuid.length === 32) {
      pos = UUID_RAW_POS;
    } else {
      throw new Oid64Error(
        `UUID must be 36 (dashed) or 32 (raw hex) characters, received ${uuid.length}`,
      );
    }
    const p = this.#pairs;
    let out = "";
    let bad = 0;
    for (let n = 0; n < 30; n += 3) {
      const v =
        (hexAt(uuid, pos[n]!) << 8) | (hexAt(uuid, pos[n + 1]!) << 4) | hexAt(uuid, pos[n + 2]!);
      bad |= v;
      out += p[v];
    }
    // Last byte (nibbles 30, 31) is zero-extended to 12 bits -> 2 chars, first one in "A".."D".
    const last = (hexAt(uuid, pos[30]!) << 4) | hexAt(uuid, pos[31]!);
    if ((bad | last) < 0) throw invalidChars("UUID");
    return out + p[last];
  }

  /**
   * Decodes a 22-character string into a lowercase, dashed UUID.
   * @throws {Oid64Error} on wrong type, wrong length, characters outside the alphabet,
   * or a non-canonical final pair (the last two characters must encode a single byte)
   */
  toUUID(id: string): string {
    assertString(id, "encoded UUID");
    if (id.length !== 22) {
      throw new Oid64Error(`encoded UUID must be 22 characters, received ${id.length}`);
    }
    const r = this.#rev;
    const v0 = (b64At(r, id, 0) << 6) | b64At(r, id, 1);
    const v1 = (b64At(r, id, 2) << 6) | b64At(r, id, 3);
    const v2 = (b64At(r, id, 4) << 6) | b64At(r, id, 5);
    const v3 = (b64At(r, id, 6) << 6) | b64At(r, id, 7);
    const v4 = (b64At(r, id, 8) << 6) | b64At(r, id, 9);
    const v5 = (b64At(r, id, 10) << 6) | b64At(r, id, 11);
    const v6 = (b64At(r, id, 12) << 6) | b64At(r, id, 13);
    const v7 = (b64At(r, id, 14) << 6) | b64At(r, id, 15);
    const v8 = (b64At(r, id, 16) << 6) | b64At(r, id, 17);
    const v9 = (b64At(r, id, 18) << 6) | b64At(r, id, 19);
    const v10 = (b64At(r, id, 20) << 6) | b64At(r, id, 21);
    if ((v0 | v1 | v2 | v3 | v4 | v5 | v6 | v7 | v8 | v9 | v10) < 0) {
      throw invalidChars("encoded UUID");
    }
    if (v10 > 255) throw new Oid64Error("encoded UUID has a non-canonical final pair");
    // Nibble layout: 8-4-4-4-12. Triplets straddling a dash are split via HEX2/HEX1.
    return (
      HEX3[v0]! +
      HEX3[v1] +
      HEX2[v2 >> 4] +
      "-" +
      HEX1[v2 & 15] +
      HEX3[v3] +
      "-" +
      HEX3[v4] +
      HEX1[v5 >> 8] +
      "-" +
      HEX2[v5 & 255] +
      HEX2[v6 >> 4] +
      "-" +
      HEX1[v6 & 15] +
      HEX3[v7] +
      HEX3[v8] +
      HEX3[v9] +
      HEX2[v10]
    );
  }

  /**
   * Encodes 16 raw UUID bytes into 22 characters.
   * @throws {Oid64Error} if `bytes` is not a Uint8Array of length 16
   */
  fromBinUUID(bytes: Uint8Array): string {
    assertBytes(bytes, "UUID", 16);
    const p = this.#pairs;
    let out = "";
    for (let i = 0; i < 15; i += 3) {
      out +=
        p[(bytes[i]! << 4) | (bytes[i + 1]! >> 4)]! +
        p[((bytes[i + 1]! & 15) << 8) | bytes[i + 2]!];
    }
    return out + p[bytes[15]!];
  }

  /**
   * Decodes a 22-character string into 16 raw UUID bytes.
   * Leaves a supplied buffer unchanged on invalid input. Bytes after the result are untouched.
   * @param out optional target buffer (at least 16 bytes); a new one is allocated otherwise
   * @throws {Oid64Error} on invalid input, a non-canonical final pair, or an unsuitable `out` buffer
   */
  toBinUUID(id: string, out?: Uint8Array): Uint8Array {
    assertString(id, "encoded UUID");
    if (id.length !== 22) {
      throw new Oid64Error(`encoded UUID must be 22 characters, received ${id.length}`);
    }
    if (out !== undefined) assertOut(out, 16);
    const r = this.#rev;
    // Keep fixed-size groups inline; validate before any caller-buffer writes.
    const v0 =
      (b64At(r, id, 0) << 18) | (b64At(r, id, 1) << 12) | (b64At(r, id, 2) << 6) | b64At(r, id, 3);
    const v1 =
      (b64At(r, id, 4) << 18) | (b64At(r, id, 5) << 12) | (b64At(r, id, 6) << 6) | b64At(r, id, 7);
    const v2 =
      (b64At(r, id, 8) << 18) |
      (b64At(r, id, 9) << 12) |
      (b64At(r, id, 10) << 6) |
      b64At(r, id, 11);
    const v3 =
      (b64At(r, id, 12) << 18) |
      (b64At(r, id, 13) << 12) |
      (b64At(r, id, 14) << 6) |
      b64At(r, id, 15);
    const v4 =
      (b64At(r, id, 16) << 18) |
      (b64At(r, id, 17) << 12) |
      (b64At(r, id, 18) << 6) |
      b64At(r, id, 19);
    const last = (b64At(r, id, 20) << 6) | b64At(r, id, 21);
    if ((v0 | v1 | v2 | v3 | v4 | last) < 0) throw invalidChars("encoded UUID");
    if (last > 255) throw new Oid64Error("encoded UUID has a non-canonical final pair");
    if (out === undefined) out = new Uint8Array(16);
    out[0] = v0 >> 16;
    out[1] = v0 >> 8;
    out[2] = v0;
    out[3] = v1 >> 16;
    out[4] = v1 >> 8;
    out[5] = v1;
    out[6] = v2 >> 16;
    out[7] = v2 >> 8;
    out[8] = v2;
    out[9] = v3 >> 16;
    out[10] = v3 >> 8;
    out[11] = v3;
    out[12] = v4 >> 16;
    out[13] = v4 >> 8;
    out[14] = v4;
    out[15] = last;
    return out;
  }

  // ----- number ------------------------------------------------------------

  /**
   * Encodes a non-negative safe integer (0 .. 2^53-1) into 1 to 9 characters
   * without leading zero characters. `0` becomes the first alphabet character.
   * @throws {Oid64Error} if `n` is not a non-negative safe integer
   */
  fromInt(n: number): string {
    if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) {
      throw new Oid64Error(
        `integer must be a safe integer between 0 and ${Number.MAX_SAFE_INTEGER}, received ${typeof n === "number" ? n : typeName(n)}`,
      );
    }
    const base = this.base;
    if (n < TWO_POW_30) return encodeSmall(base, n);
    const hi = Math.floor(n / TWO_POW_30);
    const lo = n - hi * TWO_POW_30;
    return encodeSmall(base, hi) + encodeSmallPadded(base, lo);
  }

  /**
   * Decodes 1 to 9 characters into a safe integer. Leading zero characters are accepted.
   * @throws {Oid64Error} on wrong type, empty or too long input, characters outside the alphabet,
   * or a value above `Number.MAX_SAFE_INTEGER`
   */
  toInt(id: string): number {
    assertString(id, "encoded integer");
    const len = id.length;
    if (len === 0 || len > 9) {
      throw new Oid64Error(`encoded integer must be 1 to 9 characters, received ${len}`);
    }
    const r = this.#rev;
    let n = 0;
    let bad = 0;
    for (let i = 0; i < len; i++) {
      const v = b64At(r, id, i);
      bad |= v;
      n = n * 64 + v;
    }
    if (bad < 0) throw invalidChars("encoded integer");
    if (n > Number.MAX_SAFE_INTEGER) {
      throw new Oid64Error("encoded integer exceeds Number.MAX_SAFE_INTEGER, use toBigInt");
    }
    return n;
  }

  // ----- bigint ------------------------------------------------------------

  /**
   * Encodes a non-negative bigint of any size without leading zero characters.
   * `0n` becomes the first alphabet character.
   * @throws {Oid64Error} if `n` is not a non-negative bigint
   */
  fromBigInt(n: bigint): string {
    if (typeof n !== "bigint" || n < 0n) {
      throw new Oid64Error(`bigint must be a non-negative bigint, received ${typeName(n)}`);
    }
    const base = this.base;
    let out = "";
    while (n >= TWO_POW_30_BIG) {
      out = encodeSmallPadded(base, Number(n & MASK_30_BIG)) + out;
      n >>= SHIFT_30_BIG;
    }
    return encodeSmall(base, Number(n)) + out;
  }

  /**
   * Decodes a non-empty string of any length into a bigint. Leading zero characters are accepted.
   * @throws {Oid64Error} on wrong type, empty input or characters outside the alphabet
   */
  toBigInt(id: string): bigint {
    assertString(id, "encoded bigint");
    const len = id.length;
    if (len === 0) throw new Oid64Error("encoded bigint must not be empty");
    const r = this.#rev;
    let bad = 0;
    let i = 0;
    let n = 0n;
    // Leading partial chunk so that all remaining chunks are exactly 5 chars (30 bits).
    const head = len % 5;
    if (head !== 0) {
      let v = 0;
      for (; i < head; i++) {
        const c = b64At(r, id, i);
        bad |= c;
        v = (v << 6) | c;
      }
      n = BigInt(v & MASK_30);
    }
    for (; i < len; i += 5) {
      const a = b64At(r, id, i);
      const b = b64At(r, id, i + 1);
      const c = b64At(r, id, i + 2);
      const d = b64At(r, id, i + 3);
      const e = b64At(r, id, i + 4);
      bad |= a | b | c | d | e;
      n =
        (n << SHIFT_30_BIG) | BigInt(((a << 24) | (b << 18) | (c << 12) | (d << 6) | e) & MASK_30);
    }
    if (bad < 0) throw invalidChars("encoded bigint");
    return n;
  }
}

/** Shared encoder using the URL-safe base64 alphabet. */
export const oid64: Encoder = /* @__PURE__ */ new Encoder();
