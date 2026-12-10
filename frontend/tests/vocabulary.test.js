import test from "node:test";
import assert from "node:assert/strict";
import { parsePastedEntry } from "../src/vocabulary.js";

test("an equals chain yields one entry and keeps the complete Vietnamese meaning", () => {
  assert.deepEqual(parsePastedEntry("look after = care for = take care of : chăm sóc: trông nom"), {
    en: "look after", vi: "chăm sóc: trông nom", pos: "", synonyms: "care for, take care of", clue: "",
  });
});

test("tab columns, full-width separators, and entries without synonyms", () => {
  assert.equal(parsePastedEntry("fast＝quick\tnhanh\tadj\tQuick, rapid").synonyms, "quick, rapid");
  assert.equal(parsePastedEntry("fast：nhanh").synonyms, "");
  assert.equal(parsePastedEntry("fast = quick :"), null);
  assert.equal(parsePastedEntry("fast = : nhanh"), null);
});
