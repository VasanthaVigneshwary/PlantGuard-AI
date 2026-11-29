-- Reviewed claims for Tomato Septoria leaf spot, based on the direct TNAU page.
-- Keep the older chemical recommendation and rate hidden until their current
-- product label and local registration have been reviewed independently.
BEGIN;

UPDATE diseases
SET description = 'Tomato Septoria leaf spot is caused by Septoria lycopersici. It produces small, round to irregular leaf spots with grey centres and dark margins; severe disease can blight leaves and cause defoliation.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_4.html',
    verified = TRUE,
    source_title = 'Tomato diseases - Septoria Leaf Spot',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Disease identity, causal organism, leaf-spot description, leaf blight and defoliation.',
    verification_status = 'verified'
WHERE prediction_key = 'Tomato___Septoria_leaf_spot';

UPDATE symptoms
SET name = 'Small, round to irregular leaf spots',
    description = 'Spots have grey centres and dark margins.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_4.html',
    verified = TRUE,
    source_title = 'Tomato diseases - Septoria Leaf Spot',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Describes small, round to irregular leaf spots with grey centres and dark margins.',
    verification_status = 'verified'
WHERE id = 83 AND EXISTS (
    SELECT 1 FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id
    WHERE ds.symptom_id = symptoms.id AND d.prediction_key = 'Tomato___Septoria_leaf_spot'
);

UPDATE symptoms
SET name = 'Spots coalesce and leaves become blighted',
    description = 'Individual spots can merge, and leaves may become blighted.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_4.html',
    verified = TRUE,
    source_title = 'Tomato diseases - Septoria Leaf Spot',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'States that spots coalesce and leaves are blighted.',
    verification_status = 'verified'
WHERE id = 84 AND EXISTS (
    SELECT 1 FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id
    WHERE ds.symptom_id = symptoms.id AND d.prediction_key = 'Tomato___Septoria_leaf_spot'
);

UPDATE symptoms
SET name = 'Defoliation; stems and flowers may be affected',
    description = 'Severe disease can cause complete defoliation; stems and flowers are also reported as affected.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_4.html',
    verified = TRUE,
    source_title = 'Tomato diseases - Septoria Leaf Spot',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Lists complete defoliation and notes stems and flowers are affected.',
    verification_status = 'verified'
WHERE id = 85 AND EXISTS (
    SELECT 1 FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id
    WHERE ds.symptom_id = symptoms.id AND d.prediction_key = 'Tomato___Septoria_leaf_spot'
);

UPDATE causes
SET name = 'Septoria lycopersici',
    description = 'The causal organism is Septoria lycopersici Speg.; it survives in infected plant debris.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_4.html',
    verified = TRUE,
    source_title = 'Tomato diseases - Septoria Leaf Spot',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Names Septoria lycopersici Speg. as the causal organism and infected plant debris as a survival source.',
    verification_status = 'verified'
WHERE id = 54 AND EXISTS (
    SELECT 1 FROM disease_causes dc JOIN diseases d ON d.id = dc.disease_id
    WHERE dc.cause_id = causes.id AND d.prediction_key = 'Tomato___Septoria_leaf_spot'
);

UPDATE causes
SET name = 'High humidity and rain-splash or wind spread',
    description = 'High humidity is favourable; conidia can spread through rain splash or wind.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_4.html',
    verified = TRUE,
    source_title = 'Tomato diseases - Septoria Leaf Spot',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Lists high humidity as favourable and describes secondary conidial spread by rain splash or wind.',
    verification_status = 'verified'
WHERE id = 55 AND EXISTS (
    SELECT 1 FROM disease_causes dc JOIN diseases d ON d.id = dc.disease_id
    WHERE dc.cause_id = causes.id AND d.prediction_key = 'Tomato___Septoria_leaf_spot'
);

UPDATE prevention
SET title = 'Remove and destroy affected plant parts',
    description = 'Remove and destroy affected plant parts as a cultural disease-management measure.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_4.html',
    verified = TRUE,
    source_title = 'Tomato diseases - Septoria Leaf Spot',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'TNAU lists removal and destruction of affected plant parts under cultural management.',
    verification_status = 'verified'
