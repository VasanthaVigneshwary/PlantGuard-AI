"""Read-only audit of disease-guidance source provenance coverage."""
import json
import re
from decimal import Decimal

from audit_knowledge_base import load_model_classes
from database import get_connection
from services.database_service import is_verified_guidance_record


CATEGORIES = ("description", "symptoms", "causes", "treatments", "prevention")


def is_frontend_calculable_rate(rate_row):
    """Match the calculator's supported rate bases and exact unit contract."""
    (
        _prediction_key, verified, source_url, title, publisher, accessed_at,
        supports, status, formulation, measurement_unit, rate, basis,
    ) = rate_row
    if not (
        is_verified_guidance_record(
            verified, source_url, title, publisher, accessed_at, supports, status
        )
        and isinstance(formulation, str)
        and formulation.strip()
        and isinstance(rate, (int, float, Decimal))
        and rate > 0
        and isinstance(measurement_unit, str)
        and isinstance(basis, str)
    ):
        return False
    match = re.fullmatch(r"\s*(g|kg|ml|l)\s*/\s*(acre|cent|hectare|ha|plant)\s*", measurement_unit, re.IGNORECASE)
    if not match:
        return False
    denominator = match.group(2).lower()
    accepted_bases = {"per hectare", "per ha"} if denominator in {"hectare", "ha"} else {f"per {denominator}"}
    return basis.strip().lower() in accepted_bases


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
            SELECT d.prediction_key, ar.verified, ar.source_url, ar.source_title,
                   ar.source_publisher, ar.source_accessed_at, ar.source_supports,
                   ar.verification_status, ar.product_formulation,
                   ar.measurement_unit, ar.rate, ar.basis
            FROM application_rates ar
            JOIN treatments t ON t.id = ar.treatment_id
            JOIN diseases d ON d.id = t.disease_id;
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

    verified_rates_by_class = {label: 0 for label in classes}
    calculable_rates_by_class = {label: 0 for label in classes}
    verified_rate_count = 0
    calculable_rate_count = 0
    for row in rate_rows:
        is_verified_rate = (
            is_verified_guidance_record(*row[1:8])
            and isinstance(row[8], str)
            and bool(row[8].strip())
        )
        if is_verified_rate:
            verified_rate_count += 1
            if row[0] in verified_rates_by_class:
                verified_rates_by_class[row[0]] += 1
        if is_frontend_calculable_rate(row):
            calculable_rate_count += 1
            if row[0] in calculable_rates_by_class:
                calculable_rates_by_class[row[0]] += 1
    return {
        "model_class_count": len(classes),
        "source_verified_class_coverage": verified_classes,
        "source_verified_fact_count": verified_fact_count,
        "classes_missing_verified_guidance": missing_classes,
        "application_rate_count": len(rate_rows),
        "source_verified_application_rate_count": verified_rate_count,
        "frontend_calculable_application_rate_count": calculable_rate_count,
        "unverified_application_rate_count": len(rate_rows) - verified_rate_count,
        "source_verified_rates_by_class": verified_rates_by_class,
        "frontend_calculable_rates_by_class": calculable_rates_by_class,
    }


if __name__ == "__main__":
    print(json.dumps(audit_verified_guidance(), indent=2, ensure_ascii=False))
