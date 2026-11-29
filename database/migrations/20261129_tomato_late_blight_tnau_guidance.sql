-- Source-reviewed Tomato Late Blight facts from the TNAU Agritech Portal.
-- Existing generic/shared facts and chemical rates remain unverified.
BEGIN;

UPDATE diseases
SET description = 'Tomato late blight is caused by Phytophthora infestans. TNAU describes water-soaked black lesions on leaves and stems that expand rapidly, white sporulation on leaves, and dark brown fruit lesions that may soften and disintegrate.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html',
    verified = TRUE,
    source_title = 'Tomato diseases: Late Blight',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Late blight identity, causal organism, water-soaked leaf and stem lesions, white sporulation, and fruit rot symptoms.',
    verification_status = 'verified'
WHERE prediction_key = 'Tomato___Late_blight';

INSERT INTO symptoms (
    name, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.name, v.description,
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html', TRUE,
       'Tomato diseases: Late Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Water-soaked black lesions with white sporulation',
     'Water-soaked black lesions on leaves and stems can expand rapidly; TNAU also reports white sporulation on leaves.',
     'Describes water-soaked black leaf and stem lesions, rapid expansion, and white sporulation on leaves.'),
    ('Dark brown fruit lesions and soft rot',
     'Fruit may develop dark brown lesions followed by soft rot and tissue disintegration.',
     'Describes dark brown fruit lesions, soft rot, and fruit disintegration.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM symptoms s
    WHERE s.name = v.name
      AND s.description = v.description
      AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html'
);

INSERT INTO disease_symptoms (disease_id, symptom_id)
SELECT d.id, s.id
FROM diseases d CROSS JOIN symptoms s
WHERE d.prediction_key = 'Tomato___Late_blight'
  AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html'
  AND s.name IN ('Water-soaked black lesions with white sporulation', 'Dark brown fruit lesions and soft rot')
  AND NOT EXISTS (
      SELECT 1 FROM disease_symptoms ds
      WHERE ds.disease_id = d.id AND ds.symptom_id = s.id
  );

INSERT INTO causes (
    name, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.name, v.description,
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html', TRUE,
       'Tomato diseases: Late Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Phytophthora infestans',
     'TNAU identifies Phytophthora infestans as the causal organism of tomato late blight.',
     'Names Phytophthora infestans as the causal organism.'),
    ('Infected debris, wind, and extended wet conditions',
     'TNAU reports survival and primary spread from infected debris, secondary spread by wind, and favorable extended wet conditions with cool nights and warm days.',
     'Supports the listed survival, spread, and favorable weather conditions for tomato late blight.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM causes c
    WHERE c.name = v.name
      AND c.description = v.description
      AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html'
);

INSERT INTO disease_causes (disease_id, cause_id)
SELECT d.id, c.id
FROM diseases d CROSS JOIN causes c
WHERE d.prediction_key = 'Tomato___Late_blight'
  AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html'
  AND c.name IN ('Phytophthora infestans', 'Infected debris, wind, and extended wet conditions')
  AND NOT EXISTS (
      SELECT 1 FROM disease_causes dc
      WHERE dc.disease_id = d.id AND dc.cause_id = c.id
  );

INSERT INTO prevention (
    title, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.title, v.description,
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html', TRUE,
       'Tomato diseases: Late Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Provide proper field drainage',
     'Provide proper drainage as a cultural measure for tomato late blight management.',
     'TNAU lists proper drainage under integrated disease management.'),
    ('Practice crop rotation',
     'Use crop rotation as part of tomato late blight management.',
     'TNAU lists crop rotation under integrated disease management.')
) AS v(title, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM prevention p
    WHERE p.title = v.title
      AND p.description = v.description
      AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html'
);

INSERT INTO disease_prevention (disease_id, prevention_id)
SELECT d.id, p.id
FROM diseases d CROSS JOIN prevention p
WHERE d.prediction_key = 'Tomato___Late_blight'
  AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html'
  AND p.title IN ('Provide proper field drainage', 'Practice crop rotation')
  AND NOT EXISTS (
      SELECT 1 FROM disease_prevention dp
      WHERE dp.disease_id = d.id AND dp.prevention_id = p.id
  );

INSERT INTO treatments (
    disease_id, name, type, description, instructions, precautions, source_url,
    verified, source_title, source_publisher, source_publication_date,
    source_accessed_at, source_supports, verification_status
)
SELECT d.id, 'Biological soil application', 'Biological management',
       'TNAU lists soil application of Trichoderma asperellum for tomato late blight.',
       'Apply Trichoderma asperellum to soil at 1 kg/acre as listed by TNAU.', NULL,
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html', TRUE,
       'Tomato diseases: Late Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29',
       'TNAU lists soil application of Trichoderma asperellum at 1.0 kg/acre for tomato late blight.',
       'verified'
FROM diseases d
WHERE d.prediction_key = 'Tomato___Late_blight'
  AND NOT EXISTS (
      SELECT 1 FROM treatments t
      WHERE t.disease_id = d.id AND t.name = 'Biological soil application'
  );

INSERT INTO application_rates (
    treatment_id, application_method, measurement_unit, rate, basis, notes,
    product_formulation, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT t.id, 'Soil application', 'kg/acre', 1, 'per acre',
       'TNAU source-reported biological soil-application rate.', 'Trichoderma asperellum',
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html', TRUE,
       'Tomato diseases: Late Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29',
       'Trichoderma asperellum soil application at 1.0 kg/acre for tomato late blight.',
       'verified'
FROM treatments t JOIN diseases d ON d.id = t.disease_id
WHERE d.prediction_key = 'Tomato___Late_blight'
  AND t.name = 'Biological soil application'
  AND NOT EXISTS (
      SELECT 1 FROM application_rates ar
      WHERE ar.treatment_id = t.id
        AND ar.product_formulation = 'Trichoderma asperellum'
        AND ar.measurement_unit = 'kg/acre'
  );

DO $$
BEGIN
    IF (SELECT count(*) FROM diseases WHERE prediction_key = 'Tomato___Late_blight' AND verified AND verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified Late Blight description';
    END IF;
    IF (SELECT count(*) FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id JOIN symptoms s ON s.id = ds.symptom_id WHERE d.prediction_key = 'Tomato___Late_blight' AND s.verified AND s.verification_status = 'verified' AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported Late Blight symptoms';
    END IF;
    IF (SELECT count(*) FROM disease_causes dc JOIN diseases d ON d.id = dc.disease_id JOIN causes c ON c.id = dc.cause_id WHERE d.prediction_key = 'Tomato___Late_blight' AND c.verified AND c.verification_status = 'verified' AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported Late Blight causes';
    END IF;
    IF (SELECT count(*) FROM disease_prevention dp JOIN diseases d ON d.id = dp.disease_id JOIN prevention p ON p.id = dp.prevention_id WHERE d.prediction_key = 'Tomato___Late_blight' AND p.verified AND p.verification_status = 'verified' AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_8.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported Late Blight prevention facts';
    END IF;
    IF (SELECT count(*) FROM treatments t JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Tomato___Late_blight' AND t.name = 'Biological soil application' AND t.verified AND t.verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified biological Late Blight treatment';
    END IF;
    IF (SELECT count(*) FROM application_rates ar JOIN treatments t ON t.id = ar.treatment_id JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Tomato___Late_blight' AND ar.product_formulation = 'Trichoderma asperellum' AND ar.verified AND ar.verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified Late Blight application rate';
    END IF;
END $$;

COMMIT;
