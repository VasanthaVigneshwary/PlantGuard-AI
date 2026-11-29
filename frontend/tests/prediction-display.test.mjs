import assert from "node:assert/strict";
import test from "node:test";

import { getCropDiseaseLabel, getModelScoreBand, hasDisplayablePrediction, isAcceptedDiseasePrediction } from "../lib/prediction-display.mjs";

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

test("displays successful low-score predictions without confirming them", () => {
  const low = { prediction: "Tomato___Early_blight", confidence: 20.1, diagnosis_accepted: false };
  assert.equal(hasDisplayablePrediction(low), true);
  assert.equal(isAcceptedDiseasePrediction(low), false);
  assert.equal(hasDisplayablePrediction({ ...low, prediction_available: false }), false);
  assert.equal(hasDisplayablePrediction({ ...low, prediction: "", confidence: 55 }), false);
  assert.equal(hasDisplayablePrediction({ ...low, confidence: Number.NaN }), false);
});

test("uses the specified raw-score display bands at exact boundaries", () => {
  assert.equal(getModelScoreBand(100), "HIGHER_MODEL_SCORE");
  assert.equal(getModelScoreBand(80), "HIGHER_MODEL_SCORE");
  assert.equal(getModelScoreBand(79.99), "MODERATE_MODEL_SCORE");
  assert.equal(getModelScoreBand(50), "MODERATE_MODEL_SCORE");
  assert.equal(getModelScoreBand(49.99), "LOW_MODEL_SCORE");
  assert.equal(getModelScoreBand(20), "LOW_MODEL_SCORE");
  assert.equal(getModelScoreBand(19.99), "VERY_LOW_MODEL_SCORE");
  assert.equal(getModelScoreBand(Number.NaN), null);
});
