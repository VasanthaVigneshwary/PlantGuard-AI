"""Build the evidence-based Plant Guard AI project report as a Word document."""
from __future__ import annotations

import json
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "Plant_Guard_AI_Project_Documentation.docx"
METRICS = ROOT / "backend/ml/experiments/stage4_independent_validation/plantdoc_metrics.json"
CONFUSION = ROOT / "backend/ml/experiments/stage4_independent_validation/plantdoc_confusion_matrix.png"
MODEL_EVIDENCE = ROOT / "backend/ml/experiments/plantdoc_effnetb0_adaptation_20261128_v3/evaluation.json"
MODEL_CONFUSION = ROOT / "backend/ml/experiments/plantdoc_effnetb0_adaptation_20261128_v3/confusion_matrix.png"
INK = "18241D"
MUTED = "5B685F"
GREEN = "24593C"
PALE = "EDF4EF"
PALE_BLUE = "F3F7F6"
GRID = "D9D9D9"


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=110, start=130, bottom=110, end=130) -> None:
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for side, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table) -> None:
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = f"w:{edge}"
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "5")
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), GRID)


def style_run(run, *, bold=False, color=INK, size=10.5, name="Aptos"):
    run.bold = bold
    run.font.name = name
    run.font.size = Pt(size)
    run.font.color.rgb = RGBColor.from_string(color)
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for attr in ("ascii", "hAnsi", "cs"):
        rfonts.set(qn(f"w:{attr}"), name)


def add_text(doc, text, *, style=None, bold_lead=None, align=None):
    p = doc.add_paragraph(style=style)
    if align is not None:
        p.alignment = align
    p.paragraph_format.keep_together = True
    if bold_lead and text.startswith(bold_lead):
        style_run(p.add_run(bold_lead), bold=True)
        style_run(p.add_run(text[len(bold_lead):]))
    else:
        style_run(p.add_run(text))
    return p


def add_bullet(doc, text):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(3)
    style_run(p.add_run(text), size=10)
    return p


def add_heading(doc, text, level=1):
    p = doc.add_paragraph(style=f"Heading {level}")
    style_run(p.add_run(text), bold=True, size=17 if level == 1 else 12.5, color=INK)
    p.paragraph_format.keep_with_next = True
    return p


def add_table(doc, headers, rows, widths=None, font_size=9.2):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    if widths:
        total_width = sum(widths)
        if total_width > 6.8:
            widths = [width * (6.7 / total_width) for width in widths]
        for col, width in zip(table.columns, widths):
            col.width = Inches(width)
        table_width = table._tbl.tblPr.find(qn("w:tblW"))
        table_width.set(qn("w:type"), "dxa")
        table_width.set(qn("w:w"), str(round(sum(widths) * 1440)))
        for grid_col, width in zip(table._tbl.tblGrid.findall(qn("w:gridCol")), widths):
            grid_col.set(qn("w:w"), str(round(width * 1440)))
    for idx, title in enumerate(headers):
        cell = table.rows[0].cells[idx]
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        if widths:
            cell.width = Inches(widths[idx])
        set_cell_shading(cell, GREEN)
        set_cell_margins(cell)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        style_run(p.add_run(str(title)), bold=True, color="FFFFFF", size=font_size)
    for row_index, values in enumerate(rows):
        cells = table.add_row().cells
        for idx, value in enumerate(values):
            cell = cells[idx]
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            if widths:
                cell.width = Inches(widths[idx])
            set_cell_shading(cell, "FFFFFF" if row_index % 2 == 0 else PALE_BLUE)
            set_cell_margins(cell)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            style_run(p.add_run(str(value)), size=font_size)
            if widths:
                cell.width = Inches(widths[idx])
    set_table_borders(table)
    doc.add_paragraph().paragraph_format.space_after = Pt(1)
    return table


def add_callout(doc, title, body, fill=PALE):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = table.cell(0, 0)
    set_cell_shading(cell, fill)
    set_cell_margins(cell, top=180, start=220, bottom=180, end=220)
    set_table_borders(table)
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(4)
    style_run(p.add_run(title), bold=True, color=GREEN, size=11)
    p = cell.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    style_run(p.add_run(body), size=10)
    doc.add_paragraph().paragraph_format.space_after = Pt(1)


