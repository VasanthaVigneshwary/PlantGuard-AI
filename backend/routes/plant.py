from fastapi import APIRouter, UploadFile, File, HTTPException, Form, Header, Query, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
import logging
import math
import os
import re
import io
import tempfile
import uuid
from datetime import datetime, timezone
from uuid import UUID
from pathlib import Path
from PIL import Image, ImageOps, ImageStat
from ml.predict import ImageQualityError, get_supported_crops, predict_disease
from services.database_service import (
    get_disease_details_by_prediction,
    get_disease_details,
    get_disease_by_name,
    get_notifications as get_notification_records,
    mark_notification_read,
    mark_all_notifications_read,
    clear_notifications,
    save_prediction,
    get_prediction_history,
    delete_prediction_history,
    ensure_anonymous_user,
    find_anonymous_user,
    user_owns_history_image,
    source_details_from_row,
    is_verified_guidance_record,
    create_prediction_notification,
)


router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/supported-crops")
def get_supported_prediction_crops():
    return {"crops": get_supported_crops()}


def resolve_anonymous_user_id(value: str | None, create: bool = False) -> int | None:
    if value is None:
        raise HTTPException(status_code=428, detail="Anonymous session ID is required for personal data.")
    value = validate_anonymous_session_id(value)
    try:
        return ensure_anonymous_user(value) if create else find_anonymous_user(value)
    except Exception as exc:
        logger.exception("Anonymous session could not be initialized")
        raise HTTPException(status_code=503, detail="Anonymous session storage is unavailable.") from exc


def validate_anonymous_session_id(value: str | None) -> str | None:
    if value is None:
        return None
    try:
        parsed = UUID(value)
    except (ValueError, AttributeError):
        raise HTTPException(status_code=400, detail="Anonymous session ID must be a valid UUID.")
    if parsed.version != 4 or str(parsed) != value.lower():
        raise HTTPException(status_code=400, detail="Anonymous session ID must be a canonical UUID v4.")
    return str(parsed)


def get_history_upload_folder() -> Path:
    configured = os.getenv("PLANT_GUARD_UPLOAD_DIR")
    return Path(configured).expanduser().resolve() if configured else Path(__file__).resolve().parents[1] / "uploads"


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    crop: str | None = None
    disease: str | None = None
    confidence: float | None = None
    disease_id: int | None = None
    diagnosis_accepted: bool | None = None
    language: str | None = "en"


def normalize_language(value: str | None) -> str:
    if value is None:
        return "en"

    normalized = value.strip().lower()

    if normalized in {"en", "english"}:
        return "en"
    if normalized in {"ta", "tamil", "தமிழ்"}:
        return "ta"

    return "en"


def lookup_disease_knowledge(prediction: str, expected_crop: str | None = None):
    """Return optional knowledge without making a database outage fail inference."""
    try:
        disease_data = get_disease_details_by_prediction(prediction)
    except Exception:
        logger.exception("Plant disease knowledge lookup failed")
        return None, "unavailable"
    if disease_data is not None and expected_crop:
        model_crop = " ".join(expected_crop.replace("_", " ").casefold().split())
        database_crop = " ".join(str(disease_data["disease"][2]).replace("_", " ").casefold().split())
        crop_aliases = {
            "corn maize": "corn", "corn (maize)": "corn",
            "cherry including sour": "cherry", "cherry (including sour)": "cherry",
        }
        if crop_aliases.get(model_crop, model_crop) != crop_aliases.get(database_crop, database_crop):
            logger.error("Knowledge lookup returned crop mismatch: expected %s, got %s", expected_crop, disease_data["disease"][2])
            return None, "crop_mismatch"
    return disease_data, "available" if disease_data is not None else "no_verified_record"


def row_has_verified_source(row, indices):
    """Validate provenance on a knowledge row, treating missing fields as unverified."""
    try:
        return is_verified_guidance_record(*[row[index] for index in indices])
    except (IndexError, TypeError):
        return False


