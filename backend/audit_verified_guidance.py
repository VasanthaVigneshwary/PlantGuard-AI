"""Read-only audit of disease-guidance source provenance coverage."""
import json

from audit_knowledge_base import load_model_classes
from database import get_connection
from services.database_service import _has_verified_rate_source, is_verified_agricultural_source


CATEGORIES = ("description", "symptoms", "causes", "treatments", "prevention")


def audit_verified_guidance():
    classes = load_model_classes()
    rows_by_category = {category: [] for category in CATEGORIES}
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("SET TRANSACTION READ ONLY;")
        cursor.execute("""
            SELECT d.prediction_key, 'description', d.verified, d.source_url
            FROM diseases d
            UNION ALL
            SELECT d.prediction_key, 'symptoms', s.verified, s.source_url
            FROM diseases d
            JOIN disease_symptoms ds ON ds.disease_id = d.id
            JOIN symptoms s ON s.id = ds.symptom_id
            UNION ALL
            SELECT d.prediction_key, 'causes', c.verified, c.source_url
            FROM diseases d
            JOIN disease_causes dc ON dc.disease_id = d.id
            JOIN causes c ON c.id = dc.cause_id
            UNION ALL
            SELECT d.prediction_key, 'treatments', t.verified, t.source_url
            FROM diseases d
            JOIN treatments t ON t.disease_id = d.id
            UNION ALL
            SELECT d.prediction_key, 'prevention', p.verified, p.source_url
            FROM diseases d
            JOIN disease_prevention dp ON dp.disease_id = d.id
            JOIN prevention p ON p.id = dp.prevention_id;
        """)
        for prediction_key, category, verified, source_url in cursor.fetchall():
            if category in rows_by_category:
                rows_by_category[category].append((prediction_key, verified, source_url))

        cursor.execute("SELECT notes FROM application_rates;")
        rate_notes = [row[0] for row in cursor.fetchall()]
        cursor.close()
    finally:
        connection.close()

    verified_classes = {}
    verified_fact_count = {}
    missing_classes = {}
    for category, records in rows_by_category.items():
        accepted = {
            prediction_key for prediction_key, verified, source_url in records
            if is_verified_agricultural_source(verified, source_url)
        }
        verified_classes[category] = len(accepted)
        verified_fact_count[category] = sum(
            is_verified_agricultural_source(verified, source_url)
            for _, verified, source_url in records
        )
        missing_classes[category] = [label for label in classes if label not in accepted]

    verified_rate_count = sum(_has_verified_rate_source(notes) for notes in rate_notes)
    return {
        "model_class_count": len(classes),
        "source_verified_class_coverage": verified_classes,
        "source_verified_fact_count": verified_fact_count,
        "classes_missing_verified_guidance": missing_classes,
        "application_rate_count": len(rate_notes),
        "source_verified_application_rate_count": verified_rate_count,
        "unverified_application_rate_count": len(rate_notes) - verified_rate_count,
    }


if __name__ == "__main__":
    print(json.dumps(audit_verified_guidance(), indent=2, ensure_ascii=False))
