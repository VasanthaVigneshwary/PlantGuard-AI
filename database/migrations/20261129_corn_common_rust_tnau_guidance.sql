-- Source-reviewed, non-chemical maize common rust guidance from TNAU.
-- Chemical products/rates on the page are intentionally not imported pending
-- current product-label and local-registration review.
BEGIN;

UPDATE diseases
SET description = 'Maize common rust is caused by Puccinia sorghi. Early signs include minute flecks on both leaf surfaces, followed by cinnamon-brown powdery pustules that may darken as the crop matures. TNAU describes alternate hosts and windborne spores as routes of spread.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html',
    verified = TRUE,
    source_title = 'Maize: Common Rust (Puccinia sorghi)',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Maize common rust causal organism, characteristic leaf symptoms, and spread through alternate hosts and windborne uredospores.',
    verification_status = 'verified'
WHERE prediction_key = 'Corn_(maize)___Common_rust_';

INSERT INTO symptoms (
    name, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.name, v.description,
       'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html', TRUE,
       'Maize: Common Rust (Puccinia sorghi)', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Minute flecks on both leaf surfaces',
     'Minute flecks may appear on both sides of maize leaves.',
     'TNAU lists minute flecks on both leaf surfaces as a symptom.'),
    ('Cinnamon-brown powdery leaf pustules',
     'Circular to elongated cinnamon-brown powdery pustules may develop on both leaf surfaces and darken as the crop matures.',
     'TNAU describes cinnamon-brown powdery pustules on both leaf surfaces and notes that mature pustules become brownish-black.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM symptoms s
    WHERE s.name = v.name AND s.description = v.description
      AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html'
);

INSERT INTO disease_symptoms (disease_id, symptom_id)
SELECT d.id, s.id
FROM diseases d CROSS JOIN symptoms s
WHERE d.prediction_key = 'Corn_(maize)___Common_rust_'
  AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html'
  AND s.name IN ('Minute flecks on both leaf surfaces', 'Cinnamon-brown powdery leaf pustules')
  AND NOT EXISTS (
      SELECT 1 FROM disease_symptoms ds
      WHERE ds.disease_id = d.id AND ds.symptom_id = s.id
  );

INSERT INTO causes (
    name, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.name, v.description,
       'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html', TRUE,
       'Maize: Common Rust (Puccinia sorghi)', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Puccinia sorghi',
     'The fungus Puccinia sorghi causes maize common rust.',
     'TNAU identifies Puccinia sorghi as the pathogen causing maize common rust.'),
    ('Alternate hosts and windborne spores',
     'TNAU describes primary spread through alternate hosts and secondary spread through windborne uredospores.',
     'Supports the stated primary and secondary spread routes for maize common rust.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM causes c
    WHERE c.name = v.name AND c.description = v.description
      AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html'
);

INSERT INTO disease_causes (disease_id, cause_id)
SELECT d.id, c.id
FROM diseases d CROSS JOIN causes c
WHERE d.prediction_key = 'Corn_(maize)___Common_rust_'
  AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html'
  AND c.name IN ('Puccinia sorghi', 'Alternate hosts and windborne spores')
  AND NOT EXISTS (
      SELECT 1 FROM disease_causes dc
      WHERE dc.disease_id = d.id AND dc.cause_id = c.id
  );

INSERT INTO prevention (
    title, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.title, v.description,
       'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html', TRUE,
       'Maize: Common Rust (Puccinia sorghi)', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Remove alternate hosts around maize',
     'TNAU lists removal of alternate host plants as a maize common rust management measure.',
     'TNAU recommends removing alternate hosts for maize common rust management.'),
    ('Remove and destroy maize crop remains',
     'Collect crop remains and dispose of them using a locally permitted destruction method.',
     'TNAU recommends collecting crop remains and destroying them by burning or burial.')
) AS v(title, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM prevention p
    WHERE p.title = v.title AND p.description = v.description
      AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html'
);

INSERT INTO disease_prevention (disease_id, prevention_id)
SELECT d.id, p.id
FROM diseases d CROSS JOIN prevention p
WHERE d.prediction_key = 'Corn_(maize)___Common_rust_'
  AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html'
  AND p.title IN ('Remove alternate hosts around maize', 'Remove and destroy maize crop remains')
  AND NOT EXISTS (
      SELECT 1 FROM disease_prevention dp
      WHERE dp.disease_id = d.id AND dp.prevention_id = p.id
  );

INSERT INTO treatments (
    disease_id, name, type, description, instructions, precautions, source_url,
    verified, source_title, source_publisher, source_publication_date,
    source_accessed_at, source_supports, verification_status
)
SELECT d.id, 'Cultural common rust management', 'Cultural management',
       'TNAU lists removal of alternate hosts and collection and destruction of crop remains as management measures.',
       'Remove alternate hosts and collect maize crop remains for locally permitted disposal.',
       'Chemical products and application rates are not included here; confirm current local registration and product-label directions with an agricultural extension professional.',
       'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html', TRUE,
       'Maize: Common Rust (Puccinia sorghi)', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29',
       'TNAU management measures: remove alternate hosts and collect and destroy crop remains.',
       'verified'
FROM diseases d
WHERE d.prediction_key = 'Corn_(maize)___Common_rust_'
  AND NOT EXISTS (
      SELECT 1 FROM treatments t
      WHERE t.disease_id = d.id AND t.name = 'Cultural common rust management'
  );

DO $$
BEGIN
    IF (SELECT count(*) FROM diseases WHERE prediction_key = 'Corn_(maize)___Common_rust_' AND verified AND verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified maize common rust description';
    END IF;
    IF (SELECT count(*) FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id JOIN symptoms s ON s.id = ds.symptom_id WHERE d.prediction_key = 'Corn_(maize)___Common_rust_' AND s.verified AND s.verification_status = 'verified' AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported maize common rust symptoms';
    END IF;
    IF (SELECT count(*) FROM disease_causes dc JOIN diseases d ON d.id = dc.disease_id JOIN causes c ON c.id = dc.cause_id WHERE d.prediction_key = 'Corn_(maize)___Common_rust_' AND c.verified AND c.verification_status = 'verified' AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported maize common rust causes';
    END IF;
    IF (SELECT count(*) FROM disease_prevention dp JOIN diseases d ON d.id = dp.disease_id JOIN prevention p ON p.id = dp.prevention_id WHERE d.prediction_key = 'Corn_(maize)___Common_rust_' AND p.verified AND p.verification_status = 'verified' AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported maize common rust prevention entries';
    END IF;
    IF (SELECT count(*) FROM treatments t JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Corn_(maize)___Common_rust_' AND t.name = 'Cultural common rust management' AND t.verified AND t.verification_status = 'verified' AND t.source_url = 'https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html') <> 1 THEN
        RAISE EXCEPTION 'Expected one source-supported cultural treatment';
    END IF;
END $$;

COMMIT;
