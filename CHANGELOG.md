# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Development, CI and release use Bun 1.5.0 (`packageManager`) and its type definitions. The runtime requirements are unchanged: Node 24+ or Bun 1+.

## [6.1.0] - 2026-09-05

Lower per-instance memory use, safer binary decoding, and reproducible performance measurements. Public method signatures and valid encoded outputs are unchanged from 6.0.0. The package remains dependency-free at runtime and requires Node 24+ or Bun.

### Fixed

- Binary decoders validate all input before changing a supplied buffer; invalid input leaves it unchanged.
- Invalid object inputs produce `Oid64Error` without invoking their constructors, getters or string coercion.
- Encoder alphabets are read-only at runtime and lookup tables use JavaScript private fields.
- Clarified the UUID legacy bit layout separately from standard base64url, including integer migration exceptions.

### Changed

- Default-alphabet encoders share lookup tables. Custom alphabets remain uncached to avoid retaining arbitrary user-defined tables.
- Benchmarks use a deterministic, varying corpus and a pinned 5.2.1 fixture, with separate Node, Bun and memory commands.
- CI and release use the Bun version in `packageManager` and verify an installed npm archive, including ESM, `require()` and TypeScript declarations.
- Release validation runs once; local publishing retains the full `prepublishOnly` check.

### Validation

- 209 tests pass, including randomized conversions, every UUID final-byte value, runtime alphabet protection, and unchanged caller buffers on invalid input.
- The packed npm archive is installed in an isolated project and checked with Node ESM, `require()`, and a TypeScript consumer without Bun ambient types.
- Node and Bun benchmarks use the same deterministic input corpus. See the [benchmark results](https://github.com/kaeferfreund/oid64/blob/v6.1.0/bench/RESULTS.md) for measurements and methodology.

### Upgrade

```sh
npm install oid64@^6.1.0
# or
bun add oid64@^6.1.0
```

No data migration is needed from 6.0.0. The UUID codec deliberately preserves the oid64 final-byte layout; it is not interchangeable with standard base64url. See the README for the separate migration requirements when upgrading from 5.x.

## [6.0.0] - 2026-09-05

Complete rewrite. Valid ObjectId and UUID encodings retain the 5.x layout. Integer zero and values affected by the old overflow behavior require migration; see the breaking changes below.

### Added

- Strict validation on every method. Wrong types, wrong lengths, characters outside the alphabet and out-of-range values now throw `Oid64Error` instead of silently returning `"undefined"`, `NaN` or garbage bytes.
- `Oid64Error` export for targeted `catch` clauses.
- `fromBigInt` / `toBigInt` for integers of any size (e.g. 64-bit Snowflake ids, 128-bit values).
- `fromUUID` accepts uppercase hex and the raw 32-character form without dashes.
- `fromObjectId` accepts uppercase hex.
- `toUUID` / `toBinUUID` reject non-canonical input where the final two characters would encode more than one byte.
- `oid64` export: a shared, ready-to-use encoder with the default alphabet.
- `DEFAULT_BASE` export.
- Type declarations (`.d.ts`) shipped with the package.
- Test-suite with 20k randomized round-trips per method, cross-checked against Node's native `base64url` codec and a bigint reference implementation.

### Changed

- **Breaking:** the package is ESM-only and requires Node 24+ or Bun 1+. `require()` works as well, Node 24 loads ES modules natively.
- **Breaking:** `fromInt` now throws for negative numbers, non-integers, `NaN` and values above `Number.MAX_SAFE_INTEGER`. Previously it silently produced wrong results for anything at or above 2^31.
- **Breaking:** `fromInt(0)` returns `"A"` instead of an empty string. `toInt("")` throws instead of returning `0`.
- **Breaking:** `toInt` throws for inputs longer than 9 characters or decoding to a value above `Number.MAX_SAFE_INTEGER`. Previously anything above 2^31 overflowed silently.
- **Breaking:** the `noLookup` constructor flag and the public `hexToBase` / `baseToHex` maps are gone. Lookup tables are now flat arrays. The initial 6.0.0 implementation allocated a 4,096-entry string-pair table per encoder; retained memory depends on the JavaScript engine.
- **Breaking:** custom alphabets must consist of 64 unique ASCII characters; the constructor throws otherwise.
- Lookup tables replaced `Map` + `String#slice` and `String#indexOf`; use the included benchmarks to compare throughput on your runtime.
- Toolchain moved to Bun, Biome and TypeScript 7. Deno is no longer used.

### Removed

- Hand-maintained `encoder.js` build output. The package now ships `dist/` built from `src/index.ts`.

## [5.2.1] and earlier

See the git history. 5.x was a fork of [objectid64](https://github.com/zandaqo/objectid64) by Maga D. Zandaqo, adapted to plain ES modules.
