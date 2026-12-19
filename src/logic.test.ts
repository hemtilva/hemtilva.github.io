import test from 'node:test';
import assert from 'node:assert/strict';
import {Bloom, BITS, PageTable, bloomBits, flagged} from './logic.ts';
import {PROJECTS} from './content.ts';

test('bloom filter never forgets a word it was given', () => {
  const b = new Bloom();
  const words = Array.from({length: 40}, (_, i) => `word-${i}`);
  words.forEach((w) => b.add(w));
  for (const w of words) assert.deepEqual([b.check(w).maybe, b.check(w).falsePositive], [true, false]);
  assert.ok(words.flatMap(bloomBits).every((i) => i >= 0 && i < BITS));
});

test('an empty filter rejects everything; a full one gives false positives', () => {
  const b = new Bloom();
  assert.equal(b.check('kernel').maybe, false);
  for (let i = 0; i < BITS; i++) b.bits.add(i);
  assert.equal(b.check('kernel').falsePositive, true);
});

test('scan merges equal pages and write splits only the writer', () => {
  const t = new PageTable([1, 2, 3, 1, 2, 4]);
  assert.equal(t.scan(), 2);
  assert.equal(t.framesUsed, 4);
  assert.equal(t.scan(), 0);
  assert.equal(t.write(3, 9), true);
  assert.equal(t.content[t.frameOf[0]], 1);
  assert.equal(t.content[t.frameOf[3]], 9);
  assert.equal(t.framesUsed, 5);
  assert.equal(t.write(3, 8), false);
});

test('undercutting frames honest sellers under the mean, not the median', () => {
  assert.deepEqual(flagged([0.3, 0.3, 0.3], 'mean'), []);
  assert.deepEqual(flagged([0, 0.3, 0.3], 'mean'), [1, 2]);
  assert.deepEqual(flagged([0, 0.3, 0.3], 'median'), []);
});

test('every project has a working-looking link and a result', () => {
  assert.equal(new Set(PROJECTS.map((p) => p.id)).size, PROJECTS.length);
  for (const p of PROJECTS) {
    assert.ok(p.result && p.links.length);
    for (const l of p.links) assert.equal(new URL(l.href).protocol, 'https:');
  }
});
