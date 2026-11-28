import test from "node:test";
import assert from "node:assert/strict";
import { getDifferentialComparisons, getDifferentialGuidance } from "../lib/differential-guidance.mjs";

test("contains all six requested class comparisons with two source references", () => {
  const comparisons = getDifferentialComparisons();
  assert.equal(comparisons.length, 6);
  assert.deepEqual(comparisons.map(({ classes }) => classes), [
    ["class_29", "class_32"],
    ["class_29", "class_34"],
    ["class_29", "class_30"],
    ["class_20", "class_21"],
    ["class_07", "class_09"],
    ["class_07", "class_08"],
  ]);
  for (const comparison of comparisons) {
    assert.equal(comparison.classes.length, 2);
    assert.equal(comparison.sources.length, 2);
    assert.ok(comparison.sources.every((source) => source.startsWith("https://")));
    assert.equal(comparison.cues.en.length, 2);
    assert.equal(comparison.cues.ta.length, 2);
  }
});

test("shows a comparison only when both classes appear among the top three", () => {
  const result = getDifferentialGuidance([
    { class_id: "class_29" },
    { class_id: "class_32" },
    { class_id: "class_30" },
    { class_id: "class_07" },
  ]);
  assert.deepEqual(result.map((item) => item.classes.join(":")), [
    "class_29:class_32",
    "class_29:class_30",
  ]);
  assert.deepEqual(getDifferentialGuidance([{ class_id: "class_29" }]), []);
});