WHERE id = 60 AND EXISTS (
    SELECT 1 FROM disease_prevention dp JOIN diseases d ON d.id = dp.disease_id
    WHERE dp.prevention_id = prevention.id AND d.prediction_key = 'Tomato___Septoria_leaf_spot'
);

-- The previously stored chemical entry and rate lack current product-label
-- evidence; ensure legacy verification flags cannot expose them.
UPDATE treatments t
SET verified = FALSE, verification_status = 'unverified', source_url = NULL,
    source_title = NULL, source_publisher = NULL, source_publication_date = NULL,
    source_accessed_at = NULL, source_supports = NULL
FROM diseases d
WHERE t.disease_id = d.id AND d.prediction_key = 'Tomato___Septoria_leaf_spot'
  AND t.name = 'Foliar fungicide spray';

UPDATE application_rates ar
SET verified = FALSE, verification_status = 'unverified', source_url = NULL,
    source_title = NULL, source_publisher = NULL, source_publication_date = NULL,
    source_accessed_at = NULL, source_supports = NULL, product_formulation = NULL
FROM treatments t JOIN diseases d ON d.id = t.disease_id
WHERE ar.treatment_id = t.id AND d.prediction_key = 'Tomato___Septoria_leaf_spot'
  AND t.name = 'Foliar fungicide spray';

INSERT INTO treatments (
    disease_id, name, type, description, instructions, precautions, source_url,
    verified, source_title, source_publisher, source_publication_date,
    source_accessed_at, source_supports, verification_status
)
SELECT d.id, 'Biological seed treatment', 'Biological management',
       'TNAU lists Trichoderma asperellum seed treatment for tomato Septoria leaf spot.',
       'Treat seed with Trichoderma asperellum at 4 g/kg seed.', NULL,
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_4.html', TRUE,
       'Tomato diseases - Septoria Leaf Spot', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29',
       'TNAU lists seed treatment with Trichoderma asperellum at 4 g/kg seed.', 'verified'
FROM diseases d
WHERE d.prediction_key = 'Tomato___Septoria_leaf_spot'
  AND NOT EXISTS (
      SELECT 1 FROM treatments t
      WHERE t.disease_id = d.id AND t.name = 'Biological seed treatment'
  );

INSERT INTO application_rates (
    treatment_id, application_method, measurement_unit, rate, basis, notes,
    product_formulation, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT t.id, 'Seed treatment', 'g/kg seed', 4, 'per kg seed',
       'TNAU source-reported biological seed treatment rate.', 'Trichoderma asperellum',
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_4.html', TRUE,
       'Tomato diseases - Septoria Leaf Spot', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29',
       'Trichoderma asperellum seed treatment at 4 g/kg seed for tomato Septoria leaf spot.',
       'verified'
FROM treatments t JOIN diseases d ON d.id = t.disease_id
WHERE d.prediction_key = 'Tomato___Septoria_leaf_spot'
  AND t.name = 'Biological seed treatment'
  AND NOT EXISTS (
      SELECT 1 FROM application_rates ar
      WHERE ar.treatment_id = t.id AND ar.product_formulation = 'Trichoderma asperellum'
  );

DO $$
BEGIN
    IF (SELECT count(*) FROM diseases WHERE prediction_key = 'Tomato___Septoria_leaf_spot' AND verified AND verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified Septoria description';
    END IF;
    IF (SELECT count(*) FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id JOIN symptoms s ON s.id = ds.symptom_id WHERE d.prediction_key = 'Tomato___Septoria_leaf_spot' AND s.verified AND s.verification_status = 'verified') <> 3 THEN
        RAISE EXCEPTION 'Expected three source-supported Septoria symptoms';
    END IF;
    IF (SELECT count(*) FROM treatments t JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Tomato___Septoria_leaf_spot' AND t.name = 'Biological seed treatment' AND t.verified AND t.verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified biological treatment';
    END IF;
    IF (SELECT count(*) FROM application_rates ar JOIN treatments t ON t.id = ar.treatment_id JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Tomato___Septoria_leaf_spot' AND ar.product_formulation = 'Trichoderma asperellum' AND ar.verified AND ar.verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified seed-treatment rate';
    END IF;
END $$;

COMMIT;
