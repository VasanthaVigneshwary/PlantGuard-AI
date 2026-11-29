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

4. Apply the additive anonymous-history migration after setting up the database. It adds a nullable SHA-256 identity key and a unique index; it does not rewrite or delete existing rows:

   ```powershell
   psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f database\migrations\20261127_anonymous_visitors.sql
   ```

5. Before running the source-aware API version, apply the additive guidance-provenance migration. It adds source title, publisher, dates, supported-claim and review-status fields to each guidance fact and rate; existing records remain `unverified`:

   ```powershell
   psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f database\migrations\20261129_structured_guidance_provenance.sql
   ```

6. Start the API from the repository root:

   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --reload
   ```

The active local database was checked on October 23, 2026: 17 crop rows and unique mappings for all 38 model classes were present. All 38 disease detail lookups resolved. To initialize a **new, empty database**, review `database/schema.sql` first: it is a PostgreSQL dump, not a migration, and drops/recreates constraints. The seed script also updates existing knowledge records, so review its data and back up the database before using it on any populated database. Do not run it as a routine deployment step.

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
- The local database has complete class-key coverage. That does not verify the scientific quality of every description or treatment entry.
- The current database contains 27 application-rate rows, and the read-only audit finds none verified. Rates stay out of the API and calculator until a reviewer confirms an authoritative source and records `Product/formulation: <exact label>; [verified]; Source: <HTTPS URL>` in the rate notes. Accepted source hosts are government (`.gov`, `.gov.in`), educational (`.edu`), Tamil Nadu Agricultural University (`.ac.in`), and FAO domains. The area calculator currently supports only exact `g/acre`, `kg/acre`, or `ml/acre` rates with a `per acre` basis; it performs no unit conversions. The UI keeps the affected-area field available when a rate is unavailable and calculates only a rate tied to the selected disease with complete verification metadata.
- English and Tamil interface strings are available. Agricultural database entries are shown in Tamil only where a translation exists; untranslated technical material remains in its source language.
- The single-page interface includes responsive navigation, a locally persisted light/dark theme, a keyboard-operable FAQ, crop/disease directory, and a camera capture input that requests the rear camera where supported by mobile browsers. Theme and language preferences persist in browser storage when available.
- Chat speech recognition and synthesis use browser Web Speech APIs where supported; raw audio is not uploaded to the Plant Guard API. Browser support and available voices vary.
- The chatbot uses keyword matching and database content. It is not a general-purpose LLM. Chat history is kept in browser storage. Optional voice input/output uses browser speech APIs; depending on browser settings, the speech provider may process audio. Raw microphone audio is not sent to the Plant Guard API.
- Notifications show database records only. Read, mark-all-read, and clear actions are scoped to the anonymous user; no scheduler or delivery service is claimed.
- The area calculator accepts and validates affected acres even when a verified rate is unavailable. It only calculates from an exact-disease rate with an explicit product/formulation, verified authoritative source, and supported unit.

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
