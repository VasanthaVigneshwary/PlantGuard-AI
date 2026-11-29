from fastapi.testclient import TestClient
from pathlib import Path

from main import app
from routes import plant

client = TestClient(app)


def test_chat_marks_an_unconfirmed_image_candidate_in_spoken_reply(monkeypatch):
    monkeypatch.setattr(
        plant,
        "get_disease_details",
        lambda disease_id: {
            "disease": (1, "Tomato Late Blight", "Tomato", "Description"),
            "symptoms": [(1, "Dark leaf lesions", "Leaf lesions")],
            "causes": [], "treatments": [], "prevention": [],
        },
    )
    response = client.post("/api/chat", json={
        "message": "What symptoms should I look for?", "crop": "Tomato",
        "disease": "Tomato Late Blight", "disease_id": 1,
        "diagnosis_accepted": False, "language": "en",
    })
    assert response.status_code == 200
    assert response.json()["response"].startswith("The image result is an unconfirmed candidate")


def test_tamil_chat_marks_an_unconfirmed_image_candidate(monkeypatch):
    monkeypatch.setattr(
        plant,
        "get_disease_details",
        lambda disease_id: {
            "disease": (1, "Tomato Late Blight", "Tomato", "விளக்கம்"),
            "symptoms": [(1, "இலைப் புள்ளி", "இலைப் புள்ளிகள்")],
            "causes": [], "treatments": [], "prevention": [],
        },
    )
    response = client.post("/api/chat", json={
        "message": "அறிகுறிகள் என்ன?", "crop": "Tomato",
        "disease": "Tomato Late Blight", "disease_id": 1,
        "diagnosis_accepted": False, "language": "ta",
    })
    assert response.status_code == 200
    assert response.json()["response"].startswith("இந்தப் பட முடிவு உறுதிப்படுத்தப்படாத")


def test_chat_accepts_tamil_language_and_responds_in_tamil(monkeypatch):
    monkeypatch.setattr(
        plant,
        "get_disease_details",
        lambda disease_id: {
            "disease": (1, "Tomato Late Blight", "Tomato", "Late blight disease description"),
            "symptoms": [(1, "Dark leaf lesions", "Leaf lesions appear on leaves"), (2, "Fruit lesions", "Fruit rot may occur")],
            "causes": [(1, "Humidity", "Humidity is high")],
            "treatments": [(1, "Copper fungicide", "Fungicide", "Treat with proper fungicide", "Use as directed", "Wear protection", [(1, "Foliar spray", "L/acre", 1.5, "acre", "Apply as needed")])],
            "prevention": [(1, "Good air circulation", "Improve spacing")],
        },
    )

    response = client.post(
        "/api/chat",
        json={
            "message": "இந்த நோயின் அறிகுறிகள் என்ன?",
            "crop": "Tomato",
            "disease": "Tomato Late Blight",
            "confidence": 9.37,
            "disease_id": 1,
            "diagnosis_accepted": True,
            "language": "ta",
        },
    )

    assert response.status_code == 200
    assert "அறிகுறிகள்" in response.json()["response"]


def test_chat_defaults_to_english_for_unsupported_language(monkeypatch):
    monkeypatch.setattr(
        plant,
        "get_disease_details",
        lambda disease_id: {
            "disease": (1, "Tomato Late Blight", "Tomato", "Late blight disease description"),
            "symptoms": [(1, "Dark leaf lesions", "Leaf lesions appear on leaves")],
            "causes": [(1, "Humidity", "Humidity is high")],
            "treatments": [(1, "Copper fungicide", "Fungicide", "Treat with proper fungicide", "Use as directed", "Wear protection", [(1, "Foliar spray", "L/acre", 1.5, "acre", "Apply as needed")])],
            "prevention": [(1, "Good air circulation", "Improve spacing")],
        },
    )

    response = client.post(
        "/api/chat",
        json={
            "message": "What are the symptoms?",
            "crop": "Tomato",
            "disease": "Tomato Late Blight",
            "confidence": 9.37,
            "disease_id": 1,
            "language": "fr",
        },
    )

    assert response.status_code == 200
    assert "symptoms" in response.json()["response"].lower()


