"""Evaluate the frozen production ONNX confidence behavior on a field manifest.

This is an evaluation helper only: it does not train, export, or change model files.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
from ml.predict import get_class_names, get_inference_session, preprocess_image, parse_class_label  # noqa: E402


def softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - logits.max(axis=1, keepdims=True)
    exp = np.exp(shifted)
    return exp / exp.sum(axis=1, keepdims=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--manifest",
        type=Path,
        default=ROOT / "backend/ml/experiments/final_completion/realworld/field_val.csv",
    )
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    labels = get_class_names()
    label_index = {name: index for index, name in enumerate(labels)}
    crop_by_index = [parse_class_label(name)[0] for name in labels]
    rows = list(csv.DictReader(args.manifest.open(encoding="utf-8-sig", newline="")))
    if not rows:
        raise SystemExit("Field manifest has no rows")
    if any(row.get("class_name") not in label_index for row in rows):
        raise SystemExit("Manifest contains a label outside the production 38-class mapping")

    session = get_inference_session()
    input_name = session.get_inputs()[0].name
    batch_tensors: list[np.ndarray] = []
    y_true: list[int] = []
    for row in rows:
        image_path = ROOT / row["image_path"]
        with Image.open(image_path) as image:
            batch_tensors.append(preprocess_image(image)[0])
        y_true.append(label_index[row["class_name"]])

    logits = []
    for start in range(0, len(batch_tensors), 8):
        batch = np.stack(batch_tensors[start : start + 8]).astype(np.float32)
        logits.extend(session.run(None, {input_name: batch})[0])
    scores = softmax(np.asarray(logits, dtype=np.float32))
    truth = np.asarray(y_true, dtype=np.int64)
    raw_top = scores.argmax(axis=1)
    raw_top3 = np.argsort(scores, axis=1)[:, -3:][:, ::-1]
    raw_confusion = np.zeros((len(labels), len(labels)), dtype=np.int64)
    np.add.at(raw_confusion, (truth, raw_top), 1)
    true_support = raw_confusion.sum(axis=1)
    predicted_support = raw_confusion.sum(axis=0)
    true_positive = np.diag(raw_confusion)
    per_class_precision = np.divide(true_positive, predicted_support, out=np.zeros_like(true_positive, dtype=np.float64), where=predicted_support > 0)
    per_class_recall = np.divide(true_positive, true_support, out=np.zeros_like(true_positive, dtype=np.float64), where=true_support > 0)
    per_class_f1 = np.divide(2 * per_class_precision * per_class_recall, per_class_precision + per_class_recall, out=np.zeros_like(per_class_precision), where=(per_class_precision + per_class_recall) > 0)
    weighted_f1 = float(np.average(per_class_f1, weights=true_support))

    # Simulate a user who selected the correct crop. This shows the model's
    # conditional ranking after masking; it is not an autonomous crop detector.
    masked_scores = np.zeros_like(scores)
    crop_mass = np.zeros(len(rows), dtype=np.float32)
    crop_has_alternatives = np.zeros(len(rows), dtype=bool)
    for index, row in enumerate(rows):
        true_crop = crop_by_index[truth[index]]
        mask = np.asarray([crop == true_crop for crop in crop_by_index])
        crop_mass[index] = float(scores[index, mask].sum())
        crop_has_alternatives[index] = int(mask.sum()) > 1
        masked_scores[index, mask] = softmax(scores[index : index + 1, mask])[0]
    masked_top = masked_scores.argmax(axis=1)
    raw_conf = scores[np.arange(len(rows)), raw_top]
    masked_conf = masked_scores[np.arange(len(rows)), masked_top]
    selected_class_joint_score = scores[np.arange(len(rows)), masked_top]

    def selective_curve(predictions: np.ndarray, confidence: np.ndarray) -> list[dict]:
        curve = []
        for threshold in [0.45, 0.55, 0.65, 0.75, 0.85, 0.90, 0.95]:
            selected = confidence >= threshold
            count = int(selected.sum())
            curve.append({
                "threshold": threshold,
                "coverage_count": count,
                "coverage_fraction": round(count / len(rows), 4),
                "selective_accuracy": round(float((predictions[selected] == truth[selected]).mean()), 4) if count else None,
            })
        return curve

    per_class = defaultdict(lambda: {"support": 0, "raw_correct": 0, "masked_correct": 0})
    for actual, raw, masked in zip(truth, raw_top, masked_top):
        item = per_class[labels[int(actual)]]
        item["support"] += 1
        item["raw_correct"] += int(raw == actual)
        item["masked_correct"] += int(masked == actual)
    for item in per_class.values():
        n = item["support"]
        item["raw_accuracy"] = round(item["raw_correct"] / n, 4)
        item["masked_accuracy_given_true_crop"] = round(item["masked_correct"] / n, 4)

    multiplet = crop_has_alternatives
    def threshold_curve(predictions: np.ndarray, confidence: np.ndarray, eligible: np.ndarray) -> list[dict]:
        curve = []
        for threshold in [0.10, 0.20, 0.30, 0.45, 0.55, 0.65, 0.75, 0.85, 0.90, 0.95]:
            selected = (confidence >= threshold) & eligible
            count = int(selected.sum())
            curve.append({
                "threshold": threshold,
                "eligible_count": int(eligible.sum()),
                "coverage_count": count,
                "coverage_fraction_of_eligible": round(count / max(int(eligible.sum()), 1), 4),
                "selective_accuracy": round(float((predictions[selected] == truth[selected]).mean()), 4) if count else None,
            })
        return curve

    result = {
        "model": "production EfficientNetV2-S ONNX (unchanged)",
        "manifest": str(args.manifest.relative_to(ROOT)),
        "sample_count": len(rows),
        "represented_class_count": len(per_class),
        "note": "PlantDoc validation is a limited field-domain proxy. Crop-masked metrics assume the selected crop is correct and do not measure crop selection accuracy.",
        "overall": {
            "raw_top1_accuracy": round(float((raw_top == truth).mean()), 4),
            "raw_top3_accuracy": round(float(np.mean([truth[index] in raw_top3[index] for index in range(len(rows))])), 4),
            "raw_correct": int((raw_top == truth).sum()),
            "raw_mean_top1_score": round(float(raw_conf.mean()), 4),
            "raw_macro_f1_all_38_classes": round(float(per_class_f1.mean()), 4),
            "raw_macro_f1_17_observed_classes": round(float(per_class_f1[true_support > 0].mean()), 4),
            "raw_weighted_f1": round(weighted_f1, 4),
            "crop_accuracy": round(float(np.mean([crop_by_index[p] == crop_by_index[y] for p, y in zip(raw_top, truth)])), 4),
            "masked_top1_accuracy_given_true_crop": round(float((masked_top == truth).mean()), 4),
            "masked_mean_top1_score": round(float(masked_conf.mean()), 4),
            "masked_top1_accuracy_multiclass_crops_only": round(float((masked_top[multiplet] == truth[multiplet]).mean()), 4) if multiplet.any() else None,
            "multiclass_crop_rows": int(multiplet.sum()),
            "single_class_crop_rows_excluded_from_conditional_confidence": int((~multiplet).sum()),
            "selected_class_mean_original_model_score": round(float(selected_class_joint_score.mean()), 4),
            "true_crop_mean_original_model_probability_mass": round(float(crop_mass.mean()), 4),
        },
        "raw_selective_curve": selective_curve(raw_top, raw_conf),
        "crop_masked_selective_curve_given_true_crop": threshold_curve(masked_top, masked_conf, multiplet),
        "crop_masked_joint_score_curve_given_true_crop": threshold_curve(masked_top, selected_class_joint_score, multiplet),
        "per_class": dict(sorted(per_class.items())),
        "class_order": labels,
        "raw_confusion_matrix": raw_confusion.tolist(),
        "group_count": len({row.get("group_id") for row in rows}),
        "class_support": dict(sorted(Counter(row["class_name"] for row in rows).items())),
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result["overall"], indent=2))
    print(f"wrote {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
