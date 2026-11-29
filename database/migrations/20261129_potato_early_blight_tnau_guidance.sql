-- Source-reviewed, non-chemical potato early blight guidance from TNAU.
-- Chemical suggestions on the source page are excluded pending label review.
BEGIN;

UPDATE diseases
SET description = 'Potato early blight is caused by Alternaria solani. TNAU describes brown-black angular or oval necrotic spots with concentric rings; spots can coalesce and spread across leaves. The pathogen can persist in soil or affected plant debris, and spores can spread by wind, rain, and insects.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html',
    verified = TRUE,
    source_title = 'Potato: Early Blight (Alternaria solani)',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Potato early blight causal pathogen, characteristic concentric leaf lesions, disease spread, and cultural management recommendations.',
    verification_status = 'verified'
WHERE prediction_key = 'Potato___Early_blight';

INSERT INTO symptoms (name, description, source_url, verified, source_title, source_publisher, source_publication_date, source_accessed_at, source_supports, verification_status)
SELECT v.name, v.description, 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html', TRUE,
       'Potato: Early Blight (Alternaria solani)', 'Tamil Nadu Agricultural University (TNAU)', NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Concentric brown-black potato leaf spots', 'Brown-black angular or oval necrotic spots with concentric rings may appear on potato leaves.', 'TNAU describes brown-black angular or oval necrotic spots characterized by concentric rings.'),
    ('Coalescing potato leaf lesions', 'Several leaf spots may merge and spread across the leaf.', 'TNAU states that several spots may coalesce and spread over the leaf.'),
    ('Potato fruit shot holes', 'TNAU also lists shot holes on fruits as a symptom; this observation alone does not confirm diagnosis.', 'TNAU lists shot holes on fruits among the symptoms.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (SELECT 1 FROM symptoms s WHERE s.name = v.name AND s.description = v.description AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html');

INSERT INTO disease_symptoms (disease_id, symptom_id)
SELECT d.id, s.id FROM diseases d CROSS JOIN symptoms s
WHERE d.prediction_key = 'Potato___Early_blight'
  AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html'
  AND s.name IN ('Concentric brown-black potato leaf spots', 'Coalescing potato leaf lesions', 'Potato fruit shot holes')
  AND NOT EXISTS (SELECT 1 FROM disease_symptoms ds WHERE ds.disease_id = d.id AND ds.symptom_id = s.id);

INSERT INTO causes (name, description, source_url, verified, source_title, source_publisher, source_publication_date, source_accessed_at, source_supports, verification_status)
SELECT v.name, v.description, 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html', TRUE,
       'Potato: Early Blight (Alternaria solani)', 'Tamil Nadu Agricultural University (TNAU)', NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Alternaria solani', 'The fungus Alternaria solani causes potato early blight.', 'TNAU identifies Alternaria solani as the early blight pathogen.'),
    ('Infected plant debris, soil, wind, rain, and insects', 'TNAU describes the pathogen persisting in soil or affected plant debris; spores can spread by wind, rain, and insects.', 'TNAU identifies soil and affected plant debris as survival sources and wind, rain, and insects as spread routes.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (SELECT 1 FROM causes c WHERE c.name = v.name AND c.description = v.description AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html');

INSERT INTO disease_causes (disease_id, cause_id)
SELECT d.id, c.id FROM diseases d CROSS JOIN causes c
WHERE d.prediction_key = 'Potato___Early_blight'
  AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html'
  AND c.name IN ('Alternaria solani', 'Infected plant debris, soil, wind, rain, and insects')
  AND NOT EXISTS (SELECT 1 FROM disease_causes dc WHERE dc.disease_id = d.id AND dc.cause_id = c.id);

INSERT INTO prevention (title, description, source_url, verified, source_title, source_publisher, source_publication_date, source_accessed_at, source_supports, verification_status)
SELECT v.title, v.description, 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html', TRUE,
       'Potato: Early Blight (Alternaria solani)', 'Tamil Nadu Agricultural University (TNAU)', NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Plant disease-free seed tubers', 'Use disease-free seed tubers for planting, as recommended by TNAU.', 'TNAU recommends using disease-free seed tubers.'),
    ('Remove and dispose of affected potato debris', 'Remove affected plant debris and dispose of it using a locally permitted method to reduce a source of primary infection.', 'TNAU recommends removal and destruction of infected plant debris because spores in soil are a primary infection source.')
) AS v(title, description, source_supports)
WHERE NOT EXISTS (SELECT 1 FROM prevention p WHERE p.title = v.title AND p.description = v.description AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html');

INSERT INTO disease_prevention (disease_id, prevention_id)
SELECT d.id, p.id FROM diseases d CROSS JOIN prevention p
WHERE d.prediction_key = 'Potato___Early_blight'
  AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html'
  AND p.title IN ('Plant disease-free seed tubers', 'Remove and dispose of affected potato debris')
  AND NOT EXISTS (SELECT 1 FROM disease_prevention dp WHERE dp.disease_id = d.id AND dp.prevention_id = p.id);

INSERT INTO treatments (disease_id, name, type, description, instructions, precautions, source_url, verified, source_title, source_publisher, source_publication_date, source_accessed_at, source_supports, verification_status)
SELECT d.id, 'Early blight seed and debris management', 'Cultural management',
       'TNAU recommends disease-free seed tubers and removal and destruction of infected plant debris for potato early blight management.',
       'Select disease-free seed tubers. Remove affected crop debris and dispose of it according to local rules.',
       'No pesticide product or dosage is included. Chemical suggestions on the source page are excluded pending verification against a current product label and local registration.',
       'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html', TRUE,
       'Potato: Early Blight (Alternaria solani)', 'Tamil Nadu Agricultural University (TNAU)', NULL, '2026-11-29',
       'TNAU recommends disease-free seed tubers and removal and destruction of infected plant debris.', 'verified'
FROM diseases d
WHERE d.prediction_key = 'Potato___Early_blight'
  AND NOT EXISTS (SELECT 1 FROM treatments t WHERE t.disease_id = d.id AND t.name = 'Early blight seed and debris management');

DO $$
BEGIN
    IF (SELECT count(*) FROM diseases WHERE prediction_key = 'Potato___Early_blight' AND verified AND verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified potato early blight description';
    END IF;
    IF (SELECT count(*) FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id JOIN symptoms s ON s.id = ds.symptom_id WHERE d.prediction_key = 'Potato___Early_blight' AND s.verified AND s.verification_status = 'verified' AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html') <> 3 THEN
        RAISE EXCEPTION 'Expected three source-supported potato early blight symptoms';
    END IF;
    IF (SELECT count(*) FROM disease_causes dc JOIN diseases d ON d.id = dc.disease_id JOIN causes c ON c.id = dc.cause_id WHERE d.prediction_key = 'Potato___Early_blight' AND c.verified AND c.verification_status = 'verified' AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported potato early blight causes';
    END IF;
    IF (SELECT count(*) FROM disease_prevention dp JOIN diseases d ON d.id = dp.disease_id JOIN prevention p ON p.id = dp.prevention_id WHERE d.prediction_key = 'Potato___Early_blight' AND p.verified AND p.verification_status = 'verified' AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported potato early blight prevention entries';
    END IF;
    IF (SELECT count(*) FROM treatments t JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Potato___Early_blight' AND t.name = 'Early blight seed and debris management' AND t.verified AND t.verification_status = 'verified' AND t.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html') <> 1 THEN
        RAISE EXCEPTION 'Expected one source-supported cultural treatment';
    END IF;
END $$;

COMMIT;
