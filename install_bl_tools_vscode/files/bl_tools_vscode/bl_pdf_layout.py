from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from typing import Mapping

from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas


PAGE_WIDTH = 612
PAGE_HEIGHT = 792

# Default template. This one is "blank": it keeps the Accordia logo, the
# "NON-NEGOTIABLE WAYBILL" text, the agent stamp and all the field labels, but
# it does NOT carry any diagonal watermark or "ORIGINAL" stamp baked in. The
# watermark and the type stamp are drawn by this module per `bl_type`, so the
# same template works for every BL type (original, copy, draft, ...).
_TEMPLATES_DIR = Path(__file__).resolve().parent / "templates"
DEFAULT_TEMPLATE = _TEMPLATES_DIR / "BL_template_blank.pdf"


@dataclass(frozen=True)
class TextBox:
    x: float
    y: float
    width: float
    height: float
    font_size: float = 6.8
    leading: float = 8.0
    align: str = "left"
    bold: bool = False


@dataclass(frozen=True)
class WatermarkSpec:
    # Big faint diagonal text across the page (e.g. "BL ORIGINAL").
    diagonal_text: str
    # Optional boxed stamp near the top-right (e.g. the blue "ORIGINAL" box).
    # Leave as None for types that should not show a boxed stamp.
    stamp_text: str | None = None


# Coordinates are PDF points for the provided letter-size template.
# Origin is bottom-left. y is the first text baseline inside the field.
FIELD_BOXES: dict[str, TextBox] = {
    "shipper": TextBox(18.0, 756.0, 285.0, 32.0, 6.8, 8.0, bold=True),
    "shipper_phone": TextBox(31.5, 720.0, 270.0, 8.0, 6.5, 7.0),
    "shipper_email": TextBox(31.5, 708.0, 270.0, 8.0, 6.5, 7.0),
    "consignee": TextBox(18.0, 695.0, 285.0, 34.0, 6.8, 8.0, bold=True),
    "consignee_phone": TextBox(31.5, 659.0, 270.0, 8.0, 6.5, 7.0),
    "consignee_email": TextBox(31.5, 647.0, 270.0, 8.0, 6.5, 7.0),
    "notify_to": TextBox(18.0, 613.0, 139.0, 42.0, 6.7, 8.0, bold=True),
    "bis_license_number": TextBox(164.0, 613.0, 139.0, 42.0, 6.7, 8.0, bold=True),
    "booking_no": TextBox(309.5, 754.0, 145.0, 15.0, 6.4, 7.5, "center", True),
    "bl_no": TextBox(455.0, 754.0, 141.0, 15.0, 6.4, 7.5, "center", True),
    "forwarding_agent": TextBox(309.5, 729.0, 145.0, 15.0, 6.4, 7.5, "center", True),
    "export_reference": TextBox(455.0, 729.0, 141.0, 15.0, 6.4, 7.5, "center", True),
    "pre_carriage_by": TextBox(18.0, 543.0, 139.0, 13.0, 6.7, 8.0, bold=True),
    "port_of_loading": TextBox(164.0, 543.0, 139.0, 13.0, 6.7, 8.0, bold=True),
    "vessel_name": TextBox(18.0, 518.0, 139.0, 13.0, 6.7, 8.0, bold=True),
    "voyage_number": TextBox(164.0, 518.0, 139.0, 13.0, 6.7, 8.0, bold=True),
    "port_of_discharge": TextBox(18.0, 493.0, 139.0, 13.0, 6.7, 8.0, bold=True),
    "place_of_delivery": TextBox(164.0, 493.0, 139.0, 13.0, 6.7, 8.0, bold=True),
    "marks_numbers": TextBox(18.0, 416.0, 91.0, 176.0, 6.4, 7.6, "center"),
    "package_number": TextBox(116.0, 416.0, 44.0, 176.0, 6.4, 7.6, "center"),
    "goods_description": TextBox(167.0, 416.0, 333.0, 176.0, 6.4, 7.6),
    "gross_weight": TextBox(507.0, 416.0, 45.0, 176.0, 6.4, 7.6, "center"),
    "gross_volume": TextBox(557.0, 416.0, 39.0, 176.0, 6.4, 7.6, "center"),
    "freight_terms": TextBox(18.0, 90.0, 176.0, 12.0, 11.0, 11.0, "center", True),
    "etd": TextBox(214.0, 90.0, 75.0, 10.0, 6.7, 8.0, bold=True),
    "freight_particulars": TextBox(329.0, 73.0, 144.0, 44.0, 6.4, 7.6),
    "freight_per": TextBox(487.0, 73.0, 43.0, 44.0, 6.4, 7.6, "center"),
    "rate": TextBox(542.0, 73.0, 52.0, 44.0, 6.4, 7.6, "center"),
    "total_freight": TextBox(541.0, 23.0, 53.0, 10.0, 6.7, 8.0, "center", True),
}


