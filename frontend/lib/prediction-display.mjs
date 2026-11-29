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