TAMIL_TEXT_MAP = {
    "Possible prediction — please verify before taking action.": "சாத்தியமான கணிப்பு — நடவடிக்கை எடுப்பதற்கு முன் சரிபார்க்கவும்.",
    "Plant identified as": "தாவர அடையாளம்: ",
    "Preview": "முன்னோட்டம்",
    "Selected plant leaf": "தேர்ந்தெடுக்கப்பட்ட தாவர இலை",
    "Low confidence result. Manual verification is strongly recommended.": "குறைந்த நம்பகத்தன்மை கொண்ட முடிவு. கைமுறையாக சரிபார்ப்பது மிகவும் பரிந்துரைக்கப்படுகிறது.",
    "Moderate confidence result. Consider verifying the symptoms.": "மிதமான நம்பகத்தன்மை கொண்ட முடிவு. அறிகுறிகளைச் சரிபார்க்க பரிந்துரைக்கப்படுகிறது.",
    "High confidence result.": "அதிக நம்பகத்தன்மை கொண்ட முடிவு.",
    "Multiple potential leaf conditions detected. Please re-take a closer, single-leaf photo under direct natural lighting.": "இலையில் பல சாத்தியமான நிலைகள் கண்டறியப்பட்டுள்ளன. இயற்கை வெளிச்சத்தில், ஒரு இலையை நெருக்கமாகப் படம் எடுத்து மீண்டும் முயற்சிக்கவும்.",
    "Uncertain / unsupported crop or unclear image. Unable to establish a confident diagnosis.": "உறுதியற்ற அல்லது ஆதரிக்கப்படாத பயிர் அல்லது தெளிவற்ற படம். நம்பகமான நோய் கண்டறிதலை வழங்க முடியவில்லை.",
    "This crop is represented by one model class. The result only indicates similarity to that trained class and cannot rule out other diseases or a healthy condition.": "இந்தப் பயிருக்கு மாதிரியில் ஒரே வகுப்பு மட்டுமே உள்ளது. முடிவு அந்தப் பயிற்சி வகுப்புடன் உள்ள ஒற்றுமையை மட்டுமே குறிக்கிறது; மற்ற நோய்களையோ ஆரோக்கிய நிலையையோ நிராகரிக்காது.",
    "Late blight can spread quickly under cool and humid conditions. Early observation and proper plant care can help reduce further spread.": "குளிர்ச்சியான மற்றும் அதிக ஈரப்பதம் கொண்ட சூழ்நிலைகளில் லேட் ப்ளைட் நோய் வேகமாகப் பரவக்கூடும். ஆரம்பத்திலேயே கவனித்து, சரியான தாவர பராமரிப்பை மேற்கொள்வது நோய் மேலும் பரவுவதை குறைக்க உதவும்.",
    "Early blight can cause dark spots on leaves and may reduce plant growth if the condition progresses.": "ஆரம்பகால ப்ளைட் நோய் இலைகளில் கருமையான புள்ளிகளை உருவாக்கி, நிலைமை முன்னேறும்போது தாவர வளர்ச்சியைக் குறைக்கலாம்.",
    "Powdery mildew commonly appears as a white powder-like coating on leaves and can affect plant growth.": "பவுடரி மில்டெவ் பொதுவாக இலைகளில் வெள்ளை தூள் போன்ற பூச்சாகத் தோன்றி, தாவர வளர்ச்சியை பாதிக்கலாம்.",
    "Bacterial spot can cause small dark or water-soaked spots on leaves and may damage plant tissue.": "பாக்டீரியா ஸ்பாட் நோய் இலைகளில் சிறிய கருமையான அல்லது நீர் நிறைந்த புள்ளிகளை ஏற்படுத்தி, தாவர திசுக்களைக் காயப்படுத்தலாம்.",
    "Leaf spot diseases can create visible spots or damaged areas on plant leaves.": "இலை புள்ளி நோய்கள் இலைகளில் தெரியும் புள்ளிகள் அல்லது சேதத்தை உருவாக்கலாம்.",
    "The AI model detected a possible plant disease. Further observation and expert verification may be useful.": "AI மாடல் சாத்தியமான தாவர நோயைக் கண்டறிந்துள்ளது. மேலும் கவனிப்பு மற்றும் நிபுணர் சரிபார்ப்பு பயனுள்ளதாக இருக்கும்.",
    "The AI model did not detect a known disease in this plant image.": "AI மாடல் இந்த தாவரப் படத்தில் அறியப்பட்ட நோயைக் கண்டறியவில்லை.",
    "This calculator is for estimation only. Always follow the product label and local agricultural recommendations for actual dosage.": "இந்த கால்குலேட்டர் தோராய மதிப்பீட்டிற்காக மட்டுமே. உண்மையான அளவுக்கு தயாரிப்பு லேபிள் மற்றும் உள்ளூர் விவசாய வழிமுறைகளைப் பின்பற்றவும்.",
    "Instructions:": "வழிமுறைகள்:",
    "Precautions:": "ஜாக்கிரதைகள்:",
    "Notes:": "குறிப்புகள்:",
    "Calculation:": "கணக்கீடு:",
    "Source": "ஆதாரம்",
    "Source: TNAU Agritech Portal. Verify current product label and local approval before use.": "ஆதாரம்: TNAU Agritech Portal. பயன்பாட்டுக்கு முன் தற்போதைய தயாரிப்பு லேபிள் மற்றும் உள்ளூர் ஒப்புதலைச் சரிபார்க்கவும்.",
    "Plant image analyzed successfully 🌱": "தாவர படம் வெற்றிகரமாக பகுப்பாய்வு செய்யப்பட்டது 🌱",
    "Uncalibrated model score": "அளவுத்திருத்தம் செய்யப்படாத மாதிரி மதிப்பெண்",
    "This model score is not a calibrated probability, and unsupported images may still receive a class prediction. Treat the result as a candidate and verify it using plant symptoms or qualified agricultural guidance.": "இந்த மாதிரி மதிப்பெண் அளவுத்திருத்தம் செய்யப்பட்ட நிகழ்தகவு அல்ல; ஆதரிக்கப்படாத படங்களுக்கும் ஒரு வகுப்பு கணிப்பை வழங்கலாம். இந்த முடிவை சாத்தியமான குறியீடாகக் கருதி, தாவர அறிகுறிகள் அல்லது தகுதியான விவசாய வழிகாட்டுதலின் மூலம் சரிபார்க்கவும்.",
    "The image has little visual contrast or leaf detail. Please provide a clear, well-lit photo of a plant leaf. The model score is not calibrated.": "படத்தில் தெளிவான நிற வேறுபாடோ இலை விவரமோ போதவில்லை. நல்ல வெளிச்சத்தில் எடுக்கப்பட்ட தெளிவான இலைப் படத்தை வழங்கவும். மாதிரி மதிப்பெண் அளவுத்திருத்தம் செய்யப்படவில்லை.",
    "The image was analyzed, but prediction history could not be saved.": "படம் பகுப்பாய்வு செய்யப்பட்டது; ஆனால் கணிப்பு வரலாற்றைச் சேமிக்க முடியவில்லை.",
    "No major disease symptoms were detected by the model.": "மாடல் எந்த முக்கிய நோய் அறிகுறிகளையும் கண்டறியவில்லை.",
    "Continue monitoring the plant regularly.": "தாவரத்தை தொடர்ந்து கண்காணிக்கவும்.",
    "No disease treatment is currently required based on this prediction.": "இந்த கணிப்பின் அடிப்படையில் தற்போது நோய் சிகிச்சை தேவையில்லை.",
    "Continue regular plant care and monitoring.": "வழக்கமான தாவர பராமரிப்பு மற்றும் கண்காணிப்பை தொடரவும்.",
    "The AI model detected a possible plant disease. This result should be treated as an AI-based indication rather than a confirmed diagnosis.": "AI மாடல் சாத்தியமான தாவர நோயைக் கண்டறிந்துள்ளது. இது உறுதிப்படுத்தப்பட்ட நோய் கண்டறிதல் அல்ல; AI அடிப்படையிலான குறிகாட்டியாகவே பார்க்கப்பட வேண்டும்.",
    "Dark leaf lesions": "இலைகளில் கருமையான புள்ளிகள்",
    "Fruit lesions": "பழங்களில் புண்கள்",
    "Fruit rot": "பழ அழுகல்",
    "High humidity": "அதிக ஈரப்பதம்",
    "Excess leaf wetness": "இலைகளின் அதிக ஈரப்புத்தன்மை",
    "Poor air circulation": "மோசமான காற்றோட்டம்",
    "Favorable temperature": "சிறந்த வெப்பநிலை",
    "Late Blight Management": "லேட் ப்ளைட் மேலாண்மை",
    "Late Blight Management (Disease management)": "லேட் ப்ளைட் மேலாண்மை (நோய் மேலாண்மை)",
    "Disease management": "நோய் மேலாண்மை",
    "Integrated management of tomato late blight": "தக்காளி லேட் ப்ளைட்டை ஒருங்கிணைந்த முறையில் மேலாண்மை செய்தல்",
    "Foliar spray": "இலைத் தெளிப்பு",
    "Good air circulation": "சிறந்த காற்றோட்டம்",
    "Improve air circulation": "காற்றோட்டத்தை மேம்படுத்தவும்",
    "Avoid prolonged leaf wetness": "இலைகளில் நீண்ட நேரம் ஈரப்பதம் இருக்காமல் தவிர்க்கவும்",
    "Remove infected plant material": "பாதிக்கப்பட்ட தாவரப் பொருட்களை அகற்றவும்",
    "Use healthy planting material": "ஆரோக்கியமான நாற்று/விதை பொருளைப் பயன்படுத்தவும்",
    "Monitor crops regularly": "பயிர்களை தொடர்ந்து கண்காணிக்கவும்",
    "Apply as needed": "தேவைக்கேற்பப் பயன்படுத்தவும்",
    "Apply as directed": "வழிமுறைகள்: வழிமுறைகளின்படி பயன்படுத்தவும்",
    "Use as directed": "வழிமுறைகள்: வழிமுறைகளின்படி பயன்படுத்தவும்",
    "Wear protective clothing": "பாதுகாப்பு ஆடைகளை அணியவும்",
    "Avoid overhead irrigation": "மேல் நீர்ப்பாசனத்தை தவிர்க்கவும்",
    "Remove infected debris": "பாதிக்கப்பட்ட கழிவுகளை அகற்றவும்",
    "Avoid prolonged moisture on leaves": "இலைகளில் நீண்ட நேரம் ஈரப்பதம் இருக்காமல் கவனிக்கவும்",
    "This result should be treated as an AI-based indication rather than a confirmed diagnosis.": "இது உறுதிப்படுத்தப்பட்ட நோய் கண்டறிதல் அல்ல; AI அடிப்படையிலான குறிகாட்டியாகவே பார்க்கப்பட வேண்டும்.",
    "Plant Guard AI provides an AI-based prediction and should not be considered a confirmed agricultural diagnosis. For serious crop problems, consult a qualified agricultural expert.": "Plant Guard AI ஆனது AI அடிப்படையிலான கணிப்பை வழங்குகிறது; இது உறுதிப்படுத்தப்பட்ட விவசாய நோய் கண்டறிதல் அல்ல. தீவிரமான பயிர் பிரச்சனைகளுக்கு தகுதி வாய்ந்த விவசாய நிபுணரை அணுகவும்.",
    "No area-based application-rate data is available for this disease in the current knowledge base.": "தற்போதைய அறிவுத் தரவுத்தளத்தில் இந்த நோய்க்கு பரப்பளவின்படி பயன்பாட்டு வீதத் தகவல் இல்லை.",
    "Enter a valid affected area greater than zero.": "சரியான பாதிக்கப்பட்ட பரப்பளவைக் (பூஜ்ஜியத்தை விட அதிகமான) உள்ளிடவும்.",
    "This calculator is for estimation only": "இந்த கால்குலேட்டர் தோராய மதிப்பீட்டிற்காக மட்டுமே",
    "Low confidence result": "குறைந்த நம்பகத்தன்மை கொண்ட முடிவு",
    "Moderate confidence result": "மிதமான நம்பகத்தன்மை கொண்ட முடிவு",
    "High confidence result": "அதிக நம்பகத்தன்மை கொண்ட முடிவு",
    "Plant identified as": "தாவர அடையாளம்:",
    "Continue regular plant care and monitoring": "வழக்கமான தாவர பராமரிப்பு மற்றும் கண்காணிப்பை தொடரவும்",
    "Results may vary": "முடிவுகள் மாறலாம்",
    "Basis": "அடிப்படை",
    "per acre": "ஒரு ஏக்கருக்கு",
    "per unit": "ஒரு அலகுக்கு",
    "per plant": "ஒரு செடியுக்கு",
    "Application rate": "பயன்பாட்டு வீதம்",
    "Application method": "பயன்பாட்டு முறை",
    "Treatment group": "சிகிச்சை குழு",
    "No treatment information is available.": "சிகிச்சை தகவல் தற்போது கிடைக்கவில்லை.",
    "Enter a valid affected area greater than zero.": "சரியான பாதிக்கப்பட்ட பரப்பளவை (பூஜ்ஜியத்தை விட அதிகமாக) உள்ளிடவும்.",
    "Enter the area of the crop that needs treatment.": "சிகிச்சை தேவைப்படும் பயிரின் பரப்பளவைக் குறிப்பிடவும்.",
    "Treatment": "சிகிச்சை",
    "Prevention": "தடுப்பு",
    "Symptoms": "அறிகுறிகள்",
    "Causes": "காரணங்கள்",
}