FIELD_ALIASES = {
    "bill_of_lading_no": "bl_no",
    "bl_number": "bl_no",
    "bol_number": "bl_no",
    "booking_number": "booking_no",
    "vessel": "vessel_name",
    "port_loading": "port_of_loading",
    "loading_port": "port_of_loading",
    "port_discharge": "port_of_discharge",
    "discharge_port": "port_of_discharge",
    "delivery_place": "place_of_delivery",
    "description": "goods_description",
    "weight": "gross_weight",
    "volume": "gross_volume",
    "freight_type": "freight_terms",
    "freight_payment": "freight_terms",
    "per": "freight_per",
}


# Per-type watermark + boxed stamp.
#   - diagonal_text: the big faint diagonal label.
#   - stamp_text: the blue boxed stamp near the top-right. Only "original"
#     carries that stamp by default (matching the paper original); the other
#     types only get the diagonal watermark.
WATERMARKS: dict[str, WatermarkSpec] = {
    "original": WatermarkSpec("BL ORIGINAL", "ORIGINAL"),
    "copy": WatermarkSpec("BL COPY", None),
    "draft": WatermarkSpec("DRAFT", None),
    "non_negotiable": WatermarkSpec("NON NEGOTIABLE", None),
    "telex_release": WatermarkSpec("TELEX RELEASE", None),
}


# Geometry of the diagonal watermark (bottom-left origin, points).
_WM_CENTER = (306, 400)
_WM_ANGLE = 52
_WM_COLOR = colors.HexColor("#8A8A8A")
_WM_ALPHA = 0.16

# Geometry of the boxed stamp. Matches where the original template carried the
# blue "ORIGINAL" image (top-right, just above "NON-NEGOTIABLE WAYBILL").
_STAMP_RECT = (422.5, 514.0, 156.5, 66.0)  # x, y, width, height
_STAMP_COLOR = colors.HexColor("#1686C4")


def render_bl_pdf(
    template_pdf: str | Path | None = None,
    output_pdf: str | Path = "bl_final.pdf",
    data: Mapping[str, object] | None = None,
    bl_type: str = "original",
    agent_stamp_image: str | Path | None = None,
    second_page_pdf: str | Path | None = None,
) -> None:
    if template_pdf is None:
        template_pdf = DEFAULT_TEMPLATE
    if data is None:
        data = {}

    reader = PdfReader(str(template_pdf))
    writer = PdfWriter()

    first_page = reader.pages[0]
    width = float(first_page.mediabox.width)
    height = float(first_page.mediabox.height)
    overlay_pdf = _build_first_page_overlay(width, height, data, bl_type, agent_stamp_image)
    first_page.merge_page(overlay_pdf.pages[0])
    writer.add_page(first_page)

    second_page_reader = PdfReader(str(second_page_pdf)) if second_page_pdf else reader
    if len(second_page_reader.pages) > 1:
        writer.add_page(second_page_reader.pages[1])
    elif len(second_page_reader.pages) == 1:
        writer.add_page(second_page_reader.pages[0])

    with Path(output_pdf).open("wb") as handle:
        writer.write(handle)


def _build_first_page_overlay(
    width: float,
    height: float,
    data: Mapping[str, object],
    bl_type: str,
    agent_stamp_image: str | Path | None,
) -> PdfReader:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(width, height))

    _draw_watermarks(pdf, _watermark_for_type(bl_type))
    _draw_agent_stamp(pdf, agent_stamp_image)

    pdf.setFillColor(colors.black)
    normalized = _normalize_data(data)
    for field_name, box in FIELD_BOXES.items():
        value = normalized.get(field_name)
        if value is None or value == "":
            continue
        _draw_text_box(pdf, str(value), box)

    pdf.save()
    buffer.seek(0)
    return PdfReader(buffer)


def _normalize_data(data: Mapping[str, object]) -> dict[str, object]:
    normalized: dict[str, object] = {}
    for key, value in data.items():
        canonical = FIELD_ALIASES.get(key, key)
        normalized[canonical] = value
    return normalized


def _watermark_for_type(bl_type: str) -> WatermarkSpec:
    key = bl_type.strip().lower().replace("-", "_").replace(" ", "_")
    if key in WATERMARKS:
        return WATERMARKS[key]

    # Unknown type: use it verbatim as the diagonal watermark, no boxed stamp.
    stamp = bl_type.strip().upper() or "ORIGINAL"
    return WatermarkSpec(stamp, None)


