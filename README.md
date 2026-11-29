# Plant Guard AI

Plant Guard AI is an academic plant-leaf image classifier with a FastAPI backend, a PostgreSQL agricultural knowledge base, and a Next.js interface. It predicts one of 38 PlantVillage classes and can return database guidance for the predicted class. A prediction is a model output, not a confirmed diagnosis.

## Architecture and model

- Frontend: Next.js 16, React 19, TypeScript, Tailwind CSS.
- Backend: Python 3.12, FastAPI, ONNX Runtime.
- Database: PostgreSQL, configured with `DATABASE_URL`.
- Model: EfficientNetV2-S ONNX graph and its external `.onnx.data` tensor file, tracked with Git LFS.
- Model labels: `backend/ml/models/classes.json` in output-index order.

The active model files and class list match the [BiernyVR/crop-disease-classifier model card](https://huggingface.co/BiernyVR/crop-disease-classifier). The model card identifies the model as MIT-licensed and reports 99.89% validation accuracy on PlantVillage. That figure has not been reproduced in this project and is not a field-performance claim. See [backend/ml/models/README.md](backend/ml/models/README.md) for artifact and preprocessing details.

The model returns a raw softmax score. It is not calibrated confidence and does not reliably reject unsupported images. The interface labels the score accordingly and asks users to verify predictions against symptoms or qualified agricultural guidance.

## Supported model classes

The 38 classes cover Apple, Blueberry, Cherry, Corn (maize), Grape, Orange, Peach, Bell pepper, Potato, Raspberry, Soybean, Squash, Strawberry, and Tomato. Coverage includes healthy classes where present in the model. This is model-label coverage; it does not mean every disease or crop can be diagnosed reliably.

## Local setup

### Backend and PostgreSQL

1. Use Python 3.12 and create/configure the PostgreSQL database `plant_guard_ai`.
2. Copy `.env.example` to `.env`, then set a local `DATABASE_URL`. Set `CORS_ORIGINS` to the exact frontend origins, comma-separated. Do not use `*`.
3. Install backend dependencies from the repository root:

   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
   ```

4. Initialize only a newly created, empty database. Review the PostgreSQL schema dump first; do not run this step on a database that already contains project data. Then seed the 38 model-class records:

   ```powershell
   psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f database\schema.sql
   .\.venv\Scripts\python.exe database\seed_all_38_classes.py
   ```

5. Apply the additive migrations in this order after the base tables and seed records exist. The first group adds anonymous history and provenance fields; source-specific migrations add only reviewed entries and rates. Existing seed guidance stays unverified unless an individual migration explicitly records complete source provenance.

   ```powershell
   $migrations = @(
     "20261127_anonymous_visitors.sql",
     "20261128_document2_knowledge_profiles.sql",
     "20261128_verified_disease_sources.sql",
     "20261129_structured_guidance_provenance.sql",
     "20261129_corn_common_rust_tnau_guidance.sql",
     "20261129_potato_early_blight_tnau_guidance.sql",
     "20261129_potato_late_blight_tnau_guidance.sql",
     "20261129_potato_late_blight_ppqs_label_rate.sql",
     "20261129_tomato_bacterial_spot_tnau_guidance.sql",
     "20261129_tomato_early_blight_tnau_guidance.sql",
     "20261129_tomato_late_blight_tnau_guidance.sql",
     "20261129_tomato_leaf_mold_uconn_guidance.sql",
     "20261129_tomato_septoria_tnau_guidance.sql",
     "20261129_prediction_confidence_metadata.sql"
   )
   foreach ($migration in $migrations) {
     psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f "database\migrations\$migration"
     if ($LASTEXITCODE -ne 0) { throw "Migration failed: $migration" }
   }
   ```

   Existing databases should be backed up first. Apply migrations once, in order, and retain the applied-file list with deployment records. The SQL files do not provide a centralized migration ledger yet.

6. Start the API from the repository root:

   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --reload
   ```

The local database was audited on November 29, 2026: all 38 model classes have unique mappings and detail rows, source-backed disease guidance covers 8/38 labels, and 27 of 31 rate records fail provenance verification. To initialize a **new, empty database**, review `database/schema.sql` first: it is a PostgreSQL dump, not a migration, and drops/recreates constraints. The seed script updates existing knowledge records; use it only for initial empty-database setup, not as a routine deployment step.

### Frontend

1. Copy `frontend/.env.example` to `frontend/.env.local`.
2. Set `NEXT_PUBLIC_API_URL` to the API origin, such as `http://localhost:8000`. Next.js embeds this public value at build time, so set the deployment value before building.
3. Install and run the frontend:

   ```powershell
   cd frontend
   npm ci
   npm run dev
   ```

For a production build, run `npm run build`. The project uses Next.js's webpack build option because the installed Turbopack path fails while starting its CSS worker in the verified Windows environment.

## Verification

From the repository root:

```powershell
.\.venv\Scripts\python.exe backend\test_model.py
\.venv\Scripts\python.exe backend\run_tracked_tests.py
.\.venv\Scripts\python.exe -m unittest backend.test_api_endpoints -v
.\.venv\Scripts\python.exe backend\audit_knowledge_base.py
.\.venv\Scripts\python.exe -m unittest backend.test_knowledge_base_audit -v
.\.venv\Scripts\python.exe -m compileall -q backend
```

From `frontend/`:

```powershell
npm run build
npm run lint
npx tsc --noEmit
node --test tests/*.test.mjs
npm run test:calculator
```

The model smoke checks use two available images to verify loading, input/output shape, finite scores, class mapping, and invalid-image rejection. One image is the model-card Apple scab sample; neither image is an independent field-validation sample. The checks report no accuracy metric. Database-isolated API tests mock database writes; the local end-to-end verification separately exercised an actual upload, inference, PostgreSQL guidance lookup, prediction save, and history retrieval, then removed its test history row.

`backend/audit_knowledge_base.py` compares all ordered model labels with exact PostgreSQL `prediction_key` mappings, counts which classes have descriptions, symptoms, causes, treatments, and prevention entries, and reports application-rate verification counts. It starts a read-only transaction and does not display rate notes or modify database records. A nonzero exit status means at least one class is missing or mapped more than once; unverified rates are reported separately and remain unavailable to the calculator.

## Current behavior and limitations

- Image upload validates file content, limits uploads to 10 MB, rejects very large pixel dimensions, uses a generated temporary file, and removes that file after inference.
- The API retrieves disease details from PostgreSQL. When a class has no matching record, the response contains no invented disease guidance.
- New prediction history is scoped to a random browser UUID v4; PostgreSQL stores only its SHA-256 key. Records and saved images are returned or deleted only for that owner. Existing pre-migration rows are preserved and are not exposed to new anonymous visitors. Clearing browser storage or changing devices can make anonymous history inaccessible; no recovery mechanism is provided.
- The local database has complete class-key coverage, but source-backed disease guidance currently covers only 8 of the 38 labels. Other seed facts remain unavailable as verified advice until they are reviewed and sourced.
- The current database contains 31 application-rate rows; 27 fail the provenance audit. Three verified records are biological guidance and one is a chemical rate for the exact Metalaxyl-M 4% + Mancozeb 64% WP formulation and potato late blight, sourced from its PPQS-hosted primary label. Do not generalize that rate to other formulations or crops. The calculator accepts supported gram, kilogram, milliliter, and liter rates per acre or hectare and converts acres/hectares; it calculates only an exact-disease rate with complete source metadata and explicit formulation. No rate is inferred when verification is missing.
- English and Tamil interface strings are available. Agricultural database entries are shown in Tamil only where a translation exists; untranslated technical material remains in its source language.
- The single-page interface includes responsive navigation, a locally persisted light/dark theme, a keyboard-operable FAQ, crop/disease directory, and a camera capture input that requests the rear camera where supported by mobile browsers. Theme and language preferences persist in browser storage when available.
- Chat speech recognition and synthesis use browser Web Speech APIs where supported; raw audio is not uploaded to the Plant Guard API. Browser support and available voices vary.
- The chatbot uses keyword matching and database content. It is not a general-purpose LLM. Chat history is kept in browser storage. Optional voice input/output uses browser speech APIs; depending on browser settings, the speech provider may process audio. Raw microphone audio is not sent to the Plant Guard API.
- Notifications show database records only. Read, mark-all-read, and clear actions are scoped to the anonymous user; no scheduler or delivery service is claimed.
- The treatment calculator accepts affected area in acres or hectares even when a verified rate is unavailable. It only calculates from an exact-disease rate with an explicit product/formulation, verified authoritative source, and supported unit.

## API routes

- `GET /` — API status.
- `GET /api/db-test` — PostgreSQL connectivity.
- `GET /api/crops`, `GET /api/diseases`, `GET /api/diseases/{id}` — knowledge-base lookup.
- `POST /api/upload` — image validation, ONNX inference, database lookup, and history persistence.
- `GET /api/history` — recent prediction history for `X-Anonymous-User-ID`.
- `DELETE /api/history/{id}` — delete an owned prediction and its saved image.
- `GET /api/notifications` — notifications for `X-Anonymous-User-ID`.
- `PATCH /api/notifications/{id}/read`, `POST /api/notifications/read-all`, `DELETE /api/notifications` — owner-scoped notification management.
- `POST /api/chat` — retrieval-based plant-health responses.

## Demonstration checklist

1. Start PostgreSQL, the API, and the frontend; confirm `/api/db-test` succeeds.
2. Switch between English and Tamil.
3. Upload a clear leaf image and show the predicted class, raw model score disclaimer, and database-backed guidance.
4. Show that a missing knowledge-base entry does not receive fabricated symptoms or treatment details.
5. Confirm the history item appears when persistence succeeds; show the empty state when there are no records.
6. Try an invalid or corrupted image and show the retry message.
7. Point out that model classes come from PlantVillage and the app has not established independent field accuracy.
