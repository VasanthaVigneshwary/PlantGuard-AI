-- Source-reviewed Tomato Leaf Mold guidance from University of Connecticut
-- Extension (published 2026-07-01; reviewed by an Extension Vegetable Specialist).
-- No pesticide product or rate is imported from this source.
BEGIN;

UPDATE diseases
SET description = 'Tomato leaf mold is caused by Passalora fulva. It is most often a problem in greenhouses and high tunnels, where humidity is high, but can also occur outdoors. Pale green to yellow upper-leaf spots with olive-green to brown velvety growth beneath are characteristic signs.',
    source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/',
    verified = TRUE,
    source_title = 'Tomato Leaf Mold',
    source_publisher = 'University of Connecticut Extension, Integrated Pest Management Program',
    source_publication_date = '2026-07-01',
    source_accessed_at = '2026-11-29',
    source_supports = 'Tomato leaf mold identity, causal organism, common protected-crop conditions, and characteristic upper- and lower-leaf symptoms.',
    verification_status = 'verified'
WHERE prediction_key = 'Tomato___Leaf_Mold';

INSERT INTO symptoms (
    name, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.name, v.description,
       'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/', TRUE,
       'Tomato Leaf Mold', 'University of Connecticut Extension, Integrated Pest Management Program',
       '2026-07-01', '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Pale green to yellow spots on upper leaves',
     'Spots begin on the upper leaf surface and may turn bright yellow or brown.',
     'Describes pale green to yellowish upper-leaf spots that may turn bright yellow or brown.'),
    ('Velvety olive-green to brown mold beneath leaf spots',
     'A velvety olive-green to brown mold develops on the corresponding lower leaf surface.',
     'Describes velvety olive-green to brown mold on the underside below the upper-leaf spots.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM symptoms s
    WHERE s.name = v.name
      AND s.description = v.description
      AND s.source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/'
);

INSERT INTO disease_symptoms (disease_id, symptom_id)
SELECT d.id, s.id
FROM diseases d CROSS JOIN symptoms s
WHERE d.prediction_key = 'Tomato___Leaf_Mold'
  AND s.source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/'
  AND s.name IN (
      'Pale green to yellow spots on upper leaves',
      'Velvety olive-green to brown mold beneath leaf spots'
  )
  AND NOT EXISTS (
      SELECT 1 FROM disease_symptoms ds
      WHERE ds.disease_id = d.id AND ds.symptom_id = s.id
  );

INSERT INTO causes (
    name, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.name, v.description,
       'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/', TRUE,
       'Tomato Leaf Mold', 'University of Connecticut Extension, Integrated Pest Management Program',
       '2026-07-01', '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Passalora fulva',
     'The fungal pathogen Passalora fulva causes tomato leaf mold.',
     'Identifies Passalora fulva as the causal fungus.'),
    ('High humidity and prolonged leaf wetness',
     'High humidity favors the disease; prolonged leaf wetness and humid, cool conditions can also support disease outdoors.',
     'States that humidity above 85% favors the pathogen and that prolonged leaf wetness and high humidity can support outdoor disease.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM causes c
    WHERE c.name = v.name
      AND c.description = v.description
      AND c.source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/'
);

INSERT INTO disease_causes (disease_id, cause_id)
SELECT d.id, c.id
FROM diseases d CROSS JOIN causes c
WHERE d.prediction_key = 'Tomato___Leaf_Mold'
  AND c.source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/'
  AND c.name IN ('Passalora fulva', 'High humidity and prolonged leaf wetness')
  AND NOT EXISTS (
      SELECT 1 FROM disease_causes dc
      WHERE dc.disease_id = d.id AND dc.cause_id = c.id
  );

