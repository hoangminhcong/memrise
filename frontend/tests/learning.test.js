import test from "node:test";
import assert from "node:assert/strict";
import {
  example,
  startRound,
  grade,
  next,
  nextBatch,
  startSpeed,
  speedNext,
  speedGrade,
  timing,
  refreshStudyWords,
} from "../src/learning.js";
const words = example.map(([en, vi, pos], i) => ({
  id: i + 1,
  en,
  vi,
  pos,
  level: 0,
}));
for (const size of [1, 2, 3, 4, 5])
  for (const round of [1, 2]) {
    test(
      "round " +
        round +
        " with " +
        size +
        " words survives a mistake on every word",
      () => {
        const batch = words.slice(0, size),
          misses = new Set();
        let s = startRound(batch, round, words),
          steps = 0;
        if (round === 2) assert.equal(s.active.length, Math.min(4, size));
        while (s.phase !== "finished") {
          assert.ok(++steps < 100);
          if (s.phase === "question") {
            const w = s.words.find((w) => w.id === s.task.id),
              first = !misses.has(w.id);
            if (s.task.kind === "mc") {
              assert.equal(s.task.options.length, 4);
              assert.equal(
                new Set(s.task.options.map((o) => o[s.task.field])).size,
                4,
              );
            }
            s = grade(
              s,
              first
                ? null
                : s.task.kind === "typing"
                  ? " " + w.en.toUpperCase() + " "
                  : w.id,
            );
            misses.add(w.id);
            if (first) {
              assert.equal(s.feedback.ok, false);
              assert.equal(s.words.find((v) => v.id === w.id).level, w.level);
            }
          } else s = next(s, words);
        }
        assert.equal(s.correct, size * 3);
        assert.equal(s.mistakes, size);
        assert.ok(s.words.every((w) => w.level === round * 3));
      },
    );
  }
test("five-word batch boundaries and the partial final batch", () => {
  const pool = [
    ...words.map((w) => ({ ...w, level: 6 })),
    { ...words[0], id: 6 },
  ];
  assert.deepEqual(
    nextBatch(pool).map((w) => w.id),
    [6],
  );
  assert.deepEqual(nextBatch(pool.slice(0, 5)), []);
});
test("a speed deadline costs one heart and repeated input is ignored", () => {
  let s = startSpeed(words);
  for (let i = 0; i < 3; i++) {
    s = speedNext(s, words);
    s.deadline = Date.now() - 1;
    s = speedGrade(s, s.task.id);
    assert.equal(s.lives, 2 - i);
    assert.equal(speedGrade(s, s.task.id), s);
  }
  assert.equal(speedNext(s, words).phase, "finished");
});
test("speed review refills from the remaining fraction in half the feedback interval", t => {
  t.mock.method(Date, "now", () => 10000);
  const question = speedNext(startSpeed(words), words);
  question.deadline = 10000 + timing.speedQuestion / 4;
  assert.equal(speedGrade(question, question.task.id).feedback.remaining, 0.25);
  question.deadline = 9000;
  assert.equal(speedGrade(question, question.task.id).feedback.remaining, 0);
  assert.equal(timing.feedback, 1300);
  assert.equal(timing.speedFeedback, 1300);
  assert.equal(timing.speedRefill, timing.speedFeedback / 2);
});
test("restoring an old question refreshes vocabulary while preserving learning progress", () => {
  const session = { words: [{...words[0], level: 2, last: 5}], task: {options: [words[0], {id: -1}]} };
  refreshStudyWords(session, [{...words[0], ipa: "/example/"}]);
  assert.equal(session.words[0].level, 2);
  assert.equal(session.words[0].last, 5);
  assert.equal(session.task.options[0].ipa, "/example/");
  assert.ok(session.task.options[1].ipa);
});
test("an image import preserves a partially learned group at the end of a pot", () => {
  const original = words.slice(0, 2).map((w) => ({ ...w, batch: 0, level: 3 }));
  const imported = words.slice(2).map((w) => ({ ...w, batch: 1, level: 0 }));
  assert.deepEqual(nextBatch([...original, ...imported]), original);
  assert.deepEqual(
    nextBatch([...original.map((w) => ({ ...w, level: 6 })), ...imported]),
    imported,
  );
});
