from __future__ import annotations

from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from bl_pdf_layout import render_bl_pdf


OUTPUT_DIR = Path(__file__).resolve().parent / "out"


SAMPLE_DATA = {
    "shipper": "ACCESS GLOBAL EXPRESS LLC",
    "booking_no": "RORO-BKG-2026-000006",
    "bl_no": "RORO-BKG-2026-000006",
    "forwarding_agent": "AAAAAAAA",
    "export_reference": "AAAAAAAAAAA",
    "consignee": "AAAAAA",
    "notify_to": "SAME AS CONSIGNEE",
    "bis_license_number": "AAAAAAA",
    "pre_carriage_by": "AAAAAAAAAA",
    "port_of_loading": "PORT EVERGLADES (PEF)",
    "vessel_name": "CHALLENGER (CRA)",
    "voyage_number": "CHA-002",
    "port_of_discharge": "SANTO DOMINGO (SDQ)",
    "place_of_delivery": "SANTO DOMINGO (SDQ)",
    "etd": "2026-06-17",
}


if __name__ == "__main__":
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # Uses the blank template by default and draws the watermark/stamp for the
    # requested type. Generate one sample per BL type to eyeball them all.
    for bl_type in ("original", "copy", "draft", "non_negotiable", "telex_release"):
        output = OUTPUT_DIR / f"sample_bl_{bl_type}.pdf"
        render_bl_pdf(output_pdf=output, data=SAMPLE_DATA, bl_type=bl_type)
        print(output)
