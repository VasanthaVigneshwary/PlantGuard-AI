# Plant Guard AI — Current Model and Source Audit

**Audit date:** 28 November 2026 | **Scope:** local training artifacts, real-world evaluation evidence, production-model preservation, disease-knowledge provenance, and access to the two requested Google Drive documents.

## Findings

### Google Drive documents

The Google Drive connector was searched through the available plugin directory. Its status is `DISABLED_BY_ADMIN` and its installation policy is `NOT_AVAILABLE`. No connected Drive tool or mounted Drive folder is available in this session. Therefore Document 1 and Document 2 could not be read or followed, and no claims are made about having extracted their complete contents.

### Active production model

The active artifact remains `backend/ml/models/efficientnet_v2_s_best.onnx` with its required `efficientnet_v2_s_best.onnx.data` sidecar. The artifacts were not replaced. Current SHA-256 values:

| Artifact | SHA-256 |
| --- | --- |
| EfficientNetV2-S ONNX | `14c03ae2b47b23a90a0176e70fe2fc46077fc5ae26dc46813966abdee0eb0c0a` |
| ONNX external tensor data | `038e6093bb41434def59a3c2375fbfc13c86f6af046e7f0a5b7b9015aa29b497` |

The model contract is 38 output classes with 224×224 RGB input. Production preprocessing is EXIF correction, RGB conversion, bilinear resize, `[0,1]` scaling, ImageNet mean/std normalization, and NCHW layout. The original training notebook, checkpoint lineage, epoch history, and exact training-image membership are not available locally.

### Dataset and real-world evidence

- The preserved PlantVillage color archive contains 54,305 verified images across all 38 classes. Existing fixed manifests contain 37,993 train, 8,158 validation, and 8,154 test rows. Exact duplicates were reported not to cross those manifest splits, but those checks do not establish whether the existing production model previously trained on or selected against those images.
- The external PlantDoc evaluation covers 123 eligible images across 16 mapped labels. The production model scored 19.51% top-1 and 37.40% top-3 on that sample. This is limited external evidence, not a full 38-class benchmark.
- A separate experimental EfficientNetB0 field candidate was trained on 1,068 PlantDoc training images and selected using a 267-image validation set. It predicts 16 disease classes, has no healthy/unknown output, and is not connected to the application. Its reported 62/123 (50.41%) result is exploratory: the same PlantDoc test set had been inspected during an earlier invalid experiment. It is not independent proof of 50% real-world accuracy and is not a replacement for the 38-class production model.
- No new EfficientNetV2-S training or ONNX export was performed. The recorded local TensorFlow import is blocked by Windows Application Control, GPU availability is unverified, and current local field data do not provide independently tested coverage of all 38 classes.

### Disease knowledge and prediction guidance

The additive migration `database/migrations/20261128_verified_disease_sources.sql` adds provenance fields while leaving existing records unverified. A live database audit found records for all 38 classes, but zero source-verified descriptions, symptoms, causes, treatments, or prevention entries. All 27 application-rate records also lack verified source metadata. The application should continue showing its localized fallback for those sections until each fact and rate is reviewed and tied to a reliable source. No chemical recommendation or dose is inferred from the existing unverified rows.

The frontend/backend guidance path was corrected so an uncalibrated-score warning alone does not suppress verified guidance. The distinction between an uncertain prediction and an uncalibrated score is preserved; disease advice remains restricted to explicitly verified sources.

## Verification evidence

- Frontend Node tests: 20 passed in the latest run.
- Frontend lint and production build completed successfully in the preceding verification pass.
- Backend test suite: 38 tests passed in the preceding verification pass. A repeat run during this audit produced two progress markers but did not finish within the wait window; it was interrupted and yielded no new pass/fail result.
- Production ONNX and sidecar hashes match the recorded values above.
- The 16-class candidate hash is `94caeb0b33a4fb6da0617246ed82220dd723ca4c1ab64c5485de660f5322f551`.
- No live camera permission/capture test or browser responsive viewport review was completed in the previous pass because the local server could not bind to port 3000 and the browser surface timed out.

## Safe next steps

1. Make the two Drive documents available through a connected, authorized Drive integration or place copies in an accessible project folder. Read them fully and reconcile their requirements against this audit before claiming compliance.
2. Obtain rights-cleared, expert-reviewed field data with reliable labels, capture-group/duplicate controls, and enough support for the intended classes, including healthy and unknown examples.
3. Train a separate EfficientNetV2-S candidate only in a supported runtime; keep the current ONNX untouched. Select checkpoints on a field validation set and evaluate once on a locked independent real-world test set.
4. Verify PyTorch and ONNX parity, preprocessing parity, 38-class output order, health/unknown rejection behavior, and full API integration before considering replacement.
5. Populate Document 2 facts and treatment rates as structured records with source URL, verification status, applicable crop/disease, units, geography, concentration, dosage, and frequency. Keep rates unavailable until independently checked.

**Readiness:** the existing upload/prediction application path has automated tests, but the current production model has not been shown to reach the requested real-world accuracy target. Document-driven training, complete verified disease knowledge, clean external 38-class evaluation, and safe model replacement remain unfinished.
