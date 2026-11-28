"""Database-isolated checks for source-gated agricultural guidance."""
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

BACKEND_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@127.0.0.1:1/test")

from services import database_service  # noqa: E402


class VerifiedDiseaseSourceTests(unittest.TestCase):
    def test_source_must_be_reviewed_https_and_from_a_trusted_host(self):
        self.assertTrue(database_service.is_verified_agricultural_source(
            True, "https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html"
        ))
        for verified, url in (
            (False, "https://agritech.tnau.ac.in/guide"),
            (True, "http://agritech.tnau.ac.in/guide"),
            (True, "https://tnau.ac.in.attacker.example/guide"),
            (True, "https://user@agritech.tnau.ac.in/guide"),
        ):
            with self.subTest(url=url):
                self.assertFalse(database_service.is_verified_agricultural_source(verified, url))

    def test_details_exclude_unverified_facts_and_treatments(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        cursor.fetchone.return_value = (
            4, "Tomato Early Blight", "Tomato", "Reviewed description",
            "https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html", True,
        )
        source = "https://agritech.tnau.ac.in/crop_protection/tomato_diseases_2.html"
        cursor.fetchall.side_effect = [
            [(1, "Leaf spots", "Brown concentric lesions", source, True),
             (2, "Unsupported", "Unreviewed", None, False)],
            [(3, "Alternaria solani", "Causal organism", source, True)],
            [(4, "Crop sanitation", "Remove infected debris", source, True)],
            [(5, "Cultural management", "Cultural", "Sanitation", "Remove debris", "", None, None, None, None, None, None, source, True),
             (6, "Unreviewed spray", "Chemical", "Unsupported", "Unsupported", "", None, None, None, None, None, None, None, False)],
        ]
        with patch.object(database_service, "get_connection", return_value=connection):
            details = database_service.get_disease_details(4)

        self.assertEqual(details["disease"][3], "Reviewed description")
        self.assertEqual([item[0] for item in details["symptoms"]], [1])
        self.assertEqual([item[0] for item in details["causes"]], [3])
        self.assertEqual([item[0] for item in details["prevention"]], [4])
        self.assertEqual([item[0] for item in details["treatments"]], [5])
        connection.commit.assert_not_called()


if __name__ == "__main__":
    unittest.main()
