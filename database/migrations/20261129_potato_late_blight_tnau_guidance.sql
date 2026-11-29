-- Source-reviewed, non-chemical potato late blight guidance from TNAU.
-- Chemical recommendations on the source page are intentionally excluded.
BEGIN;

UPDATE diseases
SET description = 'Potato late blight affects leaves, stems, and tubers. Water-soaked leaf spots enlarge and turn purple-brown to black; white growth may appear on leaf undersides. In tubers, purplish-brown areas may develop into rusty-brown internal necrosis. TNAU reports infected tubers and soil as primary inoculum sources and airborne sporangia as a spread route.',
    source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html',
    verified = TRUE,
    source_title = 'Potato: Late Blight (Phytopthora infestans)',
    source_publisher = 'Tamil Nadu Agricultural University (TNAU)',
    source_publication_date = NULL,
    source_accessed_at = '2026-11-29',
    source_supports = 'Potato late blight affected plant parts, leaf and tuber symptoms, and sources and spread of infection.',
    verification_status = 'verified'
WHERE prediction_key = 'Potato___Late_blight';

INSERT INTO symptoms (
    name, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.name, v.description,
       'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html', TRUE,
       'Potato: Late Blight (Phytopthora infestans)', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Water-soaked potato leaf spots that darken',
     'Water-soaked spots on leaves may enlarge and turn purple-brown, then black.',
     'TNAU describes enlarging water-soaked leaf spots that become purple-brown and finally black.'),
    ('White growth beneath potato leaves',
     'White growth may develop on the underside of affected leaves.',
     'TNAU reports white growth on the underside of affected leaves.'),
    ('Rusty-brown internal tuber necrosis',
     'Affected tubers may have purplish-brown surface spots and rusty-brown necrosis extending inward.',
     'TNAU describes purplish-brown tuber spots and rusty-brown necrosis spreading from the surface toward the center.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM symptoms s
    WHERE s.name = v.name AND s.description = v.description
      AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html'
);

INSERT INTO disease_symptoms (disease_id, symptom_id)
SELECT d.id, s.id
FROM diseases d CROSS JOIN symptoms s
WHERE d.prediction_key = 'Potato___Late_blight'
  AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html'
  AND s.name IN (
      'Water-soaked potato leaf spots that darken',
      'White growth beneath potato leaves',
      'Rusty-brown internal tuber necrosis'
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
       'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html', TRUE,
       'Potato: Late Blight (Phytopthora infestans)', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Infected tubers and soil',
     'TNAU identifies infected tubers and infected soil as possible sources of primary infection.',
     'TNAU identifies infected tubers and soil as primary infection sources.'),
    ('Airborne sporangia',
     'Airborne sporangia can spread potato late blight.',
     'TNAU states that airborne infection is caused by sporangia.')
) AS v(name, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM causes c
    WHERE c.name = v.name AND c.description = v.description
      AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html'
);

INSERT INTO disease_causes (disease_id, cause_id)
SELECT d.id, c.id
FROM diseases d CROSS JOIN causes c
WHERE d.prediction_key = 'Potato___Late_blight'
  AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html'
  AND c.name IN ('Infected tubers and soil', 'Airborne sporangia')
  AND NOT EXISTS (
      SELECT 1 FROM disease_causes dc
      WHERE dc.disease_id = d.id AND dc.cause_id = c.id
  );

INSERT INTO prevention (
    title, description, source_url, verified, source_title, source_publisher,
    source_publication_date, source_accessed_at, source_supports, verification_status
)
SELECT v.title, v.description,
       'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html', TRUE,
       'Potato: Late Blight (Phytopthora infestans)', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29', v.source_supports, 'verified'
