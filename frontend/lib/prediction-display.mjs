/** True only when the API accepted a complete, supported diseased class. */
export function isAcceptedDiseasePrediction(result) {
  const disease = result?.disease;
  return result?.diagnosis_accepted === true
    && result.diagnosis_suppressed !== true
    && result.is_healthy !== true
    && result.is_uncertain !== true
    && result.uncertain !== true
    && result.confidence_tier !== "LOW_CONFIDENCE_OOD"
    && result.confidence_tier !== "MODERATE_AMBIGUOUS"
    && Number.isInteger(disease?.id)
    && disease.id > 0
    && typeof disease.name === "string"
    && disease.name.trim().length > 0
    && typeof disease.crop_name === "string"
    && disease.crop_name.trim().length > 0;
}

export function getCropDiseaseLabel(crop, disease) {
  if (typeof crop !== "string" || typeof disease !== "string") return disease || "";
  const escapedCrop = crop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const diseaseOnly = disease.replace(
    new RegExp(`^${escapedCrop}(?:\\s*(?:—|–|-|:)\\s*|\\s+)`, "i"),
    "",
  ).trim();
  return diseaseOnly || disease;
}

/** Prediction presence is separate from diagnosis confirmation. */
export function hasDisplayablePrediction(result) {
  return result?.prediction_available !== false
    && typeof result?.prediction === "string"
    && result.prediction.trim().length > 0
    && Number.isFinite(Number(result.confidence));
}

/** Raw score bands are presentation labels, never calibrated probabilities. */
export function getModelScoreBand(score) {
  const value = Number(score);
  if (!Number.isFinite(value)) return null;
  if (value >= 80) return "HIGHER_MODEL_SCORE";
  if (value >= 50) return "MODERATE_MODEL_SCORE";
  if (value >= 20) return "LOW_MODEL_SCORE";
  return "VERY_LOW_MODEL_SCORE";
}