def add_hyperlink(paragraph, label, url):
    part = paragraph.part
    rel_id = part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), rel_id)
    run = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), GREEN)
    rpr.append(color)
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    rpr.append(underline)
    run.append(rpr)
    text = OxmlElement("w:t")
    text.text = label
    run.append(text)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)


def add_page_number(paragraph):
    paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    style_run(paragraph.add_run("Plant Guard AI  •  "), color=MUTED, size=8)
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), "PAGE")
    paragraph._p.append(field)


def configure(document):
    section = document.sections[0]
    section.top_margin = Inches(0.7)
    section.bottom_margin = Inches(0.65)
    section.left_margin = Inches(0.78)
    section.right_margin = Inches(0.78)
    section.header_distance = Inches(0.3)
    section.footer_distance = Inches(0.3)
    normal = document.styles["Normal"]
    normal.font.name = "Aptos"
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = RGBColor.from_string(INK)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.12
    for style_name, size in (("Heading 1", 17), ("Heading 2", 12.5), ("Title", 27)):
        s = document.styles[style_name]
        s.font.name = "Aptos Display"
        s.font.size = Pt(size)
        s.font.bold = True
        s.font.color.rgb = RGBColor.from_string(INK)
        s.paragraph_format.space_before = Pt(12 if style_name != "Title" else 0)
        s.paragraph_format.space_after = Pt(5)
    title_ppr = document.styles["Title"]._element.get_or_add_pPr()
    title_border = title_ppr.find(qn("w:pBdr"))
    if title_border is not None:
        title_ppr.remove(title_border)
    header = section.header.paragraphs[0]
    style_run(header.add_run("PLANT GUARD AI  /  TECHNICAL PROJECT REPORT"), bold=True, color=GREEN, size=8)
    add_page_number(section.footer.paragraphs[0])


