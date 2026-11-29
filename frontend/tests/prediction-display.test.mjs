import assert from "node:assert/strict";
import test from "node:test";

import { getCropDiseaseLabel, isAcceptedDiseasePrediction } from "../lib/prediction-display.mjs";

const accepted = {
  diagnosis_accepted: true,
  disease: { id: 7, crop_name: "Potato", name: "Late Blight" },
};

test("accepts only complete, accepted diseased predictions", () => {
  assert.equal(isAcceptedDiseasePrediction(accepted), true);
  assert.equal(isAcceptedDiseasePrediction(null), false);
  assert.equal(isAcceptedDiseasePrediction({ ...accepted, diagnosis_accepted: false }), false);
  assert.equal(isAcceptedDiseasePrediction({ ...accepted, diagnosis_suppressed: true }), false);
  assert.equal(isAcceptedDiseasePrediction({ ...accepted, is_healthy: true }), false);
  assert.equal(isAcceptedDiseasePrediction({ ...accepted, is_uncertain: true }), false);
  assert.equal(isAcceptedDiseasePrediction({ ...accepted, confidence_tier: "MODERATE_AMBIGUOUS" }), false);
  assert.equal(isAcceptedDiseasePrediction({ ...accepted, disease: { ...accepted.disease, id: null } }), false);
  assert.equal(isAcceptedDiseasePrediction({ ...accepted, disease: { ...accepted.disease, crop_name: " " } }), false);
  assert.equal(isAcceptedDiseasePrediction({ ...accepted, disease: { ...accepted.disease, name: "" } }), false);
});

test("removes a duplicated crop prefix from the result disease label", () => {
  assert.equal(getCropDiseaseLabel("Potato", "Potato Late Blight"), "Late Blight");
  assert.equal(getCropDiseaseLabel("Apple", "Apple – Scab"), "Scab");
  assert.equal(getCropDiseaseLabel("Corn", "Northern Leaf Blight"), "Northern Leaf Blight");
});
