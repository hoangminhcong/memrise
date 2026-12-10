import assert from "node:assert/strict";
import test from "node:test";
import { flowerStage } from "../src/flowers.js";

test("growth uses the learned fraction and two wins after learning all words", () => {
  assert.equal(flowerStage({ total: 0, bloomed: 0 }, 0), 0);
  const pot = { total: 10, reviewWins: 0 };
  for (const [bloomed, stage] of [[0, 0], [2, 0], [3, 1], [5, 2], [7, 3], [10, 4]]) {
    assert.equal(flowerStage({ ...pot, bloomed }, 0), stage);
  }
  assert.equal(flowerStage({ ...pot, bloomed: 10, reviewWins: 1 }, 0), 5);
});

test("an open flower wilts at its deadline and revives with a future deadline", () => {
  const pot = { total: 3, bloomed: 3, reviewWins: 2, nextWitherAt: "2026-12-01T07:00:00+07:00" };
  const due = Date.parse(pot.nextWitherAt);
  assert.equal(flowerStage(pot, due - 1), 6);
  assert.equal(flowerStage(pot, due), 7);
  assert.equal(flowerStage({ ...pot, nextWitherAt: "2026-12-08T07:00:00+07:00" }, due), 6);
});
