import assert from "node:assert/strict";
import test from "node:test";
import {
  createGardenRepository,
  currentStreak,
  getTodayIsoInVietnam,
  resolveCourseImage,
  shiftIsoYmd,
} from "../src/garden.js";

test("garden cover images and Vietnam calendar streaks match EnglishCenterV3 rules", () => {
  assert.equal(resolveCourseImage("Từ vựng TOEIC"), "flower-bed");
  assert.equal(resolveCourseImage("Luyện giao tiếp công sở"), "flower-shelf");
  assert.equal(resolveCourseImage("IELTS Academic"), "seedling");
  assert.equal(resolveCourseImage("IELTS", "flower-bed"), "flower-bed");

  const lateUtc = new Date("2026-12-11T17:05:00.000Z"); // 00:05 next day in Vietnam (+07:00)
  assert.equal(getTodayIsoInVietnam(lateUtc), "2026-12-12");
  assert.equal(shiftIsoYmd("2026-12-12", -1), "2026-12-11");

  const activity = { day: "2026-12-12", streak: 4 };
  assert.equal(currentStreak(null, "2026-12-12"), 0);
  assert.equal(currentStreak(activity, "2026-12-12"), 4);
  assert.equal(currentStreak(activity, "2026-12-13"), 4);
  assert.equal(currentStreak(activity, "2026-12-14"), 0);
});

test("repository normalizes legacy /courses fallback when /library is not deployed yet", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === "/api/library") {
      return new Response(JSON.stringify({ message: "Not found" }), {
        status: 404,
      });
    }
    if (url === "/api/courses") {
      return new Response(
        JSON.stringify([
          {
            id: 10,
            title: "Từ vựng Giao tiếp",
            pots: [{ id: 3, title: "Chào hỏi", total: 5, bloomed: 2, best: 400, reviewWins: 0, nextWitherAt: null }],
          },
        ]),
        { status: 200 },
      );
    }
    throw new Error("Unexpected URL: " + url);
  });

  const garden = createGardenRepository(99);
  const lib = await garden.getLibrary();
  assert.equal(lib.courses.length, 1);
  assert.equal(lib.courses[0].image, "flower-shelf");
  assert.equal(lib.courses[0].pots[0].learnedSteps, 12);
  assert.ok(lib.courses[0].pots[0].plantDesign);
});