DISPLAY_NAME_TRANSLATIONS = {
    "Tomato": "தக்காளி",
    "Tomato Late Blight": "தக்காளி லேட் ப்ளைட்",
    "Tomato Early Blight": "தக்காளி ஆரம்பகால ப்ளைட்",
    "Tomato Leaf Mold": "தக்காளி இலை பூஞ்சை",
    "Tomato Septoria Leaf Spot": "தக்காளி செப்டோரியா இலைப்புள்ளி",
    "Tomato Spider Mites": "தக்காளி சிலந்தி பேன் தாக்குதல்",
    "Tomato Target Spot": "தக்காளி டார்கெட் புள்ளி",
    "Tomato Yellow Leaf Curl Virus": "தக்காளி மஞ்சள் இலை சுருள் வைரஸ்",
    "Tomato Mosaic Virus": "தக்காளி மொசைக் வைரஸ்",
    "Tomato Healthy": "தக்காளி ஆரோக்கியமானது",
    "Potato": "உருளைக்கிழங்கு",
    "Potato Late Blight": "உருளைக்கிழங்கு லேட் ப்ளைட்",
    "Potato Early Blight": "உருளைக்கிழங்கு ஆரம்பகால ப்ளைட்",
    "Potato Healthy": "உருளைக்கிழங்கு ஆரோக்கியமானது",
    "Apple": "ஆப்பிள்",
    "Apple Scab": "ஆப்பிள் ஸ்கேப் புள்ளி",
    "Apple Black Rot": "ஆப்பிள் பிளாக் ராட் அழுகல்",
    "Cedar Apple Rust": "சிடார் ஆப்பிள் துரு நோய்",
    "Apple Healthy": "ஆப்பிள் ஆரோக்கியமானது",
    "Blueberry": "புளூபெர்ரி",
    "Blueberry Healthy": "புளூபெர்ரி ஆரோக்கியமானது",
    "Cherry": "செர்ரி",
    "Cherry Powdery Mildew": "செர்ரி பவுடரி மில்டெவ்",
    "Cherry Healthy": "செர்ரி ஆரோக்கியமானது",
    "Corn": "சோளம்",
    "Corn Gray Leaf Spot": "சோளம் சாம்பல் இலைப்புள்ளி",
    "Corn Common Rust": "சோளம் பொதுவான துரு நோய்",
    "Corn Northern Leaf Blight": "சோளம் வடக்கு இலை கருகல்",
    "Corn Healthy": "சோளம் ஆரோக்கியமானது",
    "Grape": "திராட்சை",
    "Grape Black Rot": "திராட்சை கருப்பு அழுகல்",
    "Grape Esca (Black Measles)": "திராட்சை எஸ்கா தண்டு நோய்",
    "Grape Leaf Blight": "திராட்சை இலை கருகல்",
    "Grape Healthy": "திராட்சை ஆரோக்கியமானது",
    "Orange": "ஆரஞ்சு",
    "Citrus Greening (Huanglongbing)": "சிட்ரஸ் கிரீனிங் நோய்",
    "Peach": "பீச்",
    "Peach Bacterial Spot": "பீச் பாக்டீரியா புள்ளி",
    "Peach Healthy": "பீச் ஆரோக்கியமானது",
    "Pepper, Bell": "குடைமிளகாய்",
    "Pepper Bell Bacterial Spot": "குடைமிளகாய் பாக்டீரியா புள்ளி",
    "Pepper Bell Healthy": "குடைமிளகாய் ஆரோக்கியமானது",
    "Raspberry": "ராஸ்பெர்ரி",
    "Raspberry Healthy": "ராஸ்பெர்ரி ஆரோக்கியமானது",
    "Soybean": "சோயாபீன்",
    "Soybean Healthy": "சோயாபீன் ஆரோக்கியமானது",
    "Squash": "பூசணி",
    "Squash Powdery Mildew": "பூசணி சாம்பல் நோய்",
    "Strawberry": "ஸ்ட்ராபெர்ரி",
    "Strawberry Leaf Scorch": "ஸ்ட்ராபெர்ரி இலை கருகல்",
    "Strawberry Healthy": "ஸ்ட்ராபெர்ரி ஆரோக்கியமானது",
    "Rice": "நெல்",
    "Rice Blast": "நெல் குலை நோய்",
    "Rice Brown Spot": "நெல் பழுப்பு புள்ளி",
    "Cotton": "பருத்தி",
    "Cotton Leaf Curl Disease": "பருத்தி இலை சுருள் நோய்",
    "Cotton Bacterial Blight": "பருத்தி பாக்டீரியா கருகல்",
    "Chilli": "மிளகாய்",
    "Chilli Anthracnose": "மிளகாய் ஆந்த்ராக்னோஸ்",
    "Chilli Leaf Curl Disease": "மிளகாய் இலை சுருள் நோய்",
    "Late blight": "லேட் ப்ளைட்",
    "Early blight": "ஆரம்பகால ப்ளைட்",
    "Powdery mildew": "பவுடரி மில்டெவ்",
    "Bacterial spot": "பாக்டீரியா ஸ்பாட்",
    "Leaf spot": "இலை புள்ளி",
    "Apple scab": "ஆப்பிள் ஸ்கேப்",
    "Black rot": "கருப்பு அழுகல்",
    "Healthy": "ஆரோக்கியமானது",
}


def localize_display_name(value, language):
    if language != "ta" or not isinstance(value, str):
        return value

    normalized = value.strip()
    for english_text, tamil_text in sorted(DISPLAY_NAME_TRANSLATIONS.items(), key=lambda item: len(item[0]), reverse=True):
        if normalized.lower() == english_text.lower():
            return tamil_text

    for english_text, tamil_text in sorted(DISPLAY_NAME_TRANSLATIONS.items(), key=lambda item: len(item[0]), reverse=True):
        if english_text.lower() in normalized.lower():
            return normalized.replace(english_text, tamil_text)

    return normalized


def localize_text_for_language(value, language):
    if language != "ta" or not isinstance(value, str):
        return value

    localized = value
    for english_text, tamil_text in TAMIL_TEXT_MAP.items():
        if english_text in localized:
            localized = localized.replace(english_text, tamil_text)

    return localized


def localize_disease_payload(payload, language):
    if language != "ta":
        return payload

    localized = payload.copy()
    localized["message"] = localize_text_for_language(payload.get("message"), language)
    localized["status"] = localize_text_for_language(payload.get("status"), language)
    localized["uncertainty_warning"] = localize_text_for_language(payload.get("uncertainty_warning"), language)
    localized["single_class_disclaimer"] = localize_text_for_language(payload.get("single_class_disclaimer"), language)
    localized["history_warning"] = localize_text_for_language(payload.get("history_warning"), language)

    for prediction in localized.get("top_predictions", []):
        prediction["display_name"] = localize_display_name(prediction.get("display_name"), language)
        prediction["crop"] = localize_display_name(prediction.get("crop"), language)
        prediction["condition"] = localize_display_name(prediction.get("condition"), language)

    disease = localized.get("disease", {})
    if isinstance(disease, dict):
        disease["name"] = localize_display_name(disease.get("name"), language)
        disease["crop_name"] = localize_display_name(disease.get("crop_name"), language)
        disease["description"] = localize_text_for_language(disease.get("description"), language)

    symptoms = localized.get("symptoms", [])
    for symptom in symptoms:
        symptom["name"] = localize_display_name(localize_text_for_language(symptom.get("name"), language), language)
        symptom["description"] = localize_text_for_language(symptom.get("description"), language)

    causes = localized.get("causes", [])
    for cause in causes:
        cause["name"] = localize_display_name(localize_text_for_language(cause.get("name"), language), language)
        cause["description"] = localize_text_for_language(cause.get("description"), language)

    treatments = localized.get("treatments", [])
    for treatment in treatments:
        treatment["name"] = localize_display_name(localize_text_for_language(treatment.get("name"), language), language)
        treatment["type"] = localize_display_name(localize_text_for_language(treatment.get("type"), language), language)
        treatment["description"] = localize_text_for_language(treatment.get("description"), language)
        treatment["instructions"] = localize_text_for_language(treatment.get("instructions"), language)
        treatment["precautions"] = localize_text_for_language(treatment.get("precautions"), language)

        for rate in treatment.get("application_rates", []):
            rate["application_method"] = localize_display_name(localize_text_for_language(rate.get("application_method"), language), language)
            rate["measurement_unit"] = localize_display_name(localize_text_for_language(rate.get("measurement_unit"), language), language)
            rate["basis"] = localize_display_name(localize_text_for_language(rate.get("basis"), language), language)
            rate["notes"] = localize_text_for_language(rate.get("notes"), language)

    prevention = localized.get("prevention", [])
    for item in prevention:
        item["title"] = localize_display_name(localize_text_for_language(item.get("title"), language), language)
        item["description"] = localize_text_for_language(item.get("description"), language)

    return localized


