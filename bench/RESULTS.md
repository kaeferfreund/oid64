# Benchmark sample — 2026-09-05

Measured with the checked-in corpus and pinned 5.2.1 and 6.0.0 fixtures on Linux
ARM64, Neoverse-N1. Node 24.20.0; Bun 1.4.2. Each runtime ran separately.
All three versions were measured again with the same harness; these values
replace the earlier two-version sample rather than mixing separate runs.
Values are mean nanoseconds per operation from one run, rounded from the terminal
report. They include corpus selection and dispatch. Lower is better.

These are observations, not performance guarantees. This shared machine was not
isolated from other workloads, and some measurements have substantial variation.
For example, Bun's 6.1.0 ObjectId-to-hex result was 1,180 ns in this run. Do not
infer a stable regression or speedup from a single sample; inspect the linked raw
reports and repeat on an idle target machine before making performance decisions.

```sh
bun run bench:node
bun run bench:bun
bun run bench:memory
```

| Operation | Node 5.2.1 | Node 6.0.0 | Node 6.1.0 | Bun 5.2.1 | Bun 6.0.0 | Bun 6.1.0 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ObjectId: hex -> encoded | 753 | 255 | 327 | 1,300 | 115 | 127 |
| ObjectId: encoded -> hex | 724 | 229 | 340 | 1,790 | 189 | 1,180 |
| ObjectId: bytes -> encoded | 219 | 122 | 144 | 138 | 109 | 119 |
| ObjectId: encoded -> bytes | 567 | 164 | 146 | 806 | 77 | 65 |
| UUID: dashed -> encoded | 1,270 | 402 | 398 | 2,550 | 273 | 241 |
| UUID: encoded -> dashed | 1,330 | 333 | 445 | 3,040 | 235 | 273 |
| UUID: bytes -> encoded | 489 | 310 | 602 | 189 | 151 | 160 |
| UUID: encoded -> bytes | 1,370 | 209 | 261 | 975 | 87 | 81 |
| number: encode below 2^31 | 186 | 97 | 108 | 57 | 68 | 71 |
| number: decode below 2^31 | 159 | 55 | 85 | 269 | 64 | 62 |
| Default encoder construction | 996,260 | 81,900 | 552 | 1,110,000 | 48,920 | 102 |

ObjectId hex encoding against the native Buffer baseline: 220 ns vs 372 ns on
Node, 128 ns vs 554 ns on Bun (6.1.0 vs Buffer). Native Buffer and 5.x omit the
strict validation provided by both 6.x encoders. The older number encoder only
handles the restricted range used in this comparison; it is not a safe-integer
alternative.

For 6.1.0, Node's reused-buffer ObjectId decode measured 92 ns vs 123 ns with
allocation; UUID decode measured 135 ns vs 149 ns. Bun measured 59 ns vs 68 ns
and 81 ns vs 96 ns respectively. The 6.1.0 decoders leave caller buffers unchanged
on error; the 6.0.0 decoders can partially overwrite them before throwing.

The separate Node memory run for 6.1.0 retained 1,024 instances across explicit GC:
approximately 72 bytes per additional standard encoder, versus 131,385 bytes
per custom-alphabet encoder with its own tables. These estimates include array
references. The default tables still occupy memory once per loaded module.
The built JavaScript import took approximately 2.6 ms in that run, including
Node module-loading overhead. Constructor throughput and import latency should
not be conflated with warmed-up conversion throughput.

Raw reports: [Node](./results/2026-09-05/node.txt),
[Bun](./results/2026-09-05/bun.txt), [memory](./results/2026-09-05/memory.txt).
They include distributions, GC estimates, and runtime metadata. Rerun locally to
assess a target runtime; do not compare these values to the old constant-input
benchmark as though the harness were unchanged.
