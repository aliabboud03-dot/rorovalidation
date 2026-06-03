"""Build the blank BL template from the original Accordia template.

The original `BL_ORIGINAL_template_clean_ready.pdf` ships with the diagonal
"BL ORIGINAL" watermark and the blue "ORIGINAL" stamp baked into the page. That
makes it impossible to reuse for other BL types (copy, draft, ...) and it caused
a doubled watermark when the generator drew its own on top.

This script strips just those two elements and writes `BL_template_blank.pdf`,
keeping the logo, the "NON-NEGOTIABLE WAYBILL" text, the agent stamp, the field
labels and the table. The generator then draws the watermark and the type stamp
itself, per `bl_type`.

Requires PyMuPDF (`pip install pymupdf`). You normally do not need to run this:
the blank template is already committed next to it. Re-run it only if the
original template changes.
"""

from __future__ import annotations

import re
from pathlib import Path

import fitz  # PyMuPDF


HERE = Path(__file__).resolve().parent
SOURCE = HERE / "templates" / "BL_ORIGINAL_template_clean_ready.pdf"
TARGET = HERE / "templates" / "BL_template_blank.pdf"

# Full-page paint of the diagonal "BL ORIGINAL" tiling pattern.
WATERMARK_OP = r"q \.75 0 0 -\.75 0 792 cm /Pattern cs /p0 scn 0 0 816 1056 re f Q"

# The blue "ORIGINAL" stamp image (Im1), clipped and drawn near the top-right.
STAMP_OP = (
    r"q \.75 0 0 -\.75 0 792 cm 563\.32107 279\.566 208\.78131 91\.660068 "
    r"re W n q 208\.7813 0 0 -91\.66008 563\.32107 371\.22608 cm /Im1 Do Q Q"
)


def build() -> None:
    doc = fitz.open(str(SOURCE))
    page = doc[0]

    xrefs = page.get_contents()
    content = b"".join(doc.xref_stream(x) for x in xrefs).decode("latin1")

    content, n_wm = re.subn(WATERMARK_OP, "", content)
    content, n_stamp = re.subn(STAMP_OP, "", content)

    doc.update_stream(xrefs[0], content.encode("latin1"))
    for extra in xrefs[1:]:
        doc.update_stream(extra, b" ")

    doc.save(str(TARGET), deflate=True, garbage=3)
    print(f"removed watermark paints: {n_wm}, removed ORIGINAL stamp: {n_stamp}")
    print(f"wrote {TARGET}")


if __name__ == "__main__":
    build()
