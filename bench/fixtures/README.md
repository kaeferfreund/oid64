# Benchmark references

## 5.2.1

`oid64-5.2.1.js` is an unmodified copy of `encoder.js` from commit
`e08682406bbce1a6ba2000ea263236823dd8a0e7` in this repository, whose
`package.json` identifies version 5.2.1. It is licensed under the repository's
[MIT license](../../LICENSE). The original implementation is by Maga D. Zandaqo,
adapted by Manuel Cargnel.

This fixture is only used by benchmarks and is excluded from the npm package.
It preserves the old implementation, including its validation and integer
limitations. Comparisons use valid inputs and integers below 2^31.

Verify the snapshot from a checkout containing the historical commit:

```sh
git show e08682406bbce1a6ba2000ea263236823dd8a0e7:encoder.js | cmp - bench/fixtures/oid64-5.2.1.js
```

## 6.0.0

`oid64-6.0.0.ts` is an unmodified copy of `src/index.ts` from commit
`7028466834e42ca0c46427b5b60ffcb4c52ce9e1` (`v6.0.0`).
It is licensed under the repository's [MIT license](../../LICENSE),
used only by benchmarks, and excluded from the npm package. Node and Bun run
this TypeScript snapshot just as they run the current source.

This reference includes strict validation but predates the shared default tables
and atomic writes to caller-supplied decode buffers introduced in 6.1.0.

Verify the snapshot:

```sh
git show 7028466834e42ca0c46427b5b60ffcb4c52ce9e1:src/index.ts | cmp - bench/fixtures/oid64-6.0.0.ts
```
