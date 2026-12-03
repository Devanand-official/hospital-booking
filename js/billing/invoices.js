/* SEMASACARE - INVOICES. Read-only invoice/payment view. */
(() => {
    "use strict";
    const KEY = "semasacareInvoices";
    const $ = id => document.getElementById(id);
    let invoices = [], selectedInvoice = null;
    const body = $("invoicesTableBody"), modal = $("invoiceDetailsModal"), details = $("invoiceDetailsContent");

    function readInvoices() {
        try { const data = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(data) ? data : []; }
        catch (error) { console.error("Unable to read invoices:", error); return []; }
    }
    function esc(value) {
        return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
    }
    function money(value) {
        const n = Number(value);
        return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number.isFinite(n) ? n : 0);
    }
    function date(value) {
        if (!value) return "—";
        const d = new Date(value);
        return Number.isNaN(d.getTime()) ? esc(value) : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }
    function id(inv) { return inv.invoiceId || inv.id || "—"; }
    function total(inv) { const n = Number(inv.totalAmount ?? inv.amount ?? inv.subtotal ?? 0); return Number.isFinite(n) ? n : 0; }
    function paid(inv) { const n = Number(inv.paidAmount ?? 0); return Number.isFinite(n) ? Math.max(0, n) : 0; }
    function due(inv) { return Math.max(0, total(inv) - paid(inv)); }
    function status(inv) {
        const raw = String(inv.paymentStatus || inv.status || "").toLowerCase();
        if (total(inv) > 0 && paid(inv) >= total(inv)) return "Paid";
        if (paid(inv) > 0 && paid(inv) < total(inv)) return "Partial";
        if (raw === "paid") return "Paid";
        if (raw === "partial" || raw === "partially paid") return "Partial";
        return "Unpaid";
    }
    function items(inv) { return Array.isArray(inv.items) ? inv.items : []; }
    function dayKey(value) { if (!value) return ""; const raw = String(value); if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw; const d = new Date(raw); return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
    const todayKey = dayKey(new Date());
    const todaysInvoices = () => invoices.filter(inv => dayKey(inv.invoiceDate || inv.createdAt || inv.date) === todayKey);
    function department(inv) {
        if (inv.department) return String(inv.department);
        const names = [...new Set(items(inv).map(x => String(x.department || x.category || "").trim()).filter(Boolean))];
        return names.length === 1 ? names[0] : names.length > 1 ? "Multiple" : "—";
    }
    function summary() {
        const today = todaysInvoices();
        $("summaryTotalInvoices").textContent = today.length;
        $("summaryPaidInvoices").textContent = today.filter(x => status(x) === "Paid").length;
        $("summaryPendingInvoices").textContent = today.filter(x => status(x) !== "Paid").length;
        $("summaryOutstanding").textContent = money(today.reduce((s, x) => s + due(x), 0));
    }
    function filtered() {
        const q = $("invoiceSearch").value.trim().toLowerCase(), dep = $("departmentFilter").value.toLowerCase(), st = $("paymentStatusFilter").value;
        return todaysInvoices().filter(inv => {
            const text = [id(inv), inv.patientName, inv.patientId].join(" ").toLowerCase();
            const d = department(inv).toLowerCase();
            const matchDep = !dep || d === dep || (dep === "other" && !["laboratory", "radiology", "pharmacy", "consultation", "multiple"].includes(d));
            return (!q || text.includes(q)) && matchDep && (!st || status(inv) === st);
        }).sort((a, b) => (new Date(b.createdAt || b.invoiceDate || 0).getTime() || 0) - (new Date(a.createdAt || a.invoiceDate || 0).getTime() || 0));
    }
    function render() {
        const rows = filtered();
        $("invoiceCount").textContent = `${rows.length} invoice${rows.length === 1 ? "" : "s"} found`;
        if (!rows.length) {
            body.innerHTML = `<tr><td colspan="9" class="invoice-empty-cell">${invoices.length ? "No invoices created today match your search or filters." : "No invoices have been created today."}</td></tr>`;
            return;
        }
        body.innerHTML = rows.map(inv => `<tr>
 <td class="invoice-id-cell">${esc(id(inv))}</td>
 <td><strong>${esc(inv.patientName || "Unknown Patient")}</strong><small>${esc(inv.patientId || "No Patient ID")}</small></td>
 <td>${esc(department(inv))}</td><td>${date(inv.invoiceDate || inv.createdAt)}</td>
 <td>${money(total(inv))}</td><td>${money(paid(inv))}</td><td>${money(due(inv))}</td>
 <td><span class="invoice-status-badge ${status(inv).toLowerCase()}">${status(inv)}</span></td>
 <td><button type="button" class="invoice-view-btn" data-id="${esc(id(inv))}"><i class="fas fa-eye"></i> View</button></td></tr>`).join("");
        body.querySelectorAll(".invoice-view-btn").forEach(btn => btn.addEventListener("click", () => openDetails(btn.dataset.id)));
    }
    function itemRows(list) {
        if (!list.length) return `<p class="invoice-no-items">No item breakdown is available for this invoice.</p>`;
        return `<div class="table-responsive"><table class="invoice-detail-table"><thead><tr><th>Item / Service</th><th>Department</th><th>Unit Price</th><th>Qty</th><th>Amount</th></tr></thead><tbody>
 ${list.map(x => {
            const qty = Number(x.quantity ?? 1), price = Number(x.unitPrice ?? x.charge ?? 0), amount = Number(x.amount ?? price * qty);
            return `<tr><td>${esc(x.serviceName || x.medicineName || x.name || "Invoice Item")}${x.serviceCode ? `<small>${esc(x.serviceCode)}</small>` : ""}</td><td>${esc(x.department || x.category || "—")}</td><td>${money(price)}</td><td>${Number.isFinite(qty) ? qty : 1}</td><td>${money(Number.isFinite(amount) ? amount : 0)}</td></tr>`;
        }).join("")}
 </tbody></table></div>`;
    }
    function openDetails(invoiceId) {
        selectedInvoice = invoices.find(x => String(id(x)) === String(invoiceId));
        if (!selectedInvoice) return;
        const inv = selectedInvoice, st = status(inv);
        $("modalInvoiceId").textContent = id(inv);
        details.innerHTML = `
 <div class="invoice-detail-meta">
 <div><span>Patient Name</span><strong>${esc(inv.patientName || "Unknown Patient")}</strong></div>
 <div><span>Patient ID</span><strong>${esc(inv.patientId || "—")}</strong></div>
 <div><span>Phone</span><strong>${esc(inv.patientPhone || "—")}</strong></div>
 <div><span>Invoice Date</span><strong>${date(inv.invoiceDate || inv.createdAt)}</strong></div>
 <div><span>Billing Type</span><strong>${esc(inv.billingType || "—")}</strong></div>
 <div><span>Department</span><strong>${esc(department(inv))}</strong></div>
 <div><span>Payment Status</span><strong><span class="invoice-status-badge ${st.toLowerCase()}">${st}</span></strong></div></div>
 <h3 class="invoice-detail-section-title">Invoice Items</h3>${itemRows(items(inv))}
 <div class="invoice-detail-totals">
 <div><span>Subtotal</span><strong>${money(inv.subtotal ?? total(inv))}</strong></div>
 <div><span>Total Amount</span><strong>${money(total(inv))}</strong></div>
 <div><span>Paid Amount</span><strong>${money(paid(inv))}</strong></div>
 <div class="outstanding-total"><span>Outstanding</span><strong>${money(due(inv))}</strong></div></div>
 ${inv.notes ? `<div class="invoice-notes"><strong>Notes</strong><p>${esc(inv.notes)}</p></div>` : ""}
 <p class="invoice-readonly-note"><i class="fas fa-info-circle"></i> Payment details are read-only here. Record payments in the Payments module.</p>`;
        modal.classList.add("show"); modal.setAttribute("aria-hidden", "false"); document.body.classList.add("invoice-modal-open");
    }
    function closeDetails() { modal.classList.remove("show"); modal.setAttribute("aria-hidden", "true"); document.body.classList.remove("invoice-modal-open"); selectedInvoice = null; }
    function printInvoice() {
        if (!selectedInvoice) return;
        const inv = selectedInvoice, w = window.open("", "_blank", "width=900,height=700");
        if (!w) { alert("Please allow pop-ups to print the invoice."); return; }
        const rows = items(inv).map(x => {
            const q = Number(x.quantity ?? 1), p = Number(x.unitPrice ?? x.charge ?? 0), a = Number(x.amount ?? p * q);
            return `<tr><td>${esc(x.serviceName || x.medicineName || x.name || "Invoice Item")}</td><td>${esc(x.department || x.category || "—")}</td><td>${q}</td><td>${money(p)}</td><td>${money(a)}</td></tr>`;
        }).join("");
        w.document.write(`<!doctype html><html><head><title>Invoice ${esc(id(inv))}</title><style>
 body{font-family:Arial,sans-serif;color:#263445;padding:32px}header{display:flex;justify-content:space-between;border-bottom:2px solid #dce3eb;padding-bottom:15px}h1{color:#1769aa;margin:0}p{color:#64748b}.meta{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:24px 0}.meta div{padding:10px;background:#f7f9fc}.meta span{display:block;color:#64748b;font-size:12px;margin-bottom:5px}table{width:100%;border-collapse:collapse}th,td{padding:10px;border:1px solid #dce3eb;text-align:left}th{background:#f1f5f9}.totals{width:300px;margin:20px 0 0 auto}.totals div{display:flex;justify-content:space-between;padding:7px}.grand{border-top:2px solid #334155;font-weight:bold}@media print{body{padding:0}}</style></head><body>
 <header><div><h1>SemasaCare</h1><p>Hospital Management System</p></div><div><h2>INVOICE</h2><strong>${esc(id(inv))}</strong></div></header>
 <div class="meta"><div><span>Patient Name</span><strong>${esc(inv.patientName || "Unknown Patient")}</strong></div><div><span>Patient ID</span><strong>${esc(inv.patientId || "—")}</strong></div><div><span>Phone</span><strong>${esc(inv.patientPhone || "—")}</strong></div><div><span>Invoice Date</span><strong>${date(inv.invoiceDate || inv.createdAt)}</strong></div><div><span>Department</span><strong>${esc(department(inv))}</strong></div><div><span>Payment Status</span><strong>${status(inv)}</strong></div></div>
 <h3>Item Details</h3><table><thead><tr><th>Item</th><th>Department</th><th>Qty</th><th>Unit Price</th><th>Amount</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No item details available</td></tr>'}</tbody></table>
 <div class="totals"><div><span>Subtotal</span><strong>${money(inv.subtotal ?? total(inv))}</strong></div><div><span>Total</span><strong>${money(total(inv))}</strong></div><div><span>Paid</span><strong>${money(paid(inv))}</strong></div><div class="grand"><span>Outstanding</span><strong>${money(due(inv))}</strong></div></div>
 ${inv.notes ? `<p><b>Notes:</b> ${esc(inv.notes)}</p>` : ""}<p>Computer-generated invoice. Payment recording is managed separately by the Billing Department.</p>
 <script>window.onload=()=>window.print();<\\/script></body></html>`);
        w.document.close();
    }
    function refresh() { invoices = readInvoices(); summary(); render(); }
    $("invoiceSearch").addEventListener("input", render);
    $("departmentFilter").addEventListener("change", render);
    $("paymentStatusFilter").addEventListener("change", render);
    $("clearInvoiceFilters").addEventListener("click", () => { $("invoiceSearch").value = ""; $("departmentFilter").value = ""; $("paymentStatusFilter").value = ""; render(); });
    $("refreshInvoicesBtn").addEventListener("click", refresh);
    $("closeInvoiceModal").addEventListener("click", closeDetails);
    $("closeInvoiceDetailsBtn").addEventListener("click", closeDetails);
    $("printInvoiceBtn").addEventListener("click", printInvoice);
    modal.addEventListener("click", e => { if (e.target.matches("[data-close-modal]")) closeDetails(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && modal.classList.contains("show")) closeDetails(); });
    const sidebar = $("sidebar"), toggle = $("menuToggle");
    if (sidebar && toggle) { toggle.addEventListener("click", () => sidebar.classList.toggle("active")); sidebar.querySelectorAll(".menu-item").forEach(a => a.addEventListener("click", () => sidebar.classList.remove("active"))); }
    $("logoutBtn").addEventListener("click", () => { if (confirm("Are you sure you want to logout?")) { localStorage.removeItem("semasacareSession"); location.href = "../login.html"; } });
    window.addEventListener("storage", e => { if (e.key === KEY || e.key === null) refresh(); });
    refresh();
})();
