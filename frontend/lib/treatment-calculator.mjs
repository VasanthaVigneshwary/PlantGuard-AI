const VALID_MODES = new Set(["acres", "cents", "hectares", "plants"]);
const AREA_SQUARE_FEET = { acres: 43560, cents: 435.6, hectares: 107639.1041670972 };
const HECTARES_PER_ACRE = 0.40468564224;

function hasAuthoritativeHttpsSource(source) {
  try {
    const url = new URL(String(source));
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    return url.protocol === "https:"
      && !url.username
      && !url.password
      && (!url.port || url.port === "443")
      && (host === "fao.org" || host === "www.fao.org"
        || [".gov", ".gov.in", ".edu", ".ac.in"].some((suffix) => host.endsWith(suffix)));
  } catch {
    return false;
  }
}

function hasVerifiedRateSource(rate, sourceUrl) {
  const source = rate?.source;
  return rate?.verified === true
    && source?.verification_status === "verified"
    && typeof source.title === "string"
    && source.title.trim().length > 0
    && typeof source.publisher === "string"
    && source.publisher.trim().length > 0
    && typeof source.accessed_at === "string"
    && source.accessed_at.trim().length > 0
    && typeof source.supports === "string"
    && source.supports.trim().length > 0
    && (source.publication_date === null || typeof source.publication_date === "string")
    && source.url === sourceUrl
    && hasAuthoritativeHttpsSource(sourceUrl);
}

function parseRateUnit(measurementUnit, basis) {
  if (typeof measurementUnit !== "string" || typeof basis !== "string") return null;
  const match = measurementUnit.trim().toLowerCase().match(/^(g|kg|ml|l)\s*\/\s*(acre|cent|hectare|ha|plant)$/);
  if (!match) return null;
  const denominatorUnit = match[2] === "ha" ? "hectare" : match[2];
  const normalizedBasis = basis.trim().toLowerCase();
  const acceptedBases = denominatorUnit === "hectare"
    ? new Set(["per hectare", "per ha"])
    : new Set([`per ${denominatorUnit}`]);
  if (!acceptedBases.has(normalizedBasis)) return null;
  return { numeratorUnit: match[1], denominatorUnit };
}

/**
 * @param {unknown} input
 * @returns {{ valid: true, value: number } | { valid: false, error: "empty" | "invalid" | "non_positive" }}
 */
export function validateQuantityInput(input, mode) {
  if (typeof input !== "string" || input.trim() === "") {
    return { valid: false, error: "empty" };
  }

  const normalized = input.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
    return { valid: false, error: "invalid" };
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) {
    return { valid: false, error: "invalid" };
  }
  if (value <= 0) {
    return { valid: false, error: "non_positive" };
  }
  if (mode === "plants" && !Number.isSafeInteger(value)) {
    return { valid: false, error: "invalid" };
  }
  return { valid: true, value };
}

// Kept as an alias for callers using the earlier acres-only helper name.
export const validateAreaInput = validateQuantityInput;

export function getAreaSquareFeet(quantityInput, mode) {
  const validation = validateQuantityInput(quantityInput, mode);
  if (!validation.valid) return null;
  let squareFeet = null;
  if (mode === "acres") squareFeet = validation.value * AREA_SQUARE_FEET.acres;
  if (mode === "cents") squareFeet = validation.value * AREA_SQUARE_FEET.cents;
  if (mode === "hectares") squareFeet = validation.value * AREA_SQUARE_FEET.hectares;
  if (squareFeet !== null) return Number.isFinite(squareFeet) ? squareFeet : null;
  return null;
}

/**
 * Return only verified, disease-matched rates with product and source metadata
 * and an exact supported rate unit (per acre, cent, hectare, or plant).
 */
export function getCalculableRates(treatments, diseaseId) {
  if (!Array.isArray(treatments) || !Number.isInteger(diseaseId)) return [];

  return treatments.flatMap((treatment) =>
    (Array.isArray(treatment.application_rates) ? treatment.application_rates : [])
      .filter((rate) => {
        const measurementUnit = rate.measurement_unit_key ?? rate.measurement_unit;
        const basis = rate.basis_key ?? rate.basis;
        return hasVerifiedRateSource(rate, rate.source_url)
          && rate.disease_id === diseaseId
          && Number.isInteger(Number(rate.id))
          && typeof rate.product_formulation === "string"
          && rate.product_formulation.trim().length > 0
          && typeof rate.rate === "number"
          && Number.isFinite(rate.rate)
          && rate.rate > 0
          && parseRateUnit(measurementUnit, basis) !== null;
      })
      .map((rate) => {
        const measurementUnit = String(rate.measurement_unit_key ?? rate.measurement_unit).trim();
        const basis = String(rate.basis_key ?? rate.basis).trim();
        const parsedUnit = parseRateUnit(measurementUnit, basis);
        return {
          ...rate,
          id: Number(rate.id),
          rateId: Number(rate.id),
          treatmentId: Number(treatment.id),
          treatmentName: String(treatment.name || ""),
          productName: String(rate.product_formulation).trim(),
          applicationMethod: String(rate.application_method || ""),
          productFormulation: String(rate.product_formulation).trim(),
          rate: Number(rate.rate),
          measurementUnit,
          basis,
          displayBasis: String(rate.basis || basis).trim(),
          sourceUrl: String(rate.source_url),
          numeratorUnit: parsedUnit.numeratorUnit,
          denominatorUnit: parsedUnit.denominatorUnit,
        };
      })
  );
}

