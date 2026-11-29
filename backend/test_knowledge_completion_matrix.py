"""Tests for the database-derived model-class verification matrix."""

from pathlib import Path
import sys
import unittest
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND_DIR))

from export_knowledge_completion_matrix import CATEGORIES, build_rows  # noqa: E402
from audit_verified_guidance import is_frontend_calculable_rate  # noqa: E402


class KnowledgeCompletionMatrixTests(unittest.TestCase):
    def test_matrix_preserves_exact_model_labels_and_independent_categories(self):
        labels = ["Apple___Apple_scab", "Tomato___healthy"]
        missing = {
            "description": ["Tomato___healthy"],
            "symptoms": ["Apple___Apple_scab"],
            "causes": [],
            "treatments": ["Apple___Apple_scab", "Tomato___healthy"],
            "prevention": ["Tomato___healthy"],
        }
        with patch(
            "export_knowledge_completion_matrix.load_model_classes",
            return_value=labels,
        ):
            rows = build_rows({
                "classes_missing_verified_guidance": missing,
                "source_verified_rates_by_class": {"Potato___Late_blight": 1},
                "frontend_calculable_rates_by_class": {"Potato___Late_blight": 1},
            })

        self.assertEqual([row["model_class"] for row in rows], labels)
        self.assertEqual([row["crop"] for row in rows], ["Apple", "Tomato"])
        self.assertEqual([row["condition"] for row in rows], ["Apple_scab", "healthy"])
        self.assertEqual(rows[0]["description_has_verified_source"], "true")
        self.assertEqual(rows[0]["symptoms_has_verified_source"], "false")
        self.assertEqual(rows[0]["causes_has_verified_source"], "true")
        self.assertEqual(rows[1]["description_has_verified_source"], "false")
        self.assertEqual(rows[1]["treatments_has_verified_source"], "false")
        self.assertEqual(rows[0]["verified_application_rate_count"], 0)
        self.assertEqual(len(CATEGORIES), 5)

    def test_rate_matrix_distinguishes_area_rates_from_seed_rates(self):
        common = (
            "Potato___Late_blight", True,
            "https://agritech.tnau.ac.in/rate", "Rate guide",
            "Tamil Nadu Agricultural University", "2026-11-29",
            "Exact product rate", "verified", "Product 64% WP",
        )
        hectare_rate = common + ("g/ha", 2500, "per hectare")
        seed_rate = common + ("g/kg seed", 4, "per kg seed")
        self.assertTrue(is_frontend_calculable_rate(hectare_rate))
        self.assertFalse(is_frontend_calculable_rate(seed_rate))
        self.assertFalse(is_frontend_calculable_rate(common[:1] + (False,) + common[2:] + ("g/acre", 1, "per acre")))


if __name__ == "__main__":
    unittest.main()
