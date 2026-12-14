"""Check the PDF files exported by seal-issuer.cjs and the printed locators in the frozen DGI source."""
from pathlib import Path
import sys

import pdfplumber

output = Path(sys.argv[1])
source = Path("docs/auditoria-dgi/evidencia/formato.pdf")
with pdfplumber.open(source) as pdf:
    for number, terms in {
        60: ["INFORMACIÓN DE DESCUENTOS O RECARGOS"], 65: ["INFORMACIÓN DE REFERENCIA"],
        69: ["Tipo moneda"], 74: ["ANEXO-ADENDA"], 80: ["Impresión en varias hojas"],
        81: ["IDENTIFICACIÓN DEL EMISOR", "IDENTIFICACIÓN DEL COMPROBANTE"],
        83: ["CUERPO DEL COMPROBANTE", "Descuentos y/o Recargos", "Referencias"],
        84: ["Sello digital", "Código de seguridad", "forma abreviada"],
        85: ["ADENDA"],
    }.items():
        text = " ".join(pdf.pages[number - 1].extract_text().split())
        assert f"Página {number} de 90" in text and "Formato_CFE_v25-2" in text
        assert all(term.casefold() in text.casefold() for term in terms), (number, terms)
        print(f"T-DOC · 25.2 · p. {number} · {', '.join(terms)}")

for paper in ["a4", "ticket-80"]:
    with pdfplumber.open(output / (paper + "-25.pdf")) as pdf:
        assert len(pdf.pages) == (2 if paper == "a4" else 1)
        for index, page in enumerate(pdf.pages, 1):
            text = page.extract_text()
            assert text.count("Código de seguridad") == text.count("AAAAAA") == 1
            for value in ["90000000001", "Fecha de vencimiento", "Fecha emisor"]:
                assert (value in text) == (index == len(pdf.pages)), (paper, index, value)
            print(f"T-MULTI · {paper} · hoja {index}/{len(pdf.pages)} · leyenda y seis caracteres · "
                  f"datos CAE {'presentes' if index == len(pdf.pages) else 'ausentes'}")
