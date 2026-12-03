/* SemasaCare Payments
 * Item-level payment ledger for the current localStorage prototype.
 * Storage:
 *   semasacareInvoices  - invoice records
 *   semasacarePayments  - payment transaction history
 *
 * Important:
 * - Laboratory and Radiology invoice lines are paid in full per line.
 * - Pharmacy payments are quantity-based and may be split across visits.
 * - Other lines may receive partial monetary payments.
 * - This is a browser prototype, not a secure accounting/payment system.
 */
(function () {
    "use strict";

    const INVOICES_KEY = "semasacareInvoices";
    const PAYMENTS_KEY = "semasacarePayments";
    const $ = (id) => document.getElementById(id);

    let invoices = [];
    let payments = [];
    let selectedInvoiceId = null;

    const money = (value) => "₹" + (Number(value) || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2, maximumFractionDigits: 2
    });
    const number = (value) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    };
    const roundMoney = (value) => Math.round((number(value) + Number.EPSILON) * 100) / 100;
    const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
    const readArray = (key) => {
        try {
            const parsed = JSON.parse(localStorage.getItem(key) || "[]");
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            console.error("Unable to read " + key, error);
            return [];
        }
    };

    const invoiceIdOf = (invoice) => String(invoice.invoiceId || invoice.id || "");
    const invoiceTotal = (invoice) => roundMoney(invoice.totalAmount ?? invoice.amount ?? invoice.subtotal);
    const invoicePatient = (invoice) => invoice.patientName || "Unknown Patient";
    const invoiceDate = (invoice) => invoice.invoiceDate || invoice.createdAt || "";
    const localDayKey = value => { if (!value) return ""; const raw = String(value); if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw; const d = new Date(raw); return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const todayKey = localDayKey(new Date());
    const todaysInvoices = () => invoices.filter(invoice => localDayKey(invoiceDate(invoice)) === todayKey);
    const todaysPayments = () => payments.filter(payment => localDayKey(payment.paymentDate || payment.createdAt) === todayKey);
    const itemLabel = (item) => item.serviceName || item.medicineName || item.testName || item.examination || item.name || "Invoice item";
    const itemDepartment = (item, invoice) => String(item.department || item.category || item.sourceType || invoice.department || "General");
    const itemReference = (item) => item.sourceRequestId || item.requestId || item.prescriptionId || item.referenceId || item.id || "—";
    const isPharmacy = (item, invoice) => itemDepartment(item, invoice).toLowerCase().includes("pharmacy") || String(item.sourceType || "").toLowerCase() === "pharmacy";
    const isFullPayDepartment = (item, invoice) => {
        const dept = itemDepartment(item, invoice).toLowerCase();
        return dept.includes("laboratory") || dept === "lab" || dept.includes("radiology");
    };

    function getItemTotal(item) {
        if (item.amount !== undefined && item.amount !== null && Number.isFinite(Number(item.amount))) {
            return roundMoney(item.amount);
        }
        return roundMoney(number(item.unitPrice) * Math.max(1, number(item.quantity)));
    }

    function getItemKey(item, index) {
        return String(item.paymentItemId || item.lineId || item.itemId || item.id ||
            item.prescriptionLineId || itemReference(item) + "::" + index);
    }

    function normalizeInvoice(invoice) {
        if (!Array.isArray(invoice.items)) invoice.items = [];
        invoice.items.forEach((item, index) => {
            if (!item.paymentItemId) item.paymentItemId = getItemKey(item, index);
            item.paidAmount = Math.min(getItemTotal(item), roundMoney(item.paidAmount));
            if (isPharmacy(item, invoice)) {
                const unitPrice = number(item.unitPrice);
                if (!Number.isFinite(Number(item.paidQuantity))) {
                    item.paidQuantity = unitPrice > 0 ? Math.floor((item.paidAmount + 0.009) / unitPrice) : 0;
                }
                item.paidQuantity = Math.min(number(item.quantity), Math.floor(number(item.paidQuantity)));
            }
        });
        invoice.paidAmount = roundMoney(invoice.items.reduce((sum, item) => sum + number(item.paidAmount), 0));
        invoice.paymentStatus = statusFor(invoice);
        invoice.status = invoice.paymentStatus;
        return invoice;
    }

    function invoicePaid(invoice) {
        return Math.min(invoiceTotal(invoice), roundMoney((invoice.items || []).reduce((sum, item) => sum + number(item.paidAmount), 0)));
    }
    function invoiceBalance(invoice) {
        return Math.max(0, roundMoney(invoiceTotal(invoice) - invoicePaid(invoice)));
    }
    function statusFor(invoice) {
        const total = invoiceTotal(invoice);
        const paid = invoicePaid(invoice);
        if (total > 0 && paid >= total - 0.009) return "Paid";
        return paid > 0 ? "Partially Paid" : "Unpaid";
    }
    function persistInvoices() {
        localStorage.setItem(INVOICES_KEY, JSON.stringify(invoices));
    }
    function loadData() {
        invoices = readArray(INVOICES_KEY).map(normalizeInvoice);
        payments = readArray(PAYMENTS_KEY);
        // Keep aggregate invoice fields consistent with item-level allocations.
        try { persistInvoices(); } catch (error) { console.error("Unable to normalize invoices", error); }
        renderAll();
    }

    function formatDate(value) {
        if (!value) return "—";
        const date = new Date(value + (String(value).length === 10 ? "T00:00:00" : ""));
        return Number.isNaN(date.getTime()) ? escapeHTML(value) :
            date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }

    function renderStats() {
        const received = todaysPayments().reduce((sum, payment) => sum + number(payment.amount), 0);
        const outstanding = todaysInvoices().reduce((sum, invoice) => sum + invoiceBalance(invoice), 0);
        const openCount = todaysInvoices().filter(invoice => invoiceBalance(invoice) > 0.009).length;
        $("totalReceived").textContent = money(received);
        $("totalOutstanding").textContent = money(outstanding);
        $("openInvoiceCount").textContent = String(openCount);
    }

    function renderTable() {
        const body = $("paymentsTableBody");
        const search = ($("paymentSearch").value || "").trim().toLowerCase();
        const statusFilter = $("paymentStatusFilter").value;
        const departmentFilter = $("paymentDepartmentFilter").value;


        const statusPriority = {
            "Unpaid": 1,
            "Partially Paid": 2,
            "Paid": 3
        };

        const rows = todaysInvoices().filter(invoice => {
            const status = statusFor(invoice);
            const searchable = [
                invoiceIdOf(invoice),
                invoicePatient(invoice),
                invoice.patientId,
                invoice.patientPhone
            ].join(" ").toLowerCase();

            const departmentMatches = departmentFilter === "all" ||
                invoice.items.some(item =>
                    itemDepartment(item, invoice).toLowerCase() === departmentFilter.toLowerCase()
                );

            return (!search || searchable.includes(search)) &&
                (statusFilter === "all" || status === statusFilter) &&
                departmentMatches;
        }).sort((a, b) => {
            // 1. Unpaid → 2. Partially Paid → 3. Paid
            const priorityA = statusPriority[statusFor(a)] || 4;
            const priorityB = statusPriority[statusFor(b)] || 4;

            if (priorityA !== priorityB) {
                return priorityA - priorityB;
            }

            // LIFO: newest invoice first within each status
            return new Date(invoiceDate(b) || 0) -
                new Date(invoiceDate(a) || 0);
        });


        if (!rows.length) {
            body.innerHTML = `<tr><td colspan="8" class="empty-message">${todaysInvoices().length ? "No invoices match these filters." : "No invoices created today. Create an invoice first."}</td></tr>`;
            return;
        }

        body.innerHTML = rows.map(invoice => {
            const paid = invoicePaid(invoice);
            const balance = invoiceBalance(invoice);
            const status = statusFor(invoice);
            const id = invoiceIdOf(invoice);
            return `<tr>
                <td class="payment-primary-cell">${escapeHTML(id || "—")}</td>
                <td><strong>${escapeHTML(invoicePatient(invoice))}</strong><small>${escapeHTML(invoice.patientId || "")}</small></td>
                <td>${formatDate(invoiceDate(invoice))}</td>
                <td>${money(invoiceTotal(invoice))}</td>
                <td class="payment-paid">${money(paid)}</td>
                <td class="${balance > 0 ? "payment-balance" : "payment-paid"}">${money(balance)}</td>
                <td><span class="payment-status ${status.toLowerCase().replaceAll(" ", "-")}">${status}</span></td>
                <td><button type="button" class="payment-action-btn" data-invoice-id="${escapeHTML(id)}">${balance > 0 ? "Record Payment" : "History"}</button></td>
            </tr>`;
        }).join("");

        body.querySelectorAll("[data-invoice-id]").forEach(button => {
            button.addEventListener("click", () => openPaymentModal(button.dataset.invoiceId));
        });
    }

    function renderAll() {
        renderStats();
        renderTable();
    }

    function showMessage(message, type) {
        const element = $("paymentModalMessage");
        element.textContent = message || "";
        element.className = "payment-message" + (type ? " " + type : "");
    }

    function getPharmacyPaidQuantity(item) {
        if (Number.isFinite(Number(item.paidQuantity))) return Math.floor(number(item.paidQuantity));
        const unit = number(item.unitPrice);
        return unit > 0 ? Math.floor((number(item.paidAmount) + 0.009) / unit) : 0;
    }

    function createAllocationRow(item, invoice, index) {
        const total = getItemTotal(item);
        const paid = number(item.paidAmount);
        const balance = Math.max(0, roundMoney(total - paid));
        const dept = itemDepartment(item, invoice);
        const pharmacy = isPharmacy(item, invoice);
        const fullPay = isFullPayDepartment(item, invoice);

        if (pharmacy) {
            const quantity = Math.max(0, Math.floor(number(item.quantity)));
            const paidQty = getPharmacyPaidQuantity(item);
            const remainingQty = Math.max(0, quantity - paidQty);
            const unitPrice = number(item.unitPrice);
            const dispensed = Math.floor(number(item.dispensedQuantity));
            const quantityLabel = `Prescribed: ${quantity} · Paid: ${paidQty} · Dispensed: ${dispensed}`;
            const maxAmount = roundMoney(remainingQty * unitPrice);
            return `<tr data-item-index="${index}" data-kind="pharmacy" data-unit-price="${unitPrice}">
                <td><strong>${escapeHTML(itemLabel(item))}</strong><small>${escapeHTML(dept)} · ${escapeHTML(quantityLabel)}</small></td>
                <td>${escapeHTML(item.prescriptionLineId || itemReference(item))}</td>
                <td>${money(total)}</td><td>${money(paid)}</td><td>${money(Math.max(0, total - paid))}</td>
                <td><input class="allocation-input pharmacy-quantity-input" type="number" min="0" max="${remainingQty}" step="1" value="0" data-index="${index}" aria-label="Quantity to pay for ${escapeHTML(itemLabel(item))}" ${remainingQty <= 0 || unitPrice <= 0 ? "disabled" : ""}>
                    <small class="allocation-subtotal" id="allocationSubtotal-${index}">Amount: ${money(0)} · Max ${remainingQty}</small></td>
            </tr>`;
        }

        const mustPayFull = fullPay && balance > 0.009;
        const inputValue = mustPayFull ? balance.toFixed(2) : "0";
        return `<tr data-item-index="${index}" data-kind="${fullPay ? "full" : "amount"}">
            <td><strong>${escapeHTML(itemLabel(item))}</strong><small>${escapeHTML(dept)}${fullPay ? " · Full payment required" : ""}</small></td>
            <td>${escapeHTML(itemReference(item))}</td>
            <td>${money(total)}</td><td>${money(paid)}</td><td>${money(balance)}</td>
            <td><input class="allocation-input amount-allocation-input" type="number" min="0" max="${balance.toFixed(2)}" step="0.01" value="${inputValue}" data-index="${index}" aria-label="Amount to pay for ${escapeHTML(itemLabel(item))}" ${balance <= 0.009 || (fullPay && paid > 0) ? "disabled" : ""} ${fullPay ? "readonly" : ""}>
                ${fullPay && balance > 0.009 ? '<small class="allocation-subtotal">Full outstanding amount selected</small>' : ""}</td>
        </tr>`;
    }

    function openPaymentModal(id) {
        const invoice = invoices.find(item => invoiceIdOf(item) === String(id));
        if (!invoice) return;

        selectedInvoiceId = String(id);
        showMessage("", "");
        $("paymentInvoiceMeta").textContent = `${invoiceIdOf(invoice)} · ${invoicePatient(invoice)} · ${invoice.patientId || "No patient ID"}`;
        $("paymentSummary").innerHTML = `
            <div><span>Invoice total</span><strong>${money(invoiceTotal(invoice))}</strong></div>
            <div><span>Paid so far</span><strong>${money(invoicePaid(invoice))}</strong></div>
            <div><span>Outstanding</span><strong>${money(invoiceBalance(invoice))}</strong></div>`;

        $("paymentDate").value = new Date().toISOString().slice(0, 10);
        $("paymentReference").value = "";
        $("paymentNotes").value = "";
        $("paymentMethod").value = "Cash";

        const body = $("paymentAllocationBody");
        body.innerHTML = (invoice.items || []).map((item, index) => createAllocationRow(item, invoice, index)).join("");

        if (!invoice.items.length) {
            body.innerHTML = `<tr><td colspan="6">This invoice has no item breakdown. Payment cannot be safely allocated.</td></tr>`;
        }

        body.querySelectorAll(".allocation-input").forEach(input => input.addEventListener("input", updatePayNowTotal));
        updatePayNowTotal();
        $("savePayment").disabled = invoiceBalance(invoice) <= 0.009 || !invoice.items.length;
        $("savePayment").innerHTML = invoiceBalance(invoice) <= 0.009 ? "Fully Paid" : '<i class="fas fa-check"></i> Record Payment';
        $("paymentModal").classList.add("show");
        $("paymentModal").setAttribute("aria-hidden", "false");
    }

    function readAllocations(validate) {
        const invoice = invoices.find(item => invoiceIdOf(item) === selectedInvoiceId);
        if (!invoice) return [];
        const entries = [];

        document.querySelectorAll("#paymentAllocationBody tr[data-item-index]").forEach(row => {
            const index = Number(row.dataset.itemIndex);
            const item = invoice.items[index];
            const input = row.querySelector(".allocation-input");
            if (!item || !input) return;

            if (row.dataset.kind === "pharmacy") {
                const quantity = Math.floor(number(input.value));
                const unitPrice = number(item.unitPrice);
                const alreadyPaidQty = getPharmacyPaidQuantity(item);
                const remainingQty = Math.max(0, Math.floor(number(item.quantity)) - alreadyPaidQty);
                if (validate && String(input.value).trim() !== "" && Number(input.value) !== quantity) {
                    throw new Error(`${itemLabel(item)} quantity must be a whole number.`);
                }
                if (quantity > remainingQty) throw new Error(`${itemLabel(item)} exceeds the remaining prescribed quantity.`);
                if (quantity > 0) {
                    if (unitPrice <= 0) throw new Error(`${itemLabel(item)} has no valid unit price. Update the invoice/service price first.`);
                    entries.push({ index, quantity, amount: roundMoney(quantity * unitPrice), kind: "Pharmacy" });
                }
            } else {
                const amount = roundMoney(input.value);
                const balance = Math.max(0, roundMoney(getItemTotal(item) - number(item.paidAmount)));
                if (amount > balance + 0.009) throw new Error(`${itemLabel(item)} allocation exceeds its outstanding balance.`);
                if (row.dataset.kind === "full" && balance > 0.009 && Math.abs(amount - balance) > 0.009) {
                    throw new Error(`${itemLabel(item)} must be paid in full before normal processing.`);
                }
                if (amount > 0) entries.push({ index, amount, quantity: null, kind: row.dataset.kind === "full" ? "FullPayment" : "Amount" });
            }
        });
        return entries;
    }

    function updatePayNowTotal() {
        try {
            const entries = readAllocations(false);
            const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
            $("payNowTotal").textContent = money(total);
            document.querySelectorAll("#paymentAllocationBody tr[data-kind='pharmacy']").forEach(row => {
                const index = Number(row.dataset.itemIndex);
                const input = row.querySelector(".pharmacy-quantity-input");
                const unit = number(row.dataset.unitPrice);
                const amount = Math.floor(number(input && input.value)) * unit;
                const label = $("allocationSubtotal-" + index);
                if (label) label.textContent = `Amount: ${money(amount)} · Max ${input.max}`;
            });
        } catch (error) {
            $("payNowTotal").textContent = money(0);
        }
    }

    function savePayment() {
        const invoice = invoices.find(item => invoiceIdOf(item) === selectedInvoiceId);
        if (!invoice) return;

        let allocations;
        try {
            allocations = readAllocations(true);
        } catch (error) {
            showMessage(error.message, "error");
            return;
        }

        const total = roundMoney(allocations.reduce((sum, entry) => sum + entry.amount, 0));
        if (!allocations.length || total <= 0) {
            showMessage("Enter a Pharmacy quantity or payment amount for at least one invoice item.", "error");
            return;
        }
        if (total > invoiceBalance(invoice) + 0.009) {
            showMessage("Payment amount cannot exceed the invoice outstanding balance.", "error");
            return;
        }

        // Recheck all allocations immediately before writing.
        for (const entry of allocations) {
            const item = invoice.items[entry.index];
            const balance = Math.max(0, roundMoney(getItemTotal(item) - number(item.paidAmount)));
            if (!item || entry.amount > balance + 0.009) {
                showMessage("An item allocation is no longer available. Refresh and try again.", "error");
                return;
            }
        }

        const paymentId = "PAY-" + Date.now();
        const session = (() => {
            try { return JSON.parse(localStorage.getItem("semasacareSession") || "null"); }
            catch (_) { return null; }
        })();
        const transaction = {
            id: paymentId,
            paymentId,
            invoiceId: invoiceIdOf(invoice),
            patientId: invoice.patientId || "",
            patientName: invoicePatient(invoice),
            amount: total,
            method: $("paymentMethod").value,
            referenceNumber: $("paymentReference").value.trim(),
            paymentDate: $("paymentDate").value || new Date().toISOString().slice(0, 10),
            notes: $("paymentNotes").value.trim(),
            receivedBy: session ? (session.name || session.fullName || session.username || "") : "",
            allocations: allocations.map(entry => {
                const item = invoice.items[entry.index];
                return {
                    itemIndex: entry.index,
                    itemKey: item.paymentItemId || getItemKey(item, entry.index),
                    itemName: itemLabel(item),
                    department: itemDepartment(item, invoice),
                    sourceType: item.sourceType || itemDepartment(item, invoice),
                    referenceId: itemReference(item),
                    prescriptionId: item.prescriptionId || "",
                    prescriptionLineId: item.prescriptionLineId || "",
                    quantity: entry.quantity,
                    unitPrice: entry.kind === "Pharmacy" ? number(item.unitPrice) : null,
                    amount: entry.amount
                };
            }),
            createdAt: new Date().toISOString()
        };

        // Update item allocations and pharmacy paid quantity in memory.
        allocations.forEach(entry => {
            const item = invoice.items[entry.index];
            const previousPaidQuantity = entry.kind === "Pharmacy"
                ? getPharmacyPaidQuantity(item)
                : 0;

            item.paidAmount = roundMoney(number(item.paidAmount) + entry.amount);
            if (entry.kind === "Pharmacy") {
                item.paidQuantity = previousPaidQuantity + entry.quantity;
            }
        });

        invoice.paidAmount = roundMoney(invoice.items.reduce((sum, item) => sum + number(item.paidAmount), 0));
        invoice.paymentStatus = statusFor(invoice);
        invoice.status = invoice.paymentStatus;
        invoice.updatedAt = new Date().toISOString();

        const previousInvoices = readArray(INVOICES_KEY);
        const previousPayments = readArray(PAYMENTS_KEY);
        const invoiceIndex = previousInvoices.findIndex(item => String(item.invoiceId || item.id || "") === selectedInvoiceId);
        if (invoiceIndex < 0) {
            showMessage("Invoice was not found in storage. Reload the page and try again.", "error");
            return;
        }

        previousInvoices[invoiceIndex] = invoice;
        const nextPayments = previousPayments.concat(transaction);

        try {
            // Save the payment ledger first; if invoice save fails, roll back ledger.
            localStorage.setItem(PAYMENTS_KEY, JSON.stringify(nextPayments));
            try {
                localStorage.setItem(INVOICES_KEY, JSON.stringify(previousInvoices));
            } catch (invoiceSaveError) {
                localStorage.setItem(PAYMENTS_KEY, JSON.stringify(previousPayments));
                throw invoiceSaveError;
            }
        } catch (error) {
            showMessage("Unable to save payment. Check browser storage and try again.", "error");
            console.error("Payment save failed:", error);
            return;
        }

        invoices = previousInvoices.map(normalizeInvoice);
        payments = nextPayments;
        renderAll();
        showMessage(`Payment ${paymentId} recorded successfully.`, "success");
        $("savePayment").disabled = true;
        $("savePayment").textContent = "Payment Recorded";
        window.dispatchEvent(new CustomEvent("semasacare:paymentsUpdated", { detail: { paymentId, invoiceId: selectedInvoiceId } }));
        setTimeout(closeModal, 900);
    }

    function closeModal() {
        $("paymentModal").classList.remove("show");
        $("paymentModal").setAttribute("aria-hidden", "true");
        selectedInvoiceId = null;
    }

    function updateProfile() {
        try {
            const session = JSON.parse(localStorage.getItem("semasacareSession") || "null");
            const name = session && (session.name || session.fullName || session.username);
            if (name) {
                if ($("billingName")) $("billingName").textContent = name;
                if ($("headerName")) $("headerName").textContent = name;
            }
        } catch (_) { /* Keep default profile labels. */ }
    }

    const sidebar = $("sidebar");
    const menuToggle = $("menuToggle");
    if (sidebar && menuToggle) menuToggle.addEventListener("click", () => sidebar.classList.toggle("active"));
    if (sidebar) sidebar.querySelectorAll(".menu-item").forEach(link =>
        link.addEventListener("click", () => sidebar.classList.remove("active")));

    const logoutBtn = $("logoutBtn");
    if (logoutBtn) logoutBtn.addEventListener("click", () => {
        if (!window.confirm("Are you sure you want to logout?")) return;
        localStorage.removeItem("semasacareSession");
        window.location.href = "../login.html";
    });

    $("paymentSearch").addEventListener("input", renderTable);
    $("paymentStatusFilter").addEventListener("change", renderTable);
    $("paymentDepartmentFilter").addEventListener("change", renderTable);
    $("savePayment").addEventListener("click", savePayment);
    $("closePaymentModal").addEventListener("click", closeModal);
    $("cancelPayment").addEventListener("click", closeModal);
    $("paymentModal").addEventListener("click", event => {
        if (event.target === $("paymentModal")) closeModal();
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && $("paymentModal").classList.contains("show")) closeModal();
    });

    window.addEventListener("storage", event => {
        if ([INVOICES_KEY, PAYMENTS_KEY].includes(event.key) || event.key === null) loadData();
    });
    window.addEventListener("semasacare:invoicesUpdated", loadData);

    updateProfile();
    loadData();
    const requestedInvoiceId = new URLSearchParams(window.location.search).get("invoiceId");
    if (requestedInvoiceId) {
        const openRequested = () => { if (invoices.some(item => invoiceIdOf(item) === requestedInvoiceId)) openPaymentModal(requestedInvoiceId); };
        openRequested();
    }
})();
