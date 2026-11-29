"""Focused contract tests for the core 38-class prediction flow."""
from __future__ import annotations

import json
import os
from io import BytesIO
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@127.0.0.1:1/test")

from main import app  # noqa: E402
from ml import predict  # noqa: E402
from routes import plant as plant_route  # noqa: E402


class CorePredictionContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.image_path = ROOT / "test_images" / "sample_leaf.jpg"
        cls.image_bytes = cls.image_path.read_bytes()

    def test_38_class_order_matches_metadata(self):
        metadata = json.loads(predict.CLASSES_JSON_PATH.read_text(encoding="utf-8"))
        classes = predict.get_class_names()
        self.assertEqual(len(classes), 38)
        self.assertEqual(classes, metadata["classes"])

    def test_supported_prediction_crops_come_from_the_38_class_list(self):
        options = predict.get_supported_crops()
        self.assertEqual(len(options), 14)
        self.assertEqual(sum(option["class_count"] for option in options), 38)
        self.assertIn({"name": "Tomato", "class_count": 10}, options)
        self.assertIn({"name": "Blueberry", "class_count": 1}, options)

    def test_preprocessing_is_nchw_float32(self):
        tensor = predict.preprocess_image(Image.new("RGB", (80, 64), (120, 80, 40)))
        self.assertEqual(tensor.shape, (1, 3, 224, 224))
        self.assertEqual(tensor.dtype, np.float32)

    def test_actual_onnx_prediction_returns_38_class_top_three_scores(self):
        result = predict.predict_disease(self.image_path, top_k=3)
        self.assertIn(result["disease"], predict.get_class_names())
        self.assertEqual(len(result["top_predictions"]), 3)
        self.assertRegex(result["class_id"], r"^class_\d{2}$")
        self.assertTrue(result["canonical_key"])
        for item in result["top_predictions"]:
            self.assertTrue(item["class"])
            self.assertTrue(item["display_name"])
            self.assertTrue(item["class_id"])
            self.assertTrue(item["canonical_key"])
            self.assertIsInstance(item["score"], float)
            self.assertEqual(item["score_type"], "uncalibrated_model_score")

    def test_document_confidence_tiers_and_single_class_threshold(self):
        class FakeSession:
            def __init__(self, probabilities):
                self.probabilities = np.asarray(probabilities, dtype=np.float32)

            def get_inputs(self):
                return [type("Input", (), {"name": "input"})()]

            def run(self, _outputs, _inputs):
                return [np.log(self.probabilities)[None, :]]

        def distribution(top_index, top_probability, second_index, second_probability):
            values = np.full(38, (1.0-top_probability-second_probability)/36, dtype=np.float32)
            values[top_index] = top_probability
            values[second_index] = second_probability
            return values

        cases = [
            (distribution(29, 0.96, 32, 0.02), "HIGH_CONFIDENCE", False, False),
            (distribution(29, 0.87, 32, 0.08), "MODERATE_AMBIGUOUS", True, False),
            (distribution(29, 0.82, 32, 0.10), "MODERATE_AMBIGUOUS", True, False),
            (distribution(29, 0.60, 32, 0.30), "MODERATE_AMBIGUOUS", True, False),
            (distribution(29, 0.44, 32, 0.35), "MODERATE_AMBIGUOUS", True, False),
            (distribution(4, 0.84, 3, 0.10), "MODERATE_AMBIGUOUS", True, False),
            (distribution(4, 0.98, 3, 0.01), "MODERATE_AMBIGUOUS", True, False),
        ]
        for probabilities, tier, uncertain, suppressed in cases:
            with self.subTest(tier=tier, top=float(probabilities.max())):
                with patch.object(predict, "get_inference_session", return_value=FakeSession(probabilities)):
                    result = predict.predict_disease(self.image_path, top_k=3)
                self.assertEqual(result["confidence_tier"], tier)
                self.assertEqual(result["is_uncertain"], uncertain)
                self.assertEqual(result["diagnosis_suppressed"], suppressed)
                self.assertEqual(result["diagnosis_accepted"], tier == "HIGH_CONFIDENCE")
                self.assertTrue(result["prediction_available"])
                self.assertFalse(result["ood_flag"])
                self.assertEqual(len(result["top_predictions"]), 3)
                if float(probabilities.max()) < 0.50:
                    self.assertEqual(result["uncertainty_warning"].split(". ")[0] + ".", "Possible prediction — please verify before taking action.")
                if float(probabilities.max()) < 0.20:
                    self.assertEqual(result["model_score_band"], "VERY_LOW_MODEL_SCORE")
                elif float(probabilities.max()) < 0.50:
                    self.assertEqual(result["model_score_band"], "LOW_MODEL_SCORE")
                if result["is_single_class_crop"]:
                    self.assertTrue(result["single_class_disclaimer"])
                    self.assertFalse(result["diagnosis_accepted"])

    def test_successful_prediction_gate_accepts_clear_supported_class(self):
        probabilities = np.full(38, 0.02 / 36, dtype=np.float32)
        probabilities[29] = 0.96
        probabilities[32] = 0.02
        probabilities /= probabilities.sum()

        class FakeSession:
            def get_inputs(self):
                return [type("Input", (), {"name": "input"})()]

            def run(self, _outputs, _inputs):
                return [np.log(probabilities)[None, :]]

        with patch.object(predict, "get_inference_session", return_value=FakeSession()):
            result = predict.predict_disease(self.image_path, top_k=3)

        self.assertEqual(result["disease"], "Tomato___Early_blight")
        self.assertEqual(result["confidence_tier"], "HIGH_CONFIDENCE")
        self.assertEqual(result["diagnosis_action"], "ACCEPT_PREDICTION")
        self.assertTrue(result["diagnosis_accepted"])
        self.assertFalse(result["diagnosis_suppressed"])
        self.assertEqual(len(result["top_predictions"]), 3)

    def test_low_score_candidate_is_displayed_without_confirming_diagnosis(self):
        probabilities = np.full(38, 0.06 / 36, dtype=np.float32)
        probabilities[29] = 0.84
        probabilities[32] = 0.10
        probabilities /= probabilities.sum()

        class FakeSession:
            def get_inputs(self):
                return [type("Input", (), {"name": "input"})()]

            def run(self, _outputs, _inputs):
                return [np.log(probabilities)[None, :]]

        with patch.object(predict, "get_inference_session", return_value=FakeSession()):
            result = predict.predict_disease(self.image_path, top_k=3)

        self.assertEqual(result["disease"], "Tomato___Early_blight")
        self.assertEqual(result["confidence_tier"], "MODERATE_AMBIGUOUS")
        self.assertEqual(result["model_score_band"], "HIGHER_MODEL_SCORE")
        self.assertEqual(result["diagnosis_action"], "DISPLAY_CANDIDATE")
        self.assertFalse(result["diagnosis_accepted"])
        self.assertTrue(result["prediction_available"])
        self.assertFalse(result["diagnosis_suppressed"])
        self.assertTrue(result["is_uncertain"])

    def test_crop_selection_masks_top_predictions_and_marks_conditional_scores(self):
        probabilities = np.full(38, 0.001, dtype=np.float32)
        probabilities[29] = 0.70
        probabilities[30] = 0.15
        probabilities[31] = 0.05
        probabilities[32] = 0.04
        probabilities[28] = 0.03
        probabilities /= probabilities.sum()

        class FakeSession:
            def get_inputs(self):
                return [type("Input", (), {"name": "input"})()]

            def run(self, _outputs, _inputs):
                return [np.log(probabilities)[None, :]]

        with patch.object(predict, "get_inference_session", return_value=FakeSession()):
            result = predict.predict_disease(self.image_path, top_k=3, crop="Tomato")

        self.assertTrue(result["crop_masked"])
        self.assertEqual(result["selected_crop"], "Tomato")
        self.assertEqual(result["candidate_count"], 10)
        self.assertEqual(len(result["top_predictions"]), 3)
        self.assertTrue(all(item["crop"] == "Tomato" for item in result["top_predictions"]))
        self.assertTrue(all(item["score_type"] == "uncalibrated_crop_conditional_score" for item in result["top_predictions"]))
        self.assertAlmostEqual(sum(item["global_model_score"] for item in result["top_predictions"]), 89.8, delta=0.1)
        self.assertEqual(result["score_type"], "uncalibrated_global_model_score_for_selected_crop")
        self.assertGreater(sum(item["score"] for item in result["top_predictions"]), 80.0)
        self.assertLess(sum(item["score"] for item in result["top_predictions"]), 100.0)
        self.assertEqual(result["confidence_tier"], "MODERATE_AMBIGUOUS")
        self.assertEqual(result["model_score_band"], "MODERATE_MODEL_SCORE")
        self.assertLess(result["selected_crop_model_mass"], 1.0)

    def test_single_class_crop_mask_never_claims_a_confident_diagnosis(self):
        probabilities = np.full(38, 0.001, dtype=np.float32)
        probabilities[4] = 0.962
        probabilities /= probabilities.sum()

        class FakeSession:
            def get_inputs(self):
                return [type("Input", (), {"name": "input"})()]

            def run(self, _outputs, _inputs):
                return [np.log(probabilities)[None, :]]

        with patch.object(predict, "get_inference_session", return_value=FakeSession()):
            result = predict.predict_disease(self.image_path, top_k=3, crop="Blueberry")

        self.assertEqual(result["candidate_count"], 1)
        self.assertEqual(len(result["top_predictions"]), 1)
        self.assertEqual(result["top_predictions"][0]["crop"], "Blueberry")
        self.assertEqual(result["confidence_tier"], "MODERATE_AMBIGUOUS")
        self.assertFalse(result["diagnosis_accepted"])

    def test_every_single_class_crop_still_returns_its_candidate(self):
        class FakeSession:
            def get_inputs(self):
                return [type("Input", (), {"name": "input"})()]

            def run(self, _outputs, _inputs):
                return [np.zeros((1, 38), dtype=np.float32)]

        for crop_name in ("Blueberry", "Orange", "Soybean"):
            with self.subTest(crop=crop_name), patch.object(predict, "get_inference_session", return_value=FakeSession()):
                result = predict.predict_disease(self.image_path, top_k=3, crop=crop_name)
            self.assertTrue(result["prediction_available"])
            self.assertFalse(result["diagnosis_suppressed"])
            self.assertFalse(result["diagnosis_accepted"])
            self.assertEqual(result["model_score_band"], "VERY_LOW_MODEL_SCORE")
            self.assertEqual(len(result["top_predictions"]), 1)
            self.assertEqual(result["crop"], crop_name)

    def test_crop_mask_does_not_inflate_global_confidence_or_accept_wrong_crop(self):
        probabilities = np.full(38, 0.001, dtype=np.float32)
        probabilities[8] = 0.70  # Model strongly favors corn.
        probabilities[29] = 0.08  # Tomato early blight is small globally.
        probabilities[30] = 0.04
        probabilities[31] = 0.03
        probabilities[32] = 0.02
        probabilities[28] = 0.02
        probabilities /= probabilities.sum()

        class FakeSession:
            def get_inputs(self):
                return [type("Input", (), {"name": "input"})()]

            def run(self, _outputs, _inputs):
                return [np.log(probabilities)[None, :]]

        with patch.object(predict, "get_inference_session", return_value=FakeSession()):
            result = predict.predict_disease(self.image_path, top_k=3, crop="Tomato")

        self.assertEqual(result["crop"], "Tomato")
        self.assertEqual(result["candidate_score_type"], "uncalibrated_crop_conditional_score")
        self.assertGreater(result["candidate_score"], result["confidence"])
        self.assertLess(result["confidence"], 10.0)
        self.assertEqual(result["confidence_tier"], "MODERATE_AMBIGUOUS")
        self.assertFalse(result["diagnosis_accepted"])
        self.assertFalse(result["diagnosis_suppressed"])

    def test_low_model_score_sets_uncertain_without_claiming_calibration(self):
        class FakeSession:
            def get_inputs(self):
                return [type("Input", (), {"name": "input"})()]

            def run(self, _outputs, _inputs):
                return [np.zeros((1, 38), dtype=np.float32)]

        with patch.object(predict, "get_inference_session", return_value=FakeSession()), \
             patch.object(predict, "get_uncertainty_score_threshold", return_value=0.80):
            result = predict.predict_disease(self.image_path, top_k=3)
        self.assertTrue(result["uncertain"])
        self.assertTrue(result["is_uncertain"])
        self.assertIn("not a calibrated probability", result["uncertainty_warning"])

    def test_invalid_small_blank_and_near_black_uploads_are_4xx(self):
        cases = [("not-image.png", b"not an image"), ("oversized.png", b"x" * (10 * 1024 * 1024 + 1))]
        for name, size, color in [
            ("small.png", (63, 64), (120, 140, 100)),
            ("blank.png", (64, 64), (120, 120, 120)),
            ("black.png", (64, 64), (0, 0, 0)),
        ]:
            stream = BytesIO()
            Image.new("RGB", size, color).save(stream, format="PNG")
            cases.append((name, stream.getvalue()))
        with patch("routes.plant.predict_disease") as inference:
            for name, contents in cases:
                response = self.client.post("/api/upload", files={"file": (name, contents, "image/png")})
                self.assertEqual(response.status_code, 400, name)
                self.assertTrue(response.json().get("detail"), name)
            inference.assert_not_called()

    def test_upload_response_keeps_legacy_fields_and_adds_score_and_top_three_schema(self):
        top_predictions = [
            {"class": f"class-{i}", "display_name": f"Display {i}", "crop": "Crop", "condition": "Condition",
             "score": 90.0-i, "score_type": "uncalibrated_model_score", "confidence": 90.0-i}
            for i in range(3)
        ]
        result = {"disease":"Apple___Apple_scab", "crop":"Apple", "condition":"Apple scab",
                  "is_healthy":False, "is_uncertain":True, "uncertain":True, "confidence":91.0,
                  "prediction_available":True, "model_score_band":"HIGHER_MODEL_SCORE",
                  "status":"Uncertain", "uncertainty_warning":"Uncalibrated model score",
                  "top_predictions":top_predictions}
        with (
            patch("routes.plant.predict_disease", return_value=result) as inference,
            patch("routes.plant.get_disease_details_by_prediction", return_value=None),
            patch("routes.plant.save_prediction", return_value=None),
            patch.object(Path, "write_bytes", autospec=True),
        ):
            response = self.client.post("/api/upload", files={"file": ("leaf.jpg", self.image_bytes, "image/jpeg")})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["prediction"], "Apple___Apple_scab")
        self.assertEqual(body["confidence"], 91.0)
        self.assertEqual(body["score"], 91.0)
        self.assertEqual(body["score_type"], "uncalibrated_model_score")
        self.assertTrue(body["uncertain"])
        self.assertTrue(body["is_uncertain"])
        self.assertEqual(len(body["top_predictions"]), 3)
        self.assertEqual(len(body["top_k_candidates"]), 3)
        inference.assert_called_once()
        self.assertEqual(inference.call_args.kwargs.get("top_k"), 3)

    def test_upload_response_adds_document_handshake_and_withholds_ambiguous_guidance(self):
        fake_result = {
            "disease": "Tomato___Early_blight", "class_id": "class_29",
            "canonical_key": "tomato_early_blight", "crop": "Tomato",
            "condition": "Early blight", "is_healthy": False,
            "is_single_class_crop": False, "is_uncertain": True,
            "confidence": 60.0, "confidence_margin": 0.3,
            "confidence_tier": "MODERATE_AMBIGUOUS",
            "diagnosis_action": "DISPLAY_CANDIDATE",
            "diagnosis_accepted": False, "diagnosis_suppressed": False,
            "ood_flag": False, "status": "Moderate confidence result. Consider verifying the symptoms.",
            "uncertainty_warning": "Please re-take a closer photo.",
            "top_predictions": [{
                "class_id": "class_29", "canonical_key": "tomato_early_blight",
                "class": "Tomato___Early_blight", "display_name": "Tomato — Early blight",
                "crop": "Tomato", "condition": "Early blight", "score": 60.0,
                "confidence": 60.0, "score_type": "uncalibrated_model_score",
            }],
        }
        disease_data = {
            "disease": (7, "Tomato Early Blight", "Tomato", "Should be hidden", "https://ag.example.edu", True),
            "symptoms": [(1, "Spots", "Spot details", "https://ag.example.edu", True)],
            "causes": [(2, "Fungus", "Cause details", "https://ag.example.edu", True)],
            "prevention": [(3, "Rotate", "Prevention details", "https://ag.example.edu", True)],
            "treatments": [(4, "Treatment", "Fungicide", "Treatment details", "Apply", None,
                            None, None, None, None, None, None, "https://ag.example.edu", True)],
        }
        with (
            patch("routes.plant.predict_disease", return_value=fake_result),
            patch("routes.plant.get_disease_details_by_prediction", return_value=disease_data),
            patch("routes.plant.save_prediction", return_value=None),
            patch.object(Path, "write_bytes", autospec=True),
        ):
            response = self.client.post("/api/upload", files={"file": ("leaf.jpg", self.image_bytes, "image/jpeg")})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["prediction"], "Tomato___Early_blight")
        self.assertEqual(body["class_id"], "class_29")
        self.assertEqual(body["canonical_key"], "tomato_early_blight")
        self.assertEqual(body["confidence_analysis"]["confidence_tier"], "MODERATE_AMBIGUOUS")
        self.assertEqual(body["diagnosis_action"], "DISPLAY_CANDIDATE")
        self.assertFalse(body["diagnosis_accepted"])
        self.assertIsNone(body["disease"]["description"])
        self.assertEqual(body["symptoms"], [])
        self.assertEqual(body["causes"], [])
        self.assertEqual(body["treatments"], [])
        self.assertEqual(body["prevention"], [])
        self.assertEqual(body["top_k_candidates"][0]["canonical_key"], "tomato_early_blight")

    def test_real_upload_api_returns_uncalibrated_top_three(self):
        with (
            patch("routes.plant.get_disease_details_by_prediction", return_value=None),
            patch("routes.plant.save_prediction", return_value=None),
            patch.object(Path, "write_bytes", autospec=True),
        ):
            response = self.client.post("/api/upload", files={"file": ("leaf.jpg", self.image_bytes, "image/jpeg")})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(len(body["top_predictions"]), 3)
        self.assertEqual(body["score_type"], "uncalibrated_model_score")
        self.assertIn(body["prediction"], predict.get_class_names())
        for item in body["top_predictions"]:
            self.assertTrue({"class", "display_name", "score"} <= item.keys())
            self.assertEqual(item["score_type"], "uncalibrated_model_score")


if __name__ == "__main__":
    unittest.main()