def main():
    metrics = json.loads(METRICS.read_text(encoding="utf-8"))
    field_model = json.loads(MODEL_EVIDENCE.read_text(encoding="utf-8"))
    same_scope = field_model["same_scope_comparison"]
    candidate = same_scope["candidate"]
    production_closed = same_scope["production_model_conditioned_to_candidate_16_labels"]
    doc = Document()
    configure(doc)

    p = doc.add_paragraph(style="Title")
    style_run(p.add_run("Plant Guard AI Project Documentation"), bold=True, size=27)
    direct_ppr = p._p.get_or_add_pPr()
    direct_border = direct_ppr.find(qn("w:pBdr"))
    if direct_border is not None:
        direct_ppr.remove(direct_border)
    p.paragraph_format.space_after = Pt(8)
    p = doc.add_paragraph()
    style_run(p.add_run("System design, dataset preparation, model evidence, application implementation, and remaining work"), color=MUTED, size=12)
    p.paragraph_format.space_after = Pt(16)
    add_callout(
        doc,
        "Project status as of 28 November 2026",
        f"A separate field-focused EfficientNetB0 transfer model has been trained from the locally available PlantDoc train split. It scored {candidate['correct']}/{candidate['count']} ({candidate['top1_accuracy']*100:.2f}%) top-1 on 123 mapped test images, but the set was inspected during an earlier exploratory run and is no longer a pristine final test. Treat this as a promising development result, not verified generalization or a 38-class accuracy claim. The production EfficientNetV2-S model remains unchanged.",
        fill="FFF4D6",
    )
    add_heading(doc, "Executive summary", 1)
    add_text(doc, "Plant Guard AI is an existing React and Next.js frontend connected to a FastAPI service, PostgreSQL database, and EfficientNetV2-S ONNX classifier. The application accepts a leaf image, returns ranked candidate classes, and displays source-backed crop information when verified database sources are available. Browser-based anonymous history is owner-scoped and stored through PostgreSQL.")
    add_text(doc, "This report separates measured evidence from historical results and planned work. It records the new model’s measured result with its label-space and test-reuse limits; it does not claim a clean independent 50% field result, a production replacement, or completed Grad-CAM/SHAP outputs.")
    add_table(doc, ["Work area", "Verified state"], [
        ("Production classifier", "Existing EfficientNetV2-S ONNX, 38 logits; unchanged."),
        ("External field baseline", f"PlantDoc: {metrics['test_metric_images']} images, {metrics['mapped_classes_in_test']} mapped classes, {metrics['accuracy_top1']*100:.2f}% top-1."),
        ("Field-model experiment", f"EfficientNetB0, 16 PlantDoc disease labels; {candidate['top1_accuracy']*100:.2f}% top-1 on a previously inspected 123-image set."),
        ("PlantWild and FieldPlant", "Not present locally; class crosswalk and split audit remain outstanding."),
        ("Application", "Bilingual React UI, prediction flow, database directory, anonymous history and notifications."),
        ("Explainability", "No verified Grad-CAM or SHAP implementation/output found in the workspace."),
    ], widths=[1.65, 5.65])

    doc.add_page_break()
    add_heading(doc, "System architecture", 1)
    add_text(doc, "The current application is a client-side React experience built with Next.js App Router. It calls the existing FastAPI routes for inference, crop and disease records, anonymous history, and notifications.")
    add_table(doc, ["Layer", "Current implementation", "Responsibility"], [
        ("Web client", "React 19 / Next.js 16", "Upload UI, English and Tamil text, directory, history, assistant and responsive layouts."),
        ("API", "FastAPI", "Image validation, ONNX inference request, disease record lookup, history and notification routes."),
        ("Model runtime", "ONNX Runtime CPU in the verified local environment", "EfficientNetV2-S graph returns 38 class logits."),
        ("Data store", "PostgreSQL", "Disease knowledge, predictions, owner-scoped notifications and anonymous user keys."),
    ], widths=[1.2, 2.0, 4.1], font_size=8.8)
    add_heading(doc, "Prediction request path", 2)
    for item in [
        "The browser checks the selected image and sends it to the FastAPI prediction endpoint.",
        "The API applies EXIF correction, converts the image to RGB, resizes to 224 × 224, normalizes channels, and creates the model tensor.",
        "ONNX Runtime returns 38 raw logits. The API ranks candidate classes and joins available crop or disease details.",
        "The client displays an uncalibrated model score and any knowledge-base information whose source passes the verification rules.",
        "When the browser sends its anonymous UUID, the API stores only its SHA-256 key for owner-scoped history and notifications.",
    ]:
        add_bullet(doc, item)
    add_callout(doc, "Interpretation shown in the interface", "A model score is not a calibrated probability or a confirmed disease diagnosis. Field results need review, and the interface withholds agricultural guidance without verified source metadata.")

    add_heading(doc, "Supplied prediction and disease-knowledge documents", 2)
    add_text(doc, "Document 1 defines the image-model and evaluation pipeline; Document 2 is a downstream lookup layer. The text knowledge is not model input. Document 2 was extracted into 38 class profiles and six differential-diagnosis comparisons, then loaded into the additive disease_knowledge_profiles database table with document and payload hashes. These source-document profiles remain unverified and are not served as factual treatment advice. The existing source-verified guidance tables remain the only user-facing source for symptoms, causes, prevention, treatment, or rates.")
    add_text(doc, "Document 1's top-1/top-2 confidence tiers are implemented as conservative display gates, not calibrated probabilities. A high tier requires top-1 ≥0.75 and margin ≥0.20; below 0.45 is suppressed, and the five single-class crops require at least 0.85. Moderate results show candidates and recapture guidance without disease advice. The response carries class_id, canonical_key, confidence tier, margin, action, candidate list, and single-class disclaimer.")
    add_callout(doc, "Unresolved details in the source specification", "The supplied pipeline document contains an unlabeled metric-threshold table, so its row meanings are not inferred. Its preprocessing descriptions conflict between direct 224×224 resize and 256-short-side resize plus 224 center crop. The current production preprocessing stays unchanged until a replacement candidate is trained and parity-tested. Document 2 supplies no agricultural bibliography, so its management claims stay unverified until independently reviewed.", fill="FFF4D6")

    doc.add_page_break()
    add_heading(doc, "Dataset inventory and preparation", 1)
    add_text(doc, "PlantWild and FieldPlant are not present in the workspace. For an executable field experiment, local PlantDoc was selected because it is already pinned, mapped to the existing label order, and split into train, validation and protected test partitions. PlantWild has a materially different 89-class v1 taxonomy and its Hugging Face card lists CC BY-NC-ND 4.0; FieldPlant covers cassava, corn and tomato, not the app’s full 38 labels. Neither was downloaded or trained on.")
    add_table(doc, ["Dataset", "Scale and labels", "Workspace status and constraints"], [
        ("PlantWild v1", "18,542 images; 89 classes; 33 plant species.", "Not downloaded. Hugging Face declares CC BY-NC-ND 4.0; review reuse and derived-weight distribution terms."),
        ("FieldPlant", "5,170 field images; 27 classes across cassava, corn and tomato; 8,629 leaf annotations.", "Not downloaded. This class set does not equal the app's 38 labels; build and audit a direct class crosswalk."),
        ("PlantVillage", "54,305 local archive images across 38 classes; 37,993 train-manifest rows.", "Prepared train/validation/test manifests; mostly controlled-background images."),
        ("PlantDoc", "2,578 manifest records; 17 direct source-label mappings.", "Local source snapshot; field experiment used 1,068 train and 267 validation images after excluding a singleton class; 123 protected evaluation images."),
    ], widths=[1.2, 2.45, 3.65], font_size=8.35)
    add_heading(doc, "Leakage controls already recorded", 2)
    for item in [
        "The PlantDoc field training and validation manifests have zero shared duplicate groups.",
        "The PlantDoc protected test manifest has 123 eligible images across 16 observed labels after exact and visually reviewed near-duplicate exclusions. A one-sample training label was excluded from the new model’s output vocabulary using a minimum support rule applied to the training manifest only.",
        "The 8,154-image PlantVillage test manifest is kept out of the prepared real-world training and selection pipeline.",
        "The 38-class label order is preserved. Twenty-one classes have no PlantDoc field-train examples; 22 have fewer than ten.",
    ]:
        add_bullet(doc, item)
    add_callout(doc, "Class mapping rule", "Only direct, supportable label equivalents should enter a 38-class training manifest. Ambiguous labels, unsupported crops, and generic healthy/diseased labels must stay excluded rather than being forced into a target class.", fill="FFF4D6")

    doc.add_page_break()
    add_heading(doc, "Model development and training", 1)
    add_heading(doc, "Current production model", 2)
    add_text(doc, "The deployed artifact is EfficientNetV2-S in ONNX format, paired with an external tensor-data file and the fixed 38-class order. Its input is float32 [N, 3, 224, 224]. Serving preprocessing is EXIF transpose, RGB conversion, direct bilinear resize to 224 × 224, division by 255, ImageNet mean/std normalization, and NCHW layout.")
    add_table(doc, ["Artifact", "Recorded SHA-256"], [
        ("efficientnet_v2_s_best.onnx", "14c03ae2b47b23a90a0176e70fe2fc46077fc5ae26dc46813966abdee0eb0c0a"),
        ("efficientnet_v2_s_best.onnx.data", "038e6093bb41434def59a3c2375fbfc13c86f6af046e7f0a5b7b9015aa29b497"),
    ], widths=[2.55, 4.75], font_size=8.2)
    add_heading(doc, "New field adaptation experiment", 2)
    add_text(doc, "A new 16-class EfficientNetB0 field classifier was trained using a frozen image backbone from the existing PlantVillage-trained Keras model and a fine-tuned 512/256 dense head. Training used the 1,068 PlantDoc training images with a train-only horizontal-flip feature augmentation. Output labels were selected from the training set with at least 10 examples per class; the 267-image PlantDoc validation set selected the checkpoint by macro-F1. The locked 123-image test partition was not used for gradient updates or checkpoint selection, but it had been inspected in earlier exploratory model runs, so it is no longer an untouched final evaluation.")
    add_table(doc, ["Training setting", "Prepared value"], [
        ("Architecture and classes", "EfficientNetB0; 16 direct PlantDoc disease labels, no healthy class."),
        ("Initialization", "Existing PlantVillage Keras weights; frozen 4.05M-parameter image backbone."),
        ("Training recipe", "Adam, 5e-5 learning rate, class-weighted head fine-tuning; up to 40 epochs."),
        ("Selection", "Best macro-F1 across 267 PlantDoc validation images; selected epoch 40."),
        ("Execution result", f"CPU run completed. Validation macro-F1 {field_model['best_validation_macro_f1']*100:.2f}%; candidate and logs saved under the experiment folder."),
    ], widths=[1.65, 5.65], font_size=8.9)
    add_callout(doc, "Model deployment boundary", "The candidate always predicts one of its 16 disease classes and has no healthy, unknown or out-of-scope output. Its scores are uncalibrated. It remains a research artifact and does not replace the 38-class ONNX model or trigger treatment advice.", fill="FFF4D6")

    doc.add_page_break()
    add_heading(doc, "Evaluation results", 1)
    add_heading(doc, "External PlantDoc baseline", 2)
    add_text(doc, f"The existing Stage 4 evaluation scored {metrics['test_metric_images']} eligible PlantDoc images. Directly compatible labels covered {metrics['mapped_classes_in_test']} of the model's 38 classes. These are external field-domain results for the current production model, not results from a new training run.")
    add_table(doc, ["Metric", "Result"], [
        ("Top-1 accuracy", f"{metrics['accuracy_top1']*100:.2f}%"),
        ("Top-3 accuracy", f"{metrics['accuracy_top3']*100:.2f}%"),
        ("Macro precision", f"{metrics['macro_precision']*100:.2f}%"),
        ("Macro recall", f"{metrics['macro_recall']*100:.2f}%"),
        ("Macro F1", f"{metrics['macro_f1']*100:.2f}%"),
        ("Weighted F1", f"{metrics['weighted_f1']*100:.2f}%"),
        ("Covered support", str(metrics['test_metric_images'])),
    ], widths=[2.35, 1.25], font_size=9.4)
    add_text(doc, "This is a small, partially mapped result and must not be presented as 38-class field accuracy.")
    if CONFUSION.exists():
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run()
        run.add_picture(str(CONFUSION), width=Inches(6.6))
        docpr = run._r.xpath(".//wp:docPr")[0]
        docpr.set("descr", "Confusion matrix for 123 eligible PlantDoc images: 16 observed true classes and 38 model prediction columns")
        cap = doc.add_paragraph("Figure 1. PlantDoc confusion matrix for the existing production-model evaluation. The full matrix, predictions and per-class metrics remain in the Stage 4 evidence folder.")
        cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        for run in cap.runs:
            style_run(run, color=MUTED, size=8.5)
    add_heading(doc, "Field-adapted model comparison", 2)
    add_text(doc, "The new candidate was evaluated on the same 123 eligible PlantDoc images. Its 16-output label vocabulary was derived from training data only (minimum 10 training images/class). To compare label spaces fairly, the production model was scored both with its full 38 outputs and with its logits restricted to the candidate’s 16 labels. The restricted production figure is a closed-set comparison, not the production application’s normal behavior.")
    add_table(doc, ["Metric", "Production 38 outputs", "Production restricted 16", "New EfficientNetB0 16"], [
        ("Top-1", "24/123 · 19.51%", f"{production_closed['correct']}/123 · {production_closed['top1_accuracy']*100:.2f}%", f"{candidate['correct']}/123 · {candidate['top1_accuracy']*100:.2f}%"),
        ("Top-3", f"{metrics['accuracy_top3']*100:.2f}%", f"{production_closed['top3_accuracy']*100:.2f}%", f"{candidate['top3_accuracy']*100:.2f}%"),
        ("Macro precision", f"{metrics['macro_precision']*100:.2f}%", f"{production_closed['macro_precision']*100:.2f}%", f"{candidate['macro_precision']*100:.2f}%"),
        ("Macro recall", f"{metrics['macro_recall']*100:.2f}%", f"{production_closed['macro_recall']*100:.2f}%", f"{candidate['macro_recall']*100:.2f}%"),
        ("Macro F1", f"{metrics['macro_f1']*100:.2f}%", f"{production_closed['macro_f1']*100:.2f}%", f"{candidate['macro_f1']*100:.2f}%"),
        ("Weighted F1", f"{metrics['weighted_f1']*100:.2f}%", f"{production_closed['weighted_f1']*100:.2f}%", f"{candidate['weighted_f1']*100:.2f}%"),
    ], widths=[1.22, 1.73, 2.06, 2.29], font_size=7.9)
    add_callout(doc, "How to read the 50.41% result", "The candidate scored 62/123 top-1 (50.41%) and 77.24% top-3. A naive binomial 95% Wilson interval is about 41.7–59.1% (illustrative only; image independence is uncertain). The same PlantDoc test was inspected in an earlier exploratory run, so it is not a pristine final test and does not verify 50% generalization. The candidate has only 16 disease outputs and cannot identify healthy or unsupported images.", fill="FFF4D6")
    add_heading(doc, "Candidate confusion matrix", 2)
    if MODEL_CONFUSION.exists():
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run()
        run.add_picture(str(MODEL_CONFUSION), width=Inches(6.6))
        docpr = run._r.xpath(".//wp:docPr")[0]
        docpr.set("descr", "Sixteen-output field-adapted EfficientNetB0 confusion matrix for the 123-image PlantDoc evaluation")
        cap = doc.add_paragraph("Figure 2. Train-derived 16-label candidate, evaluated on the previously inspected PlantDoc field sample. See the experiment evidence folder for the numeric matrix, per-class results and predictions.")
        cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        for run in cap.runs:
            style_run(run, color=MUTED, size=8.5)
    add_heading(doc, "Historical PlantVillage report", 2)
    add_text(doc, "A recovered report states 100% accuracy on 8,154 PlantVillage test images. Its matrix and class supports are arithmetically consistent with the manifest, but the report has no model/data hash binding and training membership is unknown. Treat it as historical, unverified-independence evidence, not as a reproduced result or proof of real-world performance.")

    doc.add_page_break()
    add_heading(doc, "Application design and implementation", 1)
    add_text(doc, "The existing application is implemented in React within the Next.js frontend. The redesigned single-page experience keeps the established API and database integration while presenting the detector, crop directory, anonymous history, assistant, FAQ, and project information.")
    add_table(doc, ["Screen or feature", "Implementation"], [
        ("Home", "Direct call to action; field-limit and verified-source notes; English/Tamil language switch."),
        ("Image detection", "JPG/JPEG/PNG/WEBP upload, drag-and-drop, camera input, image-quality checks and ranked candidates."),
        ("Prediction details", "Raw model scores labeled uncalibrated; source-backed disease information; safety note for uncertain outputs."),
        ("Crop directory", "Searchable database-backed crop and disease labels; guidance shown only when sources pass verification."),
        ("History", "Anonymous browser UUID, owner-scoped retrieval, image view and deletion, search/date/sort filters."),
        ("Assistant and notifications", "Browser chat history, speech controls, notification list, mark-read and clear actions."),
    ], widths=[1.55, 5.75], font_size=8.6)
    add_heading(doc, "Recent UI refinement", 2)
    add_text(doc, "The hero headline now reads “Check a leaf. Review the evidence.” in English and a matching Tamil translation. The duplicated platform-facts strip immediately below the hero was removed because it repeated the same three items already shown in the hero. Existing feature flows were preserved.")
    add_heading(doc, "Application evidence limits", 2)
    add_text(doc, "A live local browser accessibility review showed the main sections and the anonymous history empty state. The API history and notifications endpoints returned HTTP 200 for a new anonymous UUID after the database migration. No application screenshot artifact was captured for this report, and upload, saved prediction retrieval, speech controls, and multiple viewport sizes were not end-to-end verified in this pass.")

    doc.add_page_break()
    add_heading(doc, "Explainability and model reliability", 1)
    add_heading(doc, "Grad-CAM and SHAP", 2)
    add_text(doc, "No working Grad-CAM or SHAP implementation, output image, or report was found in the current workspace. The production ONNX graph exposes 38 logits but not an identified feature-layer output for Grad-CAM. Any future explanation implementation must be checked against the exact model/preprocessing path and validated on representative images before it is shown in the app.")
    add_heading(doc, "Reliability notes", 2)
    for item in [
        "Raw softmax scores are uncalibrated and do not estimate the chance that a diagnosis is correct.",
        "The candidate’s 50.41% score is from 123 mapped disease-only images and a previously inspected set; it does not establish general field accuracy.",
        "The field model outputs only 16 disease labels; it has no healthy or unknown category and its raw scores are uncalibrated.",
        "The production 38-class model remains unchanged. The smaller field model is not deployed or connected to treatment advice.",
        "The PlantVillage report is not independent of the model's unknown training/model-selection history.",
        "Twenty-one classes have no PlantDoc training examples, so broad field performance across all 38 labels cannot be estimated from the current subset.",
        "All 27 application-rate records remain without verified source metadata; the UI hides unsupported rate guidance.",
    ]:
        add_bullet(doc, item)
    add_heading(doc, "Next work required", 2)
    add_table(doc, ["Priority", "Action", "Evidence needed to close"], [
        ("1", "Collect a new, independently sourced field evaluation set with healthy and unknown images.", "Source permissions, label review, capture groups, duplicate audit and locked test hashes."),
        ("2", "Improve the field model using the training-derived class vocabulary and compare CNNs.", "Validation-only model selection and balanced per-class support."),
        ("3", "Add a safe healthy/unknown rejection path before any app integration.", "Calibration and out-of-domain validation, including held-out crops and backgrounds."),
        ("4", "Keep treatment advice tied to verified local extension or plant-pathology sources.", "Cited recommendations, applicability and label-specific review."),
        ("5", "Add Grad-CAM/SHAP after the model is frozen and validate explanations.", "Hash-bound explanation images and review against representative cases."),
        ("6", "Capture app screenshots and complete English/Tamil responsive interaction checks.", "Desktop/mobile screenshots and API/UI workflow evidence."),
    ], widths=[0.62, 2.8, 3.88], font_size=8.0)

    doc.add_page_break()
    add_heading(doc, "Reproducibility and source references", 1)
    add_text(doc, "Repository paths below identify the training code, measured metrics, predictions and report evidence. The experimental field model is separate from the production ONNX artifact.")
    evidence = [
        ("Production classifier and class order", "backend/ml/models/efficientnet_v2_s_best.onnx, efficientnet_v2_s_best.onnx.data, classes.json"),
        ("Prepared training pipeline", "backend/ml/experiments/final_completion/realworld/train_realworld.py and README.md"),
        ("PlantDoc metrics and matrix", "backend/ml/experiments/stage4_independent_validation/plantdoc_metrics.json and plantdoc_confusion_matrix.png"),
        ("Detailed external evaluation", "backend/ml/experiments/stage4_independent_validation/stage4_validation_report.md"),
        ("Field-adaptation training and metrics", "backend/ml/experiments/plantdoc_effnetb0_adaptation_20261128_v3/"),
        ("Field-model comparison and predictions", "backend/ml/experiments/plantdoc_effnetb0_adaptation_20261128_v3/evaluation.json and same_scope_predictions.csv"),
        ("Current completion status", "backend/ml/experiments/final_completion/STATE.md and FINAL_PROJECT_REPORT.md"),
        ("Anonymous history database migration", "database/migrations/20261127_anonymous_visitors.sql"),
        ("Document 2 knowledge seed", "database/seeds/document2_knowledge.json; database/migrations/20261128_document2_knowledge_profiles.sql"),
    ]
    add_table(doc, ["Evidence", "Repository location"], evidence, widths=[2.25, 5.05], font_size=8.2)
    add_heading(doc, "Supplied specification documents", 2)
    add_table(doc, ["Document", "SHA-256"], [
        ("Document 1: Disease Prediction and Anti-Overfitting Pipeline Spec", "DBE5457BA70570B7D3626CE922E75E0802BB330465C825ACBAD330FEF5B19088"),
        ("Document 2: 14-Crop and 38-Class Disease Knowledge Base", "94ADF256EA0A99BA81E7E1DEDC12927025E5F1005C0B62A73DD0B7B924AB2320"),
    ], widths=[3.1, 4.2], font_size=7.9)
    add_heading(doc, "Dataset and research sources", 2)
    sources = [
        ("PlantWild dataset card and license", "https://huggingface.co/datasets/uqtwei2/PlantWild"),
        ("PlantWild research paper", "https://arxiv.org/abs/2408.03120"),
        ("FieldPlant dataset export, CC BY 4.0", "https://universe.roboflow.com/plant-disease-detection/fieldplant/dataset/11"),
        ("FieldPlant IEEE Access paper", "https://doi.org/10.1109/ACCESS.2023.3263042"),
        ("PlantDoc source repository", "https://github.com/pratikkayal/PlantDoc-Dataset"),
        ("PlantDoc research paper", "https://arxiv.org/abs/1911.10317"),
    ]
    for label, url in sources:
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(3)
        add_hyperlink(p, label, url)
    add_callout(doc, "Final evidence statement", "A separately trained field-adapted model reached 50.41% top-1 on a 123-image, 16-label PlantDoc sample and outperformed the production model in a same-label-space comparison. Because the test set was previously inspected, the score is exploratory rather than independent confirmation. The model is not deployed, cannot detect healthy/out-of-scope leaves, and does not provide treatment recommendations.")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc.save(OUT)
    print(f"Wrote {OUT}")
    print(f"PlantDoc metrics sourced from {METRICS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