def _draw_watermarks(pdf: canvas.Canvas, spec: WatermarkSpec) -> None:
    _draw_diagonal_watermark(pdf, spec.diagonal_text)
    if spec.stamp_text:
        _draw_type_stamp(pdf, spec.stamp_text)


def _draw_diagonal_watermark(pdf: canvas.Canvas, text: str) -> None:
    if not text:
        return
    pdf.saveState()
    _set_alpha(pdf, fill=_WM_ALPHA, stroke=_WM_ALPHA)
    pdf.setFillColor(_WM_COLOR)
    # Scale the font so long labels still fit the diagonal of the page.
    font_size = 78
    while font_size > 28 and stringWidth(text, "Helvetica-Bold", font_size) > 560:
        font_size -= 2
    pdf.setFont("Helvetica-Bold", font_size)
    pdf.translate(*_WM_CENTER)
    pdf.rotate(_WM_ANGLE)
    pdf.drawCentredString(0, 0, text)
    pdf.restoreState()


def _draw_type_stamp(pdf: canvas.Canvas, text: str) -> None:
    x, y, w, h = _STAMP_RECT
    pdf.saveState()
    _set_alpha(pdf, fill=0.9, stroke=0.9)
    pdf.setStrokeColor(_STAMP_COLOR)
    pdf.setFillColor(_STAMP_COLOR)
    pdf.setLineWidth(1.6)
    pdf.roundRect(x, y, w, h, 4, stroke=1, fill=0)
    # Inner outline, to echo the double-border look of the paper stamp.
    pdf.setLineWidth(0.7)
    pdf.roundRect(x + 3, y + 3, w - 6, h - 6, 3, stroke=1, fill=0)

    font_size = 30
    while font_size > 12 and stringWidth(text, "Helvetica-Bold", font_size) > w - 16:
        font_size -= 1
    pdf.setFont("Helvetica-Bold", font_size)
    text_y = y + (h - font_size) / 2 + font_size * 0.22
    pdf.drawCentredString(x + w / 2, text_y, text)
    pdf.restoreState()


def _draw_agent_stamp(pdf: canvas.Canvas, image_path: str | Path | None) -> None:
    if not image_path:
        return
    path = Path(image_path)
    if not path.exists():
        return

    pdf.saveState()
    _set_alpha(pdf, fill=0.95, stroke=0.95)
    pdf.drawImage(str(path), 150, 26, width=96, height=39, preserveAspectRatio=True, mask="auto")
    pdf.restoreState()


def _draw_text_box(pdf: canvas.Canvas, text: str, box: TextBox) -> None:
    font_name = "Helvetica-Bold" if box.bold else "Helvetica"
    pdf.setFont(font_name, box.font_size)

    lines = _wrap_text(text, font_name, box.font_size, box.width)
    max_lines = max(1, int(box.height // box.leading) + 1)
    lines = lines[:max_lines]

    y = box.y
    for line in lines:
        if box.align == "center":
            x = box.x + box.width / 2
            pdf.drawCentredString(x, y, line)
        elif box.align == "right":
            x = box.x + box.width
            pdf.drawRightString(x, y, line)
        else:
            pdf.drawString(box.x, y, line)
        y -= box.leading


def _wrap_text(text: str, font_name: str, font_size: float, max_width: float) -> list[str]:
    lines: list[str] = []
    for paragraph in str(text).replace("\r\n", "\n").split("\n"):
        words = paragraph.split()
        if not words:
            lines.append("")
            continue

        current = ""
        for word in words:
            candidate = word if not current else f"{current} {word}"
            if stringWidth(candidate, font_name, font_size) <= max_width:
                current = candidate
                continue

            if current:
                lines.append(current)
            current = _fit_long_word(lines, word, font_name, font_size, max_width)

        if current:
            lines.append(current)
    return lines


def _fit_long_word(
    lines: list[str],
    word: str,
    font_name: str,
    font_size: float,
    max_width: float,
) -> str:
    current = ""
    for char in word:
        candidate = f"{current}{char}"
        if stringWidth(candidate, font_name, font_size) <= max_width:
            current = candidate
            continue
        if current:
            lines.append(current)
        current = char
    return current


def _set_alpha(pdf: canvas.Canvas, fill: float, stroke: float) -> None:
    if hasattr(pdf, "setFillAlpha"):
        pdf.setFillAlpha(fill)
    if hasattr(pdf, "setStrokeAlpha"):
        pdf.setStrokeAlpha(stroke)
