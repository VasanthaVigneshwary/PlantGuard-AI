# Verified Guidance Coverage — 2026-11-29

## Scope and evidence

This is a read-only coverage snapshot after applying the additive maize common
rust and potato late blight migrations to the local `plant_guard_ai` database.
Both migrations were applied twice successfully to check idempotence. The
disease API and symptom chatbot returned source-backed content for both
diseases.

The TNAU source used for this entry is [Maize: Common Rust
(*Puccinia sorghi*)](https://agritech.tnau.ac.in/crop_protection/maize_disease_new/maize_4.html),
published by Tamil Nadu Agricultural University. No publication date was
displayed during access on 2026-11-29. The page supports the disease identity,
leaf symptoms, spread routes, and the two cultural management actions stored
by the migration. The page also contains chemical suggestions; they were not
imported because this change did not verify current product registration,
crop-specific label directions, or local applicability.

I also checked the [PPQS-hosted primary label for Kresoxim-methyl 44.3% w/w
(500 g/L) SC](https://ppqs.gov.in/sites/default/files/kresoxim-methyl_44.3_500_sc93frallis_india_limited_1.pdf).
It lists maize rust and a formulation dose of 500 mL/ha, but the maize table
lists a 25-day pre-harvest interval while the leaflet's general instructions
state 30 days. That discrepancy, plus the lack of an independent local
agronomy review, means the product and rate have not been added to the
application. The source site was accessible; this is a label-review blocker.

The new entry adds one source-backed disease description, two symptoms, two
causes/spread facts, two prevention measures, and one cultural treatment. It
adds no application rate or pesticide recommendation. The stored treatment
explicitly asks users to check locally permitted disposal and current product
labels with an agricultural extension professional. Independent plant
pathologist review of this new entry has not been obtained.

The subsequent migration
`database/migrations/20261129_potato_late_blight_tnau_guidance.sql` uses TNAU's
[Potato: Late Blight page](https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html).
It adds one disease description, three symptoms, two infection/spread facts,
two prevention measures, and one harvest/storage treatment. It adds no
pesticide product or dose. The source page includes chemical suggestions,
which are excluded pending current product-label and local applicability
review. Independent plant pathologist review has not been obtained.

## Current database audit

`backend/audit_knowledge_base.py` ran read-only and reported:

- 38 of 38 model classes mapped, with no missing or duplicate mappings.
- Description, symptom, cause, treatment, and prevention rows exist for all
  38 classes; row presence does not mean source verification.
- 30 application-rate rows exist; 27 fail the provenance audit. The remaining
  three are source-backed biological guidance, not chemical product-label
  approvals.
- Source-backed disease guidance has been added for six labels so far: Tomato
  Early Blight, Tomato Late Blight, Tomato Leaf Mold, Tomato Septoria Leaf
  Spot, Corn Common Rust, and Potato Late Blight. Unverified entries for other
  labels remain withheld by the application.

The chat API returns claim-specific source citations. It declines to calculate
acreage from rates without complete verified source metadata and a product
formulation. No dosage is inferred when no eligible rate exists.

## Verification performed

- Tracked backend suite: 106 tests passed.
- Frontend production build: compiled, TypeScript checks completed, and static
  pages generated.
- Local database migration: applied twice successfully.
- Manual local API check: `GET /api/diseases/20` returned the verified maize
  guidance; the symptom chatbot response returned two citations and no rates.
- Starlette emitted the existing warning that `httpx` in `TestClient` is
  deprecated in favor of `httpx2`.

This snapshot verifies local source plumbing and build behavior only. It does
not claim expert approval, complete agricultural coverage, or production
deployment verification. See
`docs/CURRENT_MODEL_AND_SOURCE_AUDIT_2026-11-28.md` for model and field-test
limitations.
