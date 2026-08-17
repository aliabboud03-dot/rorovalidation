# V2.2 `work_status` — One-Time Google Sheets Setup

The V2.2 workflow adds one employee-controlled operational column,
`work_status`, to the two operational tabs. The workflow only ever writes
`NOT READY` for new rows and always preserves what employees set; the
dropdown itself must be configured once, by hand, in the existing
spreadsheet. **Do all steps below in the Google Sheets UI** — nothing here
is done by n8n or by any script.

Allowed values (exact, uppercase, one space):

```
NOT READY
READY
```

---

## 1. Drop-off tab

1. Open the `Drop-off` tab.
2. Set cell **L1** to exactly: `work_status`
   (columns A–K stay exactly as they are: `received_at`,
   `booking_reference`, `shipper`, `consignee`, `voyage`, `pol`, `etd`,
   `pod`, `eta`, `container_type`, `remarks`.)
3. Select the range **L2:L** (click the L column header, then deselect L1,
   or type `L2:L` in the name box).
4. Menu: **Data → Data validation → Add rule**.
   - Criteria: **Dropdown** (not checkbox).
   - Options — enter exactly two items:
     - `NOT READY`
     - `READY`
   - Under *Advanced options*, set **Reject the input** for invalid data.
   - Save.

## 2. Pick-up tab

1. Open the `Pick-up` tab.
2. Set cell **C1** to exactly: `work_status`
   (columns A–B stay exactly `received_at`, `container_number`.)
3. Select the range **C2:C**.
4. Menu: **Data → Data validation → Add rule**.
   - Criteria: **Dropdown** (not checkbox).
   - Options — enter exactly two items:
     - `NOT READY`
     - `READY`
   - **Reject the input** for invalid data.
   - Save.

## 3. Backfilling existing rows (optional, safe)

- In `Drop-off`: any existing row that **has a `booking_reference`** and a
  **blank** `work_status` cell may be set to `NOT READY` (select the blank
  cells in column L and pick `NOT READY` from the dropdown).
- In `Pick-up`: any existing row that **has a `container_number`** and a
  **blank** `work_status` cell may be set to `NOT READY`.
- **Never overwrite a cell that already says `READY` or `NOT READY`** — the
  workflow treats the existing value as authoritative, and so should you.
- Rows you leave blank are also fine: the next time that booking/container
  is re-sent through WhatsApp, the workflow normalizes the blank to
  `NOT READY` automatically without touching anything else in the row.

## 4. Filtering for the team

1. On each tab, select row 1 and enable **Data → Create a filter**.
2. Employees can then click the `work_status` filter button and tick only
   `NOT READY` to see the live work queue; ticking `READY` shows finished
   items. Clearing the filter shows everything again.

## 5. Protected ranges

Keep row 1 protected on both tabs (headers must never change — the
workflow hard-fails on renamed/missing headers). Then update the
employee-editable ranges:

- `Drop-off`: change the employee-editable range from **A2:K** to
  **A2:L** so employees can use the new dropdown.
- `Pick-up`: change the employee-editable range from **A2:B** to
  **A2:C**.
- All internal tabs (`Messages_Log`, `Bot_State`, `Order_Rounds`,
  `Documents`, `Errors_Log`) remain fully protected — employees never edit
  those.

(Menu: **Data → Protect sheets and ranges**, edit the existing rules.)

## 6. Renaming the spreadsheet file

Renaming the spreadsheet's visible file name in Google Drive does **not**
change its ID. `GOOGLE_SHEET_ID` in `CONFIG - CLIENT A` stays exactly the
same — no workflow change is needed after a rename.
