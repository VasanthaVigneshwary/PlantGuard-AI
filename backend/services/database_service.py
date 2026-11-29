from datetime import datetime, timezone
import hashlib
import os
import re
from urllib.parse import urlsplit

from database import get_connection


def _normalize_prediction_part(value):
    normalized = value.replace("_", " ").replace("-", " ")
    return " ".join(normalized.lower().split())


def get_verified_application_rate_metadata(notes):
    """Return rate identity and source only for explicitly reviewed records."""
    if not isinstance(notes, str):
        return None
    if "[verified]" not in notes.lower():
        return None

    product_match = re.search(
        r"(?:^|[;\n])\s*Product/formulation\s*:\s*([^;\n]+)",
        notes,
        flags=re.IGNORECASE,
    )
    source_match = re.search(
        r"(?:^|[;\n])\s*Source(?: reference)?\s*:\s*(https://[^\s;]+)",
        notes,
        flags=re.IGNORECASE,
    )
    if not product_match or not source_match:
        return None

    product_formulation = product_match.group(1).strip()
    source_url = source_match.group(1).rstrip(".,)")
    if not product_formulation:
        return None
    try:
        parsed_source = urlsplit(source_url)
        source_host = (parsed_source.hostname or "").lower().rstrip(".")
        source_port = parsed_source.port
    except ValueError:
        return None
    if (
        parsed_source.scheme != "https"
        or not parsed_source.netloc
        or parsed_source.username is not None
        or parsed_source.password is not None
        or source_port not in (None, 443)
    ):
        return None
    allowed_suffixes = (".gov", ".gov.in", ".edu", ".ac.in")
    allowed_hosts = {"fao.org", "www.fao.org"}
    if source_host not in allowed_hosts and not source_host.endswith(allowed_suffixes):
        return None

    return {
        "product_formulation": product_formulation,
        "source_url": source_url,
    }


def _has_verified_rate_source(notes):
    """Require a manual verification marker, exact product, and HTTPS source."""
    return get_verified_application_rate_metadata(notes) is not None


def is_verified_agricultural_source(verified, source_url):
    """Accept provenance only when reviewed and hosted by a trusted institution."""
    if verified is not True or not isinstance(source_url, str):
        return False
    try:
        parsed = urlsplit(source_url.strip())
        host = (parsed.hostname or "").lower().rstrip(".")
        port = parsed.port
    except ValueError:
        return False
    if parsed.scheme != "https" or parsed.username or parsed.password or port not in (None, 443):
        return False
    if host in {"fao.org", "www.fao.org"} or host.endswith((".gov", ".gov.in", ".edu", ".ac.in")):
        return True
    approved_hosts = {
        item.strip().lower().rstrip(".")
        for item in os.getenv("VERIFIED_SOURCE_HOSTS", "").split(",")
        if item.strip()
    }
    return host in approved_hosts


def is_verified_guidance_record(
    verified, source_url, source_title, source_publisher, source_accessed_at,
    source_supports, verification_status,
):
    """Require complete, claim-specific provenance before guidance is served."""
    required_text = (source_title, source_publisher, source_supports)
    if not all(isinstance(value, str) and value.strip() for value in required_text):
        return False
    if source_accessed_at is None or verification_status != "verified":
        return False
    return is_verified_agricultural_source(verified, source_url)


def build_source_details(url, title, publisher, publication_date, accessed_at, supports):
    if not url or not title or not publisher or not accessed_at or not supports:
        return None

    def as_date(value):
        return value.isoformat() if hasattr(value, "isoformat") else value

    return {
        "title": title,
        "publisher": publisher,
        "url": url,
        "publication_date": as_date(publication_date),
        "accessed_at": as_date(accessed_at),
        "supports": supports,
        "verification_status": "verified",
    }


def source_details_from_row(row, indices):
    try:
        return build_source_details(*[row[index] for index in indices])
    except (IndexError, TypeError):
        return None


