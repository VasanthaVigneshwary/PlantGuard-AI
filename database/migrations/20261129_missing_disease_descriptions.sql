-- Source-verified disease descriptions for the 18 model disease classes that
-- previously had no verified description. Healthy classes intentionally have
-- no disease description. No treatment, pesticide, or application rate is added.
BEGIN;

UPDATE diseases AS d
SET description = v.description,
    source_url = v.source_url,
    verified = TRUE,
    source_title = v.source_title,
    source_publisher = v.source_publisher,
    source_publication_date = v.source_publication_date,
    source_accessed_at = DATE '2026-11-29',
    source_supports = v.source_supports,
    verification_status = 'verified'
FROM (VALUES
    ('Apple___Apple_scab',
     'Apple scab is a fungal disease caused by Venturia inaequalis. It can produce olive-green to brown leaf spots that darken with age; fruit may develop corky, cracked spots.',
     'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/yard-and-garden-problems/apple-scab',
     'Apple scab of apples and crabapples', 'University of Minnesota Extension', NULL::DATE,
     'Causal organism and characteristic leaf and fruit symptoms.'),
    ('Apple___Black_rot',
     'Apple black rot is a fungal disease caused by Botryosphaeria obtusa. Leaf spots may have purple margins and tan centers; fruit can develop brown rot, and branches may show cankers.',
     'https://apps.extension.umn.edu/garden/diagnose/plant/fruit/apple/leavesspots.html',
     'What''s wrong with my plant? Apples: leaf spots', 'University of Minnesota Extension', NULL::DATE,
     'Causal organism and described leaf, fruit, and branch symptoms.'),
    ('Apple___Cedar_apple_rust',
     'Cedar-apple rust is a fungal disease caused by Gymnosporangium juniperi-virginianae. Apple leaves develop yellow spots that turn bright orange or red, often with a red border and raised dark dots.',
     'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/yard-and-garden-problems/cedar-apple-rust',
     'Cedar-apple rust and related rust diseases', 'University of Minnesota Extension', NULL::DATE,
     'Causal organism and characteristic apple leaf symptoms.'),
    ('Cherry_(including_sour)___Powdery_mildew',
     'Cherry powdery mildew is caused by Podosphaera clandestina. A superficial white, web-like growth can appear on leaves, shoots, or fruit.',
     'https://ipm.ucanr.edu/agriculture/cherry/powdery-mildew/',
     'Powdery Mildew: Cherry Pest Management Guidelines', 'University of California Statewide IPM Program', NULL::DATE,
     'Causal organism and visible signs on cherry leaves, shoots, and fruit.'),
    ('Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot',
     'Corn gray leaf spot is caused by Cercospora zeae-maydis. Small necrotic spots can enlarge into gray-to-brown rectangular lesions, commonly bounded by leaf veins.',
     'https://extension.umn.edu/agriculture/crop-production/corn/gray-leaf-spot-on-corn',
     'Gray leaf spot on corn', 'University of Minnesota Extension', NULL::DATE,
     'Causal organism and characteristic leaf-lesion appearance.'),
    ('Corn_(maize)___Northern_Leaf_Blight',
     'Northern corn leaf blight is caused by Exserohilum turcicum. It produces elongated, canoe-shaped leaf lesions that can become tan and develop dark fungal growth.',
     'https://extension.umn.edu/agriculture/crop-production/corn/northern-corn-leaf-blight',
     'Northern corn leaf blight', 'University of Minnesota Extension', NULL::DATE,
     'Causal organism and characteristic leaf symptoms.'),
    ('Grape___Black_rot',
     'Grape black rot is a fungal disease caused by Guignardia bidwellii. It can affect leaves and shoots and cause infected berries to darken, shrivel, and form mummies that remain attached to clusters.',
     'https://blog-fruit-vegetable-ipm.extension.umn.edu/2026/06/black-rot-on-grapes-guignardia-bidwellii.html',
     'Black rot on grapes (Guignardia bidwellii)', 'University of Minnesota Extension', DATE '2026-06-23',
     'Causal organism, affected grape tissues, and leaf/berry symptoms.'),
    ('Grape___Esca_(Black_Measles)',
     'Grape esca (black measles) is a trunk disease associated with a complex of wood-infecting fungi. Foliar symptoms include interveinal striping that becomes necrotic; fruit can develop dark spots with brown-purple borders.',
     'https://ipm.ucanr.edu/agriculture/grape/esca-black-measles/',
     'Esca (Black Measles): Grape Pest Management Guidelines', 'University of California Statewide IPM Program', NULL::DATE,
     'Disease group, fungal causes, and characteristic leaf and berry symptoms.'),
    ('Grape___Leaf_blight_(Isariopsis_Leaf_Spot)',
     'Grape leaf blight, also called Isariopsis leaf spot, is caused by Pseudocercospora vitis. Brown leaf spots can merge, leaving affected tissue dark and brittle.',
     'https://www.canr.msu.edu/grapes/uploads/files/GrapeGuide-PDF-final2020.pdf',
     'A Pocket Guide for Grape IPM Scouting in the North Central and Eastern United States (2020)', 'Michigan State University Extension and collaborators', NULL::DATE,
     'Disease name, causal fungus, and characteristic leaf-spot symptoms.'),
    ('Orange___Haunglongbing_(Citrus_greening)',
     'Citrus greening, or Huanglongbing, is a bacterial disease of citrus. It can cause asymmetrical blotchy leaf mottling and small, irregularly shaped fruit that may remain partly green; the Asian citrus psyllid spreads it in the United States.',
     'https://www.aphis.usda.gov/plant-pests-diseases/citrus-diseases/citrus-greening-and-asian-citrus-psyllid',
     'Citrus Greening and Asian Citrus Psyllid', 'USDA Animal and Plant Health Inspection Service', NULL::DATE,
     'Disease identity, leaf/fruit symptoms, and the United States insect vector.'),
    ('Peach___Bacterial_spot',
     'Peach bacterial spot is caused by Xanthomonas arboricola pv. pruni. Leaf symptoms include water-soaked, angular spots; rain can spread the bacteria and severe leaf infection may cause defoliation.',
     'https://agsci.psu.edu/research/centers-facilities/extension/frec/resources/treefruit_booklet_plaincommunity_optimized.pdf/@@download/file/TreeFruit_Booklet_Plaincommunity_optimized.pdf',
     'Tree Fruit Production Guide: Bacterial Spot', 'Penn State Extension', NULL::DATE,
     'Causal organism, leaf symptoms, rain-associated spread, and defoliation.'),
    ('Pepper,_bell___Bacterial_spot',
     'Bacterial spot of pepper is caused by closely related Xanthomonas bacteria. Pepper leaves can develop small brown circular spots; lesions may also affect stems and fruit.',
     'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/bacterial-spot-of-tomato-and-pepper',
     'Bacterial spot of tomato and pepper', 'University of Minnesota Extension', NULL::DATE,
     'Causal bacterial group and affected plant parts with pepper symptoms.'),
    ('Squash___Powdery_mildew',
     'Squash powdery mildew is mainly caused by Podosphaera xanthii. Pale yellow leaf spots can be followed by white powdery growth on leaf surfaces; severe infection weakens plants and can reduce fruit size and number.',
     'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/powdery-mildew-of-cucurbits',
     'Powdery mildew of cucurbits', 'University of Minnesota Extension', NULL::DATE,
     'Main causal fungus, leaf symptoms, affected cucurbits, and effects on fruit.'),
    ('Strawberry___Leaf_scorch',
     'Strawberry leaf scorch is caused by Diplocarpon earlianum. Dark purple spots develop on leaves; surrounding tissue can redden or turn purple and later dry, giving leaves a scorched appearance.',
     'https://apps.extension.umn.edu/garden/diagnose/plant/fruit/strawberry/leavesspots.html',
     'What''s wrong with my plant? Strawberries: leaf spots', 'University of Minnesota Extension', NULL::DATE,
     'Causal organism and characteristic leaf symptoms.'),
    ('Tomato___Spider_mites Two-spotted_spider_mite',
     'Two-spotted spider mite injury on tomato is caused by feeding mites (Tetranychus urticae). Feeding can leave fine yellow-to-white stippling or mottling on leaves; webbing may occur when mite numbers are high.',
     'https://ipm.cahnr.uconn.edu/tomato-spider-mites/',
     'Tomato – Spider Mites', 'University of Connecticut Extension, Integrated Pest Management Program', DATE '2026-06-29',
     'Mite identity, feeding damage, leaf stippling, and webbing at high populations.'),
    ('Tomato___Target_Spot',
     'Tomato target spot is caused by Corynespora cassiicola. Leaf lesions can develop pale centers and dark concentric rings, then coalesce and cause blighting or premature leaf drop.',
     'https://ask.ifas.ufl.edu/publication/pp351',
     'Target Spot of Tomato in Florida', 'University of Florida Institute of Food and Agricultural Sciences Extension', NULL::DATE,
     'Causal fungus and characteristic leaf lesions and defoliation.'),
    ('Tomato___Tomato_Yellow_Leaf_Curl_Virus',
     'Tomato yellow leaf curl is caused by Tomato yellow leaf curl virus (TYLCV). Infected plants can be stunted, with small leaves that curl upward and show yellowing between veins or at the margins; Bemisia whiteflies spread the virus over short distances.',
     'https://ipm.ucanr.edu/agriculture/tomato/tomato-yellow-leaf-curl/',
     'Tomato Yellow Leaf Curl: Tomato Pest Management Guidelines', 'University of California Statewide IPM Program', NULL::DATE,
     'Virus identity, tomato leaf symptoms, stunting, and silverleaf whitefly transmission.'),
    ('Tomato___Tomato_mosaic_virus',
     'Tomato mosaic virus (ToMV) is a virus that commonly infects tomato. Tomato viruses can cause mottled leaves, curling or malformed growth, and reduced fruit size; symptoms can overlap, so visual appearance alone cannot confirm the virus.',
     'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/tomato-viruses',
     'Tomato viruses', 'University of Minnesota Extension', NULL::DATE,
     'ToMV host association, general tomato-virus symptoms, and the limitation of visual diagnosis.')
) AS v(prediction_key, description, source_url, source_title, source_publisher,
       source_publication_date, source_supports)
