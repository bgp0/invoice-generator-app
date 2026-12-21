"use strict";
/* InvoiceFlow — client-side invoice generator.
   All data lives in localStorage; nothing is sent to a server. */

const STORAGE_KEY = "invoiceflow_invoices_v1";
const $ = (id) => document.getElementById(id);

const els = {
  form: $("invoice-form"), itemsList: $("items-list"), template: $("item-row-template"),
  bizName: $("biz-name"), bizEmail: $("biz-email"), bizPhone: $("biz-phone"), bizAddress: $("biz-address"),
  clientName: $("client-name"), clientEmail: $("client-email"), clientAddress: $("client-address"),
  number: $("inv-number"), status: $("inv-status"), issue: $("inv-issue"), due: $("inv-due"),
  currency: $("inv-currency"), tax: $("inv-tax"), discount: $("inv-discount"), notes: $("inv-notes"),
  validation: $("validation"), toast: $("toast"),
  savedList: $("saved-list"), savedEmpty: $("saved-empty"),
  statCount: $("stat-count"), statOutstanding: $("stat-outstanding"),
  statPaid: $("stat-paid"), statCurrent: $("stat-current"),
};

/* ---------- Helpers ---------- */
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const todayISO = () => new Date().toISOString().slice(0, 10);
const plusDaysISO = (days) => {
  const d = new Date(); d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
function money(amount, currency) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch (e) {
    return currency + " " + amount.toFixed(2);
  }
}
function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  return Number.isNaN(d.getTime()) ? iso
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
let toastTimer = null;
function toast(msg) {
  els.toast.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.textContent = ""; }, 3500);
}

/* ---------- Totals ----------
   Discount is a percentage of the subtotal.
   Tax is a percentage applied after the discount. */
function computeTotals(inv) {
  const subtotal = inv.items.reduce((sum, it) => sum + num(it.qty) * num(it.price), 0);
  const discountAmount = subtotal * (num(inv.discount) / 100);
  const taxable = subtotal - discountAmount;
  const taxAmount = taxable * (num(inv.tax) / 100);
  return { subtotal, discountAmount, taxAmount, total: taxable + taxAmount };
}

/* ---------- Storage ---------- */
function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) { return []; }
}
function persistSaved(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }
  catch (e) { toast("Could not save — browser storage is unavailable or full."); }
}
let saved = loadSaved();
let currentId = null; // id of the saved invoice being edited, if any

function nextInvoiceNumber() {
  const max = saved.reduce((m, inv) => {
    const match = /(\d+)\s*$/.exec(inv.number || "");
    return match ? Math.max(m, parseInt(match[1], 10)) : m;
  }, 0);
  return "INV-" + String(max + 1).padStart(4, "0");
}

/* ---------- Sample data (fictional) ---------- */
function sampleInvoice() {
  return {
    id: null,
    bizName: "Pixel Studio", bizEmail: "hello@pixelstudio.example",
    bizPhone: "+20 100 123 4567", bizAddress: "12 Tahrir Street, Cairo, Egypt",
    clientName: "Nile Trading Co.", clientEmail: "accounts@niletrading.example",
    clientAddress: "45 Corniche Road, Giza, Egypt",
    number: nextInvoiceNumber(), status: "Sent",
    issue: todayISO(), due: plusDaysISO(14), currency: "EGP",
    tax: 14, discount: 5,
    notes: "Payment due within 14 days by bank transfer.\nPlease quote the invoice number with your payment.",
    items: [
      { desc: "Brand identity design (logo + guidelines)", qty: 1, price: 8500 },
      { desc: "Landing page design & build", qty: 1, price: 12000 },
      { desc: "Social media templates (pack of 10)", qty: 2, price: 1500 },
      { desc: "Copywriting — Arabic & English", qty: 6, price: 450 },
    ],
  };
}
function seedIfFirstRun() {
  if (localStorage.getItem(STORAGE_KEY) !== null) return;
  const base = sampleInvoice();
  const paid = { ...base, id: "seed-paid", number: "INV-0001", status: "Paid",
    clientName: "Cairo Coffee House", clientEmail: "owner@cairocoffee.example",
    issue: plusDaysISO(-30), due: plusDaysISO(-16), tax: 14, discount: 0,
    items: [{ desc: "Menu design & print files", qty: 1, price: 4200 },
            { desc: "Instagram post templates", qty: 10, price: 250 }] };
  const overdue = { ...base, id: "seed-overdue", number: "INV-0002", status: "Overdue",
    clientName: "Delta Logistics", clientEmail: "finance@deltalogistics.example",
    issue: plusDaysISO(-45), due: plusDaysISO(-31), tax: 14, discount: 0,
    items: [{ desc: "Company profile website", qty: 1, price: 18000 }] };
  saved = [paid, overdue];
  persistSaved(saved);
}