def get_disease_details_by_prediction(prediction):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("""
            SELECT id FROM diseases
            WHERE prediction_key = %s
            LIMIT 1;
        """, (prediction,))
        row = cursor.fetchone()
        cursor.close()
        connection.close()
        if row:
            return get_disease_details(row[0])
    except Exception:
        try:
            connection.close()
        except Exception:
            pass

    prediction_parts = prediction.split("___", 1)

    if len(prediction_parts) != 2:
        return None

    crop_name = _normalize_prediction_part(prediction_parts[0])
    predicted_disease = _normalize_prediction_part(prediction_parts[1])

    connection = get_connection()

    try:
        cursor = connection.cursor()
        cursor.execute("""
            SELECT d.id, d.name, c.name AS crop_name
            FROM diseases d
            JOIN crops c
                ON d.crop_id = c.id
            ORDER BY d.id;
        """)

        matching_disease_id = None

        for disease_id, disease_name, database_crop_name in cursor.fetchall():
            normalized_crop_name = _normalize_prediction_part(database_crop_name)
            normalized_disease_name = _normalize_prediction_part(disease_name)

            if normalized_crop_name != crop_name:
                continue

            candidates = {
                normalized_disease_name,
            }

            crop_prefix = f"{crop_name} "
            if normalized_disease_name.startswith(crop_prefix):
                candidates.add(normalized_disease_name[len(crop_prefix):])

            if predicted_disease in candidates:
                matching_disease_id = disease_id
                break

        if matching_disease_id is None:
            return None

    finally:
        cursor.close()
        connection.close()

    return get_disease_details(matching_disease_id)


def get_all_crops():
    connection = get_connection()

    try:
        cursor = connection.cursor()

        cursor.execute("""
            SELECT id, name, scientific_name, description
            FROM crops
            ORDER BY id;
        """)

        crops = cursor.fetchall()

        return crops

    finally:
        cursor.close()
        connection.close()


def get_all_diseases():
    connection = get_connection()

    try:
        cursor = connection.cursor()

        cursor.execute("""
            SELECT
                d.id,
                d.name,
                c.name AS crop_name,
                d.description,
                d.source_url,
                d.verified,
                d.source_title,
                d.source_publisher,
                d.source_publication_date,
                d.source_accessed_at,
                d.source_supports,
                d.verification_status
            FROM diseases d
            JOIN crops c
                ON d.crop_id = c.id
            ORDER BY d.id;
        """)

        diseases = cursor.fetchall()
        return [
            row if is_verified_guidance_record(
                row[5], row[4], row[6], row[7], row[9], row[10], row[11]
            )
            else tuple(row[:3]) + (None, None, False) + (None,) * 6
            for row in diseases
        ]

    finally:
        cursor.close()
        connection.close()


def ensure_default_user():
    connection = get_connection()

    try:
        cursor = connection.cursor()
        cursor.execute("SELECT id FROM users ORDER BY id LIMIT 1;")
        existing_user = cursor.fetchone()

        if existing_user is not None:
            return existing_user[0]

        cursor.execute(
            "INSERT INTO users (name, email) VALUES (%s, %s) RETURNING id;",
            ("Plant Guard User", "plantguard@local.test")
        )
        user_id = cursor.fetchone()[0]
        connection.commit()
        return user_id

    finally:
        cursor.close()
        connection.close()


def ensure_anonymous_user(anonymous_id):
    """Create or find an anonymous user from a browser UUID without storing it raw."""
    anonymous_key = hashlib.sha256(anonymous_id.encode("ascii")).hexdigest()
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("""
            INSERT INTO users (name, anonymous_key, preferred_language)
            VALUES ('Anonymous visitor', %s, 'en')
            ON CONFLICT (anonymous_key) DO UPDATE
                SET updated_at = CURRENT_TIMESTAMP
            RETURNING id;
        """, (anonymous_key,))
        user_id = cursor.fetchone()[0]
        connection.commit()
        return user_id
    finally:
        cursor.close()
        connection.close()


def find_anonymous_user(anonymous_id):
    """Look up an existing browser identity without creating database rows on reads."""
    anonymous_key = hashlib.sha256(anonymous_id.encode("ascii")).hexdigest()
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("SELECT id FROM users WHERE anonymous_key = %s LIMIT 1;", (anonymous_key,))
        row = cursor.fetchone()
        return row[0] if row else None
    finally:
        cursor.close()
        connection.close()


