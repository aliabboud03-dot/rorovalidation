# rorovalidation — BL tools (fix de watermarks y posicionamiento)

Este repo contiene el patch corregido de las herramientas para generar los
Bills of Lading (BL) de Accordia.

## Que se arreglo

El problema era que la plantilla `BL_ORIGINAL_template_clean_ready.pdf` ya traia
**horneados** el watermark diagonal "BL ORIGINAL" y el sello azul "ORIGINAL", y
ademas el codigo dibujaba **otro** watermark encima. Eso daba:

- watermark duplicado/sucio, y
- imposibilidad de hacer otros tipos de BL (copy, draft, etc.) porque el papel
  seguia diciendo "ORIGINAL".

La solucion:

1. Se genera una plantilla **en blanco** (`templates/BL_template_blank.pdf`) que
   conserva logo, "NON-NEGOTIABLE WAYBILL", sello del agente y labels, pero sin
   watermark ni sello horneados (ver `build_blank_template.py`).
2. El generador (`bl_pdf_layout.py`) dibuja el watermark diagonal **y** el sello
   azul segun el `bl_type`, asi un solo PDF base sirve para los 5 tipos:
   `original`, `copy`, `draft`, `non_negotiable`, `telex_release`.
3. Los datos siguen cayendo en sus cajas correctas (los `FIELD_BOXES` no
   cambiaron; ya estaban bien alineados con la plantilla).

## Donde esta el codigo

```
install_bl_tools_vscode/
  apply.ps1                      # instalador (copia a accordia-os\tools\bl_tools_vscode)
  files/bl_tools_vscode/
    bl_pdf_layout.py             # generador pagina 1 (watermark/sello por tipo)
    bl_second_page_merge.py      # pega la pagina 2 correcta
    build_blank_template.py      # regenera la plantilla en blanco
    bl_layout_spec.json          # referencia de coordenadas y watermarks
    templates/
      BL_ORIGINAL_template_clean_ready.pdf   # original (con watermark horneado)
      BL_template_blank.pdf                  # NUEVA, sin watermark/sello
    examples/generate_sample_bl.py           # genera una muestra por tipo
    README.md                                # detalle de uso
```

## Como aplicarlo

Desde la raiz del proyecto Accordia (`accordia-os`):

```powershell
.\install_bl_tools_vscode\apply.ps1
```

O copia `files/bl_tools_vscode` a `tools/bl_tools_vscode` a mano.
