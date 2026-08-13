# AP BOT - AI PACKET EXTRACTION (Master Sheet)

Workflow de n8n que procesa invoices de AP desde Gmail (adjuntos PDF vía Azure
Document Intelligence y facturas en texto del email) y las registra en Excel de
SharePoint vía Microsoft Graph.

## Cambio: hoja mensual → hoja master

Antes el bot creaba una hoja por mes (`YYYY-MM`) en
`Accounting_AP_Debts_Tracker.xlsx` y una carpeta por mes dentro de
`INVOICES EVIDENCE`. Ahora:

- **Todas las filas de invoices** se escriben en una única hoja llamada
  **`MASTER`** (ambos paths: documento PDF y email-only). La hoja se crea
  automáticamente en la primera ejecución si no existe.
- **Toda la evidencia** (PDF y `.eml`) se sube directo a
  `Accounting/AP HELP BOT/INVOICES EVIDENCE/` sin subcarpetas mensuales.
- La detección de duplicados ahora compara contra todo el historial de la hoja
  `MASTER`, por lo que también detecta duplicados entre meses distintos.

### Detalles de implementación

- `Build AP Excel Row` y `Build AP Excel Row - Text`: `sheetName` fijo en
  `"MASTER"` (antes se derivaba del mes de la factura).
- Nodos renombrados: `Graph - Create Month Sheet` → `Graph - Ensure Master Sheet`
  y `Graph - Write Month Headers` → `Graph - Write Master Headers`
  (con sus variantes `- Text`).
- Nodos eliminados (4): `Graph - Ensure Evidence Month`,
  `Restore PDF Evidence After Month` y sus equivalentes del path de texto.
  `Restore ... After Root` conecta ahora directo con la subida de evidencia.
- URLs de subida de evidencia sin el segmento `/{mes}/`.

### Notas de migración

- Las hojas mensuales y carpetas mensuales existentes no se tocan; el bot
  simplemente deja de usarlas. Si se quiere historial completo en `MASTER`,
  copiar las filas antiguas manualmente (el dedupe las tendrá en cuenta una
  vez estén ahí).
- Importar `AP_BOT__AI_PACKET_EXTRACTION_TEST_1.json` en n8n reemplazando el
  workflow anterior; las credenciales (Gmail, Azure, Microsoft Graph, OpenAI)
  se re-asignan al importar.
