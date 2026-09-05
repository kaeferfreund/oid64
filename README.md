# oid64

**Shorten MongoDB ObjectIds and UUIDs into URL-safe base64 strings, and decode them back. Fast, strict, zero dependencies, TypeScript.**

[![npm version](https://img.shields.io/npm/v/oid64.svg)](https://www.npmjs.com/package/oid64)
[![CI](https://github.com/kaeferfreund/oid64/actions/workflows/ci.yml/badge.svg)](https://github.com/kaeferfreund/oid64/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/oid64.svg)](./LICENSE)
[![bundle size](https://img.shields.io/bundlephobia/minzip/oid64)](https://bundlephobia.com/package/oid64)

```
ObjectId  581653766c5dbc10f0aceb55              ->  WBZTdmxdvBDwrOtV        (24 -> 16 chars)
UUID      6d2bb408-3176-42d3-b473-3d251f19569f  ->  bSu0CDF2QtO0cz0lHxlWCf  (36 -> 22 chars)
number    6083061                               ->  XNH1
bigint    27261671373252370877777767253n        ->  WBZTdmxdvBDwrOtV
```

Use it for shorter URLs, share links, QR codes, slugs, cache keys and log lines. The output is plain [base64url](https://datatracker.ietf.org/doc/html/rfc4648#section-5): only `A-Z a-z 0-9 - _`, no padding, no escaping needed anywhere in a URL.

## Why oid64

- **Every input is validated.** Wrong length, wrong type, characters outside the alphabet, uppercase vs lowercase, out-of-range numbers: all of it either decodes correctly or throws an `Oid64Error`. Nothing ever returns `"undefined"`, `NaN` or garbage bytes.
- **Fast.** Flat typed-array lookup tables and no per-call allocations except the result. About twice as fast as `Buffer.from(hex, "hex").toString("base64url")` on Node.
- **Compatible with standard base64url.** Encoded ObjectIds are byte-for-byte what `Buffer#toString("base64url")` produces, so other languages can decode them with their standard library.
- **Tiny.** One file, no dependencies, about 2.5 kB min+gzip. ESM with full TypeScript declarations.
- **Works everywhere.** Node 24+, Bun, Deno, browsers, edge runtimes. Uses only `String`, `Uint8Array` and `BigInt`.

## Install

```sh
bun add oid64
# or
npm install oid64
```

## Quick start

```ts
import { oid64 } from "oid64";

// MongoDB ObjectId (24 hex chars) <-> 16 chars
oid64.fromObjectId("581653766c5dbc10f0aceb55"); // "WBZTdmxdvBDwrOtV"
oid64.toObjectId("WBZTdmxdvBDwrOtV"); // "581653766c5dbc10f0aceb55"

// UUID (36 chars, dashed) <-> 22 chars
oid64.fromUUID("6d2bb408-3176-42d3-b473-3d251f19569f"); // "bSu0CDF2QtO0cz0lHxlWCf"
oid64.toUUID("bSu0CDF2QtO0cz0lHxlWCf"); // "6d2bb408-3176-42d3-b473-3d251f19569f"

// Integers (0 .. Number.MAX_SAFE_INTEGER)
oid64.fromInt(6083061); // "XNH1"
oid64.toInt("XNH1"); // 6083061

// BigInts of any size (Snowflake ids, 128-bit values, ...)
oid64.fromBigInt(1234567890123456789n); // "BEiEPR96YEV"
oid64.toBigInt("BEiEPR96YEV"); // 1234567890123456789n
```

### With the MongoDB driver

```ts
import { ObjectId } from "mongodb";
import { oid64 } from "oid64";

const doc = await users.findOne({ email });
const shortId = oid64.fromObjectId(doc._id.toHexString()); // "WBZTdmxdvBDwrOtV"

// Later, from a URL parameter:
const _id = new ObjectId(oid64.toObjectId(req.params.id));
```

Or skip the hex round-trip entirely and work on the raw bytes:

```ts
oid64.fromBinObjectId(doc._id.id); // ObjectId#id is a 12-byte Uint8Array
new ObjectId(oid64.toBinObjectId(shortId));
```

### With `crypto.randomUUID()`

```ts
const id = oid64.fromUUID(crypto.randomUUID()); // 22 chars instead of 36
```

### Handling bad input

```ts
import { oid64, Oid64Error } from "oid64";

try {
  oid64.toObjectId(req.params.id);
} catch (error) {
  if (error instanceof Oid64Error) {
    // "encoded ObjectId must be 16 characters, received 9"
    // "encoded ObjectId contains characters outside the alphabet"
    return res.status(400).send("invalid id");
  }
  throw error;
}
```

## API

All methods live on an `Encoder` instance. `oid64` is a shared instance with the default alphabet.

| Method | Input | Output |
| --- | --- | --- |
| `fromObjectId(hex)` | 24 hex chars, either case | 16 chars |
| `toObjectId(id)` | 16 chars | 24 lowercase hex chars |
| `fromBinObjectId(bytes)` | `Uint8Array` of 12 bytes | 16 chars |
| `toBinObjectId(id, out?)` | 16 chars, optional target buffer | `Uint8Array` of 12 bytes |
| `fromUUID(uuid)` | 36 chars dashed or 32 hex chars, either case | 22 chars |
| `toUUID(id)` | 22 chars | 36 chars, lowercase, dashed |
| `fromBinUUID(bytes)` | `Uint8Array` of 16 bytes | 22 chars |
| `toBinUUID(id, out?)` | 22 chars, optional target buffer | `Uint8Array` of 16 bytes |
| `fromInt(n)` | safe integer `0 .. 2^53-1` | 1 to 9 chars |
| `toInt(id)` | 1 to 9 chars | safe integer |
| `fromBigInt(n)` | non-negative `bigint` | 1+ chars |
| `toBigInt(id)` | 1+ chars | `bigint` |

Every method throws `Oid64Error` (a subclass of `Error`) on invalid input. Node `Buffer` is accepted wherever a `Uint8Array` is expected.

`toBinObjectId` and `toBinUUID` accept an optional output buffer of at least 12 or 16 bytes and return it, so hot loops can decode without allocating.

### Custom alphabet

```ts
import { Encoder } from "oid64";

const encoder = new Encoder("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_");
encoder.fromObjectId("581653766c5dbc10f0aceb55"); // "wbztDMXDVbdWRoTv"
```

The alphabet must be exactly 64 unique ASCII characters. The constructor throws otherwise. A custom alphabet changes the output but not its length.

### Exports

```ts
import { Encoder, Oid64Error, DEFAULT_BASE, oid64 } from "oid64";
```

## Format

The encoding is plain big-endian base64url without padding.

- **ObjectId:** 96 bits divide evenly into 16 groups of 6 bits. The result is identical to `Buffer.from(bytes).toString("base64url")`.
- **UUID:** 128 bits are encoded as 20 characters for the first 15 bytes plus 2 characters for the last byte. Decoding rejects strings whose final pair encodes more than one byte, so every UUID has exactly one valid encoding.
- **Integers:** most-significant group first, no leading zero characters, `0` encodes as `A`. Decoding accepts leading zero characters, like `parseInt` accepts leading zeros.

## Performance

Node 24, single core, ops per second in millions, measured with the included benchmark. The 5.x column is the previous release of this package.

| Method | oid64 5.x | oid64 6.x | Speed-up |
| --- | --- | --- | --- |
| fromObjectId | 2.4 | 6.3 | 2.6x |
| toObjectId | 1.9 | 7.7 | 4.0x |
| fromBinObjectId | 4.4 | 10.0 | 2.3x |
| toBinObjectId | 3.5 | 13.0 | 3.7x |
| fromUUID | 1.3 | 4.9 | 3.7x |
| toUUID | 1.2 | 4.3 | 3.7x |
| fromBinUUID | 3.6 | 7.4 | 2.1x |
| toBinUUID | 2.6 | 11.9 | 4.6x |
| toInt | 15.4 | 54.3 | 3.5x |

Run it yourself:

```sh
bun run bench
```

## Can the output be even shorter?

Not without losing information. 96 bits need at least 16 characters from a 64-character alphabet, and 64 is the largest alphabet that survives a URL untouched. Base85 saves one character but needs percent-encoding, which costs more than it saves. Going shorter means changing the id scheme itself: a 64-bit Snowflake id encodes to 11 characters with `fromBigInt`, and a separate short slug stored next to the ObjectId is the usual answer for public URLs.

## Migrating from 5.x

The wire format is unchanged. Every string encoded by 5.x decodes identically in 6.x.

- The package is ESM-only and requires Node 24+. `require()` still works, Node 24 loads ES modules natively.
- Invalid input throws `Oid64Error` instead of returning nonsense.
- `fromInt` and `toInt` are correct for the full safe-integer range; 5.x silently overflowed at 2^31.
- `fromInt(0)` returns `"A"` instead of `""`.
- The `noLookup` constructor flag and the `hexToBase` / `baseToHex` properties are gone.
- `fromBigInt` / `toBigInt` are back.

See [CHANGELOG.md](./CHANGELOG.md) for the full list.

## Development

```sh
bun install
bun run check      # lint + typecheck + test + build
bun test           # tests only
bun run bench      # benchmarks
```

Releases are published to npm with provenance by the `release` workflow when a `v*` tag is pushed.

## Credits

Forked from [objectid64](https://github.com/zandaqo/objectid64) by Maga D. Zandaqo. Rewritten for strict validation, lookup-table performance and modern tooling.

## License

[MIT](./LICENSE)
