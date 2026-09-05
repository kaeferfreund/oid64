# Benchmark sample — 2026-09-05

Measured with the checked-in corpus and pinned 5.2.1 fixture on Linux ARM64,
Neoverse-N1. Node 24.20.0; Bun 1.4.2. Each runtime ran separately.
Values are mean nanoseconds per operation from one run, rounded. They include
corpus selection and dispatch. They are observations, not performance guarantees.
The current column describes the shared-table and atomic-buffer implementation
in this change, not the earlier 6.0.0 rewrite.

```sh
bun run bench:node
bun run bench:bun
bun run bench:memory
```

| Operation | Node 5.2.1 | Node current | Bun 5.2.1 | Bun current |
| --- | ---: | ---: | ---: | ---: |
| ObjectId: hex -> encoded | 702 | 180 | 1,220 | 107 |
| ObjectId: encoded -> hex | 699 | 165 | 1,570 | 167 |
| ObjectId: bytes -> encoded | 209 | 117 | 120 | 92 |
| ObjectId: encoded -> bytes | 465 | 116 | 630 | 57 |
| UUID: dashed -> encoded | 1,120 | 323 | 1,910 | 210 |
| UUID: encoded -> dashed | 1,140 | 301 | 2,460 | 220 |
| UUID: bytes -> encoded | 254 | 217 | 162 | 127 |
| UUID: encoded -> bytes | 612 | 143 | 842 | 65 |
| number: encode below 2^31 | 69 | 69 | 53 | 62 |
| number: decode below 2^31 | 153 | 40 | 223 | 48 |

ObjectId hex encoding against the native Buffer baseline: 176 ns vs 354 ns on
Node, 113 ns vs 486 ns on Bun. Native Buffer and 5.x omit the strict validation
provided by the current encoder. The older number encoder only handles the
restricted range used in this comparison; it is not a safe-integer alternative.

Node's reused-buffer ObjectId decode measured 84 ns vs 112 ns with allocation;
UUID decode measured 128 ns vs 183 ns. Bun measured 47 ns vs 59 ns and 56 ns vs
64 ns respectively. The current decoders leave caller buffers unchanged on error.

The separate Node memory run retained 1,024 instances across explicit GC:
approximately 72 bytes per additional standard encoder, versus 131,385 bytes
per custom-alphabet encoder with its own tables. These estimates include array
references. The default tables still occupy memory once per loaded module.
The built JavaScript import took approximately 2.5 ms in that run, including
Node module-loading overhead. Constructor throughput and import latency should
not be conflated with warmed-up conversion throughput.

The raw terminal reports include distributions, GC estimates, and runtime
metadata. Rerun locally to assess a target runtime; do not compare these values
to the previous README's constant-input benchmark as though the harness were
unchanged.
