import { performance } from "node:perf_hooks";

if (!globalThis.gc) throw new Error("Run with node --expose-gc bench/memory.ts");
const collect = globalThis.gc;
collect();
const beforeImport = process.memoryUsage().heapUsed;
const startImport = performance.now();
const { Encoder, DEFAULT_BASE }: typeof import("../src/index.ts") = await import(
  new URL("../dist/index.js", import.meta.url).href
);
const importMs = performance.now() - startImport;
collect();
console.log(`Node ${process.version}; ${process.platform}/${process.arch}`);
console.log({ importMs, importHeapBytes: process.memoryUsage().heapUsed - beforeImport });

// Keep every instance alive across GC. Heap figures include array references and are approximate.
function measure(label: string, alphabet: string): void {
  collect();
  const before = process.memoryUsage().heapUsed;
  const started = performance.now();
  const retained = Array.from({ length: 1024 }, () => new Encoder(alphabet));
  const elapsed = performance.now() - started;
  collect();
  const bytes = process.memoryUsage().heapUsed - before;
  console.log({
    label,
    instances: retained.length,
    microsecondsPerInstance: (elapsed * 1000) / retained.length,
    heapBytesPerInstance: bytes / retained.length,
  });
}
measure("shared default alphabet", DEFAULT_BASE);
measure("uncached custom alphabet", DEFAULT_BASE.split("").reverse().join(""));
