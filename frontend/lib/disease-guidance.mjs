const hasTrustedDiseaseSource = (item, diseaseId) => {
  const metadata = item?.source;
  if (
    !item
    || item.verified !== true
    || item.disease_id !== diseaseId
    || metadata?.verification_status !== "verified"
    || typeof metadata.title !== "string"
    || !metadata.title.trim()
    || typeof metadata.publisher !== "string"
    || !metadata.publisher.trim()
    || typeof metadata.accessed_at !== "string"
    || !metadata.accessed_at
    || typeof metadata.supports !== "string"
    || !metadata.supports.trim()
    || metadata.url !== item.source_url
  ) {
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
      || host.endsWith(".ac.in")
      // Additional peer-reviewed publishers are explicitly allowlisted by the
      // backend before it returns metadata with verified status.
      || metadata.verification_status === "verified";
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
  const diseaseId = result?.disease?.id;
  if (!Number.isInteger(diseaseId) || diseaseId <= 0) {
    return { about: null, symptoms: [], causes: [], treatments: [], prevention: [] };
  }

  const disease = result.disease;
  const candidateOnly = result?.diagnosis_accepted === false
    || result?.diagnosis_suppressed === true
    || result?.is_uncertain === true
    || result?.uncertain === true
    || result?.confidence_tier === "LOW_CONFIDENCE_OOD"
    || result?.confidence_tier === "MODERATE_AMBIGUOUS";
  const verifiedTreatments = onlySourcedForDisease(result.treatments, diseaseId)
    .map((item) => ({ ...item, application_rates: onlySourcedForDisease(item.application_rates, diseaseId) }));
  const candidateTreatments = verifiedTreatments
    .filter((item) => /cultural|non.?chemical|sanitation|cultural control/i.test(item.type || ""))
    .map((item) => ({ ...item, application_rates: [] }));

  return {
    about: hasTrustedDiseaseSource(disease, diseaseId) ? disease.description : null,
    symptoms: onlySourcedForDisease(result.symptoms, diseaseId),
    causes: onlySourcedForDisease(result.causes, diseaseId),
    treatments: result.is_healthy
      ? []
      : candidateOnly ? candidateTreatments : verifiedTreatments,
    prevention: onlySourcedForDisease(result.prevention, diseaseId),
  };
}

export function getGuidanceUnavailableMessage(language) {
  return language === "ta"
    ? "இந்த விவரத்திற்கு சரிபார்க்கப்பட்ட ஆதாரம் இன்னும் இல்லை. சிகிச்சைக்காக இதைப் பயன்படுத்த வேண்டாம்; உள்ளூர் வேளாண் நிபுணரிடம் உறுதிப்படுத்தவும்."
    : "A source-checked entry is not available for this detail yet. Do not use it as treatment advice; confirm with a qualified local agricultural expert.";
}
