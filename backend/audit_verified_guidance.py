"""Read-only audit of disease-guidance source provenance coverage."""
import json

from audit_knowledge_base import load_model_classes
from database import get_connection
from services.database_service import is_verified_guidance_record


CATEGORIES = ("description", "symptoms", "causes", "treatments", "prevention")


def audit_verified_guidance():
    classes = load_model_classes()
    rows_by_category = {category: [] for category in CATEGORIES}
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("SET TRANSACTION READ ONLY;")
        cursor.execute("""
            SELECT d.prediction_key, 'description', d.verified, d.source_url,
                   d.source_title, d.source_publisher, d.source_accessed_at,
                   d.source_supports, d.verification_status
            FROM diseases d
            UNION ALL
            SELECT d.prediction_key, 'symptoms', s.verified, s.source_url,
                   s.source_title, s.source_publisher, s.source_accessed_at,
                   s.source_supports, s.verification_status
            FROM diseases d
            JOIN disease_symptoms ds ON ds.disease_id = d.id
            JOIN symptoms s ON s.id = ds.symptom_id
            UNION ALL
            SELECT d.prediction_key, 'causes', c.verified, c.source_url,
                   c.source_title, c.source_publisher, c.source_accessed_at,
                   c.source_supports, c.verification_status
            FROM diseases d
            JOIN disease_causes dc ON dc.disease_id = d.id
            JOIN causes c ON c.id = dc.cause_id
            UNION ALL
            SELECT d.prediction_key, 'treatments', t.verified, t.source_url,
                   t.source_title, t.source_publisher, t.source_accessed_at,
                   t.source_supports, t.verification_status
            FROM diseases d
            JOIN treatments t ON t.disease_id = d.id
            UNION ALL
            SELECT d.prediction_key, 'prevention', p.verified, p.source_url,
                   p.source_title, p.source_publisher, p.source_accessed_at,
                   p.source_supports, p.verification_status
            FROM diseases d
            JOIN disease_prevention dp ON dp.disease_id = d.id
            JOIN prevention p ON p.id = dp.prevention_id;
        """)
        for prediction_key, category, verified, source_url, title, publisher, accessed_at, supports, status in cursor.fetchall():
            if category in rows_by_category:
                rows_by_category[category].append(
                    (prediction_key, verified, source_url, title, publisher, accessed_at, supports, status)
                )

        cursor.execute("""
            SELECT verified, source_url, source_title, source_publisher,
                   source_accessed_at, source_supports, verification_status,
                   product_formulation
            FROM application_rates;
        """)
        rate_rows = cursor.fetchall()
        cursor.close()
    finally:
        connection.close()

    verified_classes = {}
    verified_fact_count = {}
    missing_classes = {}
    for category, records in rows_by_category.items():
        accepted = {
            row[0] for row in records
            if is_verified_guidance_record(*row[1:])
        }
        verified_classes[category] = len(accepted)
        verified_fact_count[category] = sum(
            is_verified_guidance_record(*row[1:])
            for row in records
        )
        missing_classes[category] = [label for label in classes if label not in accepted]

    verified_rate_count = sum(
        is_verified_guidance_record(*row[:7])
        and isinstance(row[7], str)
        and bool(row[7].strip())
        for row in rate_rows
    )
    return {
        "model_class_count": len(classes),
        "source_verified_class_coverage": verified_classes,
        "source_verified_fact_count": verified_fact_count,
        "classes_missing_verified_guidance": missing_classes,
        "application_rate_count": len(rate_rows),
        "source_verified_application_rate_count": verified_rate_count,
        "unverified_application_rate_count": len(rate_rows) - verified_rate_count,
    }


if __name__ == "__main__":
    print(json.dumps(audit_verified_guidance(), indent=2, ensure_ascii=False))
