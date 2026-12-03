import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_MAP_FILTERS, selectMapLinks, mapLinkOpacity } from "../docs/js/network-filters.js";

const readData = name => JSON.parse(readFileSync(new URL(`../docs/data/${name}.json`, import.meta.url)));

test("trade threshold is inclusive; filter and map availability apply before the count limit", () => {
  const source = Object.freeze([
    Object.freeze({ e: "A", i: "B", v: 100 }),
    Object.freeze({ e: "A", i: "C", v: 500 }),
    Object.freeze({ e: "A", i: "unmapped", v: 1000 }),
    Object.freeze({ e: "A", i: "D", v: 300 }),
    Object.freeze({ e: "A", i: "E", v: 0 }),
  ]);
  const result = selectMapLinks(source, 2, 100, c => c !== "unmapped");
  assert.deepEqual(result.map(f => f.v), [500, 300]);
  assert.deepEqual(selectMapLinks(source, 5, 100, c => c !== "unmapped").map(f => f.v), [500, 300, 100]);
  assert.deepEqual(source.map(f => f.v), [100, 500, 1000, 300, 0]);
  assert.equal(result[0], source[1]); // records are shared read-only, not rewritten
});

test("a threshold above every flow produces an empty map, not unfiltered fallback links", () => {
  assert.deepEqual(selectMapLinks([{ e: "A", i: "B", v: 99 }], 60, 100), []);
  assert.deepEqual(selectMapLinks([], 8, 0), []);
});

test("a focused country's imports and exports each get their own limit", () => {
  const imports = [900, 800, 700].map((v, i) => ({ e: `S${i}`, i: "A", v }));
  const exports = [80, 70, 60].map((v, i) => ({ e: "A", i: `C${i}`, v }));
  assert.equal(selectMapLinks(imports, 2, 0).length, 2);
  assert.equal(selectMapLinks(exports, 2, 0).length, 2);
  assert.equal(selectMapLinks(exports, 2, 75).length, 1);
});

test("brush emphasis survives zoom and a focused country takes priority", () => {
  const f = { e: "A", i: "B", v: 100 };
  assert.equal(mapLinkOpacity(f, null, new Set()), 0.85);
  assert.equal(mapLinkOpacity(f, null, new Set(["A"])), 0.85);
  assert.equal(mapLinkOpacity(f, null, new Set(["B"])), 0.85);
  assert.equal(mapLinkOpacity(f, null, new Set(["C"])), 0.08);
  assert.equal(mapLinkOpacity(f, "C", new Set(["C"])), 0.85);
});

test("reset defaults preserve the previous global and per-direction display sizes", () => {
  assert.deepEqual(DEFAULT_MAP_FILTERS, { globalLimit: 60, partnerLimit: 8, minTrade: 0 });
  const changed = { ...DEFAULT_MAP_FILTERS, globalLimit: 150, partnerLimit: 30, minTrade: 50000 };
  Object.assign(changed, DEFAULT_MAP_FILTERS);
  assert.deepEqual(changed, DEFAULT_MAP_FILTERS);
});

for (const product of ["8542", "8541"]) {
  test(`real HS ${product} flows obey count, threshold and geographic limits in every year`, () => {
    const all = readData(`flows_${product}`);
    const countries = readData("countries");
    const positioned = new Set(countries.filter(c => c.lat != null).map(c => c.c));
    const hasPosition = c => positioned.has(c);
    for (let year = 1995; year <= 2024; year++) {
      const yearly = all.filter(f => f.y === year);
      const global = yearly.filter(f => f.g === 1);
      for (const minimum of [0, 1000, 50000]) {
        const result = selectMapLinks(global, 30, minimum, hasPosition);
        const eligible = global.filter(f => f.v >= minimum && positioned.has(f.e) && positioned.has(f.i));
        assert.equal(result.length, Math.min(30, eligible.length), `${year}, ${minimum}`);
        assert(result.every((f, i) => eligible.includes(f) && (!i || result[i - 1].v >= f.v)));
        for (const country of ["JPN", "KOR", "IND"]) {
          for (const side of ["e", "i"]) {
            const links = yearly.filter(f => f[side] === country);
            const visible = selectMapLinks(links, 8, minimum, hasPosition);
            assert(visible.length <= 8);
            assert(visible.every(f => f[side] === country && f.v >= minimum && hasPosition(f.e) && hasPosition(f.i)));
          }
        }
      }
    }
  });
}
