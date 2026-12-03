/* SemasaCare - Patient Billing
   Read-only patient-centric view of invoices and payment transactions.
   Storage keys: semasacarePatients, semasacareInvoices, semasacarePayments.
*/
(function () {
    "use strict";

    const KEYS = {
        patients: "semasacarePatients",
        invoices: "semasacareInvoices",
        payments: "semasacarePayments"
    };
    const $ = id => document.getElementById(id);
    let patients = [], invoices = [], payments = [], selectedPatient = null;

    const safeNumber = value => {
        const number = Number(value);
        return Number.isFinite(number) ? Math.max(0, number) : 0;
    };
    const money = value => "₹" + safeNumber(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2, maximumFractionDigits: 2
    });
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
    const patientId = patient => String(patient.patientId || patient.id || patient.patientID || "");
    const patientName = patient => String(patient.patientName || patient.fullName || patient.name || "");
    const patientPhone = patient => String(patient.phone || patient.phoneNumber || patient.mobile || patient.contactNumber || "");
    const patientEmail = patient => String(patient.email || patient.emailAddress || "");
    const invoiceId = invoice => String(invoice.invoiceId || invoice.id || "");
    const invoiceDate = invoice => invoice.invoiceDate || invoice.createdAt || "";
    const paymentId = payment => String(payment.paymentId || payment.id || "—");
    const paymentInvoiceId = payment => String(payment.invoiceId || "");
    const paymentDate = payment => payment.createdAt || payment.paymentDate || "";
    const formatDate = value => {
        if (!value) return "—";
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? escapeHTML(value) :
            date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    };
    const invoiceTotal = invoice => safeNumber(invoice.totalAmount ?? invoice.amount ?? invoice.subtotal);
    const itemTotal = item => safeNumber(item.amount ?? (safeNumber(item.unitPrice) * safeNumber(item.quantity || 1)));
    const invoicePaid = invoice => {
        if (Array.isArray(invoice.items)) {
            return Math.min(invoiceTotal(invoice), invoice.items.reduce((sum, item) => sum + safeNumber(item.paidAmount), 0));
        }
        return Math.min(invoiceTotal(invoice), safeNumber(invoice.paidAmount));
    };
    const invoiceBalance = invoice => Math.max(0, invoiceTotal(invoice) - invoicePaid(invoice));
    const invoiceStatus = invoice => {
        const total = invoiceTotal(invoice), paid = invoicePaid(invoice);
        if (total > 0 && paid >= total - 0.009) return "Paid";
        if (paid > 0) return "Partially Paid";
        return "Unpaid";
    };
    const invoicePatientId = invoice => String(invoice.patientId || invoice.patient?.patientId || invoice.patient?.id || "");
    const invoicePatientName = invoice => String(invoice.patientName || invoice.patient?.name || invoice.patient?.fullName || "");
    const paymentPatientId = payment => String(payment.patientId || "");
    const paymentPatientName = payment => String(payment.patientName || "");
    const localDayKey = value => { if (!value) return ""; const raw = String(value); if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw; const d = new Date(raw); return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const todayKey = localDayKey(new Date());
    const isToday = value => localDayKey(value) === todayKey;

    function updateProfile() {
        try {
            const session = JSON.parse(localStorage.getItem("semasacareSession") || "null");
            const name = session && (session.name || session.fullName || session.username);
            if (name) {
                $("billingName").textContent = name;
                $("headerName").textContent = name;
            }
        } catch (_) { }
    }

    function buildPatientIndex() {
        const map = new Map();
        const add = (record, source) => {
            const id = patientId(record) || String(record.patientId || "");
            const name = patientName(record) || invoicePatientName(record) || paymentPatientName(record);
            const phone = patientPhone(record) || String(record.patientPhone || "");
            const email = patientEmail(record);
            const key = id || (name + "|" + phone).toLowerCase();
            if (!key) return;
            const existing = map.get(key) || {};
            map.set(key, {
                ...existing, ...record, patientId: id || existing.patientId || "",
                name: name || existing.name || "", phone: phone || existing.phone || "",
                email: email || existing.email || "", _source: source
            });
        };
        patients.forEach(p => add(p, "patient"));
        invoices.forEach(i => add({
            patientId: invoicePatientId(i), patientName: invoicePatientName(i),
            patientPhone: i.patientPhone || "", patientEmail: i.patientEmail || ""
        }, "invoice"));
        payments.forEach(p => add({
            patientId: paymentPatientId(p), patientName: paymentPatientName(p),
            patientPhone: p.patientPhone || ""
        }, "payment"));
        return [...map.values()].filter(p => p.name || p.patientId || p.phone)
            .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    }

    function loadData() {
        patients = readArray(KEYS.patients);
        invoices = readArray(KEYS.invoices);
        payments = readArray(KEYS.payments);
        if (selectedPatient) {
            const match = findPatientRecords(selectedPatient);
            selectedPatient = match.patient || selectedPatient;
            renderSelectedPatient(match);
        }
        renderSearchResults($("patientSearch").value);
    }

    function patientMatchesRecord(patient, record) {
        const id = patientId(patient);
        const name = patientName(patient) || patient.name || "";
        const recordId = String(record.patientId || record.patient?.patientId || record.patient?.id || "");
        const recordName = String(record.patientName || record.patient?.name || record.patient?.fullName || "");
        if (id && recordId && id.toLowerCase() === recordId.toLowerCase()) return true;
        return !id && name && recordName && name.toLowerCase() === recordName.toLowerCase();
    }

    function findPatientRecords(patient) {
        return {
            patient,
            invoices: invoices.filter(invoice => patientMatchesRecord(patient, invoice) && isToday(invoiceDate(invoice))),
            payments: payments.filter(payment => patientMatchesRecord(patient, payment) && isToday(paymentDate(payment)))
        };
    }

    function renderSearchResults(query) {
        const container = $("patientSearchResults");
        const value = String(query || "").trim().toLowerCase();
        if (!value) { container.innerHTML = ""; return; }
        const matches = buildPatientIndex().filter(patient =>
            [patient.name, patient.patientId, patient.phone, patient.email].join(" ").toLowerCase().includes(value)
        ).slice(0, 12);
        if (!matches.length) {
            container.innerHTML = '<div class="pb-no-results">No matching patient found. Check the Patient ID or search term.</div>';
            return;
        }
        container.innerHTML = matches.map((patient, index) => `
            <button type="button" class="pb-patient-result" data-result-index="${index}">
                <span class="pb-result-avatar"><i class="fas fa-user"></i></span>
                <span class="pb-result-main"><strong>${escapeHTML(patient.name || "Unnamed Patient")}</strong>
                    <small>${escapeHTML(patient.patientId || "No Patient ID")} · ${escapeHTML(patient.phone || "No phone number")}</small></span>
                <i class="fas fa-chevron-right pb-result-arrow"></i>
            </button>`).join("");
        container.querySelectorAll("[data-result-index]").forEach(button => {
            button.addEventListener("click", () => {
                const patient = matches[Number(button.dataset.resultIndex)];
                if (!patient) return;
                selectedPatient = patient;
                $("patientSearch").value = patient.name || patient.patientId || "";
                container.innerHTML = "";
                $("patientEmptyState").hidden = true;
                $("patientBillingContent").hidden = false;
                renderSelectedPatient(findPatientRecords(patient));
            });
        });
    }

    function renderSelectedPatient(data) {
        const patient = data.patient;
        $("patientBillingContent").hidden = false;
        $("patientEmptyState").hidden = true;
        $("selectedPatientName").textContent = patient.name || patientName(patient) || "Unnamed Patient";
        $("selectedPatientMeta").textContent = patient.patientId ? "Patient account overview" : "Patient account overview · ID not available";
        $("selectedPatientId").textContent = patient.patientId || patientId(patient) || "—";
        $("selectedPatientPhone").textContent = patient.phone || patientPhone(patient) || "—";
        $("selectedPatientEmail").textContent = patient.email || patientEmail(patient) || "—";

        const total = data.invoices.reduce((sum, invoice) => sum + invoiceTotal(invoice), 0);
        const paid = data.invoices.reduce((sum, invoice) => sum + invoicePaid(invoice), 0);
        const balance = data.invoices.reduce((sum, invoice) => sum + invoiceBalance(invoice), 0);
        $("patientTotalInvoiced").textContent = money(total);
        $("patientTotalPaid").textContent = money(paid);
        $("patientOutstanding").textContent = money(balance);
        $("patientInvoiceCount").textContent = String(data.invoices.length);

        renderInvoices(data.invoices);
        renderPayments(data.payments);
        $("patientBillingNotice").textContent = data.invoices.length
            ? "Balances are calculated from invoice item-level payment allocations where available."
            : "No invoices are linked to this patient yet. You can create an invoice using the button above.";
    }

    function renderInvoices(rows) {
        const body = $("patientInvoicesBody");
        const sorted = [...rows].sort((a, b) => new Date(invoiceDate(b) || 0) - new Date(invoiceDate(a) || 0));
        if (!sorted.length) {
            body.innerHTML = '<tr><td colspan="7" class="pb-empty-cell">No invoices found for this patient.</td></tr>';
            return;
        }
        body.innerHTML = sorted.map(invoice => {
            const status = invoiceStatus(invoice);
            return `<tr>
                <td class="pb-primary-cell">${escapeHTML(invoiceId(invoice) || "—")}</td>
                <td>${formatDate(invoiceDate(invoice))}</td>
                <td>${escapeHTML(invoice.billingType || invoice.type || "—")}</td>
                <td>${money(invoiceTotal(invoice))}</td>
                <td class="pb-paid">${money(invoicePaid(invoice))}</td>
                <td class="${invoiceBalance(invoice) > 0.009 ? "pb-balance" : "pb-paid"}">${money(invoiceBalance(invoice))}</td>
                <td><span class="pb-status ${status.toLowerCase().replaceAll(" ", "-")}">${status}</span></td>
            </tr>`;
        }).join("");
    }

    function renderPayments(rows) {
        const body = $("patientPaymentsBody");
        const sorted = [...rows].sort((a, b) => new Date(paymentDate(b) || 0) - new Date(paymentDate(a) || 0));
        if (!sorted.length) {
            body.innerHTML = '<tr><td colspan="6" class="pb-empty-cell">No payment transactions found for this patient.</td></tr>';
            return;
        }
        body.innerHTML = sorted.map(payment => `<tr>
            <td class="pb-primary-cell">${escapeHTML(payment.paymentId || payment.id || "—")}</td>
            <td>${escapeHTML(paymentInvoiceId(payment) || "—")}</td>
            <td>${formatDate(paymentDate(payment))}</td>
            <td>${escapeHTML(payment.method || "Other")}</td>
            <td>${escapeHTML(payment.referenceNumber || "—")}</td>
            <td class="pb-paid">${money(payment.amount)}</td>
        </tr>`).join("");
    }

    $("patientSearch").addEventListener("input", event => renderSearchResults(event.target.value));
    $("clearSearch").addEventListener("click", () => {
        $("patientSearch").value = "";
        $("patientSearchResults").innerHTML = "";
        selectedPatient = null;
        $("patientBillingContent").hidden = true;
        $("patientEmptyState").hidden = false;
    });

    const sidebar = $("sidebar"), menuToggle = $("menuToggle");
    if (sidebar && menuToggle) menuToggle.addEventListener("click", () => sidebar.classList.toggle("active"));
    if (sidebar) sidebar.querySelectorAll(".menu-item").forEach(link => link.addEventListener("click", () => sidebar.classList.remove("active")));
    $("logoutBtn").addEventListener("click", () => {
        if (!window.confirm("Are you sure you want to logout?")) return;
        localStorage.removeItem("semasacareSession");
        window.location.href = "../login.html";
    });
    window.addEventListener("storage", event => {
        if ([KEYS.patients, KEYS.invoices, KEYS.payments].includes(event.key) || event.key === null) loadData();
    });
    window.addEventListener("semasacarePaymentsUpdated", loadData);
    window.addEventListener("semasacareInvoicesUpdated", loadData);

    updateProfile();
    loadData();
})();