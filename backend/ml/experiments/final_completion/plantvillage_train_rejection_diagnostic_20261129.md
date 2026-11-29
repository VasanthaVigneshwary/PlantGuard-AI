# PlantVillage training-image rejection diagnostic

**Date:** 2026-11-29

**Scope:** Production ONNX inference and current API/UI confidence gates. No model, thresholds, class mapping, data, or production inference code was changed.

## Finding

The tested images load and preprocess successfully. The production ONNX model's top-1 class matched the PlantVillage directory label for all 10 selected training images, with raw top-1 softmax scores from **89.07% to 92.25%** and top-1/top-2 margins from **88.74% to 92.01%**. These are training examples, not an independent accuracy evaluation.

All 10 results land in `MODERATE_AMBIGUOUS`, not `LOW_CONFIDENCE_OOD`:

1. The low-confidence gate is `LOW_CONFIDENCE_THRESHOLD = 0.85`; all ten scores exceed it.
2. Diagnosis acceptance also requires a top-1 score of at least `HIGH_CONFIDENCE_THRESHOLD = 0.95` and a margin of at least `HIGH_CONFIDENCE_MARGIN = 0.20`.
3. Every sample misses the 0.95 score requirement despite having a large margin. The prediction function therefore returns `diagnosis_accepted = false`, `diagnosis_suppressed = false`, and `RETURN_TOP_K_RECAPTURE_PROMPT`.
4. The API retains the top-three candidate list for moderate results. The frontend then treats any result not accepted as a disease diagnosis as “No reliable prediction available,” which is the displayed status in question. This is a conservative UI status choice, not an upload failure or an ONNX class-index mismatch.

Per-image gate reasons: rows **1, 3, 4, 5, 7, 8, and 10** have margins above 0.20 but scores below 0.95, so they remain moderate. Rows **2 (Blueberry), 6 (Orange), and 9 (Soybean)** also have scores below 0.95; each crop has only one model class, so the `is_single_class_crop` guard independently prevents acceptance even if its score were higher. All ten scores exceed the 0.85 low-confidence floor, so none is rejected by that lower gate or marked suppressed.

There is also a configuration discrepancy: `backend/ml/uncertainty_threshold.json` records a validation-selected score threshold of `0.662815...`, but `predict.py` does not call `get_uncertainty_score_threshold()` and instead uses the hard-coded 0.85/0.95 gates. The 0.6628 value was selected on the model's fixed PlantVillage validation split and is not an independent field/OOD threshold, so it should not simply replace the current production gates.

## Ten-image run

Images were the first manifest rows for ten distinct classes/crops in `backend/ml/experiments/stage3_preflight/plantvillage_train.csv`, read directly from `datasets/plantvillage-source.zip`. Each member's SHA-256 was checked against the manifest. Crop filtering was not selected. Scores below are raw, uncalibrated model softmax percentages. `top-1/top-2 margin` is reported in percentage points.

| # | Manifest label | File in archive | Top 1 and score | Top 2 and score | Top 3 and score | Margin | Result |
|---:|---|---|---|---|---|---:|---|
| 1 | Apple scab | `72317b7f…FREC_Scab 3088.JPG` | Apple scab 90.74% | Corn common rust 0.30% | Apple black rot 0.27% | 90.44 pp | Moderate; candidate retained; UI says no reliable prediction |
| 2 | Blueberry healthy | `57118466…RS_HL 2448.JPG` | Blueberry healthy 89.07% | Apple healthy 0.33% | Peach bacterial spot 0.32% | 88.74 pp | Moderate; candidate retained; UI says no reliable prediction |
| 3 | Cherry powdery mildew | `d1ccd6ea…FREC_Pwd.M 4974.JPG` | Cherry powdery mildew 91.76% | Tomato early blight 0.25% | Squash powdery mildew 0.25% | 91.51 pp | Moderate; candidate retained; UI says no reliable prediction |
| 4 | Corn common rust | `RS_Rust 2160.JPG` | Corn common rust 92.25% | Corn healthy 0.24% | Corn gray leaf spot 0.24% | 92.01 pp | Moderate; candidate retained; UI says no reliable prediction |
| 5 | Grape Esca | `460f1783…FAM_B.Msls 1124.JPG` | Grape Esca 90.81% | Tomato early blight 0.29% | Potato late blight 0.27% | 90.53 pp | Moderate; candidate retained; UI says no reliable prediction |
| 6 | Citrus greening | `75da3322…CREC_HLB 5328.JPG` | Citrus greening 90.74% | Corn gray leaf spot 0.28% | Cherry healthy 0.27% | 90.46 pp | Moderate; candidate retained; UI says no reliable prediction |
| 7 | Peach bacterial spot | `39fd0689…Rut._Bact.S 1162.JPG` | Peach bacterial spot 90.34% | Potato late blight 0.30% | Blueberry healthy 0.29% | 90.04 pp | Moderate; candidate retained; UI says no reliable prediction |
| 8 | Potato late blight | `3d4ddc33…RS_LB 3162.JPG` | Potato late blight 89.96% | Raspberry healthy 0.32% | Blueberry healthy 0.31% | 89.64 pp | Moderate; candidate retained; UI says no reliable prediction |
| 9 | Soybean healthy | `23f26235…RS_HL 3211.JPG` | Soybean healthy 90.56% | Grape Esca 0.28% | Blueberry healthy 0.28% | 90.28 pp | Moderate; candidate retained; UI says no reliable prediction |
| 10 | Tomato late blight | `4d6314e5…GHLB2 Leaf 81.JPG` | Tomato late blight 90.92% | Corn gray leaf spot 0.27% | Cherry powdery mildew 0.27% | 90.64 pp | Moderate; candidate retained; UI says no reliable prediction |