def get_notifications(user_id, language="en"):
    connection = get_connection()

    try:
        cursor = connection.cursor()
        cursor.execute("""
            SELECT
                id,
                user_id,
                prediction_id,
                title,
                message,
                notification_type,
                scheduled_at,
                is_read,
                created_at
            FROM notifications n
            INNER JOIN predictions p
                ON p.id = n.prediction_id AND p.user_id = n.user_id
            WHERE n.user_id = %s
              AND n.prediction_id IS NOT NULL
              AND n.notification_type = 'prediction_complete'
            ORDER BY n.created_at DESC, n.id DESC;
        """, (user_id,))

        rows = cursor.fetchall()
        notifications = []

        localized_copy = {
            "en": (
                "Prediction complete",
                "Your plant image analysis is ready. Review the candidate result and compare it with visible symptoms.",
            ),
            "ta": (
                "கணிப்பு முடிந்தது",
                "தாவரப் படப் பகுப்பாய்வு தயார். கணிப்பு முடிவைப் பார்த்து, காணக்கூடிய அறிகுறிகளுடன் ஒப்பிடுங்கள்.",
            ),
        }
        title, message = localized_copy.get(language, localized_copy["en"])
        for row in rows:
            if row[2] is None or row[5] != "prediction_complete":
                continue
            notifications.append({
                "id": row[0],
                "prediction_id": row[2],
                "title": title,
                "message": message,
                "notification_type": row[5],
                "scheduled_at": row[6].isoformat() if row[6] is not None else None,
                "is_read": bool(row[7]) if row[7] is not None else False,
                "created_at": row[8].isoformat() if row[8] is not None else None,
            })

        return notifications

    finally:
        cursor.close()
        connection.close()


def create_prediction_notification(user_id, prediction_id):
    """Record a notification only for a successfully saved prediction."""
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute(
            """
            INSERT INTO notifications (
                user_id, prediction_id, title, message, notification_type,
                scheduled_at, is_read
            )
            SELECT %s, p.id, %s, %s, 'prediction_complete', NULL, FALSE
            FROM predictions p
            WHERE p.id = %s AND p.user_id = %s
            RETURNING id;
            """,
            (
                user_id,
                "Prediction complete",
                "Your plant image analysis is ready. Review the candidate result and compare it with visible symptoms.",
                prediction_id,
                user_id,
            ),
        )
        created = cursor.fetchone() is not None
        connection.commit()
        return created
    finally:
        cursor.close()
        connection.close()


def mark_notification_read(notification_id, user_id):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("""
            UPDATE notifications SET is_read = TRUE
            WHERE id = %s AND user_id = %s
            RETURNING id;
        """, (notification_id, user_id))
        updated = cursor.fetchone() is not None
        connection.commit()
        return updated
    finally:
        cursor.close()
        connection.close()


def mark_all_notifications_read(user_id):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("UPDATE notifications SET is_read = TRUE WHERE user_id = %s AND is_read = FALSE;", (user_id,))
        count = cursor.rowcount
        connection.commit()
        return count
    finally:
        cursor.close()
        connection.close()


def clear_notifications(user_id):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("DELETE FROM notifications WHERE user_id = %s;", (user_id,))
        count = cursor.rowcount
        connection.commit()
        return count
    finally:
        cursor.close()
        connection.close()


def normalize_name(value):
    if value is None:
        return ""

    return " ".join(
        value.replace("_", " ").replace("-", " ").lower().split()
    )


def get_disease_by_name(disease_name, crop_name=None):
    disease_name = (disease_name or "").strip()

    if not disease_name:
        return None

    normalized_target_disease = normalize_name(disease_name)
    normalized_crop_name = normalize_name(crop_name)

    connection = get_connection()

    try:
        cursor = connection.cursor()
        cursor.execute("""
            SELECT
                d.id,
                d.name,
                c.name AS crop_name,
                d.description
            FROM diseases d
            JOIN crops c
                ON d.crop_id = c.id
            ORDER BY d.id;
        """)

        for disease_id, db_disease_name, db_crop_name, description in cursor.fetchall():
            normalized_db_disease = normalize_name(db_disease_name)
            normalized_db_crop = normalize_name(db_crop_name)

            if normalized_crop_name and normalized_db_crop != normalized_crop_name:
                continue

            candidates = {
                normalized_db_disease,
            }

            if normalized_db_disease.startswith(f"{normalized_crop_name} "):
                candidates.add(normalized_db_disease[len(normalized_crop_name) + 1:])

            if normalized_target_disease in candidates:
                return get_disease_details(disease_id)

            if normalized_target_disease in normalized_db_disease:
                return get_disease_details(disease_id)

        return None

    finally:
        cursor.close()
        connection.close()


