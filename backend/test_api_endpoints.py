"""Database-isolated tests for the plant upload API."""

import os
from datetime import datetime
from io import BytesIO
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@127.0.0.1:1/test")

from main import app, get_disease  # noqa: E402
from routes.plant import localize_disease_payload, lookup_disease_knowledge  # noqa: E402
from services import database_service  # noqa: E402


class PlantApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.image_bytes = (PROJECT_ROOT / "test_images" / "sample_leaf.jpg").read_bytes()
        self.session_headers = {"X-Anonymous-User-ID": "93f2b4dd-1f62-4a9e-85c1-1b92046d4ae2"}

    def test_knowledge_lookup_failure_is_optional_and_explicit(self):
        with patch("routes.plant.get_disease_details_by_prediction", side_effect=RuntimeError("db offline")):
            disease_data, status = lookup_disease_knowledge("Apple___Apple_scab")
        self.assertIsNone(disease_data)
        self.assertEqual(status, "unavailable")

    def test_knowledge_lookup_rejects_cross_crop_records(self):
        mismatched_record = {"disease": (7, "Potato Early Blight", "Potato", None, None, False)}
        with patch("routes.plant.get_disease_details_by_prediction", return_value=mismatched_record):
            disease_data, status = lookup_disease_knowledge("Tomato___Early_blight", "Tomato")
        self.assertIsNone(disease_data)
        self.assertEqual(status, "crop_mismatch")

    def test_knowledge_lookup_accepts_model_crop_aliases(self):
        matched_record = {"disease": (7, "Tomato Early Blight", "Tomato", None, None, False)}
        with patch("routes.plant.get_disease_details_by_prediction", return_value=matched_record):
            disease_data, status = lookup_disease_knowledge("Tomato___Early_blight", "Tomato")
        self.assertIs(disease_data, matched_record)
        self.assertEqual(status, "available")

    def test_missing_verified_knowledge_is_distinct_from_lookup_failure(self):
        with patch("routes.plant.get_disease_details_by_prediction", return_value=None):
            disease_data, status = lookup_disease_knowledge("Apple___Apple_scab")
        self.assertIsNone(disease_data)
        self.assertEqual(status, "no_verified_record")

    def test_health_route(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("Plant Guard AI", response.json()["message"])

    def test_chat_returns_claim_specific_verified_source_citations(self):
        verified_source = (
            "https://agritech.tnau.ac.in/crop_protection/tomato_diseases.html",
            True,
            "Tomato disease management",
            "Tamil Nadu Agricultural University",
            None,
            "2026-11-29",
            "Symptoms of Tomato Early Blight",
            "verified",
        )
        disease = (1, "Tomato Early Blight", "Tomato", "Description", *verified_source[:1], True, *verified_source[2:])
        symptom = (2, "Leaf spots", "Dark spots on older leaves", *verified_source)
        knowledge = {
            "disease": disease,
            "symptoms": [symptom],
            "causes": [],
            "treatments": [],
            "prevention": [],
        }

        with patch("routes.plant.get_disease_details", return_value=knowledge):
            response = self.client.post("/api/chat", json={
                "message": "What are the symptoms?",
                "disease_id": 1,
                "language": "en",
            })

        self.assertEqual(response.status_code, 200)
        sources = response.json()["sources"]
        self.assertEqual(len(sources), 1)
        self.assertEqual(sources[0]["title"], "Tomato disease management")
        self.assertEqual(sources[0]["supports"], "Symptoms of Tomato Early Blight")

    def test_chat_does_not_calculate_from_unverified_application_rate(self):
        disease = (1, "Tomato Early Blight", "Tomato", "Description", None, False, None, None, None, None, None, None)
        treatment = (
            3, "Example product", "chemical", "Guidance", "Follow label", "Precautions",
            4, "Foliar spray", "kg/acre", 1.5, "per acre", None,
            "https://agritech.tnau.ac.in/treatment.html", True,
            "Treatment guidance", "Tamil Nadu Agricultural University", None, "2026-11-29",
            "Treatment information", "verified",
            "https://agritech.tnau.ac.in/rate.html", False,
            "Application rate", "Tamil Nadu Agricultural University", None, "2026-11-29",
            "Rate information", "unverified", "Example 75 WP",
        )
        knowledge = {
            "disease": disease,
            "symptoms": [],
            "causes": [],
            "treatments": [treatment],
            "prevention": [],
        }

        with patch("routes.plant.get_disease_details", return_value=knowledge):
            response = self.client.post("/api/chat", json={
                "message": "How much treatment for 2 acres?",
                "disease_id": 1,
                "diagnosis_accepted": True,
                "language": "en",
            })

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("does not include a usable acreage-based application rate", payload["response"])
        self.assertNotIn("1.5", payload["response"])
        self.assertEqual(payload["sources"], [])

    def test_chat_blocks_dosage_for_unconfirmed_model_candidate(self):
        with patch("routes.plant.get_disease_details", return_value=None):
            response = self.client.post("/api/chat", json={
                "message": "How much treatment for 2 acres?",
                "disease_id": 7,
                "diagnosis_accepted": False,
                "language": "en",
            })

        self.assertEqual(response.status_code, 200)
        self.assertIn("candidate is unconfirmed", response.json()["response"])
        self.assertEqual(response.json()["sources"], [])

    def test_chat_converts_acres_for_verified_per_hectare_label_rate(self):
        disease = (4, "Potato Late Blight", "Potato", None, None, False, None, None, None, None, None, None)
        label_url = "https://ppqs.gov.in/sites/default/files/metalaxyl-m_4_mancozeb_64_wp93fsyngenta_india_limited_1.pdf"
        treatment = (
            9, "Metalaxyl-M 4% + Mancozeb 64% WP", "Chemical fungicide (label-specific)",
            "Official label-specific use", "Foliar spray", "Follow the current label",
            31, "Foliar spray", "g/ha", 2500, "per hectare",
            "500-1,000 L water/ha; 24-hour re-entry; 24-day pre-harvest interval; maximum two applications.",
            label_url, True, "Primary Package Label: Metalaxyl-M 4% + Mancozeb 64% WP",
            "CIB&RC / PPQS, Government of India", None, "2026-11-29",
            "Treatment label for potato late blight", "verified",
            label_url, True, "Primary Package Label: Metalaxyl-M 4% + Mancozeb 64% WP",
            "CIB&RC / PPQS, Government of India", None, "2026-11-29",
            "2,500 g/ha formulation rate for potato late blight", "verified",
            "Metalaxyl-M 4% + Mancozeb 64% WP",
        )
        knowledge = {
            "disease": disease,
            "symptoms": [],
            "causes": [],
            "treatments": [treatment],
            "prevention": [],
        }

        with patch("routes.plant.get_disease_details", return_value=knowledge):
            response = self.client.post("/api/chat", json={
                "message": "How much for 2 acres?",
                "disease_id": 4,
                "diagnosis_accepted": True,
                "language": "en",
            })
            hectare_response = self.client.post("/api/chat", json={
                "message": "How much product for 1 hectare?",
                "disease_id": 4,
                "diagnosis_accepted": True,
                "language": "en",
            })

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("2500 g/ha", payload["response"])
        self.assertIn("2 acres (0.81 hectares)", payload["response"])
        self.assertIn("2023.43 g", payload["response"])
        self.assertIn("24-day pre-harvest interval", payload["response"])
        self.assertEqual(payload["sources"][0]["url"], label_url)
        self.assertEqual(hectare_response.status_code, 200)
        self.assertIn("For 1 hectare", hectare_response.json()["response"])
        self.assertIn("2500.00 g", hectare_response.json()["response"])

    def test_cors_allows_local_frontend_and_rejects_arbitrary_vercel_origin(self):
        allowed = self.client.options(
            "/api/upload",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(allowed.headers.get("access-control-allow-origin"), "http://localhost:3000")

        disallowed = self.client.options(
            "/api/upload",
            headers={
                "Origin": "https://attacker.vercel.app",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertNotEqual(disallowed.headers.get("access-control-allow-origin"), "https://attacker.vercel.app")

    def test_empty_upload_is_rejected(self):
        response = self.client.post("/api/upload", files={"file": ("empty.jpg", b"", "image/jpeg")})
        self.assertEqual(response.status_code, 400)

    def test_corrupted_upload_is_rejected_before_inference(self):
        with patch("routes.plant.predict_disease") as predict:
            response = self.client.post(
                "/api/upload", files={"file": ("broken.jpg", b"not an image", "image/jpeg")}
            )
        self.assertEqual(response.status_code, 400)
        predict.assert_not_called()

    def test_low_detail_upload_gets_actionable_client_error(self):
        image_buffer = BytesIO()
        Image.new("RGB", (64, 64), (128, 128, 128)).save(image_buffer, format="PNG")
        response = self.client.post(
            "/api/upload",
            files={"file": ("low-detail.png", image_buffer.getvalue(), "image/png")},
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("too little visual contrast", response.json()["detail"])

    def test_prediction_without_knowledge_record_is_honest_and_saved(self):
        seen_temp_paths = []

        def predict(temp_path, **kwargs):
            path = Path(temp_path)
            self.assertTrue(path.is_file())
            seen_temp_paths.append(path)
            return {
                "disease": "Apple___Apple_scab",
                "crop": "Apple",
                "condition": "Apple scab",
                "is_healthy": False,
                "confidence": 90.35,
                "status": "Uncalibrated model score",
                "uncertainty_warning": "Uncalibrated score",
                "top_predictions": [],
            }

        with (
            patch("routes.plant.predict_disease", side_effect=predict),
            patch("routes.plant.get_disease_details_by_prediction", return_value=None),
            patch("routes.plant.save_prediction", return_value=17) as save_prediction,
            patch("routes.plant.ensure_anonymous_user", return_value=9),
            patch("routes.plant.create_prediction_notification", return_value=True) as create_notification,
        ):
            response = self.client.post(
                "/api/upload",
                files={"file": ("leaf.jpg", self.image_bytes, "image/jpeg")},
                headers=self.session_headers,
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["prediction"], "Apple___Apple_scab")
        self.assertIsNone(body["disease"]["description"])
        self.assertEqual(body["symptoms"], [])
        self.assertTrue(body["history_saved"])
        self.assertEqual(body["prediction_id"], 17)
        self.assertFalse(body["is_uncertain"])
        save_prediction.assert_called_once()
        create_notification.assert_called_once_with(9, 17)
        self.assertEqual(save_prediction.call_args.kwargs["crop_name"], "Apple")
        self.assertIsNone(save_prediction.call_args.kwargs["disease_id"])
        self.assertRegex(
            save_prediction.call_args.kwargs["image_url"],
            r"^/api/history/images/[0-9a-f]{32}\.jpg$",
        )
        self.assertTrue(all(not path.exists() for path in seen_temp_paths))

    def test_prediction_without_browser_storage_still_runs_without_shared_history(self):
        prediction = {
            "disease": "Apple___Apple_scab", "crop": "Apple", "condition": "Apple scab",
            "is_healthy": False, "confidence": 76.2, "status": "Uncalibrated model score",
            "top_predictions": [],
        }
        with (
            patch("routes.plant.predict_disease", return_value=prediction),
            patch("routes.plant.get_disease_details_by_prediction", return_value=None),
            patch("routes.plant.save_prediction") as save_prediction,
        ):
            response = self.client.post("/api/upload", files={"file": ("leaf.jpg", self.image_bytes, "image/jpeg")})
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["history_saved"])
        self.assertIn("anonymous history storage", response.json()["history_warning"])
        save_prediction.assert_not_called()

    def test_upload_rejects_malformed_anonymous_identity_before_inference(self):
        with patch("routes.plant.predict_disease") as predict:
            response = self.client.post(
                "/api/upload",
                files={"file": ("leaf.jpg", self.image_bytes, "image/jpeg")},
                headers={"X-Anonymous-User-ID": "not-a-uuid"},
            )
        self.assertEqual(response.status_code, 400)
        predict.assert_not_called()

    def test_separate_real_uploads_are_inferred_from_their_own_image_bytes(self):
        image_paths = (
            PROJECT_ROOT / "test_images" / "sample_leaf.jpg",
            BACKEND_DIR / "uploads" / "leaf-spot-fungus-920x518.webp",
        )
        image_bytes = [path.read_bytes() for path in image_paths]
        self.assertNotEqual(image_bytes[0], image_bytes[1])

        with (
            patch("routes.plant.get_disease_details_by_prediction", return_value=None),
            patch("routes.plant.save_prediction", return_value=1),
            patch("routes.plant.ensure_anonymous_user", return_value=9),
            patch("routes.plant.create_prediction_notification", return_value=True),
        ):
            responses = [
                self.client.post(
                    "/api/upload",
                    files={"file": (path.name, contents, "application/octet-stream")},
                    headers=self.session_headers,
                )
                for path, contents in zip(image_paths, image_bytes)
            ]

        self.assertEqual([response.status_code for response in responses], [200, 200])
        predictions = [response.json()["prediction"] for response in responses]
        self.assertEqual(predictions, ["Apple___Apple_scab", "Tomato___Early_blight"])

    def test_knowledge_database_failure_preserves_prediction(self):
        with (
            patch(
                "routes.plant.predict_disease",
                return_value={
                    "disease": "Apple___Apple_scab",
                    "crop": "Apple",
                    "condition": "Apple scab",
                    "is_healthy": False,
                    "confidence": 90.35,
                    "status": "Uncalibrated model score",
                    "top_predictions": [],
                },
            ),
            patch("routes.plant.get_disease_details_by_prediction", side_effect=RuntimeError("db offline")),
        ):
            response = self.client.post(
                "/api/upload",
                files={"file": ("leaf.jpg", self.image_bytes, "image/jpeg")},
            )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["prediction"], "Apple___Apple_scab")
        self.assertEqual(payload["knowledge_status"], "unavailable")
        self.assertIsNone(payload["disease"]["description"])
        self.assertEqual(payload["symptoms"], [])

    def test_model_error_does_not_expose_server_path(self):
        private_path = "D:/private/server/model/path"
        with patch("routes.plant.predict_disease", side_effect=FileNotFoundError(private_path)):
            response = self.client.post(
                "/api/upload",
                files={"file": ("leaf.jpg", self.image_bytes, "image/jpeg")},
            )
        self.assertEqual(response.status_code, 500)
        self.assertNotIn(private_path, response.text)

    def test_history_save_failure_is_reported_without_claiming_success(self):
        prediction = {
            "disease": "Apple___Apple_scab",
            "crop": "Apple",
            "condition": "Apple scab",
            "is_healthy": False,
            "confidence": 90.35,
            "status": "Uncalibrated model score",
            "uncertainty_warning": "Uncalibrated score",
            "top_predictions": [],
        }
        with (
            patch("routes.plant.predict_disease", return_value=prediction),
            patch("routes.plant.get_disease_details_by_prediction", return_value=None),
            patch("routes.plant.save_prediction", side_effect=RuntimeError("database write failed")),
            patch("routes.plant.ensure_anonymous_user", return_value=9),
            patch("routes.plant.create_prediction_notification") as create_notification,
        ):
            response = self.client.post(
                "/api/upload",
                files={"file": ("leaf.jpg", self.image_bytes, "image/jpeg")},
                headers=self.session_headers,
            )
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["history_saved"])
        self.assertIsNone(response.json()["prediction_id"])
        self.assertTrue(response.json()["history_warning"])
        create_notification.assert_not_called()

    def test_empty_history_response(self):
        with (
            patch("routes.plant.find_anonymous_user", return_value=9),
            patch("routes.plant.get_prediction_history", return_value=[]) as get_history,
        ):
            response = self.client.get("/api/history", headers=self.session_headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"count": 0, "history": []})
        get_history.assert_called_once_with(user_id=9, limit=20)

    def test_history_requires_anonymous_owner_and_rejects_invalid_id(self):
        self.assertEqual(self.client.get("/api/history").status_code, 428)
        response = self.client.get("/api/history", headers={"X-Anonymous-User-ID": "predictable"})
        self.assertEqual(response.status_code, 400)

    def test_empty_notifications_stay_empty(self):
        with (
            patch("routes.plant.find_anonymous_user", return_value=9),
            patch("routes.plant.get_notification_records", return_value=[]) as get_notifications,
        ):
            response = self.client.get("/api/notifications", headers=self.session_headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"count": 0, "notifications": []})
        get_notifications.assert_called_once_with(9, "en")

    def test_notification_copy_uses_selected_language(self):
        with (
            patch("routes.plant.find_anonymous_user", return_value=9),
            patch("routes.plant.get_notification_records", return_value=[]) as get_notifications,
        ):
            response = self.client.get("/api/notifications?language=ta", headers=self.session_headers)
        self.assertEqual(response.status_code, 200)
        get_notifications.assert_called_once_with(9, "ta")

    def test_history_delete_is_owner_scoped(self):
        with (
            patch("routes.plant.find_anonymous_user", return_value=9),
            patch("routes.plant.delete_prediction_history", return_value=(False, None)) as delete_record,
        ):
            response = self.client.delete("/api/history/123", headers=self.session_headers)
        self.assertEqual(response.status_code, 404)
        delete_record.assert_called_once_with(123, 9)

    def test_history_delete_returns_deleted_id_for_owner(self):
        with (
            patch("routes.plant.find_anonymous_user", return_value=9),
            patch("routes.plant.delete_prediction_history", return_value=(True, None)) as delete_record,
        ):
            response = self.client.delete("/api/history/123", headers=self.session_headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"success": True, "id": 123})
        delete_record.assert_called_once_with(123, 9)

    def test_history_delete_without_anonymous_session_is_not_performed(self):
        with (
            patch("routes.plant.find_anonymous_user", return_value=None),
            patch("routes.plant.delete_prediction_history") as delete_record,
        ):
            response = self.client.delete("/api/history/123")
        self.assertEqual(response.status_code, 428)
        delete_record.assert_not_called()

    def test_history_delete_database_query_is_scoped_to_record_and_owner(self):
        cursor = Mock()
        cursor.fetchone.return_value = ("/api/history/images/0123456789abcdef0123456789abcdef.jpg",)
        connection = Mock()
        connection.cursor.return_value = cursor
        with patch.object(database_service, "get_connection", return_value=connection):
            deleted, image_url = database_service.delete_prediction_history(123, 9)
        self.assertTrue(deleted)
        self.assertEqual(image_url, cursor.fetchone.return_value[0])
        sql, parameters = cursor.execute.call_args.args
        self.assertIn("WHERE id = %s AND user_id = %s", sql)
        self.assertEqual(parameters, (123, 9))
        connection.commit.assert_called_once_with()

    def test_history_delete_database_miss_reports_no_deletion(self):
        cursor = Mock()
        cursor.fetchone.return_value = None
        connection = Mock()
        connection.cursor.return_value = cursor
        with patch.object(database_service, "get_connection", return_value=connection):
            deleted, image_url = database_service.delete_prediction_history(123, 9)
        self.assertFalse(deleted)
        self.assertIsNone(image_url)
        connection.commit.assert_called_once_with()

    def test_notification_read_actions_are_owner_scoped(self):
        with (
            patch("routes.plant.find_anonymous_user", return_value=9),
            patch("routes.plant.mark_notification_read", return_value=True) as mark_one,
            patch("routes.plant.mark_all_notifications_read", return_value=2) as mark_all,
            patch("routes.plant.clear_notifications", return_value=3) as clear_all,
        ):
            one = self.client.patch("/api/notifications/12/read", headers=self.session_headers)
            all_read = self.client.post("/api/notifications/read-all", headers=self.session_headers)
            cleared = self.client.delete("/api/notifications", headers=self.session_headers)
        self.assertEqual(one.status_code, 200)
        self.assertEqual(all_read.json()["updated"], 2)
        self.assertEqual(cleared.json()["deleted"], 3)
        mark_one.assert_called_once_with(12, 9)
        mark_all.assert_called_once_with(9)
        clear_all.assert_called_once_with(9)

    def test_history_image_requires_an_owned_record(self):
        with (
            patch("routes.plant.find_anonymous_user", return_value=9),
            patch("routes.plant.user_owns_history_image", return_value=False) as owns_image,
        ):
            response = self.client.get(
                "/api/history/images/0123456789abcdef0123456789abcdef.jpg",
                headers=self.session_headers,
            )
        self.assertEqual(response.status_code, 404)
        owns_image.assert_called_once_with("/api/history/images/0123456789abcdef0123456789abcdef.jpg", 9)


