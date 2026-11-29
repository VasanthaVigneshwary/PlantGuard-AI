# Verified Guidance Coverage — 2026-11-29

## Scope and evidence

This is a read-only coverage snapshot after applying additive maize common rust,
potato early/late blight, and tomato bacterial spot migrations, including one
formulation-specific potato late blight label-rate migration, to the local `plant_guard_ai` database.
The guidance migrations were applied repeatedly to check idempotence. The
disease API and chatbot returned source-backed content for the affected records.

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

The subsequent guidance migration
`database/migrations/20261129_potato_late_blight_tnau_guidance.sql` uses TNAU's
[Potato: Late Blight page](https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_1.html).
It adds one disease description, three symptoms, two infection/spread facts,
two prevention measures, and one harvest/storage treatment. It adds no
pesticide product or dose. TNAU's chemical suggestions remain excluded. A
separate PPQS label migration below adds one independently label-supported
formulation and rate. Independent plant pathologist review has not been
obtained.

The PPQS-hosted [primary package label for Metalaxyl-M 4% + Mancozeb 64%
WP](https://ppqs.gov.in/sites/default/files/metalaxyl-m_4_mancozeb_64_wp93fsyngenta_india_limited_1.pdf)
explicitly lists potato late blight. The stored label-specific rate is 2,500 g
formulation/ha (0.25%) in 500-1,000 L water/ha. The label specifies a maximum
of two applications, a 10-15 day interval depending on disease pressure, a
24-hour re-entry period, and a 24-day pre-harvest interval. Those cautions
appear alongside the formulation and source in the website. The record is
source-verified against the primary label; it has not received independent
local expert review and must not be generalized to other formulations.

The potato early blight entry uses TNAU's [Potato: Early Blight page
(Alternaria solani)](https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_veg_potato_2.html).
Search-indexed page content accessed on 2026-11-29 supports characteristic
concentric lesions, pathogen and spread information, and the use of disease-free
seed tubers and removal of infected debris. Its chemical suggestions were
excluded because no current exact product label or local registration review
was completed. The entry adds one description, three symptoms, two
cause/spread facts, two prevention measures, and one cultural treatment. The
page timed out on direct open during this verification; claims were checked
against the indexed TNAU result. Recheck the page directly before independent
expert review.

The tomato bacterial spot entry uses TNAU's [Tomato: Bacterial Leaf Spot page
(Xanthomonas axonopodis pv. vesicatoria)](https://agritech.tnau.ac.in/crop_protection/tomato_diseases_11.html).
Indexed page content accessed on 2026-11-29 supports leaf and green-fruit
symptoms, the causal bacterium, infected seed/debris and rain-splash spread,
and disease-free seed management. The page's antibiotic spray suggestion was
excluded because a current product label, resistance guidance, and local
registration were not verified. The entry adds one description, three
symptoms, two cause/spread facts, one prevention measure, and one non-chemical
management record. The source page timed out on direct open during this
verification; claims were checked against the indexed TNAU result and should
be rechecked directly before independent expert review.

## Current database audit

`backend/audit_knowledge_base.py` ran read-only and reported:

- 38 of 38 model classes mapped, with no missing or duplicate mappings.
- Description, symptom, cause, treatment, and prevention rows exist for all
  38 classes; row presence does not mean source verification.
- 31 application-rate rows exist; 27 fail the provenance audit. The four
  remaining rows are three source-backed biological records and one exact
  formulation-specific chemical rate sourced from the PPQS primary label.
- Source-backed disease guidance has been added for eight labels so far: Tomato
  Bacterial Spot, Tomato Early Blight, Tomato Late Blight, Tomato Leaf Mold,
  Tomato Septoria Leaf Spot, Corn Common Rust, Potato Early Blight, and Potato Late Blight.
  Unverified entries for other labels remain withheld by the application.

The chat API returns claim-specific source citations and calculates supported
per-acre or per-hectare rates, converting between those area units when needed.
It declines to calculate from rates without complete verified source metadata
and an exact product formulation. No dosage is inferred when no eligible rate
exists.

## Verification performed

- Tracked backend suite: 107 tests passed after this migration.
- Frontend production build: compiled, TypeScript checks completed, and static
  pages generated.
- Local source migrations: potato early blight migration applied twice
  successfully to check idempotence.
- Manual local API check: `GET /api/diseases/20` returned the verified maize
  guidance; the potato late blight endpoint returned the exact PPQS formulation
  and per-hectare rate; the chatbot calculated 2 acres as 0.81 ha and returned
  2,023.43 g with the label citation and safety details.
- Read-only knowledge audit: all 38 model classes remain mapped with detail
  rows; 31 application-rate rows, 27 provenance failures.
- Starlette emitted the existing warning that `httpx` in `TestClient` is
  deprecated in favor of `httpx2`.

This snapshot verifies local source plumbing and build behavior only. It does
not claim independent expert approval, complete agricultural coverage, or
production deployment verification. See
`docs/CURRENT_MODEL_AND_SOURCE_AUDIT_2026-11-28.md` for model and field-test
limitations.