WHERE d.prediction_key = v.prediction_key
  AND (
      d.verified IS NOT TRUE
      OR d.verification_status <> 'verified'
      OR d.source_url IS DISTINCT FROM v.source_url
      OR d.source_title IS NULL
      OR d.source_publisher IS NULL
      OR d.source_accessed_at IS NULL
      OR d.source_supports IS NULL
  );

DO $$
BEGIN
    IF (SELECT count(*) FROM diseases
        WHERE prediction_key IN (
          'Apple___Apple_scab', 'Apple___Black_rot', 'Apple___Cedar_apple_rust',
          'Cherry_(including_sour)___Powdery_mildew',
          'Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot',
          'Corn_(maize)___Northern_Leaf_Blight', 'Grape___Black_rot',
          'Grape___Esca_(Black_Measles)', 'Grape___Leaf_blight_(Isariopsis_Leaf_Spot)',
          'Orange___Haunglongbing_(Citrus_greening)', 'Peach___Bacterial_spot',
          'Pepper,_bell___Bacterial_spot', 'Squash___Powdery_mildew',
          'Strawberry___Leaf_scorch', 'Tomato___Spider_mites Two-spotted_spider_mite',
          'Tomato___Target_Spot', 'Tomato___Tomato_Yellow_Leaf_Curl_Virus',
          'Tomato___Tomato_mosaic_virus'
        ) AND verified IS TRUE AND verification_status = 'verified'
          AND source_url IS NOT NULL AND source_title IS NOT NULL
          AND source_publisher IS NOT NULL AND source_accessed_at IS NOT NULL
          AND source_supports IS NOT NULL) <> 18 THEN
        RAISE EXCEPTION 'Expected 18 disease descriptions with complete provenance';
    END IF;
END $$;

COMMIT;
