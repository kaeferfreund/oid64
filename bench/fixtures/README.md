# 5.x benchmark reference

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