class PredictionPersistenceTests(unittest.TestCase):
    def test_percentage_score_is_stored_as_fraction_and_crop_is_resolved(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        cursor.fetchone.side_effect = [(8,), (24,)]

        with (
            patch.object(database_service, "get_connection", return_value=connection),
            patch.object(database_service, "ensure_default_user", return_value=3),
        ):
            prediction_id = database_service.save_prediction(
                crop_id=None,
                crop_name="Apple",
                disease_id=None,
                confidence=90.35,
                confidence_tier="HIGH_CONFIDENCE",
                diagnosis_accepted=True,
                is_healthy=False,
                confidence_margin=0.35,
                class_id="class_00",
                canonical_key="apple_scab",
            )

        self.assertEqual(prediction_id, 24)
        self.assertEqual(cursor.execute.call_args_list[0].args[1], ("Apple",))
        insert_values = cursor.execute.call_args_list[1].args[1]
        self.assertEqual(insert_values[:4], (3, 8, None, 0.9035))
        self.assertEqual(insert_values[7:13], ("HIGH_CONFIDENCE", True, False, 0.35, "class_00", "apple_scab"))
        connection.commit.assert_called_once()

    def test_history_returns_persisted_uncertainty_metadata(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        cursor.fetchall.return_value = [(
            35, 0.4332, "/api/history/images/example.jpg", "efficientnet_v2_s",
            datetime(2026, 11, 29), "Corn", "Corn Gray Leaf Spot", 7,
            "LOW_CONFIDENCE_OOD", False, False, 0.0675, "class_07", "corn_gray_leaf_spot",
        )]

        with patch.object(database_service, "get_connection", return_value=connection):
            history = database_service.get_prediction_history(user_id=9)

        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["confidence"], 43.32)
        self.assertEqual(history[0]["confidence_tier"], "LOW_CONFIDENCE_OOD")
        self.assertFalse(history[0]["diagnosis_accepted"])
        self.assertEqual(history[0]["class_id"], "class_07")

    def test_known_disease_uses_its_database_crop_mapping(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        cursor.fetchone.side_effect = [(12,), (25,)]

        with (
            patch.object(database_service, "get_connection", return_value=connection),
            patch.object(database_service, "ensure_default_user", return_value=3),
        ):
            database_service.save_prediction(
                crop_id=None,
                crop_name="Corn (maize)",
                disease_id=41,
                confidence=70,
            )

        self.assertEqual(cursor.execute.call_args_list[0].args[1], (41,))
        insert_values = cursor.execute.call_args_list[1].args[1]
        self.assertEqual(insert_values[1], 12)


class ApplicationRateVerificationTests(unittest.TestCase):
    def test_rate_requires_explicit_verification_marker_and_https_source(self):
        self.assertTrue(
            database_service._has_verified_rate_source(
                "Product/formulation: Mancozeb 75% WP; [verified]; Source: https://agritech.tnau.ac.in/guidance"
            )
        )
        self.assertFalse(database_service._has_verified_rate_source("Source: TNAU Agritech Portal"))
        self.assertFalse(
            database_service._has_verified_rate_source(
                "Product/formulation: Mancozeb 75% WP; [verified]; Source: http://agritech.tnau.ac.in/guidance"
            )
        )
        self.assertFalse(
            database_service._has_verified_rate_source(
                "[verified]; Source: https://agritech.tnau.ac.in/guidance"
            )
        )
        self.assertFalse(
            database_service._has_verified_rate_source(
                "Product/formulation: Mancozeb 75% WP; [verified]; "
                "Source: https://unverified.example/guidance"
            )
        )
        for unsafe_source in (
            "https://user:secret@agritech.tnau.ac.in/label",
            "https://agritech.tnau.ac.in:8443/label",
            "https://[malformed",
        ):
            self.assertFalse(
                database_service._has_verified_rate_source(
                    f"Product/formulation: Mancozeb 75% WP; [verified]; Source: {unsafe_source}"
                )
            )

    def test_verified_rate_metadata_requires_exact_product_and_source_reference(self):
        metadata = database_service.get_verified_application_rate_metadata(
            "Product/formulation: Copper hydroxide 53.8% DF; [verified]; "
            "Source: https://agritech.tnau.ac.in/approved-label."
        )
        self.assertEqual(metadata["product_formulation"], "Copper hydroxide 53.8% DF")
        self.assertEqual(metadata["source_url"], "https://agritech.tnau.ac.in/approved-label")

    def test_unverified_rate_is_removed_from_disease_details(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        cursor.fetchone.return_value = (42, "Apple Scab", "Apple", "Description", None, False, None, None, None, None, None, "unverified")
        cursor.fetchall.side_effect = [
            [],
            [],
            [],
            [
                (1, "Scab treatment", "chemical", "description", "instructions", "precautions",
                 10, "spray", "g/acre", 200, "per acre", "Source: https://example.org/label",
                 "https://agritech.tnau.ac.in/apple/scab", True,
                 "Apple disease guide", "Agricultural University", None, "2026-11-29", "Treatment guidance", "verified",
                 None, False, None, None, None, None, None, "unverified", None),
                (2, "Verified treatment", "chemical", "description", "instructions", "precautions",
                 11, "spray", "g/acre", 150, "per acre",
                 "Product/formulation: Product 50% WP; [verified]; Source: https://agritech.tnau.ac.in/label",
                 "https://agritech.tnau.ac.in/apple/scab", True,
                 "Apple disease guide", "Agricultural University", None, "2026-11-29", "Treatment guidance", "verified",
                 "https://agritech.tnau.ac.in/label", True, "Product label", "Tamil Nadu Agricultural University", None,
                 "2026-11-29", "Product, crop, disease and application rate", "verified", "Product 50% WP"),
            ],
        ]

        with patch.object(database_service, "get_connection", return_value=connection):
            details = database_service.get_disease_details(42)

        rate_rows = details["treatments"]
        self.assertIsNone(rate_rows[0][6])
        self.assertEqual(rate_rows[1][6], 11)
        self.assertFalse(connection.commit.called)

    def test_disease_details_expose_product_formulation_and_source_for_verified_rate(self):
        with patch(
            "main.get_disease_details",
            return_value={
                "disease": (42, "Apple Scab", "Apple", "Description"),
                "symptoms": [],
                "causes": [],
                "prevention": [],
                "treatments": [
                    (1, "Scab treatment", "chemical", "desc", "instructions", "precautions",
                     11, "spray", "g/acre", 150, "per acre", "",
                     "https://agritech.tnau.ac.in/apple/scab", True,
                     "Apple disease guide", "Agricultural University", None, "2026-11-29", "Treatment guidance", "verified",
                     "https://agritech.tnau.ac.in/label", True, "Product label", "Tamil Nadu Agricultural University", None,
                     "2026-11-29", "Product, crop, disease and application rate", "verified", "Product 50% WP"),
                    (2, "Unverified treatment", "chemical", "desc", "instructions", "precautions",
                     12, "spray", "g/acre", 999, "per acre", "",
                 "https://agritech.tnau.ac.in/apple/scab", True,
                 "Apple disease guide", "Agricultural University", None, "2026-11-29", "Treatment guidance", "verified",
                     "https://agritech.tnau.ac.in/label", True, None, None, None, None, None, "unverified", None),
                ],
            },
        ):
            response = get_disease(42)

        self.assertEqual(response["id"], 42)
        rates = [
            rate
            for treatment in response["treatments"]
            for rate in treatment["application_rates"]
        ]
        self.assertEqual(len(rates), 1)
        self.assertTrue(rates[0]["verified"])
        self.assertEqual(rates[0]["disease_id"], 42)
        self.assertEqual(rates[0]["product_formulation"], "Product 50% WP")
        self.assertEqual(rates[0]["source_url"], "https://agritech.tnau.ac.in/label")
        self.assertEqual(rates[0]["measurement_unit_key"], "g/acre")
        self.assertEqual(rates[0]["basis_key"], "per acre")

    def test_tamil_localization_preserves_canonical_rate_units(self):
        payload = {
            "message": "ok",
            "status": "status",
            "uncertainty_warning": "warning",
            "history_warning": None,
            "disease": {"name": "Apple scab", "crop_name": "Apple", "description": None},
            "symptoms": [],
            "causes": [],
            "treatments": [{
                "name": "Treatment",
                "type": "chemical",
                "description": None,
                "instructions": None,
                "precautions": None,
                "application_rates": [{
                    "application_method": "Spray",
                    "measurement_unit": "g/acre",
                    "measurement_unit_key": "g/acre",
                    "basis": "per acre",
                    "basis_key": "per acre",
                    "notes": "",
                }],
            }],
            "prevention": [],
        }

        localized = localize_disease_payload(payload, "ta")
        rate = localized["treatments"][0]["application_rates"][0]
        self.assertEqual(rate["basis_key"], "per acre")
        self.assertEqual(rate["measurement_unit_key"], "g/acre")
        self.assertNotEqual(rate["basis"], "per acre")

    def test_generated_notification_templates_are_not_returned_as_records(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        cursor.fetchall.return_value = [
            (
                1,
                1,
                None,
                "Plant health monitoring reminder",
                "Review the current crop health and upload a fresh leaf image if symptoms have changed.",
                "monitoring",
                None,
                False,
                None,
            ),
            (6, 1, 12, "Prediction complete", "Review this saved prediction.", "prediction_complete", None, False, None),
        ]

        with patch.object(database_service, "get_connection", return_value=connection):
            notifications = database_service.get_notifications(user_id=1)

        self.assertEqual([item["id"] for item in notifications], [6])
        self.assertIn("WHERE n.user_id = %s", cursor.execute.call_args.args[0])
        self.assertEqual(cursor.execute.call_args.args[1], (1,))

    def test_anonymous_user_stores_only_a_one_way_session_hash(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        cursor.fetchone.return_value = (23,)
        session_id = "93f2b4dd-1f62-4a9e-85c1-1b92046d4ae2"

        with patch.object(database_service, "get_connection", return_value=connection):
            user_id = database_service.ensure_anonymous_user(session_id)

        self.assertEqual(user_id, 23)
        query, params = cursor.execute.call_args.args
        self.assertIn("ON CONFLICT (anonymous_key)", query)
        self.assertNotIn(session_id, params[0])
        self.assertEqual(len(params[0]), 64)

    def test_prediction_history_query_is_scoped_to_owner(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        cursor.fetchall.return_value = []
        with patch.object(database_service, "get_connection", return_value=connection):
            self.assertEqual(database_service.get_prediction_history(user_id=31, limit=100), [])
        query, params = cursor.execute.call_args.args
        self.assertIn("WHERE p.user_id = %s", query)
        self.assertEqual(params, (31, 100))

    def test_notification_mutations_include_owner_id(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        cursor.fetchone.return_value = (8,)
        cursor.rowcount = 2
        with patch.object(database_service, "get_connection", return_value=connection):
            self.assertTrue(database_service.mark_notification_read(8, 31))
            read_query, read_params = cursor.execute.call_args.args
            self.assertIn("WHERE id = %s AND user_id = %s", read_query)
            self.assertEqual(read_params, (8, 31))
            self.assertEqual(database_service.mark_all_notifications_read(31), 2)
            self.assertIn("WHERE user_id = %s", cursor.execute.call_args.args[0])
            self.assertEqual(cursor.execute.call_args.args[1], (31,))


if __name__ == "__main__":
    unittest.main()