def get_disease_details(disease_id):
    connection = get_connection()

    try:
        cursor = connection.cursor()

        # Disease and crop
        cursor.execute("""
            SELECT
                d.id,
                d.name,
                c.name AS crop_name,
                d.description,
                d.source_url,
                d.verified,
                d.source_title,
                d.source_publisher,
                d.source_publication_date,
                d.source_accessed_at,
                d.source_supports,
                d.verification_status
            FROM diseases d
            JOIN crops c
                ON d.crop_id = c.id
            WHERE d.id = %s;
        """, (disease_id,))

        disease = cursor.fetchone()

        if not disease:
            return None
        disease_verified = is_verified_guidance_record(
            disease[5], disease[4], disease[6], disease[7], disease[9], disease[10], disease[11]
        )
        disease = tuple(disease[:5]) + (disease_verified,) + tuple(disease[6:])
        if not disease_verified:
            disease = tuple(disease[:3]) + (None, None, False) + (None,) * 6

        # Symptoms
        cursor.execute("""
            SELECT
                s.id,
                s.name,
                s.description,
                s.source_url,
                s.verified,
                s.source_title,
                s.source_publisher,
                s.source_publication_date,
                s.source_accessed_at,
                s.source_supports,
                s.verification_status
            FROM symptoms s
            JOIN disease_symptoms ds
                ON s.id = ds.symptom_id
            WHERE ds.disease_id = %s
            ORDER BY s.id;
        """, (disease_id,))

        symptoms = [row for row in cursor.fetchall() if is_verified_guidance_record(
            row[4], row[3], row[5], row[6], row[8], row[9], row[10]
        )]

        # Causes
        cursor.execute("""
            SELECT
                c.id,
                c.name,
                c.description,
                c.source_url,
                c.verified,
                c.source_title,
                c.source_publisher,
                c.source_publication_date,
                c.source_accessed_at,
                c.source_supports,
                c.verification_status
            FROM causes c
            JOIN disease_causes dc
                ON c.id = dc.cause_id
            WHERE dc.disease_id = %s
            ORDER BY c.id;
        """, (disease_id,))

        causes = [row for row in cursor.fetchall() if is_verified_guidance_record(
            row[4], row[3], row[5], row[6], row[8], row[9], row[10]
        )]

        # Prevention
        cursor.execute("""
            SELECT
                p.id,
                p.title,
                p.description,
                p.source_url,
                p.verified,
                p.source_title,
                p.source_publisher,
                p.source_publication_date,
                p.source_accessed_at,
                p.source_supports,
                p.verification_status
            FROM prevention p
            JOIN disease_prevention dp
                ON p.id = dp.prevention_id
            WHERE dp.disease_id = %s
            ORDER BY p.id;
        """, (disease_id,))

        prevention = [row for row in cursor.fetchall() if is_verified_guidance_record(
            row[4], row[3], row[5], row[6], row[8], row[9], row[10]
        )]

        # Treatments and application rates
        cursor.execute("""
            SELECT
                t.id,
                t.name,
                t.type,
                t.description,
                t.instructions,
                t.precautions,
                ar.id,
                ar.application_method,
                ar.measurement_unit,
                ar.rate,
                ar.basis,
                ar.notes,
                t.source_url,
                t.verified,
                t.source_title,
                t.source_publisher,
                t.source_publication_date,
                t.source_accessed_at,
                t.source_supports,
                t.verification_status,
                ar.source_url,
                ar.verified,
                ar.source_title,
                ar.source_publisher,
                ar.source_publication_date,
                ar.source_accessed_at,
                ar.source_supports,
                ar.verification_status,
                ar.product_formulation
            FROM treatments t
            LEFT JOIN application_rates ar
                ON t.id = ar.treatment_id
            WHERE t.disease_id = %s
            ORDER BY t.id, ar.id;
        """, (disease_id,))

        treatment_rows = []
        for row in cursor.fetchall():
            if not is_verified_guidance_record(
                row[13], row[12], row[14], row[15], row[17], row[18], row[19]
            ):
                continue
            rate_verified = (
                row[6] is not None
                and is_verified_guidance_record(
                    row[21], row[20], row[22], row[23], row[25], row[26], row[27]
                )
                and isinstance(row[28], str)
                and bool(row[28].strip())
            )
            if row[6] is not None and not rate_verified:
                row = tuple(row[:6]) + (None,) * 6 + tuple(row[12:20]) + (None,) * 9
            treatment_rows.append(row)

        return {
            "disease": disease,
            "symptoms": symptoms,
            "causes": causes,
            "prevention": prevention,
            "treatments": treatment_rows
        }

    finally:
        cursor.close()
        connection.close()


