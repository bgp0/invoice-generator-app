# InvoiceFlow — Invoice Generator App

Create, save and print professional invoices entirely in your browser — no signup, no backend, no data leaving your device.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat&logo=javascript&logoColor=black)
[![Live Demo](https://img.shields.io/badge/GitHub%20Pages-Live%20Demo-2ea44f?style=flat&logo=github)](https://bgp0.github.io/invoice-generator-app/)

![InvoiceFlow screenshot](screenshot.png)

## Overview

Freelancers and small businesses constantly need to send a clean, professional invoice — but most online invoice generators ask you to create an account, upload your client list to someone else's server, or pay for a subscription before you can download a PDF. InvoiceFlow solves that with a single static page: type in the editor on the left, watch a formatted invoice update live on the right, then print it or save it as a PDF with one click.

It is built for freelancers, consultants, studios and small shops who bill clients in EGP, USD, EUR or GBP and want a fast, private tool they can open in any browser. Because there is no server at all, invoice data is stored only in the browser's `localStorage` on the user's own device — client names, prices and totals are never transmitted anywhere.

## Features

- **Split editor + live preview** — every keystroke re-renders a formatted, print-ready invoice next to the form
- **Business & client details** — name, email, phone and address for your business; name, email and address for the client
- **Invoice metadata** — auto-generated invoice number (editable, e.g. `INV-0003`), issue date, due date, and status (Draft / Sent / Paid / Overdue) shown as a colour-coded pill
- **Multi-currency** — EGP, USD, EUR and GBP, formatted with `Intl.NumberFormat` so symbols and grouping are always correct
- **Line items** — add/remove rows with description, quantity and unit price; per-line amounts calculate automatically
- **Tax & discount** — percentage tax rate and percentage discount; discount applies to the subtotal, tax applies after the discount
- **Notes / payment terms** — free-text block printed at the foot of the invoice
- **Save invoices locally** — saved-invoices list with load, duplicate (new number, reset to Draft) and delete; survives page reloads via `localStorage`
- **Dashboard strip** — saved-invoice count, total outstanding (Sent + Overdue), total paid, and the current invoice total, all computed from your saved data
- **Print / Save as PDF** — `window.print()` with a dedicated print stylesheet that outputs only the invoice document, cleanly paginated
- **Sample data & reset** — one-click fictional sample invoice to explore with, and a "New invoice" button for a blank form
- **Validation hints** — friendly inline warnings (missing client, no line items, due date before issue date, rates out of range) instead of silent failures
- **Responsive & accessible** — editor stacks above the preview on mobile, labelled inputs, visible focus rings, `aria-live` feedback
- **Zero dependencies** — vanilla HTML/CSS/JS, inline SVG icons, no CDNs, fonts or hotlinked images; works offline once loaded

## Demo

**Live:** https://bgp0.github.io/invoice-generator-app/

Try it in 30 seconds:

1. Open the demo — a filled sample invoice is preloaded, with two saved invoices (one Paid, one Overdue) so the dashboard has real numbers.
2. Change a quantity or unit price and watch the preview, line amounts and totals update instantly.
3. Switch the currency to USD/EUR/GBP and see every amount reformat.
4. Click **Save invoice**, reload the page — your invoice is still in the saved list.
5. Click **Print / Save as PDF** and choose "Save as PDF" in the print dialog; only the invoice document is printed.

## Tech Stack

| Layer | Technology |
|---|---|
| Markup | Semantic HTML5 (`<template>` for line-item rows) |
| Styling | CSS3 — custom properties, Grid/Flexbox, `@media print` stylesheet |
| Logic | Vanilla JavaScript (ES6+), no frameworks or libraries |
| Persistence | Browser `localStorage` (JSON) |
| Currency | `Intl.NumberFormat` with ISO currency codes |
| Hosting | GitHub Pages (static) |

## How It Was Built

### Architecture

The app is a single page with three regions: a dashboard strip, an editor form, and a live invoice preview. There is no framework and no build step — `index.html` loads one stylesheet and one script. The editor is the single source of truth while typing: any `input`/`change` event on the form triggers `render()`, which reads the whole form into a plain invoice object, recomputes totals, and repaints the preview, validation hints and dashboard. Rendering the preview from the object (rather than patching individual DOM nodes) keeps the preview, the saved data and the printed document guaranteed to agree.

### State model & localStorage schema

Saved invoices live under one key, `invoiceflow_invoices_v1`, as a JSON array. Each invoice is a flat object:

```json
{
  "id": "inv-1735689600000",
  "bizName": "Pixel Studio",
  "bizEmail": "hello@pixelstudio.example",
  "bizPhone": "+20 100 123 4567",
  "bizAddress": "12 Tahrir Street, Cairo, Egypt",
  "clientName": "Nile Trading Co.",
  "clientEmail": "accounts@niletrading.example",
  "clientAddress": "45 Corniche Road, Giza, Egypt",
  "number": "INV-0003",
  "status": "Sent",
  "issue": "2026-12-21",
  "due": "2027-01-04",
  "currency": "EGP",
  "tax": 14,
  "discount": 5,
  "notes": "Payment due within 14 days by bank transfer.",
  "items": [
    { "desc": "Landing page design & build", "qty": 1, "price": 12000 }
  ]
}
```

Totals are never stored — they are always derived from `items`, `discount` and `tax` by `computeTotals()`, so a saved invoice can never disagree with its own line items. On first run (no storage key yet) the app seeds two fictional saved invoices and preloads a sample in the editor, so the dashboard and preview are meaningful immediately; after that, whatever the user saves is what persists. Editing a loaded invoice updates it in place (matched by `id`); duplicating mints a new `id` and the next invoice number.

### Key functions

- `computeTotals(inv)` — subtotal → percentage discount → tax on the discounted amount → grand total
- `readEditor()` / `writeEditor(inv)` — form ⇄ invoice object conversion; line-item rows are cloned from a `<template>` element
- `renderPreview(inv)` — builds the invoice document (with HTML-escaping for all user text), hides empty discount/tax/notes rows, updates per-row amounts
- `validate(inv)` — returns human-readable problems (missing names, no items, due before issue, rates outside 0–100%)
- `renderDashboard()` / `renderSaved()` — aggregates outstanding/paid totals from saved invoices in the currently selected currency, and renders the saved list with load/duplicate/delete actions
- `nextInvoiceNumber()` — scans saved numbers and returns the next `INV-####`

### Print / PDF approach

Instead of a PDF library, the app uses the browser's own print pipeline. A `@media print` stylesheet hides everything marked `.no-print` (header, dashboard, editor, footer), removes the preview's shadow and sticky positioning, and sets page margins — so **Print / Save as PDF** produces a clean one-document output that every browser can save as a real PDF. This keeps the project dependency-free and the PDF text selectable.

### Currency formatting

All amounts go through `Intl.NumberFormat("en-US", { style: "currency", currency })` with the selected ISO code (`EGP`, `USD`, `EUR`, `GBP`), so symbols (E£, $, €, £), thousand separators and decimal places follow the platform's locale data instead of hand-rolled string code. A `try/catch` fallback formats manually if a currency code is ever unsupported.

### Responsive & accessibility

Above 1020px the editor and a sticky preview sit side by side; below that they stack with the editor first, and on small phones form grids collapse to one column and the unit-price column hides so the invoice table never overflows. Inputs have visible labels (screen-reader-only labels on compact line-item fields), `:focus-visible` rings, status pills that don't rely on colour alone (the status word is always shown), and `aria-live` regions for validation and save feedback.

### Design decisions

- **Privacy first:** no backend, no analytics, no external requests — a deliberate choice for a tool that holds client and pricing data.
- **Percentage discount** (rather than fixed amount) because it composes predictably with tax and matches how studios usually quote ("5% early-payment discount").
- **Derived totals, stored inputs:** storing only what the user typed avoids stale-total bugs entirely.
- **Dashboard in the open currency:** outstanding/paid sums only include invoices in the currency currently selected in the editor, so amounts in different currencies are never added together misleadingly.

## Project Structure

```
invoice-generator-app/
├── index.html        # Page structure: header, dashboard, editor, preview, row template
├── css/
│   └── style.css     # Layout, components, responsive breakpoints, print stylesheet
├── js/
│   └── main.js       # State, totals, rendering, validation, localStorage, actions
├── screenshot.png    # 1400×900 preview of the app with sample data
└── README.md
```

## Getting Started

No build step or dependencies. Either open the live demo, or run it locally:

```bash
git clone https://github.com/bgp0/invoice-generator-app.git
cd invoice-generator-app
# then simply open index.html in your browser, or serve it:
python3 -m http.server 8000
# visit http://localhost:8000
```

## Usage Guide

1. **Fill in your business and client details** in the editor; the preview updates as you type.
2. **Check the invoice number, dates, status and currency** — the number is auto-generated but editable.
3. **Add line items** with the "+ Add item" button; remove any row with its × button. Quantities can be fractional (e.g. hours).
4. **Set tax % and discount %** and add payment terms in the notes field.
5. **Save invoice** to store it in this browser; use the saved list to load, duplicate or delete invoices later. Change the status to Paid when the client pays and the dashboard updates.
6. **Print / Save as PDF** to produce the document you send the client.
7. **New invoice** starts a blank form with the next number; **Load sample data** restores the fictional example.

## Roadmap

- [ ] Business logo upload (stored as a data URL in localStorage)
- [ ] Export/import saved invoices as JSON for backup between devices
- [ ] Recurring invoice templates and saved client list
- [ ] Partial payments / amount-paid tracking with balance due
- [ ] More currencies and a locale picker for number/date formats
- [ ] Dark mode for the editor (invoice document stays print-white)

## License

MIT — free to use, modify and distribute. All sample businesses, clients and amounts in the demo data are fictional.
