-- Source-reviewed Tomato Early Blight facts from TNAU Agritech Portal.
-- Shared generic rows are left unverified; new disease-specific rows avoid
-- promoting claims that are attached to multiple disease classes.
-- Legacy chemical rates remain unverified pending current product-label review.
BEGIN;

UPDATE diseases
SET description = 'Tomato early blight is caused by Alternaria solani. TNAU describes brown leaf spots with concentric rings and a yellow margin; fruit may also develop brown concentric lesions.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html',
    verified = TRUE,
    source_title = 'Tomato diseases: Early Blight',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Tomato early blight identity, causal organism, brown concentric leaf spots, yellow margin, and fruit symptoms.',
    verification_status = 'verified'
WHERE prediction_key = 'Tomato___Early_blight';

-- Disease-specific symptom facts; generic shared symptoms stay unverified.
INSERT INTO symptoms (
    name, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.name, v.description,
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html', TRUE,
       'Tomato diseases: Early Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Brown leaf spots with concentric rings',
     'Brown spots on leaves show concentric rings in a bull''s-eye pattern and a yellow margin.',
     'TNAU lists brown leaf spots with concentric bull''s-eye rings and a yellow margin.'),
    ('Brown concentric lesions on fruit',
     'Fruit may develop brown concentric rings; infection can occur through the calyx or stem attachment.',
     'TNAU reports fruit infection through the calyx or stem attachment and brown concentric fruit rings.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM symptoms s
    WHERE s.name = v.name
      AND s.description = v.description
      AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html'
);

INSERT INTO disease_symptoms (disease_id, symptom_id)
SELECT d.id, s.id
FROM diseases d
CROSS JOIN symptoms s
WHERE d.prediction_key = 'Tomato___Early_blight'
  AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html'
  AND s.name IN ('Brown leaf spots with concentric rings', 'Brown concentric lesions on fruit')
  AND NOT EXISTS (
      SELECT 1 FROM disease_symptoms ds
      WHERE ds.disease_id = d.id AND ds.symptom_id = s.id
  );

-- Causal organism and survival/weather details supported by this TNAU page.
INSERT INTO causes (
    name, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.name, v.description,
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html', TRUE,
       'Tomato diseases: Early Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Alternaria solani',
     'TNAU identifies Alternaria solani as the causal organism of tomato early blight.',
     'Names Alternaria solani as the causal organism.'),
    ('Infected seed and plant debris; wet, humid weather',
     'TNAU reports survival in infected plant debris, primary spread from infected seed, and favorable warm, humid, rainy or wet weather.',
     'Supports the listed survival, primary spread, and favorable weather conditions for tomato early blight.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM causes c
    WHERE c.name = v.name
      AND c.description = v.description
      AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html'
);

INSERT INTO disease_causes (disease_id, cause_id)
SELECT d.id, c.id
FROM diseases d
CROSS JOIN causes c
WHERE d.prediction_key = 'Tomato___Early_blight'
  AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html'
  AND c.name IN ('Alternaria solani', 'Infected seed and plant debris; wet, humid weather')
  AND NOT EXISTS (
      SELECT 1 FROM disease_causes dc
      WHERE dc.disease_id = d.id AND dc.cause_id = c.id
  );

-- Source-supported cultural measures only; shared generic prevention rows stay unverified.
INSERT INTO prevention (
    title, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.title, v.description,
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html', TRUE,
       'Tomato diseases: Early Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Remove and destroy crop debris',
     'Remove and destroy crop debris as a cultural management measure for tomato early blight.',
     'TNAU lists removal and destruction of crop debris.'),
    ('Practice crop rotation',
     'Use crop rotation as part of tomato early blight management.',
     'TNAU lists crop rotation under integrated disease management.')
) AS v(title, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM prevention p
    WHERE p.title = v.title
      AND p.description = v.description
      AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html'
);