FROM (VALUES
    ('Use late blight resistant potato varieties',
     'TNAU lists late blight resistant varieties including Kufri Naveen, Kufri Jeevan, Kufri Alenkar, Kufri Khasi Garo, and Kufri Moti; check local suitability before choosing a variety.',
     'TNAU lists the named potato varieties as resistant varieties recommended for cultivation.'),
    ('Avoid tuber injury during harvest',
     'Avoid injuring tubers during harvest to reduce tuber contamination.',
     'TNAU states that avoiding harvest injuries minimizes tuber contamination.')
) AS v(title, description, source_supports)
WHERE NOT EXISTS (
    SELECT 1 FROM prevention p
    WHERE p.title = v.title AND p.description = v.description
      AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html'
);

INSERT INTO disease_prevention (disease_id, prevention_id)
SELECT d.id, p.id
FROM diseases d CROSS JOIN prevention p
WHERE d.prediction_key = 'Potato___Late_blight'
  AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html'
  AND p.title IN ('Use late blight resistant potato varieties', 'Avoid tuber injury during harvest')
  AND NOT EXISTS (
      SELECT 1 FROM disease_prevention dp
      WHERE dp.disease_id = d.id AND dp.prevention_id = p.id
  );

INSERT INTO treatments (
    disease_id, name, type, description, instructions, precautions, source_url,
    verified, source_title, source_publisher, source_publication_date,
    source_accessed_at, source_supports, verification_status
)
SELECT d.id, 'Harvest and storage sanitation', 'Cultural management',
       'TNAU advises minimizing tuber contamination by avoiding harvest injury and excluding visibly infected tubers from storage.',
       'Handle tubers carefully at harvest and do not store visibly infected tubers.',
       'This entry contains no pesticide product or dosage. Check current local extension guidance and product labels for chemical options.',
       'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html', TRUE,
       'Potato: Late Blight (Phytopthora infestans)', 'Tamil Nadu Agricultural University (TNAU)',
       NULL, '2026-11-29',
       'TNAU recommends avoiding harvest injuries and not storing visibly infected tubers to minimize tuber contamination.',
       'verified'
FROM diseases d
WHERE d.prediction_key = 'Potato___Late_blight'
  AND NOT EXISTS (
      SELECT 1 FROM treatments t
      WHERE t.disease_id = d.id AND t.name = 'Harvest and storage sanitation'
  );

DO $$
BEGIN
    IF (SELECT count(*) FROM diseases WHERE prediction_key = 'Potato___Late_blight' AND verified AND verification_status = 'verified') <> 1 THEN
        RAISE EXCEPTION 'Expected one verified potato late blight description';
    END IF;
    IF (SELECT count(*) FROM disease_symptoms ds JOIN diseases d ON d.id = ds.disease_id JOIN symptoms s ON s.id = ds.symptom_id WHERE d.prediction_key = 'Potato___Late_blight' AND s.verified AND s.verification_status = 'verified' AND s.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html') <> 3 THEN
        RAISE EXCEPTION 'Expected three source-supported potato late blight symptoms';
    END IF;
    IF (SELECT count(*) FROM disease_causes dc JOIN diseases d ON d.id = dc.disease_id JOIN causes c ON c.id = dc.cause_id WHERE d.prediction_key = 'Potato___Late_blight' AND c.verified AND c.verification_status = 'verified' AND c.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported potato late blight causes';
    END IF;
    IF (SELECT count(*) FROM disease_prevention dp JOIN diseases d ON d.id = dp.disease_id JOIN prevention p ON p.id = dp.prevention_id WHERE d.prediction_key = 'Potato___Late_blight' AND p.verified AND p.verification_status = 'verified' AND p.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html') <> 2 THEN
        RAISE EXCEPTION 'Expected two source-supported potato late blight prevention entries';
    END IF;
    IF (SELECT count(*) FROM treatments t JOIN diseases d ON d.id = t.disease_id WHERE d.prediction_key = 'Potato___Late_blight' AND t.name = 'Harvest and storage sanitation' AND t.verified AND t.verification_status = 'verified' AND t.source_url = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html') <> 1 THEN
        RAISE EXCEPTION 'Expected one source-supported cultural treatment';
    END IF;
END $$;

COMMIT;