/* ---------- Editor <-> state ---------- */
function addItemRow(item = { desc: "", qty: 1, price: 0 }) {
  const row = els.template.content.firstElementChild.cloneNode(true);
  row.querySelector(".item-desc").value = item.desc ?? "";
  row.querySelector(".item-qty").value = item.qty ?? 1;
  row.querySelector(".item-price").value = item.price ?? 0;
  row.querySelector(".item-remove").addEventListener("click", () => {
    row.remove();
    if (!els.itemsList.children.length) addItemRow();
    render();
  });
  els.itemsList.appendChild(row);
  return row;
}
function readEditor() {
  const items = [...els.itemsList.querySelectorAll(".item-row")].map((row) => ({
    desc: row.querySelector(".item-desc").value.trim(),
    qty: num(row.querySelector(".item-qty").value),
    price: num(row.querySelector(".item-price").value),
  }));
  return {
    id: currentId,
    bizName: els.bizName.value.trim(), bizEmail: els.bizEmail.value.trim(),
    bizPhone: els.bizPhone.value.trim(), bizAddress: els.bizAddress.value.trim(),
    clientName: els.clientName.value.trim(), clientEmail: els.clientEmail.value.trim(),
    clientAddress: els.clientAddress.value.trim(),
    number: els.number.value.trim(), status: els.status.value,
    issue: els.issue.value, due: els.due.value, currency: els.currency.value,
    tax: num(els.tax.value), discount: num(els.discount.value),
    notes: els.notes.value.trim(), items,
  };
}
function writeEditor(inv) {
  currentId = inv.id ?? null;
  els.bizName.value = inv.bizName || ""; els.bizEmail.value = inv.bizEmail || "";
  els.bizPhone.value = inv.bizPhone || ""; els.bizAddress.value = inv.bizAddress || "";
  els.clientName.value = inv.clientName || ""; els.clientEmail.value = inv.clientEmail || "";
  els.clientAddress.value = inv.clientAddress || "";
  els.number.value = inv.number || nextInvoiceNumber();
  els.status.value = inv.status || "Draft";
  els.issue.value = inv.issue || todayISO();
  els.due.value = inv.due || plusDaysISO(14);
  els.currency.value = inv.currency || "EGP";
  els.tax.value = inv.tax ?? 0; els.discount.value = inv.discount ?? 0;
  els.notes.value = inv.notes || "";
  els.itemsList.innerHTML = "";
  (inv.items && inv.items.length ? inv.items : [{ desc: "", qty: 1, price: 0 }])
    .forEach((it) => addItemRow(it));
  render();
}
function blankInvoice() {
  return { id: null, bizName: "", bizEmail: "", bizPhone: "", bizAddress: "",
    clientName: "", clientEmail: "", clientAddress: "",
    number: nextInvoiceNumber(), status: "Draft",
    issue: todayISO(), due: plusDaysISO(14), currency: "EGP",
    tax: 0, discount: 0, notes: "", items: [{ desc: "", qty: 1, price: 0 }] };
}

