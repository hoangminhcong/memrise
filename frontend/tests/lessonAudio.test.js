import test from "node:test";
import assert from "node:assert/strict";
import { createLessonAudio } from "../src/lessonAudio.js";

test("playback shares downloads with preloading, retries a failure, and releases the clips", async t => {
  const requests = [];
  const revoked = [];
  t.mock.method(globalThis, "fetch", async url => {
    requests.push(url);
    if (url.endsWith("/2/audio") && requests.filter(s => s === url).length === 1)
      return new Response(null, { status: 503 });
    return new Response(new Blob(["mp3"]));
  });
  t.mock.method(URL, "revokeObjectURL", url => revoked.push(url));
  const cache = createLessonAudio();
  const preloading = cache.preload([1, 2, 1, 3, 4, 5]);
  const first = await cache.load(1);
  await preloading;
  assert.equal(await cache.load(1), first);
  assert.equal(requests.length, 5);
  await cache.load(2);
  assert.equal(requests.length, 6);
  cache.close();
  assert.equal(new Set(revoked).size, 5);
});
