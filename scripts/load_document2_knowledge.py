"""Load the supplied Document 2 class profiles without asserting source verification."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SEED_PATH = ROOT / "database" / "seeds" / "document2_knowledge.json"
sys.path.insert(0, str(ROOT / "backend"))


def load_and_validate_seed() -> tuple[dict, list[dict]]:
    document = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    entries = document.get("entries")
    expected = [f"class_{index:02d}" for index in range(38)]
    if not isinstance(entries, list) or [entry.get("class_id") for entry in entries] != expected:
        raise ValueError("Document 2 seed must contain classes class_00 through class_37 in order")
    if document.get("source_verified") is not False or document.get("source_url") is not None:
        raise ValueError("User-provided document content must stay unverified and have no invented source URL")
    if not re.fullmatch(r"[0-9a-f]{64}", document.get("source_sha256", "")):
        raise ValueError("Invalid source document SHA-256")
    if len(document.get("differential_diagnosis", [])) != 6:
        raise ValueError("Expected all six Document 2 differential diagnosis entries")
    for index, entry in enumerate(entries):
        if entry.get("class_index") != index or not entry.get("canonical_key"):
            raise ValueError(f"Invalid class index/key in {entry.get('class_id')}")
        if entry.get("is_single_class_crop") != (entry["class_id"] in {
            "class_04", "class_15", "class_23", "class_24", "class_25"
        }):
            raise ValueError(f"Invalid single-class flag in {entry['class_id']}")
    return document, entries


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="Validate and summarize without database writes")
    args = parser.parse_args()
    document, entries = load_and_validate_seed()
    print(f"Validated {len(entries)} classes and {len(document['differential_diagnosis'])} differential pairs")
    print(f"Source SHA-256: {document['source_sha256']}")
    print("Source verification: unverified (the supplied document contains no agricultural citations)")
    if args.dry_run:
        return

    from database import get_connection

    connection = get_connection()
    try:
        with connection.cursor() as cursor:
            for entry in entries:
                payload_text = json.dumps(entry, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
                payload_hash = hashlib.sha256(payload_text.encode("utf-8")).hexdigest()
                cursor.execute(
                    """
                    INSERT INTO disease_knowledge_profiles (
                        class_id, canonical_key, payload, source_document,
                        source_sha256, payload_sha256, source_url, source_verified
                    ) VALUES (%s, %s, %s::jsonb, %s, %s, %s, NULL, FALSE)
                    ON CONFLICT (class_id) DO UPDATE SET
                        canonical_key = EXCLUDED.canonical_key,
                        payload = EXCLUDED.payload,
                        source_document = EXCLUDED.source_document,
                        source_sha256 = EXCLUDED.source_sha256,
                        payload_sha256 = EXCLUDED.payload_sha256,
                        source_url = CASE
                            WHEN disease_knowledge_profiles.source_sha256 <> EXCLUDED.source_sha256
                              OR disease_knowledge_profiles.payload_sha256 <> EXCLUDED.payload_sha256
                            THEN NULL ELSE disease_knowledge_profiles.source_url END,
                        source_verified = CASE
                            WHEN disease_knowledge_profiles.source_sha256 <> EXCLUDED.source_sha256
                              OR disease_knowledge_profiles.payload_sha256 <> EXCLUDED.payload_sha256
                            THEN FALSE ELSE disease_knowledge_profiles.source_verified END,
                        reviewer_notes = CASE
                            WHEN disease_knowledge_profiles.source_sha256 <> EXCLUDED.source_sha256
                              OR disease_knowledge_profiles.payload_sha256 <> EXCLUDED.payload_sha256
                            THEN NULL ELSE disease_knowledge_profiles.reviewer_notes END,
                        reviewed_at = CASE
                            WHEN disease_knowledge_profiles.source_sha256 <> EXCLUDED.source_sha256
                              OR disease_knowledge_profiles.payload_sha256 <> EXCLUDED.payload_sha256
                            THEN NULL ELSE disease_knowledge_profiles.reviewed_at END,
                        updated_at = CURRENT_TIMESTAMP;
                    """,
                    (
                        entry["class_id"], entry["canonical_key"], payload_text,
                        document["source_document"], document["source_sha256"], payload_hash,
                    ),
                )
            cursor.execute(
                "SELECT count(*), count(*) FILTER (WHERE source_verified) "
                "FROM disease_knowledge_profiles;"
            )
            total, verified = cursor.fetchone()
            if total != 38:
                raise RuntimeError(f"Expected 38 imported rows, found {total}")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
    print(f"Loaded {total} class profiles. Independently source-verified profiles: {verified}.")


if __name__ == "__main__":
    main()