All ten complete manifest SHA-256 values were verified during the run and are recorded below. The 10/10 top-1 match is a training-set smoke check only. It must not be represented as model accuracy or as evidence for lowering a production threshold.

### Exact sampled members and manifest hashes

| # | Full archive member | Manifest SHA-256 |
|---:|---|---|
| 1 | `raw/color/Apple___Apple_scab/72317b7f-8162-4454-b6db-c2e6e5455911___FREC_Scab 3088.JPG` | `75b3d9d153bceb2d24d014b8fdd0a5c2bc47c3aecea8492bf26f4570c54ec4d3` |
| 2 | `raw/color/Blueberry___healthy/57118466-33e2-4d60-9db3-4c0b68c380ce___RS_HL 2448.JPG` | `762473aa78b3d01c06e889b885782c7c5489ead7677a40487fcf0523a47469f0` |
| 3 | `raw/color/Cherry_(including_sour)___Powdery_mildew/d1ccd6ea-f7cd-45a5-801d-5aeed1c13cb6___FREC_Pwd.M 4974.JPG` | `8e2a862659f7b0ba76eb87d918f157c9755587ef2cea9a7fea71456164516ca1` |
| 4 | `raw/color/Corn_(maize)___Common_rust_/RS_Rust 2160.JPG` | `1da245896cc176a3894875db2a20a9fcac09145adb9a37ee47bbc0e7f0ee5b6f` |
| 5 | `raw/color/Grape___Esca_(Black_Measles)/460f1783-64fd-4398-9859-25242f4e1614___FAM_B.Msls 1124.JPG` | `e92b6eee985f3134dd47643545b03e93728a526bb1bf3416af4ceba91f893a0d` |
| 6 | `raw/color/Orange___Haunglongbing_(Citrus_greening)/75da3322-4c92-431d-bb40-209dd375bce4___CREC_HLB 5328.JPG` | `9b20520f0e2cd90382cd5594e14af9e2d7a27d874704f805548d9cab914f4638` |
| 7 | `raw/color/Peach___Bacterial_spot/39fd0689-ca8d-4abb-9915-f7c0fe5d838c___Rut._Bact.S 1162.JPG` | `19f733340d93235c84600a546ac89386158044e2023bb15e0a2868aab226d9f4` |
| 8 | `raw/color/Potato___Late_blight/3d4ddc33-b13b-4f7e-8689-1cf82532ef8e___RS_LB 3162.JPG` | `cdce121fad8ddba2087610f7c860f8a7fb6cd42656c59fd2a764cf23cc63c7cd` |
| 9 | `raw/color/Soybean___healthy/23f26235-ba10-454c-89d7-60722ef8c288___RS_HL 3211.JPG` | `7ae8f8e561cd91eee84779ba8becd7794f0cfae9d389ce71e7939a8d53286ba8` |
| 10 | `raw/color/Tomato___Late_blight/4d6314e5-b280-4872-8eb6-cf4632934ae3___GHLB2 Leaf 81.JPG` | `26535b11a07c6c5dd5814056e5364ddf04b2f11adbd915a71cbf4269c6fc96bc` |

## Pipeline audit

- **Artifact:** `backend/ml/models/efficientnet_v2_s_best.onnx`, SHA-256 `14c03ae2b47b23a90a0176e70fe2fc46077fc5ae26dc46813966abdee0eb0c0a`.
- **Input contract:** ONNX runtime checks one float32 input shaped `[batch, 3, 224, 224]` and one float32 `[batch, 38]` output.
- **Preprocessing:** EXIF transpose, RGB conversion, 224×224 bilinear resize, division by 255, ImageNet mean/std normalization, NCHW float32.
- **Class order:** `classes.json`, indexed `class_names.txt`, and the 38 output classes agree; top-1 outputs match the sampled training labels.
- **Crop filtering:** no crop was selected in this run. Existing selected-crop inference masks logits to the requested crop and retains original global model score for the decision gate; this did not cause these rejections.
- **API/UI:** moderate predictions are not marked OOD-suppressed and carry candidates. `isAcceptedDiseasePrediction` excludes moderate tiers, so the result page renders its generic uncertain/no-reliable status rather than the candidate label as a confirmed diagnosis. Verified disease guidance and treatment calculations remain gated off.

An end-to-end `POST /api/upload` run using image #1 returned HTTP 200, `Apple___Apple_scab`, score 90.74, `MODERATE_AMBIGUOUS`, `diagnosis_accepted=false`, `diagnosis_suppressed=false`, and three candidate classes. The database lookup returned the verified Apple scab description and UMN source. The frontend still keeps that disease guidance off because this result is not accepted.

## Recommended next fix

Keep the production ONNX artifact and gates unchanged until an independent, leakage-safe evaluation supports a policy change. Improve the UI distinction between **moderate candidate** and **no usable prediction**: show a clearly labeled unconfirmed candidate with its raw uncalibrated score and uncertainty disclaimer, while continuing to withhold diagnosis-specific guidance and calculator access. Separately reconcile the unused 0.6628 configuration with the active gate policy using independent field images; do not adopt it merely because it is present in the JSON file.