export function getRatesForMode(rates, mode) {
  if (!VALID_MODES.has(mode) || !Array.isArray(rates)) return [];
  return rates.filter((rate) => mode === "plants"
    ? rate.denominatorUnit === "plant"
    : ["acre", "cent", "hectare"].includes(rate.denominatorUnit));
}

/**
 * Calculate only when the selected input mode and verified rate use compatible
 * bases. Area conversions use 100 cents per acre and the international acre
 * definition (1 acre = 0.40468564224 hectares).
 */
export function calculateTreatmentQuantity(quantityInput, mode, rate) {
  const validation = validateQuantityInput(quantityInput, mode);
  if (!validation.valid) {
    return { error: validation.error, enteredQuantity: null, basisQuantity: null, total: null, unit: "" };
  }
  if (!VALID_MODES.has(mode)) {
    return { error: "invalid_mode", enteredQuantity: null, basisQuantity: null, total: null, unit: "" };
  }
  if (!rate) {
    return { error: "missing_rate", enteredQuantity: validation.value, basisQuantity: null, total: null, unit: "" };
  }

  const measurementUnit = rate.measurement_unit_key ?? rate.measurementUnit;
  const basis = rate.basis_key ?? rate.basis;
  const parsedUnit = parseRateUnit(measurementUnit, basis);
  if (rate.verified !== true
    || !Number.isInteger(rate.disease_id)
    || typeof (rate.product_formulation ?? rate.productFormulation) !== "string"
    || String(rate.product_formulation ?? rate.productFormulation).trim() === ""
    || !hasVerifiedRateSource(rate, rate.source_url ?? rate.sourceUrl)) {
    return { error: "unverified_rate", enteredQuantity: validation.value, basisQuantity: null, total: null, unit: "" };
  }
  if (!parsedUnit || typeof rate.rate !== "number" || !Number.isFinite(rate.rate) || rate.rate <= 0) {
    return { error: "incompatible_unit", enteredQuantity: validation.value, basisQuantity: null, total: null, unit: "" };
  }

  const isAreaMode = mode !== "plants";
  const isAreaRate = ["acre", "cent", "hectare"].includes(parsedUnit.denominatorUnit);
  if (isAreaMode !== isAreaRate) {
    return { error: "incompatible_unit", enteredQuantity: validation.value, basisQuantity: null, total: null, unit: "" };
  }
  const squareFeet = getAreaSquareFeet(quantityInput, mode);
  if (isAreaMode && squareFeet === null) {
    return { error: "invalid", enteredQuantity: validation.value, basisQuantity: null, total: null, unit: "" };
  }

  let basisQuantity;
  if (mode === "plants") {
    basisQuantity = validation.value;
  } else {
    const inputAcres = mode === "acres"
      ? validation.value
      : mode === "cents"
        ? validation.value / 100
        : validation.value / HECTARES_PER_ACRE;
    basisQuantity = parsedUnit.denominatorUnit === "acre"
      ? inputAcres
      : parsedUnit.denominatorUnit === "cent"
        ? inputAcres * 100
        : inputAcres * HECTARES_PER_ACRE;
  }

  const total = basisQuantity * rate.rate;
  if (!Number.isFinite(basisQuantity) || !Number.isFinite(total) || total <= 0) {
    return { error: "invalid", enteredQuantity: validation.value, basisQuantity: null, total: null, unit: "" };
  }

  return {
    error: null,
    enteredQuantity: validation.value,
    inputMode: mode,
    basisQuantity,
    basisUnit: parsedUnit.denominatorUnit,
    squareFeet,
    total,
    unit: parsedUnit.numeratorUnit,
  };
}

export function formatCalculatedQuantity(value) {
  if (!Number.isFinite(value)) return "";
  return Number(value.toPrecision(8)).toString();
}
