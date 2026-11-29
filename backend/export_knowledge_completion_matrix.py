"""Export a read-only, claim-level verification matrix for every model class."""

import csv
from pathlib import Path

from audit_knowledge_base import load_model_classes
from audit_verified_guidance import audit_verified_guidance


CATEGORIES = ("description", "symptoms", "causes", "treatments", "prevention")
OUTPUT = Path(__file__).resolve().parent / "ml" / "experiments" / "final_completion" / "KNOWLEDGE_COMPLETION_MATRIX.csv"


def build_rows(report):
    missing = report["classes_missing_verified_guidance"]
    classes = load_model_classes()
    rows = []
    for label in classes:
        crop, _, disease = label.partition("___")
        row = {
            "model_class": label,
            "crop": crop,
            "condition": disease,
        }
        for category in CATEGORIES:
            row[f"{category}_has_verified_source"] = str(label not in missing[category]).lower()
        row["verified_application_rate_count"] = report["source_verified_rates_by_class"].get(label, 0)
        row["frontend_calculable_rate_count"] = report["frontend_calculable_rates_by_class"].get(label, 0)
        rows.append(row)
    return rows


def export_matrix(path=OUTPUT):
    report = audit_verified_guidance()
    rows = build_rows(report)
    fieldnames = ["model_class", "crop", "condition"] + [
        f"{category}_has_verified_source" for category in CATEGORIES
    ] + ["verified_application_rate_count", "frontend_calculable_rate_count"]
    with Path(path).open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    return report, rows


if __name__ == "__main__":
    report, rows = export_matrix()
    print(f"Wrote {len(rows)} model classes to {OUTPUT}")
    print("Verified source coverage: " + ", ".join(
        f"{category} {report['source_verified_class_coverage'][category]}/{len(rows)}"
        for category in CATEGORIES
    ))
    print(
        "Application rates: "
        f"{report['source_verified_application_rate_count']} verified / "
        f"{report['application_rate_count']} total; "
        f"{report['frontend_calculable_application_rate_count']} calculator-compatible"
    )
