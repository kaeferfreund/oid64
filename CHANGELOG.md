# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [6.0.0] - 2026-09-05

Complete rewrite. The wire format is unchanged: every string produced by 5.x decodes identically in 6.x and vice versa.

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
- **Breaking:** the `noLookup` constructor flag and the public `hexToBase` / `baseToHex` maps are gone. Lookup tables are now flat arrays and cost a few kilobytes per encoder.
- **Breaking:** custom alphabets must consist of 64 unique ASCII characters; the constructor throws otherwise.
- Lookup tables replaced `Map` + `String#slice` and `String#indexOf`; encoding is 3x, decoding up to 4x faster than 5.x.
- Toolchain moved to Bun, Biome and TypeScript 7. Deno is no longer used.

### Removed

- Hand-maintained `encoder.js` build output. The package now ships `dist/` built from `src/index.ts`.

## [5.2.1] and earlier

See the git history. 5.x was a fork of [objectid64](https://github.com/zandaqo/objectid64) by Maga D. Zandaqo, adapted to plain ES modules.
