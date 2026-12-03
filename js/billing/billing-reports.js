/* SemasaCare Billing Reports - read-only localStorage reporting */
(function () {
    "use strict";
    const INVOICES_KEY = "semasacareInvoices";
    const PAYMENTS_KEY = "semasacarePayments";
    const $ = id => document.getElementById(id);
    let invoices = [], payments = [], activeRange = { start: null, end: null };

    const number = value => {
        const n = Number(value);
        return Number.isFinite(n) ? Math.max(0, n) : 0;
    };
    const money = value => "₹" + number(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2, maximumFractionDigits: 2
    });
    const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
    const readArray = key => {
        try {
            const data = JSON.parse(localStorage.getItem(key) || "[]");
            return Array.isArray(data) ? data : [];
        } catch (error) {
            console.error("Unable to read " + key, error);
            return [];
        }
    };
    const invoiceId = invoice => String(invoice.invoiceId || invoice.id || "—");
    const invoiceDate = invoice => invoice.invoiceDate || invoice.createdAt || "";
    const paymentDate = payment => payment.createdAt || payment.paymentDate || "";
    const parseDate = value => {
        if (!value) return null;
        const text = String(value);
        const date = new Date(text.length === 10 ? text + "T00:00:00" : text);
        return Number.isNaN(date.getTime()) ? null : date;
    };
    const dateKey = date => {
        if (!date) return "";
        const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const formatDate = value => {
        const d = parseDate(value);
        return d ? d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
    };
    const invoiceTotal = invoice => number(invoice.totalAmount ?? invoice.amount ?? invoice.subtotal);
    const invoicePaid = invoice => {
        if (Array.isArray(invoice.items)) {
            return Math.min(invoiceTotal(invoice), invoice.items.reduce((sum, item) => sum + number(item.paidAmount), 0));
        }
        return Math.min(invoiceTotal(invoice), number(invoice.paidAmount));
    };
    const invoiceBalance = invoice => Math.max(0, invoiceTotal(invoice) - invoicePaid(invoice));
    const invoicePatient = invoice => invoice.patientName || invoice.patient?.name || invoice.patient?.fullName || "Unknown Patient";
    const paymentPatient = payment => payment.patientName || "Unknown Patient";
    const invoiceIdOfPayment = payment => String(payment.invoiceId || "—");
    const withinRange = value => {
        const d = parseDate(value);
        if (!d) return activeRange.start === null && activeRange.end === null;
        const key = dateKey(d);
        return (!activeRange.start || key >= activeRange.start) && (!activeRange.end || key <= activeRange.end);
    };
    const departmentName = value => {
        const raw = String(value || "General").trim();
        const lower = raw.toLowerCase();
        if (lower.includes("pharmacy")) return "Pharmacy";
        if (lower.includes("laboratory") || lower === "lab") return "Laboratory";
        if (lower.includes("radiology")) return "Radiology";
        if (lower.includes("consult")) return "Consultation";
        return raw || "General";
    };

    function updateProfile() {
        try {
            const session = JSON.parse(localStorage.getItem("semasacareSession") || "null");
            const name = session && (session.name || session.fullName || session.username);
            if (name) { $("billingName").textContent = name; $("headerName").textContent = name; }
        } catch (_) { }
    }
    function getRangeFromControls() {
        const period = $("periodFilter").value;
        const today = new Date();
        const todayKey = dateKey(today);
        let start = null, end = todayKey;
        if (period === "today") start = todayKey;
        else if (period === "7" || period === "30") {
            const d = new Date(today);
            d.setDate(d.getDate() - (Number(period) - 1));
            start = dateKey(d);
        } else if (period === "month") {
            start = dateKey(new Date(today.getFullYear(), today.getMonth(), 1));
        } else if (period === "custom") {
            start = $("startDate").value || null;
            end = $("endDate").value || null;
        } else { start = null; end = null; }
        activeRange = { start, end };
        if (period === "custom") {
            $("periodLabel").textContent = `Custom range: ${start || "Any date"} to ${end || "Any date"}`;
        } else if (period === "all") {
            $("periodLabel").textContent = "Showing all recorded dates.";
        } else {
            $("periodLabel").textContent = `Showing ${period === "today" ? "today" : period === "month" ? "this month" : `the last ${period} days`}.`;
        }
    }
    function getFilteredPayments() {
        return payments.filter(payment => withinRange(paymentDate(payment)));
    }
    function getFilteredInvoices() {
        return invoices.filter(invoice => withinRange(invoiceDate(invoice)));
    }
    function getCurrentOutstanding() {
        const inPeriod = invoices.filter(invoice => withinRange(invoiceDate(invoice)));
        return {
            amount: inPeriod.reduce((sum, invoice) => sum + invoiceBalance(invoice), 0),
            count: inPeriod.filter(invoice => invoiceBalance(invoice) > 0.009).length
        };
    }
    function renderStats(filteredInvoices, filteredPayments) {
        const collection = filteredPayments.reduce((sum, payment) => sum + number(payment.amount), 0);
        const invoiced = filteredInvoices.reduce((sum, invoice) => sum + invoiceTotal(invoice), 0);
        const outstanding = getCurrentOutstanding();
        $("totalCollection").textContent = money(collection);
        $("collectionCount").textContent = `${filteredPayments.length} transaction${filteredPayments.length === 1 ? "" : "s"}`;
        $("totalInvoiced").textContent = money(invoiced);
        $("outstandingBalance").textContent = money(outstanding.amount);
        $("outstandingCount").textContent = `${outstanding.count} open invoice${outstanding.count === 1 ? "" : "s"} · current balance`;
        $("invoiceCount").textContent = String(filteredInvoices.length);
    }
    function renderBreakdown(containerId, rows, emptyText) {
        const container = $(containerId);
        const entries = [...rows.entries()].filter(([, value]) => value > 0.009).sort((a, b) => b[1] - a[1]);
        const total = entries.reduce((sum, [, value]) => sum + value, 0);
        if (!entries.length) {
            container.innerHTML = `<p class="br-empty-breakdown">${emptyText}</p>`;
            return;
        }
        container.innerHTML = entries.map(([label, value]) => {
            const percent = total ? (value / total) * 100 : 0;
            return `<div class="br-breakdown-row">
                <div class="br-breakdown-label"><span>${escapeHTML(label)}</span><strong>${money(value)}</strong></div>
                <div class="br-track"><span style="width:${Math.min(100, percent).toFixed(1)}%"></span></div>
                <small>${percent.toFixed(1)}% of collection</small>
            </div>`;
        }).join("");
    }
    function renderDepartmentBreakdown(filteredPayments) {
        const totals = new Map();
        filteredPayments.forEach(payment => {
            const allocations = Array.isArray(payment.allocations) ? payment.allocations : [];
            if (allocations.length) {
                allocations.forEach(allocation => {
                    const name = departmentName(allocation.department || allocation.sourceType);
                    totals.set(name, (totals.get(name) || 0) + number(allocation.amount));
                });
            } else {
                const name = "Unallocated / Legacy";
                totals.set(name, (totals.get(name) || 0) + number(payment.amount));
            }
        });
        renderBreakdown("departmentBreakdown", totals, "No allocated department collections in this period.");
    }
    function renderMethodBreakdown(filteredPayments) {
        const totals = new Map();
        filteredPayments.forEach(payment => {
            const method = String(payment.method || "Other").trim() || "Other";
            totals.set(method, (totals.get(method) || 0) + number(payment.amount));
        });
        renderBreakdown("methodBreakdown", totals, "No payment transactions in this period.");
    }
    function renderRecentPayments(filteredPayments) {
        const body = $("recentPaymentsBody");
        const sorted = [...filteredPayments].sort((a, b) => new Date(paymentDate(b) || 0) - new Date(paymentDate(a) || 0)).slice(0, 15);
        if (!sorted.length) {
            body.innerHTML = '<tr><td colspan="6" class="br-empty">No collections found for this period.</td></tr>';
            return;
        }
        body.innerHTML = sorted.map(payment => `<tr>
            <td class="br-primary">${escapeHTML(payment.paymentId || payment.id || "—")}</td>
            <td>${escapeHTML(invoiceIdOfPayment(payment))}</td>
            <td>${escapeHTML(paymentPatient(payment))}</td>
            <td>${formatDate(paymentDate(payment))}</td>
            <td>${escapeHTML(payment.method || "Other")}</td>
            <td class="br-amount">${money(payment.amount)}</td>
        </tr>`).join("");
    }
    function render() {
        const filteredPayments = getFilteredPayments();
        const filteredInvoices = getFilteredInvoices();
        renderStats(filteredInvoices, filteredPayments);
        renderDepartmentBreakdown(filteredPayments);
        renderMethodBreakdown(filteredPayments);
        renderRecentPayments(filteredPayments);
        $("reportMessage").textContent = invoices.length || payments.length
            ? ""
            : "No invoice or payment records were found. Create invoices and record payments to populate reports.";
    }
    function loadData() {
        invoices = readArray(INVOICES_KEY);
        payments = readArray(PAYMENTS_KEY);
        render();
    }
    function csvCell(value) {
        const text = String(value ?? "");
        return '"' + text.replace(/"/g, '""') + '"';
    }
    function exportCSV() {
        const filteredPayments = getFilteredPayments();
        const filteredInvoices = getFilteredInvoices();
        const rows = [
            ["REPORT", "SemasaCare Billing Report"],
            ["PERIOD FROM", activeRange.start || "All dates"],
            ["PERIOD TO", activeRange.end || "All dates"],
            [],
            ["COLLECTION SUMMARY"],
            ["Payment ID", "Invoice ID", "Patient", "Payment Date", "Method", "Reference", "Amount"]
        ];
        filteredPayments.forEach(payment => rows.push([
            payment.paymentId || payment.id || "",
            payment.invoiceId || "",
            paymentPatient(payment),
            paymentDate(payment),
            payment.method || "Other",
            payment.referenceNumber || "",
            number(payment.amount).toFixed(2)
        ]));
        rows.push([], ["INVOICE SUMMARY"], ["Invoice ID", "Patient", "Invoice Date", "Total", "Paid", "Current Balance"]);
        filteredInvoices.forEach(invoice => rows.push([
            invoiceId(invoice), invoicePatient(invoice), invoiceDate(invoice),
            invoiceTotal(invoice).toFixed(2), invoicePaid(invoice).toFixed(2), invoiceBalance(invoice).toFixed(2)
        ]));
        const csv = rows.map(row => row.map(csvCell).join(",")).join("\r\n");
        const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `semasacare-billing-report-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    }

    $("applyFilters").addEventListener("click", () => {
        if ($("periodFilter").value === "custom" && $("startDate").value && $("endDate").value && $("startDate").value > $("endDate").value) {
            $("reportMessage").textContent = "The start date cannot be later than the end date.";
            return;
        }
        $("reportMessage").textContent = "";
        getRangeFromControls();
        render();
    });
    $("periodFilter").addEventListener("change", () => {
        const custom = $("periodFilter").value === "custom";
        $("startDate").disabled = !custom;
        $("endDate").disabled = !custom;
        getRangeFromControls();
        render();
    });
    $("resetFilters").addEventListener("click", () => {
        $("periodFilter").value = "today";
        $("startDate").value = "";
        $("endDate").value = "";
        $("startDate").disabled = true;
        $("endDate").disabled = true;
        getRangeFromControls();
        $("reportMessage").textContent = "";
        render();
    });
    $("exportReport").addEventListener("click", exportCSV);

    const sidebar = $("sidebar"), menuToggle = $("menuToggle");
    if (sidebar && menuToggle) menuToggle.addEventListener("click", () => sidebar.classList.toggle("active"));
    if (sidebar) sidebar.querySelectorAll(".menu-item").forEach(link => link.addEventListener("click", () => sidebar.classList.remove("active")));
    $("logoutBtn").addEventListener("click", () => {
        if (!window.confirm("Are you sure you want to logout?")) return;
        localStorage.removeItem("semasacareSession");
        window.location.href = "../login.html";
    });
    window.addEventListener("storage", event => {
        if ([INVOICES_KEY, PAYMENTS_KEY].includes(event.key) || event.key === null) loadData();
    });
    window.addEventListener("semasacarePaymentsUpdated", loadData);
    window.addEventListener("semasacareInvoicesUpdated", loadData);

    updateProfile();
    $("periodFilter").value = "today";
    $("startDate").disabled = true;
    $("endDate").disabled = true;
    getRangeFromControls();
    loadData();
})();