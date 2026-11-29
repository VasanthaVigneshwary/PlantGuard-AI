import os
import json
from pathlib import Path
from typing import Dict, Any, List
import numpy as np
from PIL import Image, ImageOps
import onnxruntime as ort

# Base directory resolution
BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
ONNX_MODEL_PATH = MODELS_DIR / "efficientnet_v2_s_best.onnx"
CLASSES_JSON_PATH = MODELS_DIR / "classes.json"
CLASS_NAMES_TXT_PATH = MODELS_DIR / "class_names.txt"
UNCERTAINTY_THRESHOLD_PATH = BASE_DIR / "uncertainty_threshold.json"
# Conservative fallback heuristic only; it is not a validated confidence threshold.
DEFAULT_UNCERTAINTY_SCORE_THRESHOLD = 0.80

# ImageNet normalization parameters for EfficientNetV2
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

_session = None
_class_names = []
_class_ids: List[str] = []
_canonical_keys: List[str] = []

# The 268-image PlantDoc field-validation subset showed its best measured
# Prior field evaluation informed conservative diagnosis confirmation, but
# successful finite inference outputs are now displayed as unconfirmed candidates.
HIGH_CONFIDENCE_MARGIN = 0.20
HIGH_CONFIDENCE_THRESHOLD = 0.95
# Production field validation on 268 PlantDoc images did not support the prior
# 0.75 high-confidence gate. This deliberately conservative floor had zero
# covered examples in that evaluation; it avoids presenting field predictions
# as validated until more representative data support a usable threshold.
HIGH_CONFIDENCE_THRESHOLD = 0.95
SINGLE_CLASS_DISCLAIMER = (
    "This crop is represented by one model class. The result only indicates similarity "
    "to that trained class and cannot rule out other diseases or a healthy condition."
)


class ImageQualityError(ValueError):
    """Raised when an image lacks enough visible detail for inference."""


def get_inference_session() -> ort.InferenceSession:
    """Load and cache ONNX runtime session (singleton)."""
    global _session
    if _session is None:
        if not ONNX_MODEL_PATH.exists():
            raise FileNotFoundError(f"Model file not found at {ONNX_MODEL_PATH}")
        # Configure session options for fast CPU execution
        opts = ort.SessionOptions()
        opts.inter_op_num_threads = 2
        opts.intra_op_num_threads = 2
        session = ort.InferenceSession(
            str(ONNX_MODEL_PATH),
            sess_options=opts,
            providers=["CPUExecutionProvider"]
        )
        validate_inference_signature(session)
        _session = session
    return _session


def validate_inference_signature(session: ort.InferenceSession) -> None:
    """Fail early when a deployed ONNX artifact is incompatible with this pipeline."""
    inputs = session.get_inputs()
    outputs = session.get_outputs()
    if len(inputs) != 1 or inputs[0].type != "tensor(float)":
        raise RuntimeError("Model must expose one float32 image input")
    input_shape = inputs[0].shape
    if len(input_shape) != 4 or input_shape[1:] != [3, 224, 224]:
        raise RuntimeError(f"Model input must have shape [batch, 3, 224, 224]; found {input_shape}")
    if len(outputs) != 1 or outputs[0].type != "tensor(float)":
        raise RuntimeError("Model must expose one float32 logits output")
    output_shape = outputs[0].shape
    if len(output_shape) != 2 or output_shape[-1] != 38:
        raise RuntimeError(f"Model output must have shape [batch, 38]; found {output_shape}")


