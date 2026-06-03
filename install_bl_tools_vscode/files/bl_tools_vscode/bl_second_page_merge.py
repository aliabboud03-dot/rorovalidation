from __future__ import annotations

import argparse
import re
from pathlib import Path

from pypdf import PdfReader, PdfWriter


BL_NUMBER_RE = re.compile(r"\b[A-Z]{2,}[A-Z0-9]*\d[A-Z0-9-]*-\d+\b")


def replace_second_page(
    generated_bl_pdf: str | Path,
    second_page_source_pdf: str | Path,
    output_pdf: str | Path,
) -> None:
    generated_reader = PdfReader(str(generated_bl_pdf))
    source_reader = PdfReader(str(second_page_source_pdf))

    if len(generated_reader.pages) < 1:
        raise ValueError(f"{generated_bl_pdf} has no pages")
    if len(source_reader.pages) < 2:
        raise ValueError(f"{second_page_source_pdf} must have at least 2 pages")

    writer = PdfWriter()
    writer.add_page(generated_reader.pages[0])
    writer.add_page(source_reader.pages[1])

    output_path = Path(output_pdf)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("wb") as handle:
        writer.write(handle)


def extract_second_page(source_pdf: str | Path, output_pdf: str | Path) -> None:
    source_reader = PdfReader(str(source_pdf))
    if len(source_reader.pages) < 2:
        raise ValueError(f"{source_pdf} must have at least 2 pages")

    writer = PdfWriter()
    writer.add_page(source_reader.pages[1])

    output_path = Path(output_pdf)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("wb") as handle:
        writer.write(handle)


def find_bl_number(pdf_path: str | Path) -> str | None:
    reader = PdfReader(str(pdf_path))
    if not reader.pages:
        return None

    text = reader.pages[0].extract_text() or ""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    for index, line in enumerate(lines):
        if "B/L No" in line.upper() or "B/L NO" in line.upper():
            for candidate in lines[index + 1 : index + 4]:
                match = BL_NUMBER_RE.search(candidate)
                if match:
                    return match.group(0)

    match = BL_NUMBER_RE.search(text)
    return match.group(0) if match else None


def batch_replace(generated_dir: str | Path, reference_dir: str | Path, output_dir: str | Path) -> None:
    generated_paths = sorted(Path(generated_dir).glob("*.pdf"))
    reference_paths = sorted(Path(reference_dir).glob("*.pdf"))
    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)

    references_by_name = {_normalized_stem(path): path for path in reference_paths}
    references_by_bl: dict[str, list[Path]] = {}
    for path in reference_paths:
        bl_number = find_bl_number(path)
        if bl_number:
            references_by_bl.setdefault(bl_number, []).append(path)

    for generated_path in generated_paths:
        reference_path = references_by_name.get(_normalized_stem(generated_path))
        if reference_path is None:
            bl_number = find_bl_number(generated_path)
            candidates = references_by_bl.get(bl_number or "", [])
            if len(candidates) == 1:
                reference_path = candidates[0]
            elif len(candidates) > 1:
                names = ", ".join(path.name for path in candidates)
                raise ValueError(
                    f"More than one reference PDF matches {generated_path.name} "
                    f"with B/L {bl_number}: {names}. Use --generated and --reference."
                )

        if reference_path is None:
            raise ValueError(f"No matching reference PDF found for {generated_path.name}")

        replace_second_page(generated_path, reference_path, output_path / generated_path.name)


def _normalized_stem(path: Path) -> str:
    return re.sub(r"\s+", "", path.stem).lower()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Use page 1 from a generated BL and page 2 from the matching original/reference BL."
    )
    parser.add_argument("--generated", help="Generated BL PDF whose first page should be kept.")
    parser.add_argument("--reference", help="Original/reference BL PDF whose second page should be used.")
    parser.add_argument("--output", help="Output PDF path for single-file mode.")
    parser.add_argument("--generated-dir", help="Directory with generated BL PDFs for batch mode.")
    parser.add_argument("--reference-dir", help="Directory with original/reference BL PDFs for batch mode.")
    parser.add_argument("--output-dir", help="Output directory for batch mode.")
    parser.add_argument("--extract-second-from", help="Source PDF to extract page 2 from.")
    parser.add_argument("--second-page-output", help="Output PDF path for extracted page 2.")
    args = parser.parse_args()

    if args.extract_second_from:
        if not args.second_page_output:
            raise SystemExit("--second-page-output is required with --extract-second-from")
        extract_second_page(args.extract_second_from, args.second_page_output)
        return

    if args.generated and args.reference and args.output:
        replace_second_page(args.generated, args.reference, args.output)
        return

    if args.generated_dir and args.reference_dir and args.output_dir:
        batch_replace(args.generated_dir, args.reference_dir, args.output_dir)
        return

    raise SystemExit(
        "Use either --generated/--reference/--output, "
        "--generated-dir/--reference-dir/--output-dir, "
        "or --extract-second-from/--second-page-output."
    )


if __name__ == "__main__":
    main()