INSERT INTO disease_prevention (disease_id, prevention_id)
SELECT d.id, p.id
FROM diseases d
CROSS JOIN prevention p
WHERE d.prediction_key = 'Tomato___Early_blight'
  AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html'
  AND p.title IN ('Remove and destroy crop debris', 'Practice crop rotation')
  AND NOT EXISTS (
      SELECT 1 FROM disease_prevention dp
      WHERE dp.disease_id = d.id AND dp.prevention_id = p.id
  );

-- Replace the unsupported generic treatment description with the TNAU-listed
-- biological seed treatment. Associated legacy chemical rate rows stay hidden.
UPDATE treatments t
SET name = 'Biological seed treatment',
    type = 'Biological management',
    description = 'TNAU lists Trichoderma asperellum seed treatment for tomato early blight.',
    instructions = 'Treat seed with Trichoderma asperellum at 4 g/kg seed.',
    precautions = NULL,
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html',
    verified = TRUE,
    source_title = 'Tomato diseases: Early Blight',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'TNAU lists seed treatment with Trichoderma asperellum at 4 g/kg seed for tomato early blight.',
    verification_status = 'verified'
FROM diseases d
WHERE t.disease_id = d.id
  AND d.prediction_key = 'Tomato___Early_blight'
  AND t.name = 'Early Blight Management';

INSERT INTO treatments (
    disease_id, name, type, description, instructions, precautions, source_url,
    verified, source_title, source_publisher, source_publication_date,
    source_accessed_at, source_supports, verification_status
)
SELECT d.id, 'Biological seed treatment', 'Biological management',
       'TNAU lists Trichoderma asperellum seed treatment for tomato early blight.',
       'Treat seed with Trichoderma asperellum at 4 g/kg seed.', NULL,
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html', TRUE,
       'Tomato diseases: Early Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29',
       'TNAU lists seed treatment with Trichoderma asperellum at 4 g/kg seed for tomato early blight.',
       'verified'
FROM diseases d
WHERE d.prediction_key = 'Tomato___Early_blight'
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
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html', TRUE,
       'Tomato diseases: Early Blight', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29',
       'Trichoderma asperellum seed treatment at 4 g/kg seed for tomato early blight.',
       'verified'
FROM treatments t JOIN diseases d ON d.id = t.disease_id
WHERE d.prediction_key = 'Tomato___Early_blight'
  AND t.name = 'Biological seed treatment'
  AND NOT EXISTS (
      SELECT 1 FROM application_rates ar
      WHERE ar.treatment_id = t.id
        AND ar.product_formulation = 'Trichoderma asperellum'
        AND ar.measurement_unit = 'g/kg seed'
  );

DO $$
BEGIN
    IF (SELECT count(*) FROM diseases WHERE prediction_key = 'Tomato___Early_blight' AND verified AND verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified Early Blight description';
    END IF;
    IF (SELECT count(*) FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id JOIN symptoms s ON s.id = ds.symptom_id WHERE d.prediction_key = 'Tomato___Early_blight' AND s.verified AND s.verification_status = 'verified' AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported Early Blight symptoms';
    END IF;
    IF (SELECT count(*) FROM disease_causes dc JOIN diseases d ON d.id = dc.disease_id JOIN causes c ON c.id = dc.cause_id WHERE d.prediction_key = 'Tomato___Early_blight' AND c.verified AND c.verification_status = 'verified' AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported Early Blight causes';
    END IF;
    IF (SELECT count(*) FROM disease_prevention dp JOIN diseases d ON d.id = dp.disease_id JOIN prevention p ON p.id = dp.prevention_id WHERE d.prediction_key = 'Tomato___Early_blight' AND p.verified AND p.verification_status = 'verified' AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported Early Blight prevention facts';
    END IF;
    IF (SELECT count(*) FROM treatments t JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Tomato___Early_blight' AND t.name = 'Biological seed treatment' AND t.verified AND t.verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified biological Early Blight treatment';
    END IF;
    IF (SELECT count(*) FROM application_rates ar JOIN treatments t ON t.id = ar.treatment_id JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Tomato___Early_blight' AND ar.product_formulation = 'Trichoderma asperellum' AND ar.verified AND ar.verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified Early Blight seed-treatment rate';
    END IF;
END $$;

COMMIT;