/* ---------- Validation ---------- */
function validate(inv) {
  const problems = [];
  if (!inv.bizName) problems.push("Add your business name so the client knows who to pay.");
  if (!inv.clientName) problems.push("Add a client name.");
  if (!inv.number) problems.push("Give the invoice a number.");
  const realItems = inv.items.filter((it) => it.desc || it.price > 0);
  if (!realItems.length) problems.push("Add at least one line item with a description and price.");
  if (inv.items.some((it) => it.qty <= 0)) problems.push("Every quantity should be at least 1.");
  if (inv.issue && inv.due && inv.due < inv.issue)
    problems.push("Due date is before the issue date — check the dates.");
  if (inv.tax < 0 || inv.tax > 100) problems.push("Tax rate should be between 0% and 100%.");
  if (inv.discount < 0 || inv.discount > 100) problems.push("Discount should be between 0% and 100%.");
  return problems;
}

/* ---------- Rendering ---------- */
function renderPreview(inv) {
  const t = computeTotals(inv);
  $("pv-biz-name").textContent = inv.bizName || "Your Business";
  $("pv-biz-meta").textContent =
    [inv.bizEmail, inv.bizPhone, inv.bizAddress].filter(Boolean).join("\n");
  $("pv-number").textContent = "#" + (inv.number || "INV-0001");
  const pill = $("pv-status");
  pill.textContent = inv.status; pill.dataset.status = inv.status;
  $("pv-client-name").textContent = inv.clientName || "Client name";
  $("pv-client-meta").textContent =
    [inv.clientEmail, inv.clientAddress].filter(Boolean).join("\n");
  $("pv-issue").textContent = fmtDate(inv.issue);
  $("pv-due").textContent = fmtDate(inv.due);

  const rows = inv.items.filter((it) => it.desc || it.price > 0);
  $("pv-items").innerHTML = rows.length ? rows.map((it) =>
    `<tr><td>${escapeHtml(it.desc || "—")}</td>` +
    `<td class="num">${num(it.qty)}</td>` +
    `<td class="num">${money(num(it.price), inv.currency)}</td>` +
    `<td class="num">${money(num(it.qty) * num(it.price), inv.currency)}</td></tr>`
  ).join("") : `<tr><td colspan="4" class="inv-empty">No items yet — add a line item in the editor.</td></tr>`;

  $("pv-subtotal").textContent = money(t.subtotal, inv.currency);
  $("pv-discount-row").style.display = t.discountAmount > 0 ? "" : "none";
  $("pv-discount-label").textContent = `Discount (${num(inv.discount)}%)`;
  $("pv-discount").textContent = "−" + money(t.discountAmount, inv.currency);
  $("pv-tax-row").style.display = t.taxAmount > 0 ? "" : "none";
  $("pv-tax-label").textContent = `Tax (${num(inv.tax)}%)`;
  $("pv-tax").textContent = money(t.taxAmount, inv.currency);
  $("pv-total").textContent = money(t.total, inv.currency);
  $("pv-notes-wrap").style.display = inv.notes ? "" : "none";
  $("pv-notes").textContent = inv.notes;

  /* per-row amounts in the editor */
  [...els.itemsList.querySelectorAll(".item-row")].forEach((row) => {
    const qty = num(row.querySelector(".item-qty").value);
    const price = num(row.querySelector(".item-price").value);
    row.querySelector(".item-amount").textContent = money(qty * price, inv.currency);
  });
  els.statCurrent.textContent = money(t.total, inv.currency);
}
function renderValidation(inv) {
  const problems = validate(inv);
  els.validation.innerHTML = problems.length
    ? problems.map((p) => `<li>⚠ ${escapeHtml(p)}</li>`).join("")
    : `<li class="ok">✓ Looks complete — ready to save, send or print.</li>`;
}
function renderDashboard() {
  /* Totals are grouped by each invoice's own currency; the strip shows the
     currency of the invoice currently open (EGP by default). */
  const currency = els.currency.value || "EGP";
  const sumBy = (statuses) => saved
    .filter((inv) => statuses.includes(inv.status) && inv.currency === currency)
    .reduce((sum, inv) => sum + computeTotals(inv).total, 0);
  els.statCount.textContent = saved.length;
  els.statOutstanding.textContent = money(sumBy(["Sent", "Overdue"]), currency);
  els.statPaid.textContent = money(sumBy(["Paid"]), currency);
}
function renderSaved() {
  els.savedEmpty.style.display = saved.length ? "none" : "";
  els.savedList.innerHTML = "";
  [...saved].sort((a, b) => (b.issue || "").localeCompare(a.issue || "")).forEach((inv) => {
    const li = document.createElement("li");
    li.className = "saved-item";
    const total = money(computeTotals(inv).total, inv.currency || "EGP");
    li.innerHTML =
      `<div class="saved-main"><strong>${escapeHtml(inv.number || "—")} · ${escapeHtml(inv.clientName || "No client")}</strong>` +
      `<span>${escapeHtml(fmtDate(inv.issue))} · due ${escapeHtml(fmtDate(inv.due))} · <b>${escapeHtml(total)}</b></span></div>` +
      `<span class="status-pill" data-status="${escapeHtml(inv.status)}">${escapeHtml(inv.status)}</span>` +
      `<div class="saved-actions">` +
      `<button type="button" data-act="load">Load</button>` +
      `<button type="button" data-act="duplicate">Duplicate</button>` +
      `<button type="button" data-act="delete" class="danger">Delete</button></div>`;
    li.querySelectorAll("button").forEach((btn) =>
      btn.addEventListener("click", () => savedAction(btn.dataset.act, inv.id)));
    els.savedList.appendChild(li);
  });
}
function render() {
  const inv = readEditor();
  renderPreview(inv);
  renderValidation(inv);
  renderDashboard();
}

