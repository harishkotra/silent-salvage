import test from "node:test";
import assert from "node:assert/strict";
import { initial, resolve, opponent, sum, valid } from "../src/game.mjs";
test("ties, salvage scoring, reserves and match cutoff", () => {
  let s = resolve(initial(), [2, 1, 1], [0, 1, 2]);
  assert.deepEqual(s.score, [2, 5]);
  assert.deepEqual(s.reserve, [5, 6]);
  s = resolve(s, [0, 0, 0], [0, 0, 0]);
  s = resolve(s, [0, 0, 5], [6, 0, 0]);
  assert.deepEqual(s.score, [7, 7]);
  assert.throws(() => resolve(s, [0, 0, 0], [0, 0, 0]));
});
test("budget and integer restrictions", () => {
  for (const a of [
    [10, 0, 0],
    [-1, 0, 0],
    [1.1, 0, 0],
    [0, 0],
  ])
    assert.equal(valid(a, 9), false);
  for (let n = 0; n <= 9; n++)
    for (let d = 1; d <= 3; d++) {
      let a = opponent(n, d);
      assert.ok(valid(a, n));
      if (d === 3) assert.equal(sum(a), n);
    }
});