INSERT INTO prevention (
    title, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.title, v.description,
       'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/', TRUE,
       'Tomato Leaf Mold', 'University of Connecticut Extension, Integrated Pest Management Program',
       '2026-07-01', '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Improve airflow around plants',
     'Space and support plants to improve airflow; prune excess branches and dead leaves where appropriate.',
     'Recommends adequate spacing, staking or trellising, and pruning to improve airflow and reduce humidity.'),
    ('Reduce foliage wetness and protected-crop humidity',
     'Avoid overhead watering where practical; ventilate greenhouses and high tunnels to reduce humidity and leaf wetness.',
     'Recommends ventilation and avoiding overhead watering to reduce humidity and leaf wetness.'),
    ('Remove infected material and sanitize equipment',
     'Remove and destroy infected plant material; sanitize tools and protected-crop structures between seasons.',
     'Recommends removing and destroying infected plant material and sanitizing tools, equipment, and greenhouse structures.'),
    ('Rotate crops and manage growing sites',
     'Rotate crops; in protected production, avoid planting tomatoes in the same location for at least one year.',
     'Recommends crop rotation, avoiding tomato in the same location for at least one year, and moving high tunnels regularly.')
) AS v(title, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM prevention p
    WHERE p.title = v.title
      AND p.description = v.description
      AND p.source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/'
);

INSERT INTO disease_prevention (disease_id, prevention_id)
SELECT d.id, p.id
FROM diseases d CROSS JOIN prevention p
WHERE d.prediction_key = 'Tomato___Leaf_Mold'
  AND p.source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/'
  AND p.title IN (
      'Improve airflow around plants',
      'Reduce foliage wetness and protected-crop humidity',
      'Remove infected material and sanitize equipment',
      'Rotate crops and manage growing sites'
  )
  AND NOT EXISTS (
      SELECT 1 FROM disease_prevention dp
      WHERE dp.disease_id = d.id AND dp.prevention_id = p.id
  );

INSERT INTO treatments (
    disease_id, name, type, description, instructions, precautions, source_url,
    verified, source_title, source_publisher, source_publication_date,
    source_accessed_at, source_supports, verification_status
)
SELECT d.id, 'Cultural leaf mold management', 'Cultural management',
       'Cultural management for tomato leaf mold focuses on airflow, humidity reduction, sanitation, and crop rotation.',
       'Improve airflow, reduce leaf wetness, remove infected material, sanitize tools and structures, and rotate crops as described in the cited extension guidance.',
       'This source does not provide a pesticide product or dosage. For chemical options, consult current local extension recommendations and the product label.',
       'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/', TRUE,
       'Tomato Leaf Mold', 'University of Connecticut Extension, Integrated Pest Management Program',
       '2026-07-01', '2026-11-29',
       'Cultural disease management measures listed by the source: airflow, humidity and leaf-wetness reduction, sanitation, and rotation.',
       'verified'
FROM diseases d
WHERE d.prediction_key = 'Tomato___Leaf_Mold'
  AND NOT EXISTS (
      SELECT 1 FROM treatments t
      WHERE t.disease_id = d.id AND t.name = 'Cultural leaf mold management'
  );

DO $$
BEGIN
    IF (SELECT count(*) FROM diseases WHERE prediction_key = 'Tomato___Leaf_Mold' AND verified AND verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified Leaf Mold description';
    END IF;
    IF (SELECT count(*) FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id JOIN symptoms s ON s.id = ds.symptom_id WHERE d.prediction_key = 'Tomato___Leaf_Mold' AND s.verified AND s.verification_status = 'verified' AND s.source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported Leaf Mold symptoms';
    END IF;
    IF (SELECT count(*) FROM disease_causes dc JOIN diseases d ON d.id = dc.disease_id JOIN causes c ON c.id = dc.cause_id WHERE d.prediction_key = 'Tomato___Leaf_Mold' AND c.verified AND c.verification_status = 'verified' AND c.source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported Leaf Mold causes';
    END IF;
    IF (SELECT count(*) FROM disease_prevention dp JOIN diseases d ON d.id = dp.disease_id JOIN prevention p ON p.id = dp.prevention_id WHERE d.prediction_key = 'Tomato___Leaf_Mold' AND p.verified AND p.verification_status = 'verified' AND p.source_url = 'https://ipm.cahnr.uconn.edu/tomato-leaf-mold/') <> 4 THEN
        RAISE EXCEPTION 'Expected four source-supported Leaf Mold prevention facts';
    END IF;
    IF (SELECT count(*) FROM treatments t JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Tomato___Leaf_Mold' AND t.name = 'Cultural leaf mold management' AND t.verified AND t.verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified cultural Leaf Mold treatment';
    END IF;
END $$;

COMMIT;
