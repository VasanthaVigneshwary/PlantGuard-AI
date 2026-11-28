const hasTrustedDiseaseSource = (item, diseaseId) => {
  if (!item || item.verified !== true || item.disease_id !== diseaseId) {
    return false;
  }

  try {
    const source = new URL(item.source_url);
    const host = source.hostname.toLowerCase();
    const trustedHost = host === "fao.org"
      || host === "www.fao.org"
      || host.endsWith(".gov")
      || host.endsWith(".gov.in")
      || host.endsWith(".edu")
      || host.endsWith(".ac.in");
    return source.protocol === "https:"
      && !source.username
      && !source.password
      && (!source.port || source.port === "443")
      && trustedHost;
  } catch {
    return false;
  }
};

const onlySourcedForDisease = (items, diseaseId) =>
  Array.isArray(items)
    ? items.filter((item) => hasTrustedDiseaseSource(item, diseaseId))
    : [];

export function getDisplayableDiseaseGuidance(result) {
  if (result?.confidence_tier && result.confidence_tier !== "HIGH_CONFIDENCE") {
    return { about: null, symptoms: [], causes: [], treatments: [], prevention: [] };
  }
  if (result?.diagnosis_suppressed === true) {
    return { about: null, symptoms: [], causes: [], treatments: [], prevention: [] };
  }
  const diseaseId = result?.disease?.id;
  if (!Number.isInteger(diseaseId) || diseaseId <= 0) {
    return { about: null, symptoms: [], causes: [], treatments: [], prevention: [] };
  }

  const disease = result.disease;
  return {
    about: hasTrustedDiseaseSource(disease, diseaseId) ? disease.description : null,
    symptoms: onlySourcedForDisease(result.symptoms, diseaseId),
    causes: onlySourcedForDisease(result.causes, diseaseId),
    treatments: result.is_healthy || result.is_uncertain || result.uncertain
      ? []
      : onlySourcedForDisease(result.treatments, diseaseId),
    prevention: onlySourcedForDisease(result.prevention, diseaseId),
  };
}

export function getGuidanceUnavailableMessage(language) {
  return language === "ta"
    ? "இந்த விவரத்திற்கு சரிபார்க்கப்பட்ட ஆதாரம் இன்னும் இல்லை. சிகிச்சைக்காக இதைப் பயன்படுத்த வேண்டாம்; உள்ளூர் வேளாண் நிபுணரிடம் உறுதிப்படுத்தவும்."
    : "A source-checked entry is not available for this detail yet. Do not use it as treatment advice; confirm with a qualified local agricultural expert.";
}
