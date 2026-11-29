-- Source-reviewed, non-chemical tomato bacterial spot guidance from TNAU.
-- The antibiotic spray suggestion is excluded pending current label and local review.
BEGIN;

UPDATE diseases
SET description = 'Tomato bacterial leaf spot is caused by Xanthomonas axonopodis pv. vesicatoria. TNAU describes small brown water-soaked leaf spots with yellow halos, possible defoliation of older leaves, and water-soaked green-fruit spots that become sunken and scabby. Infected debris and seed can carry the pathogen; rain splash spreads it between plants.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html',
    verified = TRUE,
    source_title = 'Tomato: Bacterial Leaf Spot (Xanthomonas axonopodis pv. vesicatoria)',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Tomato bacterial leaf spot causal organism, leaf and fruit symptoms, survival and spread, and disease-free seed management.',
    verification_status = 'verified'
WHERE prediction_key = 'Tomato___Bacterial_spot';

INSERT INTO symptoms (name, description, source_url, verified, source_title, source_publisher, source_publication_date, source_accessed_at, source_supports, verification_status)
SELECT v.name, v.description, 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html', TRUE,
       'Tomato: Bacterial Leaf Spot (Xanthomonas axonopodis pv. vesicatoria)', 'Tamil Nadu Agricultural University (TNAU)', NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Water-soaked tomato leaf spots with yellow halos', 'Small, brown, water-soaked circular spots with yellow halos may form on tomato leaves.', 'TNAU describes small brown water-soaked circular leaf spots with yellow halos.'),
    ('Defoliation of older tomato leaves', 'Older tomato leaves may be shed as bacterial leaf spot develops.', 'TNAU lists defoliation of older leaves as a symptom.'),
    ('Water-soaked green tomato fruit spots', 'Green fruit may develop small water-soaked spots whose centers become irregular, light brown, sunken, and scabby.', 'TNAU describes small water-soaked green-fruit spots that develop irregular light-brown sunken scabby centers.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (SELECT 1 FROM symptoms s WHERE s.name = v.name AND s.description = v.description AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html');

INSERT INTO disease_symptoms (disease_id, symptom_id)
SELECT d.id, s.id FROM diseases d CROSS JOIN symptoms s
WHERE d.prediction_key = 'Tomato___Bacterial_spot'
  AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html'
  AND s.name IN ('Water-soaked tomato leaf spots with yellow halos', 'Defoliation of older tomato leaves', 'Water-soaked green tomato fruit spots')
  AND NOT EXISTS (SELECT 1 FROM disease_symptoms ds WHERE ds.disease_id = d.id AND ds.symptom_id = s.id);

INSERT INTO causes (name, description, source_url, verified, source_title, source_publisher, source_publication_date, source_accessed_at, source_supports, verification_status)
SELECT v.name, v.description, 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html', TRUE,
       'Tomato: Bacterial Leaf Spot (Xanthomonas axonopodis pv. vesicatoria)', 'Tamil Nadu Agricultural University (TNAU)', NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Xanthomonas axonopodis pv. vesicatoria', 'The bacterium Xanthomonas axonopodis pv. vesicatoria causes tomato bacterial leaf spot.', 'TNAU identifies Xanthomonas axonopodis pv. vesicatoria as the causal organism.'),
    ('Infected seed, crop debris, and rain splash', 'TNAU lists infected seed and plant debris as survival or primary-spread sources and rain splash as secondary spread.', 'TNAU identifies infected debris and seed as survival/primary spread sources and rain splash as secondary spread.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (SELECT 1 FROM causes c WHERE c.name = v.name AND c.description = v.description AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html');

INSERT INTO disease_causes (disease_id, cause_id)
SELECT d.id, c.id FROM diseases d CROSS JOIN causes c
WHERE d.prediction_key = 'Tomato___Bacterial_spot'
  AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html'
  AND c.name IN ('Xanthomonas axonopodis pv. vesicatoria', 'Infected seed, crop debris, and rain splash')
  AND NOT EXISTS (SELECT 1 FROM disease_causes dc WHERE dc.disease_id = d.id AND dc.cause_id = c.id);

