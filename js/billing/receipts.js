/* SemasaCare Receipts
   Receipts are a printable view of transactions stored in semasacarePayments.
   This page does not create or modify payment transactions.
*/
(function () {
    "use strict";
    const PAYMENTS_KEY = "semasacarePayments";
    const INVOICES_KEY = "semasacareInvoices";
    const $ = (id) => document.getElementById(id);
    let payments = [];
    let invoices = [];

    const money = value => "₹" + (Number(value) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
    const readArray = key => {
        try {
            const value = JSON.parse(localStorage.getItem(key) || "[]");
            return Array.isArray(value) ? value : [];
        } catch (error) {
            console.error("Unable to read " + key, error);
            return [];
        }
    };
    const paymentId = payment => String(payment.paymentId || payment.id || "—");
    const invoiceId = payment => String(payment.invoiceId || "—");
    const paymentDate = payment => payment.paymentDate || payment.createdAt || "";
    const localDayKey = value => { if (!value) return ""; const raw = String(value); if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw; const d = new Date(raw); return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const todayKey = localDayKey(new Date());
    const todaysPayments = () => payments.filter(payment => localDayKey(paymentDate(payment)) === todayKey);
    const formatDate = value => {
        if (!value) return "—";
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? escapeHTML(value) :
            date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    };

    function loadData() {
        payments = readArray(PAYMENTS_KEY);
        invoices = readArray(INVOICES_KEY);

        // Show the most recently paid receipt first
        payments.sort((a, b) => {
            const dateA = new Date(a.createdAt || a.paymentDate || 0).getTime();
            const dateB = new Date(b.createdAt || b.paymentDate || 0).getTime();

            return dateB - dateA;
        });

        render();
    }

    function renderStats() {
        const todayPayments = todaysPayments();
        const total = todayPayments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        const latest = [...todayPayments].sort((a, b) => new Date(paymentDate(b) || 0) - new Date(paymentDate(a) || 0))[0];
        $("receiptCount").textContent = String(todayPayments.length);
        $("receiptTotal").textContent = money(total);
        $("latestReceipt").textContent = latest ? paymentId(latest) : "—";
    }

    function renderTable() {
        const search = $("receiptSearch").value.trim().toLowerCase();
        const method = $("receiptMethodFilter").value;
        const date = $("receiptDateFilter").value;
        const filtered = todaysPayments().filter(payment => {
            const haystack = [paymentId(payment), invoiceId(payment), payment.patientName, payment.patientId, payment.referenceNumber].join(" ").toLowerCase();
            const paymentDay = String(paymentDate(payment)).slice(0, 10);
            return (!search || haystack.includes(search)) &&
                (method === "all" || String(payment.method || "Other") === method) &&
                (!date || paymentDay === date);
        }).sort((a, b) => new Date(paymentDate(b) || 0) - new Date(paymentDate(a) || 0));

        const body = $("receiptsTableBody");
        if (!filtered.length) {
            body.innerHTML = `<tr><td colspan="7" class="empty-message">${todaysPayments().length ? "No receipts match your filters." : "No receipts generated today. Record a payment first."}</td></tr>`;
            return;
        }
        body.innerHTML = filtered.map(payment => `<tr>
            <td class="receipt-id-cell">${escapeHTML(paymentId(payment))}</td>
            <td>${escapeHTML(invoiceId(payment))}</td>
            <td><strong>${escapeHTML(payment.patientName || "Unknown Patient")}</strong><small>${escapeHTML(payment.patientId || "")}</small></td>
            <td>${formatDate(paymentDate(payment))}</td>
            <td>${escapeHTML(payment.method || "Other")}</td>
            <td class="receipt-amount">${money(payment.amount)}</td>
            <td><button type="button" class="receipt-view-btn" data-receipt-id="${escapeHTML(paymentId(payment))}">View / Print</button></td>
        </tr>`).join("");

        body.querySelectorAll("[data-receipt-id]").forEach(button => {
            button.addEventListener("click", () => openReceipt(button.dataset.receiptId));
        });
    }

    function render() { renderStats(); renderTable(); }

    function openReceipt(id) {
        const payment = payments.find(item => paymentId(item) === String(id));
        if (!payment) return;
        const invoice = invoices.find(item => String(item.invoiceId || item.id || "") === invoiceId(payment));
        const allocations = Array.isArray(payment.allocations) ? payment.allocations : [];
        const allocationRows = allocations.length ? allocations.map(item => `
            <tr><td>${escapeHTML(item.itemName || "Invoice item")}<small>${escapeHTML(item.department || "")}</small></td>
                <td>${escapeHTML(item.referenceId || "—")}</td><td>${money(item.amount)}</td></tr>`).join("") :
            `<tr><td colspan="3">No item-level allocation details are stored for this transaction.</td></tr>`;

        $("receiptPaper").innerHTML = `
            <div class="receipt-brand">
                <div class="receipt-logo"><i class="fas fa-heartbeat"></i></div>
                <div><h2>SemasaCare</h2><p>Hospital Management System</p></div>
            </div>
            <div class="receipt-title"><h1>PAYMENT RECEIPT</h1><span>Payment received</span></div>
            <div class="receipt-meta-grid">
                <div><span>Receipt Number</span><strong>${escapeHTML(paymentId(payment))}</strong></div>
                <div><span>Payment Date</span><strong>${formatDate(paymentDate(payment))}</strong></div>
                <div><span>Invoice Number</span><strong>${escapeHTML(invoiceId(payment))}</strong></div>
                <div><span>Payment Method</span><strong>${escapeHTML(payment.method || "Other")}</strong></div>
            </div>
            <div class="receipt-patient">
                <h3>Received From</h3>
                <strong>${escapeHTML(payment.patientName || invoice?.patientName || "Unknown Patient")}</strong>
                <p>Patient ID: ${escapeHTML(payment.patientId || invoice?.patientId || "—")}</p>
            </div>
            <h3 class="receipt-items-title">Payment Allocation</h3>
            <table class="receipt-items-table"><thead><tr><th>Item</th><th>Reference</th><th>Paid Amount</th></tr></thead><tbody>${allocationRows}</tbody></table>
            <div class="receipt-grand-total"><span>Amount Received</span><strong>${money(payment.amount)}</strong></div>
            <div class="receipt-extra">
                <p><span>Transaction / Reference</span><strong>${escapeHTML(payment.referenceNumber || "—")}</strong></p>
                <p><span>Notes</span><strong>${escapeHTML(payment.notes || "—")}</strong></p>
            </div>
            <div class="receipt-words">This receipt acknowledges the payment recorded above.</div>
            <div class="receipt-footer"><span>Generated by SemasaCare</span><span>${escapeHTML(paymentId(payment))}</span></div>`;
        $("receiptModal").classList.add("show");
        $("receiptModal").setAttribute("aria-hidden", "false");
    }

    function closeModal() {
        $("receiptModal").classList.remove("show");
        $("receiptModal").setAttribute("aria-hidden", "true");
    }

    function printReceipt() {
        const paper = $("receiptPaper");
        if (!paper.innerHTML.trim()) return;
        const printWindow = window.open("", "_blank", "width=850,height=700");
        if (!printWindow) {
            window.alert("Please allow pop-ups to print the receipt.");
            return;
        }
        printWindow.document.open();
        printWindow.document.write(`<!DOCTYPE html><html><head><title>SemasaCare Payment Receipt</title>
            <link rel="stylesheet" href="../../css/billing/receipts.css">
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
            <style>body{background:#fff;padding:20px}.receipt-paper{box-shadow:none;border:0;margin:auto;max-width:760px}.receipt-modal-toolbar{display:none}</style>
            </head><body>${paper.outerHTML}<script>window.onload=function(){window.print();};<\/script></body></html>`);
        printWindow.document.close();
    }

    function updateProfile() {
        try {
            const session = JSON.parse(localStorage.getItem("semasacareSession") || "null");
            const name = session && (session.name || session.fullName || session.username);
            if (name) {
                $("billingName").textContent = name;
                $("headerName").textContent = name;
            }
        } catch (error) { /* Keep default label. */ }
    }

    const sidebar = $("sidebar"), menuToggle = $("menuToggle");
    if (sidebar && menuToggle) menuToggle.addEventListener("click", () => sidebar.classList.toggle("active"));
    if (sidebar) sidebar.querySelectorAll(".menu-item").forEach(link => link.addEventListener("click", () => sidebar.classList.remove("active")));
    const logoutBtn = $("logoutBtn");
    if (logoutBtn) logoutBtn.addEventListener("click", () => {
        if (!window.confirm("Are you sure you want to logout?")) return;
        localStorage.removeItem("semasacareSession");
        window.location.href = "../login.html";
    });

    $("receiptSearch").addEventListener("input", renderTable);
    $("receiptMethodFilter").addEventListener("change", renderTable);
    $("receiptDateFilter").addEventListener("change", renderTable);
    $("closeReceiptModal").addEventListener("click", closeModal);
    $("printReceiptBtn").addEventListener("click", printReceipt);
    $("receiptModal").addEventListener("click", event => { if (event.target === $("receiptModal")) closeModal(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape") closeModal(); });
    window.addEventListener("storage", event => {
        if ([PAYMENTS_KEY, INVOICES_KEY].includes(event.key) || event.key === null) loadData();
    });

    updateProfile();
    $("receiptDateFilter").value = todayKey;
    loadData();
})();