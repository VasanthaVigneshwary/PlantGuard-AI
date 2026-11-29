from database import get_connection

def main():
    try:
        connection = get_connection()
        try:
            cursor = connection.cursor()
            cursor.execute("SELECT current_database();")
            database_name = cursor.fetchone()[0]
        finally:
            connection.close()

        print("PostgreSQL connection successful!")
        print(f"Connected database: {database_name}")
        return 0
    except Exception as exc:
        print("Database connection failed!")
        print("Error:", exc)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
