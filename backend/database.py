import os
from pathlib import Path

import psycopg2
from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).resolve().parents[1] / ".env")

DATABASE_URL = os.getenv("DATABASE_URL")
try:
    DATABASE_CONNECT_TIMEOUT_SECONDS = int(os.getenv("DATABASE_CONNECT_TIMEOUT_SECONDS", "5"))
except ValueError as exc:
    raise RuntimeError("DATABASE_CONNECT_TIMEOUT_SECONDS must be an integer") from exc
if not 1 <= DATABASE_CONNECT_TIMEOUT_SECONDS <= 30:
    raise RuntimeError("DATABASE_CONNECT_TIMEOUT_SECONDS must be between 1 and 30")

if not DATABASE_URL:
    raise RuntimeError(
        "DATABASE_URL is not set. Configure it in the environment or local .env file."
    )


def get_connection():
    connection = psycopg2.connect(DATABASE_URL, connect_timeout=DATABASE_CONNECT_TIMEOUT_SECONDS)
    return connection
