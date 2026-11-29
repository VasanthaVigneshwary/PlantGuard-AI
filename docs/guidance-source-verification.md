# Disease guidance source verification

## Record each fact separately

Store provenance on the exact description, symptom, cause, prevention, treatment, or application-rate record it supports. A source attached to a disease does not automatically verify its treatment or dose. Required provenance is:

- Source title and publisher/organization
- Direct HTTPS URL
- Publication date when the source provides one
- Date accessed
- A concise statement naming the exact claim supported
- `verification_status = verified` and the legacy `verified = true` flag, set only after review

New and existing records default to `unverified`. Records in `unverified`, `in_review`, or `rejected` status are omitted from public guidance. Missing information stays unavailable; it must not be filled by inference from another crop or disease.

## Source priority

Prefer current TNAU and ICAR materials, agricultural universities and KVKs, FAO, USDA Extension, and peer-reviewed agricultural research. The backend accepts government, university, FAO, and Indian agricultural domains by default. Add a peer-reviewed publisher host to `VERIFIED_SOURCE_HOSTS` only after a reviewer has approved that publisher and verified the direct article URL. Hosts are exact-match entries; do not configure broad wildcards.

## Pesticides and application rates

Do not publish a pesticide name, formulation, dose, calculator rate, frequency, or pre-harvest interval unless the cited source explicitly supports the relevant crop and disease and the exact registered product/formulation and rate basis. Record the product/formulation separately and include those facts in `source_supports`. Confirm current local registration and label directions before marking a rate verified. An educational disease-management page without an exact product label does not verify a dose. The calculator must remain unavailable when any required rate metadata is missing.

## Review and deployment

1. Review the source itself and confirm it is current, direct, and applicable to the project's intended geography.
2. Enter metadata on the individual fact. For pesticide rates, review the label and every numeric field separately.
3. Set both verification fields only after the claim is checked. Preserve unverified rows for later review without serving them publicly.
4. Run `backend/audit_verified_guidance.py` and confirm class-level coverage and verified rate counts.
5. Apply `database/migrations/20261129_structured_guidance_provenance.sql` before deploying the API code that reads these columns.

This workflow records source provenance; it does not itself establish that any current database entry has been reviewed. Agricultural verification should include a qualified plant pathologist/agronomist, especially for pesticide use.