def test_tamil_chat_routes_common_question_variants_to_specific_branches(monkeypatch):
    monkeypatch.setattr(
        plant,
        "get_disease_details",
        lambda disease_id: {
            "disease": (1, "Tomato Late Blight", "Tomato", "Late blight disease description"),
            "symptoms": [(1, "Dark leaf lesions", "Leaf lesions appear on leaves")],
            "causes": [(1, "Humidity", "Humidity is high")],
            "treatments": [(1, "Copper fungicide", "Fungicide", "Treat with proper fungicide", "Use as directed", "Wear protection", [(1, "Foliar spray", "L/acre", 1.5, "acre", "Apply as needed")])],
            "prevention": [(1, "Good air circulation", "Improve spacing")],
        },
    )

    cases = [
        ("அறிகுறிகள் என்ன?", "அறிகுறிகள்"),
        ("காரணம் என்ன?", "காரண"),
        ("எப்படி சிகிச்சை செய்வது?", "சிகிச்சை"),
        ("எப்படி தடுப்பது?", "தடுப்பு"),
        ("இந்த நோய் என்ன?", "நோய்"),
        ("2 ஏக்கருக்கு எவ்வளவு மருந்து வேண்டும்?", "வீதம்"),
    ]

    for message, expected_fragment in cases:
        response = client.post(
            "/api/chat",
            json={
                "message": message,
                "crop": "Tomato",
                "disease": "Tomato Late Blight",
                "confidence": 9.37,
                "disease_id": 1,
                "diagnosis_accepted": True,
                "language": "ta",
            },
        )

        assert response.status_code == 200, message
        assert expected_fragment in response.json()["response"], (message, response.json()["response"])


def test_upload_localizes_dynamic_explanation_for_tamil(monkeypatch):
    monkeypatch.setattr(
        plant,
        "predict_disease",
        lambda file_path, **kwargs: {
            "disease": "tomato___late_blight",
            "confidence": 42.5,
            "status": "predicted",
        },
    )

    disease_source = (
        "https://agritech.tnau.ac.in/crop_protection/tomato_diseases.html",
        True, "Tomato disease guide", "Tamil Nadu Agricultural University", None,
        "2026-11-29", "Description and disease profile", "verified",
    )
    symptom_source = (
        "https://agritech.tnau.ac.in/crop_protection/tomato_diseases.html",
        True, "Tomato disease guide", "Tamil Nadu Agricultural University", None,
        "2026-11-29", "Disease symptoms", "verified",
    )
    rate_source = "https://agritech.tnau.ac.in/crop_protection/tomato_diseases.html"
    disease_record = (
        1, "Tomato Late Blight", "Tomato",
        "Late blight can spread quickly under cool and humid conditions. Early observation and proper plant care can help reduce further spread.",
        disease_source[0], disease_source[1], *disease_source[2:],
    )
    treatment_record = (
        1, "Copper fungicide", "Fungicide", "Treat with proper fungicide", "Use as directed", "Wear protection",
        2, "Foliar spray", "L/acre", 1.5, "per acre", "Verify current product label.",
        rate_source, True, "Tomato disease guide", "Tamil Nadu Agricultural University", None,
        "2026-11-29", "Treatment guidance", "verified",
        rate_source, True, "Tomato disease guide", "Tamil Nadu Agricultural University", None,
        "2026-11-29", "Application rate", "verified", "Copper formulation",
    )
    monkeypatch.setattr(
        plant,
        "get_disease_details_by_prediction",
        lambda prediction: {
            "disease": disease_record,
            "symptoms": [(1, "Dark leaf lesions", "Leaf lesions appear on leaves", *symptom_source), (2, "Fruit lesions", "Fruit rot may occur", *symptom_source)],
            "causes": [(1, "High humidity", "High humidity favors spread", *symptom_source)],
            "treatments": [treatment_record],
            "prevention": [(1, "Good air circulation", "Improve spacing", *symptom_source)],
        },
    )

    response = client.post(
        "/api/upload",
        files={"file": ("leaf.jpg", (Path(__file__).resolve().parents[1] / "test_images" / "sample_leaf.jpg").read_bytes(), "image/jpeg")},
        data={"language": "ta"},
    )

    assert response.status_code == 200
    payload = response.json()
    assert "குளிர்ச்சியான" in payload["disease"]["description"]
    assert "இலைகளில்" in payload["symptoms"][0]["name"]
    assert "காரணம்" in payload["causes"][0]["name"] or "அதிக ஈரப்பதம்" in payload["causes"][0]["name"]
    assert "அறிவுறுத்தல்கள்" in payload["treatments"][0]["instructions"] or "வழிமுறைகள்" in payload["treatments"][0]["instructions"]
