-- Add one label-specific potato late blight formulation and rate from the
-- PPQS-hosted primary package label. Do not generalize this rate to other
-- products or formulations.
BEGIN;

INSERT INTO treatments (
    disease_id, name, type, description, instructions, precautions, source_url,
    verified, source_title, source_publisher, source_publication_date,
    source_accessed_at, source_supports, verification_status
)
SELECT d.id,
       'Metalaxyl-M 4% + Mancozeb 64% WP',
       'Chemical fungicide (label-specific)',
       'A PPQS-hosted primary package label lists this exact formulation for potato late blight.',
       'Foliar application: the label table specifies 2,500 g formulation/ha in 500-1,000 L water/ha. It specifies a preventive first application or application at initial disease appearance; a second may follow after 10-15 days depending on disease pressure, with a maximum of two applications.',
       'Use only the exact formulation and follow its current package label. The label specifies 24-hour re-entry and a 24-day pre-harvest interval. Wear protective clothing; avoid windy conditions, hot hours, wet foliage or imminent rain; do not contaminate water; do not spray when bees are active; do not apply during crop maturity or just before harvest.',
       'https://ppqs.gov.in/sites/default/files/metalaxyl-m_4_mancozeb_64_wp93fsyngenta_india_limited_1.pdf',
       TRUE,
       'Primary Package Label: Metalaxyl-M 4% + Mancozeb 64% WP',
       'Central Insecticides Board & Registration Committee (CIB&RC), Directorate of Plant Protection, Quarantine & Storage (PPQS), Government of India',
       NULL,
       '2026-11-29',
       'The label identifies potato late blight as a use, specifies the exact 4% + 64% WP formulation and rate, water volume, application timing, maximum applications, re-entry period, pre-harvest interval, and safety precautions.',
       'verified'
FROM diseases d
WHERE d.prediction_key = 'Potato___Late_blight'
  AND NOT EXISTS (
      SELECT 1 FROM treatments t
      WHERE t.disease_id = d.id
        AND t.name = 'Metalaxyl-M 4% + Mancozeb 64% WP'
  );

INSERT INTO application_rates (
    treatment_id, application_method, measurement_unit, rate, basis, notes,
    product_formulation, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports,
    verification_status
)
SELECT t.id,
       'Foliar spray',
       'g/ha',
       2500,
       'per hectare',
       'Label table: formulation 0.25% or 2,500 g/ha in 500-1,000 L water/ha. First application preventively or at initial disease appearance; if needed, a second after 10-15 days depending on disease pressure; maximum two applications. Re-entry: 24 hours. Pre-harvest interval: 24 days. Do not apply during crop maturity or just before harvest. Wear protective clothing, avoid windy conditions/hot hours/wet foliage/imminent rain, avoid water contamination, and do not spray when bees are active. Verify the current package label before use.',
       'Metalaxyl-M 4% + Mancozeb 64% WP',
       'https://ppqs.gov.in/sites/default/files/metalaxyl-m_4_mancozeb_64_wp93fsyngenta_india_limited_1.pdf',
       TRUE,
       'Primary Package Label: Metalaxyl-M 4% + Mancozeb 64% WP',
       'Central Insecticides Board & Registration Committee (CIB&RC), Directorate of Plant Protection, Quarantine & Storage (PPQS), Government of India',
       NULL,
       '2026-11-29',
       'Potato late blight label-table formulation rate of 2,500 g/ha, 0.25%, and water volume of 500–1,000 L/ha, with source-listed timing, maximum applications, re-entry period, pre-harvest interval, and precautions.',
       'verified'
FROM treatments t
JOIN diseases d ON d.id = t.disease_id
WHERE d.prediction_key = 'Potato___Late_blight'
  AND t.name = 'Metalaxyl-M 4% + Mancozeb 64% WP'
  AND NOT EXISTS (
      SELECT 1 FROM application_rates ar
      WHERE ar.treatment_id = t.id
        AND ar.product_formulation = 'Metalaxyl-M 4% + Mancozeb 64% WP'
        AND ar.measurement_unit = 'g/ha'
        AND ar.source_url = 'https://ppqs.gov.in/sites/default/files/metalaxyl-m_4_mancozeb_64_wp93fsyngenta_india_limited_1.pdf'
  );

UPDATE treatments
SET instructions = 'Foliar application: the label table specifies 2,500 g formulation/ha in 500-1,000 L water/ha. It specifies a preventive first application or application at initial disease appearance; a second may follow after 10-15 days depending on disease pressure, with a maximum of two applications.'
WHERE name = 'Metalaxyl-M 4% + Mancozeb 64% WP'
  AND source_url = 'https://ppqs.gov.in/sites/default/files/metalaxyl-m_4_mancozeb_64_wp93fsyngenta_india_limited_1.pdf';

UPDATE application_rates ar
SET notes = 'Label table: formulation 0.25% or 2,500 g/ha in 500-1,000 L water/ha. First application preventively or at initial disease appearance; if needed, a second after 10-15 days depending on disease pressure; maximum two applications. Re-entry: 24 hours. Pre-harvest interval: 24 days. Do not apply during crop maturity or just before harvest. Wear protective clothing, avoid windy conditions/hot hours/wet foliage/imminent rain, avoid water contamination, and do not spray when bees are active. Verify the current package label before use.'
FROM treatments t
WHERE ar.treatment_id = t.id
  AND t.name = 'Metalaxyl-M 4% + Mancozeb 64% WP'
  AND ar.product_formulation = 'Metalaxyl-M 4% + Mancozeb 64% WP'
  AND ar.source_url = 'https://ppqs.gov.in/sites/default/files/metalaxyl-m_4_mancozeb_64_wp93fsyngenta_india_limited_1.pdf';

DO $$
BEGIN
    IF (SELECT count(*) FROM treatments t JOIN diseases d ON d.id = t.disease_id
        WHERE d.prediction_key = 'Potato___Late_blight'
          AND t.name = 'Metalaxyl-M 4% + Mancozeb 64% WP'
          AND t.verified AND t.verification_status = 'verified'
          AND t.source_url = 'https://ppqs.gov.in/sites/default/files/metalaxyl-m_4_mancozeb_64_wp93fsyngenta_india_limited_1.pdf') <> 1 THEN
        RAISE EXCEPTION 'Expected one source-verified potato late blight label treatment';
    END IF;
    IF (SELECT count(*) FROM application_rates ar
        JOIN treatments t ON t.id = ar.treatment_id
        JOIN diseases d ON d.id = t.disease_id
        WHERE d.prediction_key = 'Potato___Late_blight'
          AND t.name = 'Metalaxyl-M 4% + Mancozeb 64% WP'
          AND ar.rate = 2500 AND ar.measurement_unit = 'g/ha'
          AND ar.basis = 'per hectare'
          AND ar.product_formulation = 'Metalaxyl-M 4% + Mancozeb 64% WP'
          AND ar.verified AND ar.verification_status = 'verified'
          AND ar.source_url = 'https://ppqs.gov.in/sites/default/files/metalaxyl-m_4_mancozeb_64_wp93fsyngenta_india_limited_1.pdf') <> 1 THEN
        RAISE EXCEPTION 'Expected one source-verified, formulation-specific hectare rate';
    END IF;
END $$;

COMMIT;