def get_class_names() -> List[str]:
    """Load labels and reject disagreement between the indexed and text lists."""
    global _class_names, _class_ids, _canonical_keys
    if not _class_names:
        json_classes = None
        metadata = {}
        if CLASSES_JSON_PATH.exists():
            with open(CLASSES_JSON_PATH, "r", encoding="utf-8") as f:
                metadata = json.load(f)
                json_classes = metadata.get("classes")
        text_classes = None
        if CLASS_NAMES_TXT_PATH.exists():
            with open(CLASS_NAMES_TXT_PATH, "r", encoding="utf-8") as f:
                parsed = []
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    index, separator, label = line.partition(": ")
                    if not separator or not index.isdigit() or int(index) != len(parsed) or not label:
                        raise RuntimeError("Invalid indexed class label in class_names.txt")
                    parsed.append(label)
                text_classes = parsed
        if json_classes is not None and text_classes is not None and json_classes != text_classes:
            raise RuntimeError("classes.json and class_names.txt disagree on output class order")
        _class_names = json_classes if json_classes is not None else (text_classes or [])
        if (not isinstance(_class_names, list) or not _class_names
                or not all(isinstance(label, str) and label for label in _class_names)
                or len(_class_names) != len(set(_class_names))):
            raise RuntimeError("Failed to load class names list.")
        expected_ids = [f"class_{index:02d}" for index in range(len(_class_names))]
        metadata_ids = metadata.get("class_ids")
        if metadata_ids is not None and metadata_ids != expected_ids:
            raise RuntimeError("classes.json class_ids do not match the model output order")
        metadata_keys = metadata.get("canonical_keys")
        if metadata_keys is not None and (
            not isinstance(metadata_keys, list)
            or len(metadata_keys) != len(_class_names)
            or not all(isinstance(key, str) and key for key in metadata_keys)
            or len(metadata_keys) != len(set(metadata_keys))
        ):
            raise RuntimeError("classes.json canonical_keys must contain one unique key per model output")
        _class_ids = metadata_ids or expected_ids
        _canonical_keys = metadata_keys or [
            label.lower().replace("___", "_").replace(" ", "_").replace(",", "").replace("(", "").replace(")", "")
            for label in _class_names
        ]
    return _class_names


def get_supported_crops() -> List[Dict[str, Any]]:
    """Return the crop labels exactly as parsed from the frozen class list."""
    counts: Dict[str, int] = {}
    for class_name in get_class_names():
        crop_name, _, _ = parse_class_label(class_name)
        counts[crop_name] = counts.get(crop_name, 0) + 1
    return [{"name": name, "class_count": counts[name]} for name in counts]


def preprocess_image(image: Image.Image) -> np.ndarray:
    """Apply the upstream model-card preprocessing and return a float32 NCHW batch."""
    oriented = ImageOps.exif_transpose(image)
    rgb = oriented.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
    arr = np.asarray(rgb, dtype=np.float32) / 255.0
    arr = (arr - IMAGENET_MEAN) / IMAGENET_STD
    return np.expand_dims(np.transpose(arr, (2, 0, 1)), axis=0).astype(np.float32)


def get_uncertainty_score_threshold() -> float:
    """Read the validation-selected threshold; fall back to a documented heuristic."""
    try:
        with UNCERTAINTY_THRESHOLD_PATH.open("r", encoding="utf-8") as threshold_file:
            threshold = float(json.load(threshold_file)["threshold_score"])
        if not 0.0 <= threshold <= 1.0:
            raise ValueError("uncertainty threshold must be between 0 and 1")
        return threshold
    except (OSError, KeyError, TypeError, ValueError, json.JSONDecodeError):
        return DEFAULT_UNCERTAINTY_SCORE_THRESHOLD


def parse_class_label(class_name: str) -> tuple[str, str, bool]:
    """Split class label into crop, condition, and healthy flag."""
    if "___" in class_name:
        parts = class_name.split("___", 1)
        crop = parts[0].replace("_", " ").strip()
        condition = parts[1].replace("_", " ").strip()
    else:
        crop = "Plant"
        condition = class_name.replace("_", " ").strip()

    is_healthy = condition.lower() == "healthy"
    return crop, condition, is_healthy


