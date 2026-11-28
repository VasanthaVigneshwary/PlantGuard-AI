"""Create the additive Document 2 knowledge-profile table in PostgreSQL."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from database import get_connection  # noqa: E402


def main() -> None:
    migration = ROOT / "database" / "migrations" / "20261128_document2_knowledge_profiles.sql"
    connection = get_connection()
    try:
        with connection.cursor() as cursor:
            cursor.execute(migration.read_text(encoding="utf-8"))
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
    print("Document 2 knowledge-profile table is ready; verification defaults to false.")


if __name__ == "__main__":
    main()
