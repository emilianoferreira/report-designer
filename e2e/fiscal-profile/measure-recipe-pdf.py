"""Measure printed text in PDFs from recipe-pdf.cjs (pdfplumber, pypdfium2, Pillow)."""
import json
import math
import sys
from pathlib import Path

import pdfplumber
import pypdfium2 as pdfium

SCALE = 8  # 576 DPI, as in T-PDF
MM_PER_PIXEL = 25.4 / (72 * SCALE)
SPECIAL = {
    "issuer.rut", "document.type", "document.series", "document.number", "document.payment",
    "recipient.label", "footer.cae-expiry"
}
GENERAL_SAMPLE = {
    "issuer.name", "issuer.trade-name", "issuer.address", "recipient.name", "recipient.address",
    "recipient.document", "recipient.country", "totals.currency", "totals.payable", "tax.name",
    "footer.verification", "footer.cae", "security.code", "detail.description"
}
SPECIAL_LABELS = {"Serie", "Número", "Pago", "Fecha de vencimiento"}


def ink_bounds(mask, rect):
    left, top, right, bottom = rect
    return mask.crop((math.floor(left*SCALE), math.floor(top*SCALE),
                      math.ceil(right*SCALE), math.ceil(bottom*SCALE))).getbbox()


def measure(directory, stem):
    path = directory / (stem + ".pdf")
    boxes = json.loads(path.with_suffix(".boxes.json").read_text(encoding="utf-8"))
    readings = []
    with pdfplumber.open(path) as pdf, pdfium.PdfDocument(path) as raster:
        expected_pages = 2 if stem == "a4-largo" else 1
        assert len(pdf.pages) == len(raster) == expected_pages
        for index, page in enumerate(pdf.pages):
            expected_width = 210 if stem.startswith("a4") else 80
            assert abs(page.width * 25.4 / 72 - expected_width) < 0.6
            required = SPECIAL - {"footer.cae-expiry"}
            if stem.startswith("a4"):
                required = required | {"recipient.document"}
            roles = {b.get("role") for b in boxes if b["page"] == index}
            assert required <= roles and ("footer.cae-expiry" in roles) == (index == expected_pages - 1)
            mask = raster[index].render(scale=SCALE, grayscale=True).to_pil().point(lambda p: 255 if p < 128 else 0)
            for box in (b for b in boxes if b["page"] == index):
                # Find the actual PDF glyphs inside each authored box, including wrapped names and addresses.
                left, top, right, bottom = box["rect"]
                chars = [c for c in page.chars if left <= (c["x0"]+c["x1"])/2 <= right
                         and top <= (c["top"]+c["bottom"])/2 <= bottom]
                actual = "".join(c["text"] for c in chars)
                assert "".join(actual.split()) == "".join(box["value"].split()), (stem, box["name"], actual, box["value"])
                role = box.get("role")
                special = role in SPECIAL or box["name"] in SPECIAL_LABELS or (
                    role == "recipient.document" and stem.startswith("a4")
                )
                if not special and role not in GENERAL_SAMPLE and role is not None:
                    continue
                minimum = 3 if special else 2
                heights = []
                for c in chars:
                    if c["text"].isalnum():
                        bounds = ink_bounds(mask, (c["x0"], c["top"], c["x1"], c["bottom"]))
                        assert bounds, (stem, box["value"], c["text"])
                        heights.append((bounds[3]-bounds[1]) * MM_PER_PIXEL)
                bounds = ink_bounds(mask, (min(c["x0"] for c in chars), min(c["top"] for c in chars),
                                           max(c["x1"] for c in chars), max(c["bottom"] for c in chars)))
                line = (bounds[3]-bounds[1]) * MM_PER_PIXEL
                readings.append((index+1, box["name"], box["value"], minimum, round(line, 3), round(min(heights), 3)))
                assert min(heights) >= minimum, (stem, readings[-1])
    return readings


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    print("archivo\tpágina\tcampo\ttexto\tmínimo mm\ttinta del texto mm\tmenor letra/dígito mm")
    for name in ["a4-corto", "a4-largo", "ticket-80-corto", "ticket-80-largo"]:
        for result in measure(folder, name):
            print(name, *result, sep="\t")
