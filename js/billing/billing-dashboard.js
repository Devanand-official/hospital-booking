
/* ==========================================
   SEMASACARE - BILLING DASHBOARD
========================================== */

document.addEventListener("DOMContentLoaded", () => {

    const INVOICE_KEY = "semasacareInvoices";

    // =====================================
    // 1. CURRENT USER
    // =====================================

    const currentUser = window.SemasaAuth?.getCurrentUser?.();

    if (currentUser) {
        const name =
            currentUser.name ||
            currentUser.fullName ||
            "Billing Staff";

        const billingName = document.getElementById("billingName");
        const headerName = document.getElementById("headerName");

        if (billingName) billingName.textContent = name;
        if (headerName) headerName.textContent = name;
    }

    // =====================================
    // 2. DATE
    // =====================================

    const dateElement = document.getElementById("billingDate");

    if (dateElement) {
        dateElement.querySelector("span").textContent =
            new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                day: "2-digit",
                month: "long",
                year: "numeric"
            });
    }

    // =====================================
    // 3. STORAGE
    // =====================================

    function getInvoices() {
        try {
            const stored = JSON.parse(
                localStorage.getItem(INVOICE_KEY) || "[]"
            );

            return Array.isArray(stored) ? stored : [];
        } catch (error) {
            console.error("Unable to load billing invoices:", error);
            return [];
        }
    }

    // =====================================
    // 4. HELPERS
    // =====================================

    function formatCurrency(amount) {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 2
        }).format(Number(amount) || 0);
    }

    function getStatus(invoice) {
        return String(invoice.paymentStatus || invoice.status || "")
            .trim()
            .toLowerCase();
    }

    function getDepartment(invoice) {
        return String(invoice.department || "")
            .trim()
            .toLowerCase();
    }

    function getInvoiceDate(invoice) {
        const value = invoice.invoiceDate ||
            invoice.createdAt ||
            invoice.date;

        if (!value) return "N/A";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return String(value);
        }

        return date.toLocaleDateString("en-IN");
    }

    function getStatusLabel(status) {
        const labels = {
            paid: "Paid",
            unpaid: "Unpaid",
            pending: "Pending Verification",
            "pending verification": "Pending Verification",
            failed: "Failed",
            refunded: "Refunded"
        };

        return labels[status] || "Unpaid";
    }

    function getStatusClass(status) {
        if (status === "paid") return "paid";
        if (status === "pending" ||
            status === "pending verification") return "pending";
        if (status === "failed") return "failed";
        if (status === "refunded") return "refunded";

        return "unpaid";
    }

    // =====================================
    // 5. DASHBOARD STATISTICS
    // =====================================

    function updateStatistics(invoices) {

        const total = invoices.length;

        const paid = invoices.filter(invoice => getStatus(invoice) === "paid");
        const unpaid = invoices.filter(invoice => getStatus(invoice) !== "paid");
        const collection = readArray("semasacarePayments")
            .filter(payment => isToday(payment.paymentDate || payment.createdAt))
            .reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);

        document.getElementById("totalInvoices").textContent = total;

        document.getElementById("paidInvoices").textContent =
            paid.length;

        document.getElementById("unpaidInvoices").textContent =
            unpaid.length;

        document.getElementById("totalCollection").textContent =
            formatCurrency(collection);
    }

    // =====================================
    // 6. DEPARTMENT PAYMENT TRACKER
    // =====================================

    function updateDepartmentTracker(invoices) {

        const departments = {
            laboratory: "labPendingCount",
            radiology: "radiologyPendingCount",
            pharmacy: "pharmacyPendingCount"
        };

        Object.entries(departments).forEach(([department, elementId]) => {

            const count = invoices.filter(invoice => {

                const status = getStatus(invoice);
                const invoiceItems = Array.isArray(invoice.items) ? invoice.items : [];
                const hasDepartmentBalance = invoiceItems.some(item => {
                    const itemDepartment = String(item.department || item.sourceType || "").toLowerCase();
                    const itemTotal = Number(item.amount ?? (Number(item.unitPrice || 0) * Number(item.quantity || 1))) || 0;
                    return (itemDepartment.includes(department) || (department === "laboratory" && itemDepartment === "lab")) && itemTotal > (Number(item.paidAmount) || 0) + 0.009;
                });
                return status !== "paid" && (hasDepartmentBalance || getDepartment(invoice) === department);

            }).length;

            document.getElementById(elementId).textContent = count;
        });
    }

    // =====================================
    // 7. RECENT INVOICES
    // =====================================

    function renderRecentInvoices(invoices) {

        const tableBody = document.getElementById("recentInvoicesBody");

        tableBody.replaceChildren();

        const recentInvoices = [...invoices]
            .sort((a, b) => {
                const dateA = new Date(
                    a.createdAt || a.invoiceDate || a.date || 0
                ).getTime();

                const dateB = new Date(
                    b.createdAt || b.invoiceDate || b.date || 0
                ).getTime();

                return dateB - dateA;
            })
            .slice(0, 5);

        if (!recentInvoices.length) {

            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 6;
            cell.className = "billing-empty";
            cell.textContent = "No invoices have been generated yet.";

            row.appendChild(cell);
            tableBody.appendChild(row);

            return;
        }

        recentInvoices.forEach(invoice => {

            const row = document.createElement("tr");

            const status = getStatus(invoice);

            const values = [
                invoice.invoiceId || invoice.id || "N/A",
                invoice.patientName || "N/A",
                invoice.department || "N/A",
                getInvoiceDate(invoice),
                formatCurrency(invoice.totalAmount ?? invoice.amount ?? 0)
            ];

            values.forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value;
                row.appendChild(cell);
            });

            const statusCell = document.createElement("td");
            const statusBadge = document.createElement("span");

            statusBadge.className =
                `billing-status ${getStatusClass(status)}`;

            statusBadge.textContent = getStatusLabel(status);

            statusCell.appendChild(statusBadge);
            row.appendChild(statusCell);

            tableBody.appendChild(row);
        });
    }


    const localDayKey = (value) => {
        if (!value) return "";
        const raw = String(value);
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) return "";
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const todayKey = () => localDayKey(new Date());
    const isToday = value => localDayKey(value) === todayKey();
    const readArray = key => { try { const v = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; } catch (_) { return []; } };
    const getPatient = id => readArray("semasacarePatients").find(p => String(p.patientId || p.id || p.patientID || "") === String(id)) || null;
    const patientLabel = p => p && (p.patientName || p.fullName || p.name) || "Unknown Patient";
    const esc = value => String(value ?? "").replace(/[&<>\"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"': "&quot;", "'": "&#39;" }[c]));
    function renderAwaitingBilling() {
        const body = document.getElementById("patientsAwaitingBillingBody"); if (!body) return;
        const patients = readArray("semasacarePatients"), invoices = readArray(INVOICE_KEY);
        const lab = readArray("semasacareLabRequests"), rad = readArray("semasacareRadiologyRequests"), rx = readArray("semasacarePrescriptions");
        const validInvoices = invoices.filter(i => !/[cancel|void|reject]/i.test(String(i.status || i.paymentStatus || "")));
        const pending = new Map();
        const add = (record, dept, names, requestId) => {
            const pid = String(record.patientId || record.patient?.patientId || record.patient?.id || ""); if (!pid) return;
            const date = record.requestDate || record.prescriptionDate || record.createdAt || record.date || record.issuedAt; if (date && !isToday(date)) return;
            const key = dept + "|" + pid; const entry = pending.get(key) || { pid, dept, names: [], patient: getPatient(pid) };
            (names || []).forEach(name => {
                const already = validInvoices.some(inv => String(inv.patientId || "") === pid && (inv.items || []).some(it => {
                    const type = String(it.sourceType || it.department || "").toLowerCase();
                    const sameDept = type.includes(dept.toLowerCase()) || (dept === "Laboratory" && type === "lab");
                    const sameItem = String(it.sourceItemName || it.serviceName || it.medicineName || "").toLowerCase() === String(name).toLowerCase();
                    const sameReference = dept === "Pharmacy" ? String(it.prescriptionId || "") === String(requestId || "") : String(it.sourceRequestId || "") === String(requestId || "");
                    return sameDept && sameItem && sameReference;
                }));
                if (!already && !entry.names.includes(name)) entry.names.push(name);
            });
            if (entry.names.length) pending.set(key, entry);
        };
        lab.filter(r => !/[cancel|void|reject]/i.test(String(r.status || ""))).forEach(r => add(r, "Laboratory", Array.isArray(r.tests) ? r.tests : [], r.requestId || r.id));
        rad.filter(r => !/[cancel|void|reject]/i.test(String(r.status || ""))).forEach(r => add(r, "Radiology", Array.isArray(r.examinations) ? r.examinations : [], r.requestId || r.id));
        rx.filter(r => !/[cancel|void|reject]/i.test(String(r.status || ""))).forEach(r => { const meds = Array.isArray(r.medicines) ? r.medicines : []; add(r, "Pharmacy", meds.map(m => m.medicineName || m.name || "Medicine"), r.id || r.prescriptionId); });
        const rows = [...pending.values()].filter(x => x.names.length);
        if (!rows.length) { body.innerHTML = '<tr><td colspan="5" class="empty-message">No patients are awaiting payment for today&apos;s billable items.</td></tr>'; return; }
        body.innerHTML = rows.map(x => `<tr><td><strong>${esc(patientLabel(x.patient))}</strong></td><td>${esc(x.pid)}</td><td>${esc(x.dept)}</td><td>${esc(x.names.join(", "))}</td><td><button type="button" class="payment-action-btn" data-bill-patient="${esc(x.pid)}">Create Invoice</button></td></tr>`).join("");
        body.querySelectorAll("[data-bill-patient]").forEach(btn => btn.addEventListener("click", () => {
            const p = patients.find(item => String(item.patientId || item.id || item.patientID || "") === btn.dataset.billPatient); if (!p) return;
            sessionStorage.setItem("semasacareBillingHandoff", JSON.stringify({ patientId: btn.dataset.billPatient, createdFrom: "dashboard", date: todayKey() }));
            window.location.href = "create-invoice.html";
        }));
    }

    // =====================================
    // 8. REFRESH DASHBOARD
    // =====================================

    function refreshDashboard() {

        const allInvoices = getInvoices();
        const invoices = allInvoices.filter(invoice => isToday(invoice.invoiceDate || invoice.createdAt || invoice.date));
        updateStatistics(invoices);
        updateDepartmentTracker(invoices);
        renderRecentInvoices(invoices);
        renderAwaitingBilling();
    }

    refreshDashboard();

    // Refresh when another tab updates invoices.
    window.addEventListener("storage", event => {
        if ([INVOICE_KEY, "semasacarePatients", "semasacareLabRequests", "semasacareRadiologyRequests", "semasacarePrescriptions"].includes(event.key) || event.key === null) {
            refreshDashboard();
        }
    });

    // =====================================
    // 9. SIDEBAR
    // =====================================

    const menuToggle = document.getElementById("menuToggle");
    const sidebar = document.getElementById("sidebar");

    if (menuToggle && sidebar) {
        menuToggle.addEventListener("click", () => {
            sidebar.classList.toggle("active");
        });
    }

    // =====================================
    // 10. LOGOUT
    // =====================================

    const logoutBtn = document.getElementById("logoutBtn");

    if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {

            if (!confirm("Are you sure you want to logout?")) {
                return;
            }

            if (window.SemasaAuth?.logout) {
                window.SemasaAuth.logout();
            } else {
                window.location.href = "../login.html";
            }
        });
    }

});
