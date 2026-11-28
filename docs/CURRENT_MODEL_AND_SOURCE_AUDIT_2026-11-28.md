# Plant Guard AI — Current Model and Source Audit

**Audit date:** 28 November 2026 | **Scope:** local training artifacts, real-world evaluation evidence, production-model preservation, disease-knowledge provenance, and access to the two requested Google Drive documents.

## Findings

### Supplied project documents

Both local Word attachments were read in full. Document 1 is the pipeline specification; Document 2 is a downstream disease-knowledge reference. Neither document is model input. Document 1's 38-class order matches the current class list. Document 2 contains 38 knowledge entries and six differential-diagnosis comparisons. SHA-256 values of the supplied DOCX files are recorded in the generated project documentation.

- Document 1 SHA-256: `DBE5457BA70570B7D3626CE922E75E0802BB330465C825ACBAD330FEF5B19088`
- Document 2 SHA-256: `94ADF256EA0A99BA81E7E1DEDC12927025E5F1005C0B62A73DD0B7B924AB2320`

Document 2 contains no agricultural bibliography or source URLs. Its management text is therefore stored as `unverified_user_provided_document`, never labeled as verified, and not exposed as treatment advice. The uploaded content's own safety note asks growers to verify registration, label directions, PHI, and REI locally. No application dose is inferred from that text.

Document 1 prescribes confidence tiers using raw top-1 softmax and top1/top2 margin. Those are operational gates only: the production scores are uncalibrated and the gate is not a validated out-of-distribution detector. The document also has an unlabeled performance-threshold table; its metric names cannot safely be inferred. Its preprocessing text conflicts (224 direct resize in the baseline versus resize-shorter-side-256 then center crop 224 in a later section), so the production preprocessing was left unchanged pending a candidate training/export parity run.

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

The complete supplied Document 2 profile was ingested into a separate `disease_knowledge_profiles` staging table using an additive migration. It contains 38/38 ordered class profiles and six differential comparisons, linked to the input document and payload hashes. All profiles remain `source_verified=false`; verified guidance continues to come only from the existing source-backed tables. The prediction response now includes Document 1's class ID/canonical key, tier, margin, action, top candidates, and single-class disclaimer. Guidance is withheld unless the confidence tier is high and existing guidance passes source verification.

## Verification evidence

- Frontend Node tests: 21 passed. ESLint, TypeScript (`tsc --noEmit`), and Next.js production build completed successfully after the current frontend changes.
- Backend model-reliability and confidence-contract tests: 16 passed. Python compilation of the changed prediction, route, loader, migration, and documentation-builder modules passed.
- Document 2 loader dry-run validated 38 ordered class entries and six differential pairs. The database migration/seed were applied earlier in this work; the loader reports that all imported records remain unverified.
- The upload API contract request did not complete in the restricted test run and was interrupted; it is not counted as a pass. This pass did not complete a fresh browser camera/voice/responsive workflow.
- The updated Word file passes structural checks (94 paragraphs, 18 tables, and two embedded evidence images). Visual page rendering could not be completed because the bundled render helper cannot locate its required LibreOffice executable; no visual-layout pass is claimed.
- Production ONNX and sidecar hashes match the recorded values above.
- The 16-class candidate hash is `94caeb0b33a4fb6da0617246ed82220dd723ca4c1ab64c5485de660f5322f551`.
- No live camera permission/capture test or browser responsive viewport review was completed in the previous pass because the local server could not bind to port 3000 and the browser surface timed out.

## Safe next steps

1. Obtain rights-cleared, expert-reviewed field data with reliable labels, capture-group/duplicate controls, and enough support for the intended classes, including healthy and unknown examples.
2. Train a separate EfficientNetV2-S candidate only in a supported runtime; keep the current ONNX untouched. Select checkpoints on a field validation set and evaluate once on a locked independent real-world test set.
3. Resolve Document 1's preprocessing conflict before candidate training; record the selected preprocessing and prove PyTorch/ONNX parity.
4. Review Document 2 facts against reliable agricultural sources, then add source URLs, verification status, applicability and locally approved dose details. Keep rates unavailable until checked.

**Readiness:** the existing upload/prediction application path has automated tests, but the current production model has not been shown to reach the requested real-world accuracy target. Document-driven training, complete verified disease knowledge, clean external 38-class evaluation, and safe model replacement remain unfinished.
