"""Apply the additive, idempotent source-provenance migration to PostgreSQL."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from database import get_connection  # noqa: E402


def main():
    migration = ROOT / "database" / "migrations" / "20261128_verified_disease_sources.sql"
    sql = migration.read_text(encoding="utf-8")
    connection = get_connection()
    try:
        with connection.cursor() as cursor:
            cursor.execute(sql)
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
    print("Verified disease-source columns are ready; existing entries remain unverified.")


if __name__ == "__main__":
    main()
