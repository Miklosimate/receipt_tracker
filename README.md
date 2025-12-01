# receipt_tracker

A fully automated iPhone → Google Sheets receipt ingestion pipeline.

This project lets you take a photo of any receipt with your iPhone, extract the text using Apple’s on‑device OCR, and POST the raw text to a Google Apps Script backend. The backend parses the receipt (Spar, Aldi, Reserved, or other similar structured receipts) and inserts each purchased item as a row in a Google Spreadsheet.

---

## Features

### ✅ End-to-end automation
- Take a photo → data appears in Google Sheets automatically.

### ✅ Works with most Hungarian receipts
- SPAR (with multi-line OCR quirks)
- ALDI (separate name & price block format)
- RESERVED / fashion receipts
- Other stores following the generic `CODE + NAME` then `PRICE` line pattern

### ✅ Robust OCR tolerance
Receipts often contain:
- broken characters (e.g., *NUGTA* instead of *NYUGTA*)
- separated price lines
- unexpected line breaks  
The Apps Script is designed to handle these patterns.

---

## How it works (architecture)

### 1. **iPhone Shortcut (client)**
The Shortcut does:
1. Take a photo
2. Save it (optional)
3. Extract text using **Apple’s "Extract Text from Image"**
4. POST JSON to your deployed Google Apps Script endpoint:

```json
{
  "raw": "<the full OCR text>"
}
```

Shortcut link:  
https://www.icloud.com/shortcuts/04122656d6644e99aec327aabbc424d4

![alt text](image.png)

---

### 2. **Google Apps Script backend**

Script file used in this repo:  
`googe_script_func.gs`

The backend:
- Accepts POST requests (`doPost`)
- Extracts `raw` from JSON body
- Identifies store (Spar, Aldi, Reserved…)
- Parses receipt using store-specific rules:
  - **ALDI**: name block + price block mapping
  - **SPAR + other**: `CODE NAME` lines paired with subsequent price lines
- Extracts:
  - purchase date  
  - item name  
  - quantity (always `1` for now)  
  - store  
  - price  
  - total  
- Appends rows into your Google Sheet

Example row written to sheet:

| Date | Item | Qty | Store | Price | Total |
|------|------|-----|--------|--------|--------|
| 2025.11.27 | Pepsi Cola 1L PET | 1 | spar | 499 | 499 |

---

## Folder structure

```
receipt_tracker/
│
├── README.md
└── googe_script_func.gs        # Google Apps Script backend logic
```

---

## Setup Guide

### 1. Google Sheet
Create a Google Sheet with columns:

```
A: Date
B: Item
C: Qty
D: Store
E: Price
F: Total
```

Copy the spreadsheet ID and update in your script.

---

### 2. Deploy Google Apps Script as Web App

1. Open Apps Script
2. Paste contents of `googe_script_func.gs`
3. Deploy → New deployment
4. Type: **Web app**
5. Execute as: **Me**
6. Access: **Anyone with a Google Account**
7. Deploy → copy the *web app URL*

This URL will be used in your iPhone Shortcut.

---

### 3. Install the iPhone Shortcut
- Open the shortcut file:  
  fileciteturn0file0
- Replace the `google_script_deployment_link` variable with your deployed script URL.
- Allow:
  - Network access
  - Photo access

---

## Usage

1. Run the Shortcut ("Scan Receipt")
2. Take a photo of a receipt
3. Wait 1–2 seconds
4. Your Google Sheet fills with parsed rows

---

## Supported receipt formats

### SPAR example (OCR broken):

```
COO PEPSI COLA 1L PET
499
E0O DRS GÖNGYÖLEG
50
BOO S-BUDGET KIFLI
195
BOO KARAVAN SAJTOS PARNA (KF)
498
```

### ALDI example:

```
C00 Fokföldi ibolya
B00 Lipóti kov. vekni
...
ÖSSZEG:
699
559
719
...
```

### Other stores:
Parsed using generic:
- line that starts with `XXX NAME`
- followed by numeric price line

---

## Troubleshooting

### The Sheet shows “NO ITEMS”
Possible reasons:
- The receipt text didn’t include recognizable item blocks  
- OCR broke all item names beyond matching  
- You forgot to redeploy a new script version

### The Shortcut fails to send
- Ensure the Web App is deployed as:
  - Execute as: **Me**
  - Access: **Anyone with a Google Account**

---

## Roadmap
- [ ] Multi-quantity detection
- [ ] Currency detection
- [ ] Store logo classification using vision
- [ ] Auto-categorization (groceries, bakery, etc.)
- [ ] Duplicate receipt detection

---

## License
MIT License