/* ---------- Saved-invoice actions ---------- */
function savedAction(action, id) {
  const inv = saved.find((i) => i.id === id);
  if (!inv) return;
  if (action === "load") {
    writeEditor(JSON.parse(JSON.stringify(inv)));
    toast(`Loaded ${inv.number}.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (action === "duplicate") {
    const copy = JSON.parse(JSON.stringify(inv));
    copy.id = "inv-" + Date.now();
    copy.number = nextInvoiceNumber();
    copy.status = "Draft";
    copy.issue = todayISO(); copy.due = plusDaysISO(14);
    saved.push(copy); persistSaved(saved); renderSaved(); renderDashboard();
    toast(`Duplicated as ${copy.number} (Draft).`);
  } else if (action === "delete") {
    saved = saved.filter((i) => i.id !== id);
    if (currentId === id) currentId = null;
    persistSaved(saved); renderSaved(); renderDashboard();
    toast(`Deleted ${inv.number}.`);
  }
}
function saveCurrent() {
  const inv = readEditor();
  const problems = validate(inv);
  if (problems.length) {
    toast("Fix the highlighted issues before saving.");
    els.validation.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (currentId && saved.some((i) => i.id === currentId)) {
    saved = saved.map((i) => (i.id === currentId ? inv : i));
    toast(`Updated ${inv.number}.`);
  } else {
    inv.id = "inv-" + Date.now();
    currentId = inv.id;
    saved.push(inv);
    toast(`Saved ${inv.number} — stored only in this browser.`);
  }
  persistSaved(saved); renderSaved(); renderDashboard();
}

/* ---------- Wire up ---------- */
els.form.addEventListener("input", render);
els.form.addEventListener("change", render);
els.form.addEventListener("submit", (e) => e.preventDefault());
$("btn-add-item").addEventListener("click", () => {
  const row = addItemRow();
  row.querySelector(".item-desc").focus();
  render();
});
$("btn-save").addEventListener("click", saveCurrent);
$("btn-print").addEventListener("click", () => window.print());
$("btn-new").addEventListener("click", () => {
  writeEditor(blankInvoice());
  toast("New blank invoice started.");
});
$("btn-sample").addEventListener("click", () => {
  writeEditor(sampleInvoice());
  toast("Sample data loaded — edit anything, then Save.");
});

/* ---------- Init: sample preloaded so the first view is a filled invoice ---------- */
seedIfFirstRun();
writeEditor(sampleInvoice());
renderSaved();