def predict_disease(image_path: str | Path, top_k: int = 5, crop: str | None = None) -> Dict[str, Any]:
    """
    Predict plant disease using the EfficientNetV2-S ONNX model.
    Applies ImageNet normalization and returns a raw softmax score.

    The returned score is not a calibrated probability and is not evidence that
    the image belongs to one of the model's supported classes.
    """
    if top_k < 1:
        raise ValueError("top_k must be at least 1")
    path_obj = Path(image_path)
    if not path_obj.exists():
        raise FileNotFoundError(f"Image not found at {image_path}")

    # 1. Open and validate image format
    with Image.open(path_obj) as img:
        rgb_image = img.convert("RGB")
        # Check image dimensions
        width, height = rgb_image.size
        if width < 10 or height < 10:
            raise ValueError("Image dimensions are too small to analyze.")

        # Check for near-blank or monochromatic images
        img_np = np.array(rgb_image, dtype=np.float32)
        pixel_std = float(np.std(img_np))
        if pixel_std < 12.0:
            raise ImageQualityError(
                "The image has too little visual contrast or leaf detail. "
                "Please upload a clear, well-lit photo of a plant leaf."
            )

        tensor = preprocess_image(rgb_image)

    # 5. Run ONNX model inference
    session = get_inference_session()
    input_name = session.get_inputs()[0].name
    outputs = session.run(None, {input_name: tensor})
    if not outputs or np.asarray(outputs[0]).ndim != 2 or outputs[0].shape[0] != 1:
        raise RuntimeError("Model returned an unexpected output shape")
    logits = np.asarray(outputs[0][0], dtype=np.float32)
    classes = get_class_names()
    if len(classes) != 38:
        raise RuntimeError(f"Expected 38 model labels; found {len(classes)}")
    if logits.ndim != 1 or logits.size != len(classes):
        raise RuntimeError("Model output count does not match the class label list")
    if not np.isfinite(logits).all():
        raise RuntimeError("Model returned non-finite output scores")

    selected_crop = None
    selected_crop_model_mass = None
    selected_indices = list(range(len(classes)))
    global_shifted_logits = logits - np.max(logits)
    global_exp_logits = np.exp(global_shifted_logits)
    global_probs = global_exp_logits / np.sum(global_exp_logits)
    if crop is not None and crop.strip():
        crop_lookup = {name.strip().casefold(): name for name, _, _ in map(parse_class_label, classes)}
        selected_crop = crop_lookup.get(crop.strip().casefold())
        if selected_crop is None:
            raise ValueError("Selected crop is not supported by the 38-class model")
        selected_indices = [
            index for index, class_name in enumerate(classes)
            if parse_class_label(class_name)[0] == selected_crop
        ]
        selected_crop_model_mass = float(global_probs[selected_indices].sum())
        masked_logits = np.full_like(logits, -np.inf)
        masked_logits[selected_indices] = logits[selected_indices]
        logits = masked_logits

    # 6. Compute softmax probabilities
    shifted_logits = logits - np.max(logits)
    exp_logits = np.exp(shifted_logits)
    probs = exp_logits / np.sum(exp_logits)

    # 7. Shannon entropy is reported for diagnostics; it is not a calibrated OOD score.
    entropy = float(-np.sum(probs * np.log(probs + 1e-12)))

    # 8. Top predictions
    sorted_indices = np.asarray(selected_indices, dtype=np.int64)[
        np.argsort(probs[selected_indices])[::-1]
    ]
    top_index = int(sorted_indices[0])
    top_confidence = float(probs[top_index])
    selected_crop_model_score = float(global_probs[top_index]) if selected_crop is not None else None
    decision_score = selected_crop_model_score if selected_crop_model_score is not None else top_confidence
    other_global_scores = np.delete(global_probs, top_index)
    decision_margin = decision_score - float(other_global_scores.max()) if other_global_scores.size else decision_score
    confidence_percentage = round(decision_score * 100, 2)
    predicted_class = classes[top_index]
    top2_index = int(sorted_indices[1]) if len(sorted_indices) > 1 else top_index
    top2_confidence = float(probs[top2_index]) if len(sorted_indices) > 1 else 0.0
    confidence_margin = decision_margin if selected_crop is not None else top_confidence - top2_confidence

    crop_name, condition_name, is_healthy = parse_class_label(predicted_class)
    parsed_classes = [parse_class_label(label) for label in classes]
    crop_classes = [label for label in parsed_classes if label[0] == crop_name]
    crop_has_healthy_class = any(label[2] for label in crop_classes)
    crop_has_disease_class = any(not label[2] for label in crop_classes)
    is_single_class_crop = len(crop_classes) == 1
    class_id = _class_ids[top_index] if len(_class_ids) == len(classes) else f"class_{top_index:02d}"
    canonical_key = _canonical_keys[top_index] if len(_canonical_keys) == len(classes) else predicted_class

    if is_single_class_crop:
        confidence_tier = "MODERATE_AMBIGUOUS"
    elif decision_score >= HIGH_CONFIDENCE_THRESHOLD and confidence_margin >= HIGH_CONFIDENCE_MARGIN:
        confidence_tier = "HIGH_CONFIDENCE"
    else:
        confidence_tier = "MODERATE_AMBIGUOUS"
    diagnosis_action = "ACCEPT_PREDICTION" if confidence_tier == "HIGH_CONFIDENCE" else "DISPLAY_CANDIDATE"
    is_uncertain = confidence_tier != "HIGH_CONFIDENCE"
    # A finite, correctly-shaped model output is displayable regardless of its
    # score. This is not an OOD detector; only confirmation and advice remain gated.
    diagnosis_suppressed = False
    if decision_score >= 0.80:
        model_score_band = "HIGHER_MODEL_SCORE"
    elif decision_score >= 0.50:
        model_score_band = "MODERATE_MODEL_SCORE"
    elif decision_score >= 0.20:
        model_score_band = "LOW_MODEL_SCORE"
    else:
        model_score_band = "VERY_LOW_MODEL_SCORE"

    top_predictions = []
    for idx in sorted_indices[:top_k]:
        c_name, cond, _ = parse_class_label(classes[idx])
        score_type = "uncalibrated_crop_conditional_score" if selected_crop else "uncalibrated_model_score"
        top_predictions.append({
            "class_id": _class_ids[idx] if len(_class_ids) == len(classes) else f"class_{idx:02d}",
            "canonical_key": _canonical_keys[idx] if len(_canonical_keys) == len(classes) else classes[idx],
            "class": classes[idx],
            "display_name": f"{c_name} — {cond}",
            "crop": c_name,
            "condition": cond,
            "score": round(float(probs[idx]) * 100, 2),
            "score_type": score_type,
            "confidence": round(float(probs[idx]) * 100, 2),
            "global_model_score": round(float(global_probs[idx]) * 100, 2),
        })

    # These operational tiers follow Document 1. Softmax scores are still
    # uncalibrated, so the tiers are gates, not measured probabilities.
    status_by_tier = {
        "HIGH_CONFIDENCE": "High confidence result.",
        "MODERATE_AMBIGUOUS": "Moderate confidence result. Consider verifying the symptoms.",
        "LOW_CONFIDENCE_OOD": "Low confidence result. Manual verification is strongly recommended.",
    }
    if decision_score < 0.50:
        tier_warning = "Possible prediction — please verify before taking action."
    elif confidence_tier == "MODERATE_AMBIGUOUS":
        tier_warning = (
            "Multiple potential leaf conditions detected. Please re-take a closer, "
            "single-leaf photo under direct natural lighting."
        )
    else:
        tier_warning = ""
    if is_single_class_crop:
        coverage_warning = SINGLE_CLASS_DISCLAIMER
    elif not crop_has_healthy_class:
        coverage_warning = f"The model has no healthy class for {crop_name}; a disease-class result cannot confirm disease."
    elif not crop_has_disease_class:
        coverage_warning = f"The model has no disease classes for {crop_name}; a healthy-class result cannot rule out disease."
    else:
        coverage_warning = ""
    uncertainty_warning = " ".join(part for part in (
        tier_warning,
        coverage_warning,
        "This model score is not a calibrated probability, and unsupported images may still receive a class prediction. Treat the result as a candidate and verify it using visible symptoms or qualified agricultural guidance.",
    ) if part)
    return {
        "disease": predicted_class,
        "selected_crop": selected_crop,
        "crop_masked": selected_crop is not None,
        "selected_crop_model_mass": round(selected_crop_model_mass, 6) if selected_crop_model_mass is not None else None,
        "selected_crop_model_score": round(selected_crop_model_score, 6) if selected_crop_model_score is not None else None,
        "class_id": class_id,
        "canonical_key": canonical_key,
        "crop": crop_name,
        "condition": condition_name,
        "is_healthy": is_healthy,
        "is_single_class_crop": is_single_class_crop,
        "single_class_disclaimer": SINGLE_CLASS_DISCLAIMER if is_single_class_crop else None,
        "confidence_tier": confidence_tier,
        "model_score_band": model_score_band,
        "prediction_available": True,
        "confidence_margin": round(confidence_margin, 6),
        "diagnosis_action": diagnosis_action,
        "diagnosis_accepted": confidence_tier == "HIGH_CONFIDENCE",
        "diagnosis_suppressed": diagnosis_suppressed,
        "ood_flag": False,
        "ood_detection_method": "No validated OOD detector; successful model outputs remain candidates",
        "is_uncertain": is_uncertain,
        "uncertain": is_uncertain,
        "confidence": confidence_percentage,
        "score_type": "uncalibrated_global_model_score_for_selected_crop" if selected_crop else "uncalibrated_model_score",
        "candidate_score": round(top_confidence * 100, 2),
        "candidate_score_type": "uncalibrated_crop_conditional_score" if selected_crop else "uncalibrated_model_score",
        "status": status_by_tier[confidence_tier],
        "uncertainty_warning": uncertainty_warning,
        "entropy": round(entropy, 3),
        "top_predictions": top_predictions,
        "candidate_count": len(selected_indices),
    }
