# Plant Guard AI code audit — 29 November 2026

## Findings and fixes

- The frozen 38-class model previously predicted only across all output labels. Added a crop list derived from the same class mapping and an optional crop form field. The backend masks labels to that crop for candidate ranking and keeps the selected class's original 38-class score separately. The UI explains both scores. A wrong crop cannot turn a low original model score into an accepted diagnosis.
- Field confidence was tested with the unchanged production ONNX artifact against the existing 268-image PlantDoc field-validation split. The split has 17 represented classes, and all 268 referenced images are present. Results are in `backend/ml/experiments/final_completion/realworld/production_field_confidence_20261129_final.json` after the evaluation completes.
- Before this audit's threshold change, raw field top-1 was 17.9% (48/268), crop match was 31.3%, and original mean top-1 score was 72.4%. The sampled raw-score cutoffs peaked at 25.2% selective accuracy at a score threshold of 0.85, covering 115/268 images. The 0.95 threshold covered 0 images. The crop-masked comparison assumes the user-selected crop is correct; on the 244 multi-class-crop rows it reached 37.3% top-1. Those results are weak and are not a general accuracy claim. The operational gates now reject below 0.85 and reserve the high-confidence/advice tier for at least 0.95 plus a 0.20 model-score margin. The 0.95 tier had no examples on this field split, so field high-confidence behavior is not validated.
- Results lookup now checks that the database disease crop matches the predicted crop, with aliases for the model's Cherry and Corn class labels. A cross-crop database record is suppressed.
- Basic upload checks still reject invalid file types, blank/near-black images, too-small images, oversized files and uploads over 10 MB. There is no dependable leaf-vs-unrelated-image detector in this repository. The confidence gate is not a validated OOD detector, so a busy unrelated photo can still receive a class; a trained/validated leaf detector or labeled negative-image set is still needed.
- Anonymous database identity is validated before inference but created only after successful inference. History images remain behind an owner check; the frontend now sends the anonymous ID in a request header instead of the image URL. `PLANT_GUARD_UPLOAD_DIR` allows a persistent mounted volume, and the container defaults to `/data/uploads`.
- Added an upload size check and a configurable per-process sliding-window limit (`UPLOAD_RATE_LIMIT_PER_MINUTE`, default 30). It uses the ASGI client's address and deliberately ignores client-supplied forwarded-IP headers. Multi-worker deployments need a shared rate-limit store to enforce one global quota.
- Added a lean API runtime dependency list and a Dockerfile. The image build explicitly fails if either ONNX LFS asset is absent or still a pointer. Configure `DATABASE_URL`, `CORS_ORIGINS`, and a persistent `/data/uploads` mount in the deployment environment. No deployment provider credentials or production environment were available to deploy this service.

## Data and architecture limits

- The production EfficientNetV2-S ONNX model, its external tensor data, class order, and database schema were not changed.
- The field validation set is small, class-incomplete, and its class mapping can be noisy. Use a new, expert-labeled field set for an independent threshold/calibration decision.
- No model-based unrelated-image rejection, model retraining, replacement weights, or real production deployment was performed.
- The existing database and treatment-source audit still shows that verified source coverage and chemical rates are incomplete; this change does not promote any unverified guidance.

## Verification

- Passed: Python bytecode compilation for the changed backend modules and tests; `git diff --check`.
- Passed: all 104 tests in 14 Git-tracked backend unittest modules, run with `backend/run_tracked_tests.py`. This includes the API `TestClient` endpoint tests and model prediction contract tests. Database writes in API unit tests are mocked; the local end-to-end verification separately exercised an actual upload, inference, PostgreSQL guidance lookup, prediction save, and history retrieval, then removed its test history row.
- Passed: frontend Node test suite (23/23), TypeScript type check, and Next.js production build.
- Rechecked: FastAPI `TestClient` health returns HTTP 200, and all 34 tests in `backend/test_api_endpoints.py` pass with the installed FastAPI 0.141.1, Starlette 1.6.0, and httpx 0.28.1. Starlette still emits a deprecation warning recommending `httpx2`; it no longer hangs in this environment. The upload-to-history test workflow uses mocked database calls, so it is not a substitute for production-database E2E verification.
- Test discovery is now import-safe for the legacy database smoke script: `backend/test_db.py` opens a database only when run directly. The tracked-test runner ignores untracked scratch scripts.
- Latest local knowledge-base audit after the 29 November source migrations: description, symptom, cause, treatment, and prevention guidance each have verified coverage for 4 of 38 model classes. The database contains 4 verified descriptions, 9 verified symptoms, 8 verified causes, 4 verified treatments, and 9 verified prevention facts. Three application-rate records are source-verified biological recommendations; legacy chemical spray rates remain unverified and are not exposed as calculator guidance.
- Tomato Leaf Mold guidance was checked directly against a University of Connecticut Extension IPM page published 1 July 2026 and reviewed by an Extension Vegetable Specialist. Its verified entries cover disease identity, symptoms, humidity/leaf-wetness conditions, and cultural management. No pesticide name or dose was imported from that page.
- Passed: frontend ESLint after correcting the private-image component's effect state update.
- The production server started successfully, but browser E2E could not run: browser access is unavailable in this chat, so no browser UI interaction was made. No user-specific Chrome window was opened.
- Docker image build was not run because the Docker CLI is unavailable in this environment. No production deployment was attempted.