def save_prediction(
    crop_id,
    disease_id,
    confidence,
    image_url=None,
    model_version="efficientnet_v2_s",
    user_id=None,
    crop_name=None,
    confidence_tier=None,
    diagnosis_accepted=False,
    is_healthy=False,
    confidence_margin=None,
    class_id=None,
    canonical_key=None,
):
    """Save a raw model score; the legacy API accepts and returns percentages."""
    score_percentage = float(confidence)
    if not 0 <= score_percentage <= 100:
        raise ValueError("Model score percentage must be between 0 and 100")
    score_fraction = score_percentage / 100.0
    connection = get_connection()
    try:
        cursor = connection.cursor()
        if crop_id is None and disease_id is not None:
            cursor.execute("SELECT crop_id FROM diseases WHERE id = %s LIMIT 1;", (disease_id,))
            disease_crop = cursor.fetchone()
            if disease_crop is not None:
                crop_id = disease_crop[0]
        if crop_id is None and crop_name:
            crop_aliases = {
                "corn (maize)": "Corn",
                "cherry (including sour)": "Cherry",
            }
            crop_name = crop_aliases.get(crop_name.strip().lower(), crop_name)
            cursor.execute(
                "SELECT id FROM crops WHERE lower(name) = lower(%s) LIMIT 1;",
                (crop_name,),
            )
            crop_row = cursor.fetchone()
            if crop_row is None:
                raise ValueError(f"No database crop mapping exists for {crop_name!r}")
            crop_id = crop_row[0]
        if crop_id is None:
            raise ValueError("A database crop mapping is required to save prediction history")
        if user_id is None:
            user_id = ensure_default_user()

        cursor.execute(
            """
                INSERT INTO predictions
                    (user_id, crop_id, disease_id, confidence, image_url, model_version, created_at,
                     confidence_tier, diagnosis_accepted, is_healthy, confidence_margin, class_id, canonical_key)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id;
            """,
            (
                user_id,
                crop_id,
                disease_id,
                score_fraction,
                image_url,
                model_version,
                datetime.now(timezone.utc).replace(tzinfo=None),
                confidence_tier,
                bool(diagnosis_accepted),
                bool(is_healthy),
                confidence_margin,
                class_id,
                canonical_key,
            ),
        )
        prediction_id = cursor.fetchone()[0]
        connection.commit()
        return prediction_id
    finally:
        cursor.close()
        connection.close()


def get_prediction_history(user_id, limit=20):
    """Retrieve recent predictions owned by one anonymous user."""
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("""
            SELECT
                p.id,
                p.confidence,
                p.image_url,
                p.model_version,
                p.created_at,
                c.name AS crop_name,
                d.name AS disease_name,
                d.id AS disease_id,
                p.confidence_tier,
                p.diagnosis_accepted,
                p.is_healthy,
                p.confidence_margin,
                p.class_id,
                p.canonical_key
            FROM predictions p
            LEFT JOIN crops c ON p.crop_id = c.id
            LEFT JOIN diseases d ON p.disease_id = d.id
            WHERE p.user_id = %s
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT %s;
        """, (user_id, limit))

        rows = cursor.fetchall()
        history = []
        for r in rows:
            history.append({
                "id": r[0],
                "confidence": float(r[1]) * 100 if r[1] is not None else None,
                "image_url": r[2],
                "model_version": r[3],
                "created_at": r[4].isoformat() if r[4] is not None else None,
                "crop_name": r[5] or "Unknown",
                "disease_name": r[6] or "Unknown",
                "disease_id": r[7],
                "confidence_tier": r[8],
                "diagnosis_accepted": bool(r[9]),
                "is_healthy": bool(r[10]),
                "confidence_margin": r[11],
                "class_id": r[12],
                "canonical_key": r[13],
            })
        return history
    finally:
        cursor.close()
        connection.close()


def delete_prediction_history(prediction_id, user_id):
    """Delete only a record owned by this anonymous user; return its image path."""
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("""
            DELETE FROM predictions
            WHERE id = %s AND user_id = %s
            RETURNING image_url;
        """, (prediction_id, user_id))
        row = cursor.fetchone()
        connection.commit()
        return (row is not None, row[0] if row else None)
    finally:
        cursor.close()
        connection.close()


def user_owns_history_image(image_url, user_id):
    connection = get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute("""
            SELECT 1 FROM predictions WHERE image_url = %s AND user_id = %s LIMIT 1;
        """, (image_url, user_id))
        return cursor.fetchone() is not None
    finally:
        cursor.close()
        connection.close()