INSERT INTO prevention (title, description, source_url, verified, source_title, source_publisher, source_publication_date, source_accessed_at, source_supports, verification_status)
SELECT 'Use disease-free tomato seed', 'Use disease-free seed when establishing tomato crops, as recommended by TNAU.', 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html', TRUE,
       'Tomato: Bacterial Leaf Spot (Xanthomonas axonopodis pv. vesicatoria)', 'Tamil Nadu Agricultural University (TNAU)', NULL, '2026-11-29',
       'TNAU integrated disease management recommends use of disease-free seed.', 'verified'
WHERE NOT EXISTS (
    SELECT 1 FROM prevention p
    WHERE p.title = 'Use disease-free tomato seed'
      AND p.description = 'Use disease-free seed when establishing tomato crops, as recommended by TNAU.'
      AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html'
);

INSERT INTO disease_prevention (disease_id, prevention_id)
SELECT d.id, p.id FROM diseases d CROSS JOIN prevention p
WHERE d.prediction_key = 'Tomato___Bacterial_spot'
  AND p.title = 'Use disease-free tomato seed'
  AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html'
  AND NOT EXISTS (SELECT 1 FROM disease_prevention dp WHERE dp.disease_id = d.id AND dp.prevention_id = p.id);

INSERT INTO treatments (disease_id, name, type, description, instructions, precautions, source_url, verified, source_title, source_publisher, source_publication_date, source_accessed_at, source_supports, verification_status)
SELECT d.id, 'Disease-free seed selection', 'Preventive cultural management',
       'TNAU recommends disease-free seed as an integrated management measure for tomato bacterial leaf spot.',
       'Choose disease-free tomato seed from a reliable source.',
       'No pesticide product or dosage is included. The source page also mentions an antibiotic spray; confirm current registration, label directions, resistance guidance, and local applicability with an agricultural extension professional before considering any chemical treatment.',
       'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html', TRUE,
       'Tomato: Bacterial Leaf Spot (Xanthomonas axonopodis pv. vesicatoria)', 'Tamil Nadu Agricultural University (TNAU)', NULL, '2026-11-29',
       'TNAU integrated disease management recommends use of disease-free seed.', 'verified'
FROM diseases d
WHERE d.prediction_key = 'Tomato___Bacterial_spot'
  AND NOT EXISTS (SELECT 1 FROM treatments t WHERE t.disease_id = d.id AND t.name = 'Disease-free seed selection');

DO $$
BEGIN
    IF (SELECT count(*) FROM diseases WHERE prediction_key = 'Tomato___Bacterial_spot' AND verified AND verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified tomato bacterial spot description';
    END IF;
    IF (SELECT count(*) FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id JOIN symptoms s ON s.id = ds.symptom_id WHERE d.prediction_key = 'Tomato___Bacterial_spot' AND s.verified AND s.verification_status = 'verified' AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html') <> 3 THEN
        RAISE EXCEPTION 'Expected three source-supported tomato bacterial spot symptoms';
    END IF;
    IF (SELECT count(*) FROM disease_causes dc JOIN diseases d ON d.id = dc.disease_id JOIN causes c ON c.id = dc.cause_id WHERE d.prediction_key = 'Tomato___Bacterial_spot' AND c.verified AND c.verification_status = 'verified' AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported tomato bacterial spot causes';
    END IF;
    IF (SELECT count(*) FROM disease_prevention dp JOIN diseases d ON d.id = dp.disease_id JOIN prevention p ON p.id = dp.prevention_id WHERE d.prediction_key = 'Tomato___Bacterial_spot' AND p.verified AND p.verification_status = 'verified' AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html') <> 1 THEN
        RAISE EXCEPTION 'Expected one source-supported tomato bacterial spot prevention entry';
    END IF;
    IF (SELECT count(*) FROM treatments t JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Tomato___Bacterial_spot' AND t.name = 'Disease-free seed selection' AND t.verified AND t.verification_status = 'verified' AND t.source_url = 'https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html') <> 1 THEN
        RAISE EXCEPTION 'Expected one source-supported non-chemical management entry';
    END IF;
END $$;

COMMIT;
