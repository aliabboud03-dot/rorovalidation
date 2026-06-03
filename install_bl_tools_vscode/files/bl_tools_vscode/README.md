# BL tools para VS Code

Este paquete tiene dos piezas:

- `bl_pdf_layout.py`: genera/llena la primera pagina del BL usando la plantilla.
- `bl_second_page_merge.py`: conserva la pagina 1 generada por tu sistema y pone como pagina 2 la pagina 2 exacta del BL original/reference.

## Watermarks y tipos de BL

La plantilla por defecto ahora es **`templates/BL_template_blank.pdf`**: esta
"en blanco", o sea conserva el logo, el texto "NON-NEGOTIABLE WAYBILL", el sello
del agente y todos los labels, pero **no trae watermark ni sello "ORIGINAL"
horneados**.

El generador dibuja el watermark diagonal y el sello segun el `bl_type`:

| `bl_type`        | watermark diagonal | sello azul arriba |
| ---------------- | ------------------ | ----------------- |
| `original`       | `BL ORIGINAL`      | `ORIGINAL`        |
| `copy`           | `BL COPY`          | (ninguno)         |
| `draft`          | `DRAFT`            | (ninguno)         |
| `non_negotiable` | `NON NEGOTIABLE`   | (ninguno)         |
| `telex_release`  | `TELEX RELEASE`    | (ninguno)         |

Asi el mismo PDF base sirve para todos los tipos y no se duplica el watermark.
Antes el problema era que `BL_ORIGINAL_template_clean_ready.pdf` ya traia el
watermark y el sello "ORIGINAL" horneados, y el codigo dibujaba otro encima.

Para cambiar textos o tipos, edita el diccionario `WATERMARKS` en
`bl_pdf_layout.py`. La geometria del watermark y del sello esta tambien ahi
(`_WM_*` y `_STAMP_RECT`).

Si algun dia cambias el template original y necesitas regenerar el blanco:

```powershell
python -m pip install pymupdf
python build_blank_template.py
```

## 1. Abrir en VS Code

Abre esta carpeta en VS Code:

```text
bl_tools_vscode
```

Luego abre una terminal:

```text
Terminal > New Terminal
```

## 2. Instalar dependencias

```powershell
python -m pip install -r requirements.txt
```

## 3. Probar generacion de primera pagina

```powershell
python examples\generate_sample_bl.py
```

Esto crea un PDF de muestra por cada tipo de BL:

```text
examples\out\sample_bl_original.pdf
examples\out\sample_bl_copy.pdf
examples\out\sample_bl_draft.pdf
examples\out\sample_bl_non_negotiable.pdf
examples\out\sample_bl_telex_release.pdf
```

## 4. Poner la segunda pagina correcta a un BL del sistema

```powershell
python bl_second_page_merge.py --generated "ruta\bl_del_sistema.pdf" --reference "ruta\bl_original_correcto.pdf" --output "ruta\bl_final.pdf"
```

El resultado queda asi:

- Pagina 1: sale de `--generated`
- Pagina 2: sale de `--reference`

## 5. Procesar varios PDFs

```powershell
python bl_second_page_merge.py --generated-dir "ruta\bls_del_sistema" --reference-dir "ruta\bls_originales" --output-dir "ruta\bls_finales"
```

El batch intenta hacer match por nombre de archivo. Si no coincide, intenta hacer match por B/L number.

## 6. Usarlo dentro de Python

```python
from bl_second_page_merge import replace_second_page

replace_second_page(
    generated_bl_pdf="ruta/bl_del_sistema.pdf",
    second_page_source_pdf="ruta/bl_original_correcto.pdf",
    output_pdf="ruta/bl_final.pdf",
)
```

## 7. Usar la segunda pagina desde el generador

```python
from bl_pdf_layout import render_bl_pdf

render_bl_pdf(
    # template_pdf se omite -> usa templates/BL_template_blank.pdf por defecto.
    output_pdf="bl_final.pdf",
    data={
        "shipper": "ACCESS GLOBAL EXPRESS LLC",
        "booking_no": "RORO-BKG-2026-000006",
        "bl_no": "RORO-BKG-2026-000006",
        "consignee": "AAAAAA",
        "notify_to": "SAME AS CONSIGNEE",
        "port_of_loading": "PORT EVERGLADES (PEF)",
        "vessel_name": "CHALLENGER (CRA)",
        "voyage_number": "CHA-002",
        "port_of_discharge": "SANTO DOMINGO (SDQ)",
        "place_of_delivery": "SANTO DOMINGO (SDQ)",
        "etd": "2026-06-17",
    },
    bl_type="original",  # original | copy | draft | non_negotiable | telex_release
    second_page_pdf="ruta/bl_original_correcto.pdf",
)
```

> No pases `templates/BL_ORIGINAL_template_clean_ready.pdf` como `template_pdf`:
> ese trae el watermark y el sello "ORIGINAL" horneados y saldria duplicado.
> Deja el default (`BL_template_blank.pdf`) para que el watermark lo ponga el
> codigo segun `bl_type`.
