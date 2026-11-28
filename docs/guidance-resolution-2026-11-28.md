# Prediction guidance resolution — 28 November 2026

## Implemented

- A completed image inference is no longer changed to HTTP 503 just because the optional disease-knowledge lookup throws. The upload response preserves the model prediction, returns empty unverified advice fields, and sets `knowledge_status: "unavailable"` for the client.
- A successful lookup with no verified matching disease record reports `knowledge_status: "no_verified_record"`. This distinguishes missing guidance from an unavailable database.
- The results page presents one English/Tamil guidance notice when all verified guidance fields are empty. It does not repeat the same unavailable warning in every card, and it does not show unverified treatment content.
- The six Document 2 differential pairs are connected to the result page. A comparison is shown only when both class IDs occur in the API's top three. Each entry has English and Tamil visual cues, two extension sources, and a reminder that visual comparison is not a confirmed diagnosis.

## Source checks used for comparison cues

- Tomato early blight and Septoria: [UMN early blight](https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/early-blight-in-tomato-and-potato) and [UMN tomato leaf-spot diagnosis](https://apps.extension.umn.edu/garden/diagnose/plant/vegetable/tomato/leavesspots.html).
- Tomato early blight and target spot: [Mississippi State Extension disease guide](https://extension.msstate.edu/sites/default/files/publications/P3175_web.pdf) and [UF/IFAS target spot](https://ask.ifas.ufl.edu/publication/pp351). Their overlap is stated explicitly in the interface.
- Tomato and potato early/late blight: [UMN early blight](https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/early-blight-in-tomato-and-potato) and [UMN late blight](https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/late-blight).
- Corn gray leaf spot, northern corn leaf blight, and common rust: [UMN gray leaf spot](https://extension.umn.edu/agriculture/crop-production/corn/gray-leaf-spot-on-corn), [UMN northern corn leaf blight](https://extension.umn.edu/agriculture/crop-production/corn/northern-corn-leaf-blight), and [UMN common rust](https://extension.umn.edu/agriculture/crop-production/corn/common-rust-on-corn).

## Remaining source and treatment work

The source audit available for this pass found zero of the 38 database profiles with complete source-verified disease guidance and zero of 27 application-rate records with verified rate sources. Document 2 does not supply an agricultural bibliography. Therefore this change does **not** mark its 38 profile payloads verified, publish its treatment/product/rate claims, or claim all 38 classes have complete source-checked guidance. Chemical application rates remain unavailable until a relevant local label or agricultural authority supports the crop, disease, formulation, rate basis, and frequency. The six visual comparison entries above are separately sourced and are not a substitute for those disease profiles.

## Validation

- Frontend Node tests: 23 passed, including all six pair mappings and top-three selection.
- TypeScript `tsc --noEmit`: passed.
- Production Next.js build: passed and generated the static `/` and `/_not-found` routes.
- Backend knowledge-lookup unit tests: 2 passed, covering explicit database-unavailable and no-verified-record statuses.
- Focused FastAPI `TestClient` upload test stalled after entering the request in this environment and was interrupted. No API test pass is claimed from that run.
- No model training, model export, database schema change, or disease-rate verification was performed in this change.