# --------------------------------------------------
# TEST API
# --------------------------------------------------

@router.get("/test")
def test_plant_api():

    return {
        "message": "Plant API is working 🌱"
    }


@router.get("/notifications")
def get_notifications_endpoint(response: Response, language: str = Query("en"), anonymous_user_id: str | None = Header(None, alias="X-Anonymous-User-ID")):
    response.headers["Cache-Control"] = "private, no-store"
    user_id = resolve_anonymous_user_id(anonymous_user_id)
    if user_id is None:
        return {"count": 0, "notifications": []}
    notifications = get_notification_records(user_id, normalize_language(language))

    return {
        "count": len(notifications),
        "notifications": notifications,
    }


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read_endpoint(notification_id: int, anonymous_user_id: str | None = Header(None, alias="X-Anonymous-User-ID")):
    user_id = resolve_anonymous_user_id(anonymous_user_id)
    if user_id is None:
        raise HTTPException(status_code=404, detail="Notification not found.")
    if not mark_notification_read(notification_id, user_id):
        raise HTTPException(status_code=404, detail="Notification not found.")
    return {"success": True, "id": notification_id, "is_read": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read_endpoint(anonymous_user_id: str | None = Header(None, alias="X-Anonymous-User-ID")):
    user_id = resolve_anonymous_user_id(anonymous_user_id)
    if user_id is None:
        return {"success": True, "updated": 0}
    return {"success": True, "updated": mark_all_notifications_read(user_id)}


@router.delete("/notifications")
def clear_notifications_endpoint(anonymous_user_id: str | None = Header(None, alias="X-Anonymous-User-ID")):
    user_id = resolve_anonymous_user_id(anonymous_user_id)
    if user_id is None:
        return {"success": True, "deleted": 0}
    return {"success": True, "deleted": clear_notifications(user_id)}


@router.get("/history")
def get_history_endpoint(response: Response, limit: int = 20, anonymous_user_id: str | None = Header(None, alias="X-Anonymous-User-ID")):
    """Retrieve recent plant diagnosis history for the requesting visitor."""
    response.headers["Cache-Control"] = "private, no-store"
    user_id = resolve_anonymous_user_id(anonymous_user_id)
    if user_id is None:
        return {"count": 0, "history": []}
    history = get_prediction_history(user_id=user_id, limit=max(1, min(limit, 100)))

    return {
        "count": len(history),
        "history": history,
    }


@router.delete("/history/{prediction_id}")
def delete_history_endpoint(prediction_id: int, anonymous_user_id: str | None = Header(None, alias="X-Anonymous-User-ID")):
    user_id = resolve_anonymous_user_id(anonymous_user_id)
    if user_id is None:
        raise HTTPException(status_code=404, detail="Prediction record not found.")
    deleted, image_url = delete_prediction_history(prediction_id, user_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Prediction record not found.")
    match = re.fullmatch(r"/api/history/images/([0-9a-f]{32}\.(?:jpg|png|webp))", image_url) if isinstance(image_url, str) else None
    if match:
        image_path = get_history_upload_folder() / match.group(1)
        try:
            image_path.unlink(missing_ok=True)
        except OSError:
            logger.warning("Deleted prediction %s but could not remove its image file", prediction_id)
    return {"success": True, "id": prediction_id}


@router.get("/history/images/{filename}")
def get_history_image(filename: str, anonymous_user_id: str | None = Header(None, alias="X-Anonymous-User-ID")):
    """Serve an image saved with a prediction history record."""
    if not re.fullmatch(r"[0-9a-f]{32}\.(jpg|png|webp)", filename):
        raise HTTPException(status_code=404, detail="Image not found")

    user_id = resolve_anonymous_user_id(anonymous_user_id)
    if user_id is None:
        raise HTTPException(status_code=404, detail="Image not found")
    if not user_owns_history_image(f"/api/history/images/{filename}", user_id):
        raise HTTPException(status_code=404, detail="Image not found")
    image_path = get_history_upload_folder() / filename
    if not image_path.is_file():
        raise HTTPException(status_code=404, detail="Image not found")

    media_types = {
        ".jpg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
    }
    return FileResponse(image_path, media_type=media_types[image_path.suffix], headers={"Cache-Control": "private, no-store"})


# --------------------------------------------------
# PLANT IMAGE UPLOAD + AI PREDICTION
# --------------------------------------------------

@router.post("/upload")
async def upload_plant_image(
    file: UploadFile = File(...),
    language: str | None = Form("en"),
    crop: str | None = Form(None),
    anonymous_user_id: str | None = Header(None, alias="X-Anonymous-User-ID"),
):
    user_id = None
    if anonymous_user_id is not None:
        anonymous_user_id = validate_anonymous_session_id(anonymous_user_id)
    # Read at most the limit plus one byte so a large request is not loaded whole.
    max_upload_bytes = 10 * 1024 * 1024
    contents = await file.read(max_upload_bytes + 1)
    if not contents:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty. Please select a valid plant leaf image."
        )

    if len(contents) > max_upload_bytes:
        raise HTTPException(
            status_code=400,
            detail="File size exceeds the 10MB limit. Please upload a smaller image."
        )

    # Validate actual image content; do not trust the filename or MIME header.
    try:
        image_stream = io.BytesIO(contents)
        with Image.open(image_stream) as img:
            img_format = (img.format or "").upper()
            if img_format not in {"JPEG", "JPG", "PNG", "WEBP"}:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported image format ({img_format}). Only JPG, JPEG, PNG, and WEBP images are allowed."
                )
            width, height = img.size
            if width < 64 or height < 64:
                raise HTTPException(
                    status_code=400,
                    detail="Image resolution is too low. Upload an image at least 64 by 64 pixels."
                )
            if width * height > 40_000_000:
                raise HTTPException(
                    status_code=400,
                    detail="Image dimensions are too large. Please upload a smaller image."
                )
            img.verify()
        image_stream.seek(0)
        with Image.open(image_stream) as img:
            rgb_image = ImageOps.exif_transpose(img).convert("RGB")
            stats = ImageStat.Stat(rgb_image)
            # These are basic input-quality checks, not out-of-distribution detection.
            if max(stats.mean) < 8.0:
                raise HTTPException(
                    status_code=400,
                    detail="The image is near-black. Upload a visible, well-lit plant image."
                )
            if max(stats.stddev) < 1.0:
                raise HTTPException(
                    status_code=400,
                    detail="The image is blank or has too little visual contrast. Upload a clear plant image."
                )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is not a valid, readable image. Please choose a JPG, PNG, or WEBP photo."
        )

    # 2. Use a generated temporary name and always remove the upload after inference.
    upload_folder = get_history_upload_folder()
    upload_folder.mkdir(parents=True, exist_ok=True)
    file_path = None

    try:
        with tempfile.NamedTemporaryFile(
            mode="wb", prefix="upload_", suffix=".img", dir=upload_folder, delete=False
        ) as buffer:
            file_path = Path(buffer.name)
            buffer.write(contents)

        if crop and crop.strip():
            supported_crops = {item["name"].casefold() for item in get_supported_crops()}
            if crop.strip().casefold() not in supported_crops:
                raise HTTPException(status_code=400, detail="Selected crop is not supported by this model.")
            result = await run_in_threadpool(predict_disease, file_path, top_k=3, crop=crop.strip())
        else:
            result = await run_in_threadpool(predict_disease, file_path, top_k=3)
    except HTTPException:
        raise
    except ImageQualityError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Plant image inference failed")
        raise HTTPException(
            status_code=500,
            detail="The model could not analyze this image. Please try another clear leaf photo."
        ) from exc
    finally:
        if file_path is not None:
            try:
                file_path.unlink(missing_ok=True)
            except OSError:
                logger.warning("Could not remove temporary plant image")

    if anonymous_user_id is not None:
        try:
            user_id = resolve_anonymous_user_id(anonymous_user_id, create=True)
        except HTTPException as exc:
            if exc.status_code != 503:
                raise
            logger.warning("Prediction will continue without history because anonymous storage is unavailable")

    # 4. Lookup database record for the predicted class
    # The classifier result is still useful when this optional lookup is down.
    disease_data, knowledge_lookup_status = lookup_disease_knowledge(result["disease"], result.get("crop"))

    if disease_data is not None:
        disease = disease_data["disease"]
        disease_id = disease[0]
        disease_name = disease[1]
        crop_name = disease[2]
        description = disease[3] if row_has_verified_source(disease, (5, 4, 6, 7, 9, 10, 11)) else None

        treatments = {}
        for row in disease_data["treatments"]:
            treatment_id = row[0]
            if treatment_id not in treatments:
                treatment_source = source_details_from_row(row, (12, 14, 15, 16, 17, 18))
                if treatment_source is None or not row_has_verified_source(row, (13, 12, 14, 15, 17, 18, 19)):
                    continue
                treatments[treatment_id] = {
                    "id": row[0],
                    "name": row[1],
                    "type": row[2],
                    "description": row[3],
                    "instructions": row[4],
                    "precautions": row[5],
                    "source_url": row[12] if len(row) > 12 else None,
                    "verified": bool(row[13]) if len(row) > 13 else False,
                    "source": treatment_source,
                    "disease_id": disease_id,
                    "application_rates": []
                }

            if len(row) > 6 and row[6] is not None:
                rate_source = source_details_from_row(row, (20, 22, 23, 24, 25, 26))
                if (
                    rate_source is None
                    or not row_has_verified_source(row, (21, 20, 22, 23, 25, 26, 27))
                    or not row[28]
                ):
                    continue
                treatments[treatment_id]["application_rates"].append({
                    "id": row[6],
                    "application_method": row[7] if len(row) > 7 else None,
                    "measurement_unit": row[8] if len(row) > 8 else None,
                    "measurement_unit_key": row[8] if len(row) > 8 else None,
                    "rate": float(row[9]) if len(row) > 9 and row[9] is not None else None,
                    "basis": row[10] if len(row) > 10 else None,
                    "basis_key": row[10] if len(row) > 10 else None,
                    "notes": row[11] if len(row) > 11 else None,
                    "verified": True,
                    "product_formulation": row[28],
                    "source_url": rate_source["url"],
                    "source": rate_source,
                    "disease_id": disease_id,
                })

        symptoms_list = [
            {"id": s[0], "name": s[1], "description": s[2], "source_url": s[3] if len(s) > 3 else None, "verified": bool(s[4]) if len(s) > 4 else False, "source": source_details_from_row(s, (3, 5, 6, 7, 8, 9)), "disease_id": disease_id}
            for s in disease_data["symptoms"]
            if row_has_verified_source(s, (4, 3, 5, 6, 8, 9, 10))
        ]
        causes_list = [
            {"id": c[0], "name": c[1], "description": c[2], "source_url": c[3] if len(c) > 3 else None, "verified": bool(c[4]) if len(c) > 4 else False, "source": source_details_from_row(c, (3, 5, 6, 7, 8, 9)), "disease_id": disease_id}
            for c in disease_data["causes"]
            if row_has_verified_source(c, (4, 3, 5, 6, 8, 9, 10))
        ]
        prevention_list = [
            {"id": p[0], "title": p[1], "description": p[2], "source_url": p[3] if len(p) > 3 else None, "verified": bool(p[4]) if len(p) > 4 else False, "source": source_details_from_row(p, (3, 5, 6, 7, 8, 9)), "disease_id": disease_id}
            for p in disease_data["prevention"]
            if row_has_verified_source(p, (4, 3, 5, 6, 8, 9, 10))
        ]
    else:
        # Honest fallback if a class is not yet monograph-seeded
        disease_id = None
        disease_name = result["condition"]
        crop_name = result["crop"]
        description = None
        treatments = {}
        symptoms_list = []
        causes_list = []
        prevention_list = []

    diagnosis_accepted = bool(result.get("diagnosis_accepted", not result.get("is_uncertain", False)))
    if not diagnosis_accepted:
        # Keep source-verified reference facts explicitly tied to the candidate,
        # but never expose pesticide guidance or application rates for it.
        treatments = {
            treatment_id: {**treatment, "application_rates": []}
            for treatment_id, treatment in treatments.items()
            if re.search(r"cultural|non.?chemical|sanitation|cultural control", treatment.get("type") or "", re.IGNORECASE)
        }

    # Save a permanent copy for the prediction history image endpoint.
    extension_map = {"JPEG": ".jpg", "JPG": ".jpg", "PNG": ".png", "WEBP": ".webp"}
    saved_image_url = None
    saved_image_path = None
    saved_extension = extension_map.get(img_format)
    if saved_extension and user_id is not None:
        saved_filename = f"{uuid.uuid4().hex}{saved_extension}"
        saved_image_path = upload_folder / saved_filename
        try:
            saved_image_path.write_bytes(contents)
            saved_image_url = f"/api/history/images/{saved_filename}"
        except OSError:
            logger.exception("Could not save permanent plant image")

    # 5. Persist prediction history to PostgreSQL
    prediction_id = None
    history_warning = None
    if user_id is None:
        history_warning = "The image was analyzed, but anonymous history storage is unavailable; history was not saved."
    else:
        try:
            prediction_id = save_prediction(
                crop_id=None,
                crop_name=crop_name,
                disease_id=disease_id,
                confidence=result["confidence"],
                image_url=saved_image_url,
                model_version="efficientnet_v2_s",
                user_id=user_id,
                confidence_tier=result.get("confidence_tier"),
                diagnosis_accepted=diagnosis_accepted,
                is_healthy=bool(result.get("is_healthy", False)),
                confidence_margin=result.get("confidence_margin"),
                class_id=result.get("class_id"),
                canonical_key=result.get("canonical_key"),
            )
        except Exception:
            logger.exception("Prediction history could not be saved")
            history_warning = "The image was analyzed, but prediction history could not be saved."
            if saved_image_path is not None:
                try:
                    saved_image_path.unlink(missing_ok=True)
                except OSError:
                    logger.warning("Could not remove an image whose history row failed to save")

    if prediction_id is not None and user_id is not None:
        try:
            create_prediction_notification(user_id, prediction_id)
        except Exception:
            logger.exception("Prediction was saved but its completion notification could not be recorded")

    normalized_language = normalize_language(language)
    response = {
        "message": "Plant image analyzed successfully 🌱",
        "filename": re.split(r"[/\\]", file.filename or "")[-1],
        "prediction": result["disease"],
        "class_id": result.get("class_id"),
        "canonical_key": result.get("canonical_key"),
        "pipeline_version": "2.4.0",
        "model_signature": "efficientnet_v2_s_best.onnx",
        "inference_timestamp_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "prediction_metadata": {
            "predicted_class_id": result.get("class_id"),
            "canonical_key": result.get("canonical_key"),
            "crop_name": crop_name,
            "disease_name": disease_name,
            "is_healthy": result.get("is_healthy", False),
            "is_single_class_crop": result.get("is_single_class_crop", False),
        },
        "confidence_analysis": {
            "confidence_score": float(result["confidence"]) / 100.0,
            "score_type": result.get("score_type", "uncalibrated_model_score"),
            "selected_crop_model_score": result.get("selected_crop_model_score"),
            "selected_crop_model_mass": result.get("selected_crop_model_mass"),
            "candidate_score": result.get("candidate_score"),
            "candidate_score_type": result.get("candidate_score_type", "uncalibrated_model_score"),
            "confidence_tier": result.get("confidence_tier"),
            "top1_top2_margin": result.get("confidence_margin"),
            "ood_flag": result.get("ood_flag", False),
            "ood_detection_method": result.get("ood_detection_method"),
        },
        "handshake_metadata": {
            "input_spatial_dimensions": [224, 224],
            "execution_device": "CPU_ONNX_RUNTIME",
        },
        "confidence": result["confidence"],
        "score": result["confidence"],
        "prediction_available": result.get("prediction_available", True),
        "model_score_band": result.get("model_score_band"),
        "score_type": result.get("score_type", "uncalibrated_model_score"),
        "score_label": "Uncalibrated original model score for selected crop (%)" if result.get("crop_masked") else "Uncalibrated model score (%)",
        "candidate_score": result.get("candidate_score"),
        "candidate_score_type": result.get("candidate_score_type", "uncalibrated_model_score"),
        "selected_crop": result.get("selected_crop"),
        "crop_masked": bool(result.get("crop_masked", False)),
        "status": result["status"],
        "uncertainty_warning": result.get("uncertainty_warning"),
        "is_healthy": result.get("is_healthy", False),
        "is_single_class_crop": result.get("is_single_class_crop", False),
        "single_class_disclaimer": result.get("single_class_disclaimer"),
        "confidence_tier": result.get("confidence_tier"),
        "confidence_margin": result.get("confidence_margin"),
        "diagnosis_action": result.get("diagnosis_action"),
        "diagnosis_accepted": diagnosis_accepted,
        "diagnosis_suppressed": result.get("diagnosis_suppressed", not diagnosis_accepted),
        "ood_flag": result.get("ood_flag", False),
        "is_uncertain": result.get("is_uncertain", False),
        "uncertain": result.get("uncertain", result.get("is_uncertain", False)),
        "prediction_id": prediction_id,
        "knowledge_status": knowledge_lookup_status,
        "history_saved": prediction_id is not None,
        "history_warning": history_warning,
        "top_predictions": result.get("top_predictions", []),
        "top_k_candidates": result.get("top_predictions", []),
        "disease": {
            "id": disease_id,
            "name": disease_name,
            "crop_name": crop_name,
            "description": description,
            "source_url": disease_data["disease"][4] if disease_data and len(disease_data["disease"]) > 4 else None,
            "verified": bool(disease_data["disease"][5]) if disease_data and len(disease_data["disease"]) > 5 else False,
            "source": source_details_from_row(disease_data["disease"], (4, 6, 7, 8, 9, 10)) if disease_data else None,
            "disease_id": disease_id,
        },
        "symptoms": symptoms_list,
        "causes": causes_list,
        "treatments": list(treatments.values()),
        "prevention": prevention_list
    }

    return localize_disease_payload(response, normalized_language)


@router.post("/chat")
async def chat_with_plant_assistant(request: ChatRequest):
    message = request.message.strip()

    if not message:
        raise HTTPException(status_code=400, detail="Message is required.")

    language = normalize_language(request.language)
    lower_message = message.lower()

    disease_context = None
    context_used = False
    disease_name = None
    crop_name = request.crop.strip() if request.crop else None

    if request.disease_id is not None:
        disease_context = get_disease_details(request.disease_id)
    elif request.disease:
        disease_context = get_disease_by_name(request.disease, crop_name)

    if disease_context is not None:
        context_used = True
        disease_name = disease_context["disease"][1]
        crop_name = disease_context["disease"][2]

    def source_rows(category):
        if disease_context is None:
            return []
        row_specs = {
            "disease": (
                [disease_context.get("disease")],
                (5, 4, 6, 7, 9, 10, 11),
                (4, 6, 7, 8, 9, 10),
            ),
            "symptoms": (
                disease_context.get("symptoms", []),
                (4, 3, 5, 6, 8, 9, 10),
                (3, 5, 6, 7, 8, 9),
            ),
            "causes": (
                disease_context.get("causes", []),
                (4, 3, 5, 6, 8, 9, 10),
                (3, 5, 6, 7, 8, 9),
            ),
            "prevention": (
                disease_context.get("prevention", []),
                (4, 3, 5, 6, 8, 9, 10),
                (3, 5, 6, 7, 8, 9),
            ),
            "treatments": (
                disease_context.get("treatments", []),
                (13, 12, 14, 15, 17, 18, 19),
                (12, 14, 15, 16, 17, 18),
            ),
        }
        rows, verification_indices, source_indices = row_specs[category]
        sources = []
        for row in rows:
            if row is None:
                continue
            try:
                if not is_verified_guidance_record(*[row[index] for index in verification_indices]):
                    continue
                source = source_details_from_row(row, source_indices)
            except (IndexError, TypeError):
                continue
            if source:
                sources.append(source)
        return sources

    def chat_payload(response, categories=(), extra_sources=()):
        if request.diagnosis_accepted is False and disease_context is not None:
            already_caveated = "unconfirmed" in response.lower() or "உறுதிப்படுத்தப்படவில்லை" in response
            if not already_caveated:
                caveat = (
                    "இந்தப் பட முடிவு உறுதிப்படுத்தப்படாத சாத்தியமான கணிப்பு மட்டுமே; உறுதிப்படுத்தப்பட்ட நோய் கண்டறிதல் அல்ல. "
                    if language == "ta"
                    else "The image result is an unconfirmed candidate, not a confirmed diagnosis. "
                )
                response = caveat + response
        sources = []
        seen_sources = set()
        for category in categories:
            for source in source_rows(category):
                key = (source["url"], source["title"], source["supports"])
                if key not in seen_sources:
                    seen_sources.add(key)
                    sources.append(source)
        for source in extra_sources:
            if not source:
                continue
            key = (source["url"], source["title"], source["supports"])
            if key not in seen_sources:
                seen_sources.add(key)
                sources.append(source)
        return {
            "response": response,
            "context_used": context_used,
            "disease": disease_name,
            "sources": sources,
        }

    def clean_label(value):
        return value.strip() if value else "Unknown"

    symptom_keywords = [
        "symptom", "symptoms", "signs", "identify", "look for", "how do i know",
        "அறிகுறி", "அறிகுறிகள்", "அடையாளம்", "என்ன அறிகுறிகள்", "அறிகுறிகள் என்ன", "எந்த அறிகுறிகள்", "எப்படி அறிகுறிகள்", "அறிகுறிகள் எப்படி",
    ]
    cause_keywords = [
        "cause", "causes", "why did this happen", "what caused", "what causes this", "why is this happening", "how did this happen",
        "காரணம்", "காரணங்கள்", "காரணம் என்ன", "என்ன காரணம்", "ஏன்", "ஏன் ஏற்பட்டது", "எப்படி ஏற்பட்டது", "என்ன காரணங்கள்",
    ]
    treatment_keywords = [
        "treat", "treatment", "cure", "medicine", "medication", "control this disease", "how can i manage", "how to cure", "how to treat", "what should i do",
        "சிகிச்சை", "சிகிச்சை என்ன", "எப்படி சிகிச்சை", "சிகிச்சை எப்படி", "குணப்படுத்த", "மருந்து", "மருந்து எப்படி", "கட்டுப்படுத்த", "என்ன செய்ய வேண்டும்", "எப்படி நடத்துவது", "எப்படி செய்வது",
    ]
    prevention_keywords = [
        "prevent", "prevention", "precaution", "avoid", "stop it from spreading", "keep it from spreading",
        "தடுப்பு", "தடுக்க", "தவிர்க்க", "தடுப்பது", "தடுப்பு எப்படி", "எப்படி தடுப்பது", "எப்படி பரவாமல்", "பரவாமல்", "பரவாமல் தடுக்க", "பரவாமல் இருப்பது", "தடுக்க எப்படி",
    ]
    acreage_keywords = [
        "acre", "acres", "hectare", "hectares", "quantity", "amount", "how much", "how many", "application rate", "dosage", "how much treatment", "how much should i apply", "per acre", "per hectare",
        "ஏக்கர்", "ஏக்கர்களில்", "ஏக்கருக்கு", "ஹெக்டேர்", "ஹெக்டேருக்கு", "ஹெக்டேர்களில்", "அளவு", "எவ்வளவு", "தேவை", "மருந்து அளவு", "எவ்வளவு மருந்து", "மருந்து எவ்வளவு", "எவ்வளவு மருந்து வேண்டும்",
    ]
    disease_keywords = [
        "what disease", "detected disease", "what is the disease", "what disease is this", "what disease does my plant have", "what is this disease", "what disease is this plant",
        "என்ன நோய்", "நோய் என்ன", "இந்த நோய்", "இது என்ன நோய்", "என்ன நோய் இது", "நோய் எது", "இந்த நோய் என்ன", "எது நோய்",
    ]
    reliability_keywords = [
        "reliable", "trust", "accurate", "confidence", "sure",
        "நம்பகமான", "நம்பிக்கை", "உறுதி", "துல்லியம்", "நம்பகத்தன்மை", "நம்பகமானது",
    ]

    def ta_response(text: str) -> str:
        return text if language == "ta" else text

    if any(keyword in lower_message for keyword in disease_keywords):
        if disease_context is not None:
            if language == "ta":
                response = (
                    f"தற்போதைய கண்டறியப்பட்ட நோய் {disease_name}. "
                    f"இது {crop_name} பயிருடன் தொடர்புடையது மற்றும் தற்போதைய படக் கண்டறிதல் சூழலில் அடிப்படையாகிறது."
                )
            else:
                response = (
                    f"The current detected disease is {disease_name}. "
                    f"This is associated with {crop_name} and is based on the current image prediction context."
                )
        else:
            if language == "ta":
                response = "தற்போது எந்த நோய் சூழலும் என்னிடம் இல்லை. ஒரு தாவரப் படத்தை பதிவேற்றி அல்லது நோயின் பெயரை குறிப்பிடவும், இதை Plant Guard அறிவு தளத்தில் தேடிப்பெற முடியும்."
            else:
                response = "I do not have a current detected disease in context. Please upload a plant image or specify the disease name so I can look it up in the Plant Guard knowledge base."
        return chat_payload(response, ("disease",) if disease_context is not None else ())

    if any(keyword in lower_message for keyword in symptom_keywords):
        if disease_context is None:
            if language == "ta":
                response = "தற்போது எந்த நோய் சூழலும் இல்லை. படம் பதிவேற்றவும் அல்லது நோயை குறிப்பிடவும், அறிவு தளத்தில் அறிகுறிகளைத் தேடலாம்."
            else:
                response = "I do not have a current disease in context. Upload an image or specify the disease to look up the known symptoms in the database."
            return chat_payload(response)

        symptoms = disease_context["symptoms"]
        if not symptoms:
            if language == "ta":
                response = f"{disease_name} நோய்க்கான அறிகுறி தரவு தற்போதைய அறிவு தளத்தில் கிடைக்கவில்லை."
            else:
                response = f"I could not find symptom data for {disease_name} in the current knowledge base."
        else:
            symptom_list = "; ".join(f"{item[1]}" for item in symptoms[:5])
            if language == "ta":
                response = f"{disease_name} நோயின் அறிகுறிகள்: {symptom_list}."
            else:
                response = f"For {disease_name}, the known symptoms include: {symptom_list}."
        return chat_payload(response, ("symptoms",))

    if any(keyword in lower_message for keyword in cause_keywords):
        if disease_context is None:
            if language == "ta":
                response = "தற்போது எந்த நோய் சூழலும் இல்லை. படம் பதிவேற்றவும் அல்லது நோயை குறிப்பிடவும், காரணங்களை சரிபார்க்கலாம்."
            else:
                response = "I do not have a current disease in context. Upload an image or specify the disease to check the known causes in the database."
            return chat_payload(response)

        causes = disease_context["causes"]
        if not causes:
            if language == "ta":
                response = f"{disease_name} நோய்க்கான காரணத் தகவல் தற்போதைய அறிவு தளத்தில் இல்லை."
            else:
                response = f"I could not find cause information for {disease_name} in the current knowledge base."
        else:
            cause_list = "; ".join(f"{item[1]}" for item in causes[:5])
            if language == "ta":
                response = f"{disease_name} நோய்க்கான காரணங்கள்: {cause_list}."
            else:
                response = f"The known causes for {disease_name} include: {cause_list}."
        return chat_payload(response, ("causes",))

    if any(keyword in lower_message for keyword in acreage_keywords) or re.search(
        r"\b\d+(?:\.\d+)?\s*ha\b", lower_message
    ):
        if request.diagnosis_accepted is False or (
            request.disease_id is not None and request.diagnosis_accepted is not True
        ):
            response = (
                "இந்தப் படத்தின் நோய் அடையாளம் உறுதிப்படுத்தப்படவில்லை. சிகிச்சை அல்லது அளவை கணக்கிடுவதற்கு முன் வேளாண் நிபுணரிடம் நோயை உறுதிப்படுத்தவும்."
                if language == "ta"
                else "This image's disease candidate is unconfirmed. Confirm the disease with a qualified agricultural expert before calculating or applying any treatment."
            )
            return chat_payload(response)
        if disease_context is None:
            if language == "ta":
                response = "ஏக்கர் அடிப்படையில் சிகிச்சை அளவை கணக்கிடுவதற்கு தற்போதைய நோய் சூழல் தேவை. படத்தை பதிவேற்றவும் அல்லது நோயை குறிப்பிடவும்."
            else:
                response = "I need the current disease context to calculate acreage-based treatment requirements from the database. Please upload a plant image or specify the disease."
            return chat_payload(response)

        area_match = re.search(
            r"(?P<value>\d+(?:\.\d+)?)\s*(?P<unit>acres?|hectares?|ha|ஏக்கர்களில்|ஏக்கருக்கு|ஏக்கர்|ஹெக்டேருக்கு|ஹெக்டேர்களில்|ஹெக்டேர்)(?![a-z])",
            lower_message,
        )
        area_value = float(area_match.group("value")) if area_match else None
        area_label = area_match.group("unit") if area_match else None
        requested_area_unit = None
        if area_label:
            requested_area_unit = "acre" if area_label.startswith("acre") or "ஏக்கர்" in area_label else "ha"

        if area_value is None or not math.isfinite(area_value) or area_value <= 0:
            if language == "ta":
                response = "பாதிக்கப்பட்ட பரப்பளவை ஏக்கர் அல்லது ஹெக்டேரில் குறிப்பிடும்போது மட்டும், சரிபார்க்கப்பட்ட லேபிள் வீதத்தின்படி கணக்கிட முடியும். உதாரணம்: '2 ஏக்கருக்கு எவ்வளவு மருந்து வேண்டும்?'"
            else:
                response = "I can calculate treatment quantities when you specify the affected area in acres or hectares. For example: 'How much treatment do I need for 2 acres?'."
            return chat_payload(response)

        area_rates = []
        for row in disease_context["treatments"]:
            if len(row) <= 28 or row[6] is None:
                continue
            if not is_verified_guidance_record(
                row[21], row[20], row[22], row[23], row[25], row[26], row[27]
            ) or not isinstance(row[28], str) or not row[28].strip():
                continue
            try:
                rate = float(row[9])
            except (TypeError, ValueError, OverflowError):
                continue
            unit = str(row[8] or "").strip()
            basis = str(row[10] or "").strip().lower()
            unit_match = re.fullmatch(
                r"(?P<quantity>g|kg|ml|l)\s*/\s*(?P<area>acres?|hectares?|ha)",
                unit,
                flags=re.IGNORECASE,
            )
            if not math.isfinite(rate) or rate <= 0 or not unit_match:
                continue
            rate_area_label = unit_match.group("area").lower()
            rate_area_unit = "acre" if rate_area_label.startswith("acre") else "ha"
            valid_bases = {"per acre", "per acres"} if rate_area_unit == "acre" else {"per ha", "per hectare", "per hectares"}
            if basis not in valid_bases:
                continue
            rate_source = source_details_from_row(row, (20, 22, 23, 24, 25, 26))
            if not rate_source:
                continue
            area_rates.append({
                "product": row[28].strip(),
                "rate": rate,
                "quantity_unit": unit_match.group("quantity").lower(),
                "area_unit": rate_area_unit,
                "unit": unit,
                "method": row[7],
                "basis": row[10],
                "notes": str(row[11] or "").strip(),
                "source": rate_source,
            })

        if not area_rates:
            if language == "ta":
                response = f"தற்போதைய அறிவு தளத்தில் {disease_name} நோய்க்கான இந்த பரப்பளவு அலகில் சரிபார்க்கப்பட்ட பயன்பாட்டு வீதம் கிடைக்கவில்லை. நான் யூகிக்க மாட்டேன்; தற்போதைய தயாரிப்பு லேபிள் மற்றும் விவசாய வழிகாட்டல்களை சரிபார்க்கவும்."
            else:
                area_rate_description = "acreage-based application rate" if requested_area_unit == "acre" else "hectare-based application rate"
                response = f"The current knowledge base does not include a usable {area_rate_description} for {disease_name}. I should not guess a rate. Please verify the current product label and applicable agricultural guidance."
            return chat_payload(response)

        selected = area_rates[0]
        acre_to_hectare = 0.40468564224
        rate_area_value = area_value
        if requested_area_unit != selected["area_unit"]:
            rate_area_value = area_value * acre_to_hectare if requested_area_unit == "acre" else area_value / acre_to_hectare
        total_required = rate_area_value * float(selected["rate"])
        if not math.isfinite(total_required):
            if language == "ta":
                response = "கணக்கிடப்பட்ட பரப்பளவு மிகப் பெரியதாக உள்ளது. சரியான ஏக்கர் எண்ணை உள்ளிட்டு மீண்டும் முயற்சிக்கவும்."
            else:
                response = "That area is too large to calculate safely. Please enter a valid acreage value and try again."
            return chat_payload(response)
        requested_area_name = "acre" if requested_area_unit == "acre" else "hectare"
        if requested_area_name == "acre":
            requested_area_name = "ஏக்கர்" if language == "ta" else ("acre" if area_value == 1 else "acres")
        else:
            requested_area_name = "ஹெக்டேர்" if language == "ta" else ("hectare" if area_value == 1 else "hectares")
        if selected["area_unit"] != requested_area_unit:
            if language == "ta":
                rate_area_name = "ஹெக்டேர்" if selected["area_unit"] == "ha" else "ஏக்கர்"
            elif selected["area_unit"] == "ha":
                rate_area_name = "hectare" if abs(rate_area_value - 1) < 1e-9 else "hectares"
            else:
                rate_area_name = "acre" if abs(rate_area_value - 1) < 1e-9 else "acres"
            calculation_area = f"{rate_area_value:.2f} {rate_area_name}"
            displayed_area = f"{area_value:g} {requested_area_name} ({calculation_area})"
        else:
            displayed_area = f"{area_value:g} {requested_area_name}"
        product_rate = f"{selected['rate']:g} {selected['quantity_unit']}/{selected['area_unit']}"
        total_amount = f"{total_required:.2f} {selected['quantity_unit']}"
        label_notes = f" Label instructions: {selected['notes']}" if selected["notes"] else ""
        if language == "ta":
            response = (
                f"சரிபார்க்கப்பட்ட லேபிளின்படி {selected['product']} வீதம் {product_rate}. {displayed_area} பரப்பளவுக்கு மதிப்பிடப்பட்ட அளவு {total_amount}. "
                f"இந்தத் துல்லியமான தயாரிப்பு வடிவத்திற்கான தற்போதைய லேபிளையும் உள்ளூர் விதிகளையும் பயன்படுத்துவதற்கு முன் சரிபார்க்கவும்.{label_notes}"
            )
        else:
            response = (
                f"The source-backed rate for {selected['product']} is {product_rate}. "
                f"For {displayed_area}, the estimated product quantity is {total_amount}. "
                f"Use only this exact formulation and check its current package label and applicable local rules before use.{label_notes}"
            )
        return chat_payload(response, extra_sources=(selected["source"],))

    if any(keyword in lower_message for keyword in treatment_keywords):
        if disease_context is None:
            if language == "ta":
                response = "தற்போது எந்த நோய் சூழலும் இல்லை. படம் பதிவேற்றவும் அல்லது நோயை குறிப்பிடவும், விவசாய அறிவு தளத்திலிருந்து சிகிச்சை வழிகாட்டலை பெறலாம்."
            else:
                response = "I do not have a current disease in context. Upload an image or specify the disease to get treatment guidance from the agricultural knowledge base."
            return chat_payload(response)

        treatments = disease_context["treatments"]
        if not treatments:
            if language == "ta":
                response = f"{disease_name} நோய்க்கான சிகிச்சை வழிகாட்டல் தற்போதைய தரவுத்தளத்தில் கிடைக்கவில்லை."
            else:
                response = f"I could not find treatment guidance for {disease_name} in the current database."
        else:
            treatment_names = "; ".join(f"{item[1]}" for item in treatments[:5])
            if language == "ta":
                response = f"{disease_name} நோய்க்கான சிகிச்சை விருப்பங்கள்: {treatment_names}. தற்போதைய அறிவு தளத்தைப் பயன்படுத்தி பொருள் லேபிள் மற்றும் வழிகாட்டல்களைப் பின்பற்றவும்."
            else:
                response = f"Treatment options for {disease_name} include: {treatment_names}. Use the disease-specific treatment guidance and product label instructions from the current knowledge base."
        return chat_payload(response, ("treatments",))

    if any(keyword in lower_message for keyword in prevention_keywords):
        if disease_context is None:
            if language == "ta":
                response = "தற்போது எந்த நோய் சூழலும் இல்லை. படம் பதிவேற்றவும் அல்லது நோயை குறிப்பிடவும், தடுப்பு வழிமுறைகளை தரவுத்தளத்தில் பார்க்கலாம்."
            else:
                response = "I do not have a current disease in context. Upload an image or specify the disease to look up prevention guidance from the database."
            return chat_payload(response)

        prevention = disease_context["prevention"]
        if not prevention:
            if language == "ta":
                response = f"{disease_name} நோய்க்கான தடுப்பு வழிமுறைகள் தற்போதைய தரவுத்தளத்தில் கிடைக்கவில்லை."
            else:
                response = f"I could not find prevention guidance for {disease_name} in the current database."
        else:
            prevention_lines = "; ".join(f"{item[1]}" for item in prevention[:5])
            if language == "ta":
                response = f"{disease_name} நோய்க்கான தடுப்பு வழிமுறைகள்: {prevention_lines}."
            else:
                response = f"Prevention guidance for {disease_name} includes: {prevention_lines}."
        return chat_payload(response, ("prevention",))

    if any(keyword in lower_message for keyword in reliability_keywords):
        confidence_value = request.confidence
        if confidence_value is not None:
            if language == "ta":
                response = (
                    f"தற்போதைய AI கணிப்பு நம்பகத்தன்மை {confidence_value:.2f}%. இது பட அடிப்படையிலான மாதிரி கணிப்பு; குறைந்த நம்பகத்தன்மை இருந்தால் அது உறுதியான நோய் கண்டறிதலாக எடுத்துக்கொள்ளப்படக்கூடாது. புல மதிப்பீடு மற்றும் நிபுணர் வழிகாட்டல் ஆகியவற்றுடன் இணைந்து இதைப் பயன்படுத்துவது சிறந்தது."
                )
            else:
                response = (
                    f"The current AI prediction confidence is {confidence_value:.2f}%. This is an image-based model prediction and should not be treated as a guaranteed diagnosis, especially when confidence is low. It is best used as a support tool alongside field observation and expert guidance."
                )
        else:
            if language == "ta":
                response = "AI கணிப்பு ஒரு பட அடிப்படையிலான மாதிரி மதிப்பீடு மட்டுமே; இது உறுதியான நோய் கண்டறிதல் அல்ல. புல அவதானிப்பு மற்றும் நிபுணர் வழிகாட்டலுடன் சேர்த்து பயன்படுத்துவது சிறந்தது."
            else:
                response = "The AI prediction is an image-based model estimate and should not be treated as a guaranteed diagnosis. It is best used as a support tool alongside field observation and expert guidance."
        return chat_payload(response, ("disease",) if disease_context is not None else ())

    if disease_context is not None:
        base_context = (
            f"{disease_name} நோய் கண்டறியப்பட்டது. " if language == "ta" else f"The detected disease is {disease_name}. "
        )
        base_context += (
            "தற்போதைய அறிவு தளத்தில் அறிகுறிகள், காரணங்கள், சிகிச்சை மற்றும் தடுப்பு வழிமுறைகள் உள்ளன. " if language == "ta" else "The current knowledge base includes symptoms, causes, treatments, and prevention guidance for this condition. "
        )

        if "what are the symptoms" in lower_message or "symptoms" in lower_message or "அறிகுறி" in lower_message or "அறிகுறிகள்" in lower_message:
            symptoms = disease_context["symptoms"]
            symptom_list = "; ".join(f"{item[1]}" for item in symptoms[:5])
            response = f"{base_context} {'அறிகுறிகள்:' if language == 'ta' else 'Symptoms include:'} {symptom_list}."
        elif "cause" in lower_message or "why" in lower_message or "காரணம்" in lower_message or "ஏன்" in lower_message:
            causes = disease_context["causes"]
            cause_list = "; ".join(f"{item[1]}" for item in causes[:5])
            response = f"{base_context} {'சாத்தியமான காரணங்கள்:' if language == 'ta' else 'Common causes include:'} {cause_list}."
        elif "treat" in lower_message or "சிகிச்சை" in lower_message:
            treatments = disease_context["treatments"]
            treatment_names = "; ".join(f"{item[1]}" for item in treatments[:5])
            if language == "ta":
                response = f"{base_context}சிகிச்சை விருப்பங்கள்: {treatment_names}. பயன்படுத்துவதற்கு முன் தயாரிப்பு லேபிள் மற்றும் உள்ளூர் விவசாய வழிகாட்டல்களைப் பின்பற்றவும்."
            else:
                response = f"{base_context}Treatment options include: {treatment_names}. Use the product label and local agricultural guidance when applying them."
        elif "prevent" in lower_message or "தடுப்பு" in lower_message:
            prevention = disease_context["prevention"]
            prevention_lines = "; ".join(f"{item[1]}" for item in prevention[:5])
            if language == "ta":
                response = f"{base_context}தடுப்பு வழிமுறைகள்: {prevention_lines}."
            else:
                response = f"{base_context}Prevention guidance includes: {prevention_lines}."
        else:
            if language == "ta":
                response = f"{base_context}அறிகுறிகள், காரணங்கள், சிகிச்சை, தடுப்பு மற்றும் ஏக்கர் அடிப்படையிலான சிகிச்சை பற்றிய கேள்விகளுக்கு நான் உதவ முடியும்."
            else:
                response = f"{base_context}I can help with symptoms, causes, treatments, prevention, and acreage-based treatment questions for the current disease."
        return chat_payload(response, ("disease", "symptoms", "causes", "treatments", "prevention"))

    if language == "ta":
        response = "நான் தற்போது Plant Guard AI விவசாய அறிவு தளத்தில் கவனம் செலுத்துகிறேன். ஒரு தாவரப் படத்தை பதிவேற்றவும் அல்லது பயிர் மற்றும் நோயின் பெயரை சொல்லவும், தரவுத்தளத்திலிருந்து அடிப்படையான பதிலை நான் வழங்குவேன்."
    else:
        response = "I currently focus on the Plant Guard AI agriculture knowledge base. Please upload a plant image or tell me the crop and disease name so I can provide a grounded answer from the database."
    return chat_payload(response)
