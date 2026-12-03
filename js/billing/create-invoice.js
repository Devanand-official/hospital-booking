
/* ==========================================
   SEMASACARE - CREATE INVOICE
   Combined billing: Lab + Radiology + Pharmacy
========================================== */

document.addEventListener("DOMContentLoaded", () => {

    // =====================================
    // 1. STORAGE KEYS
    // =====================================

    const KEYS = {
        patients: "semasacarePatients",
        services: "semasacareServices",
        invoices: "semasacareInvoices",
        labRequests: "semasacareLabRequests",
        radiologyRequests: "semasacareRadiologyRequests",
        prescriptions: "semasacarePrescriptions",
        medicines: "semasacareMedicines"
    };

    // =====================================
    // 2. DOM ELEMENTS
    // =====================================

    const patientSelect = document.getElementById("patientSelect");
    const patientIdInput = document.getElementById("patientId");
    const patientNameInput = document.getElementById("patientName");
    const patientPhoneInput = document.getElementById("patientPhone");

    const invoiceDateInput = document.getElementById("invoiceDate");
    const billingTypeInput = document.getElementById("billingType");
    const invoiceNotesInput = document.getElementById("invoiceNotes");

    const invoiceForm = document.getElementById("invoiceForm");
    const invoiceItemsBody = document.getElementById("invoiceItemsBody");

    const invoiceMessage = document.getElementById("invoiceMessage");
    const requestSummary = document.getElementById("requestSummary");

    const refreshItemsBtn = document.getElementById("refreshItemsBtn");

    const subtotalElement = document.getElementById("invoiceSubtotal");
    const totalElement = document.getElementById("invoiceTotal");

    const saveInvoiceBtn = document.getElementById("saveInvoiceBtn");

    // =====================================
    // 3. DATA
    // =====================================

    let patients = [];
    let services = [];
    let invoices = [];
    let labRequests = [];
    let radiologyRequests = [];
    let prescriptions = [];
    let medicines = [];

    let invoiceItems = [];

    // =====================================
    // 4. STORAGE HELPERS
    // =====================================

    function readStorage(key) {
        try {
            const data = JSON.parse(
                localStorage.getItem(key) || "[]"
            );

            return Array.isArray(data) ? data : [];

        } catch (error) {
            console.error(`Unable to read ${key}:`, error);
            return [];
        }
    }

    function saveStorage(key, data) {
        localStorage.setItem(key, JSON.stringify(data));
    }

    function loadAllData() {
        patients = readStorage(KEYS.patients);
        services = readStorage(KEYS.services);
        invoices = readStorage(KEYS.invoices);

        labRequests = readStorage(KEYS.labRequests);
        radiologyRequests = readStorage(KEYS.radiologyRequests);

        prescriptions = readStorage(KEYS.prescriptions);
        medicines = readStorage(KEYS.medicines);
    }

    // =====================================
    // 5. GENERAL HELPERS
    // =====================================

    function getPatientId(patient) {
        return String(
            patient.patientId ||
            patient.id ||
            ""
        );
    }

    function getPatientName(patient) {
        return (
            patient.patientName ||
            patient.name ||
            patient.fullName ||
            ""
        );
    }

    function localDayKey(value) {
        if (!value) return ""; const raw = String(value);
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
        const d = new Date(raw); return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    const todayKey = localDayKey(new Date());
    function isTodayRecord(record) { const date = record.requestDate || record.prescriptionDate || record.createdAt || record.date || record.issuedAt; return !date || localDayKey(date) === todayKey; }

    function getPatientPhone(patient) {
        return (
            patient.phone ||
            patient.phoneNumber ||
            patient.mobile ||
            ""
        );
    }

    function normalize(value) {
        return String(value || "")
            .toLowerCase()
            .replace(/\([^)]*\)/g, "")
            .replace(/[^a-z0-9]/g, "");
    }

    function formatCurrency(amount) {
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(Number(amount) || 0);
    }

    function showMessage(message, type = "error") {
        invoiceMessage.textContent = message;

        invoiceMessage.style.color =
            type === "success" ? "#15803d" : "#dc2626";
    }

    function isValidPrice(value) {
        const price = Number(value);

        return (
            value !== null &&
            value !== undefined &&
            value !== "" &&
            Number.isFinite(price) &&
            price > 0
        );
    }

    function isCancelled(status) {
        return [
            "cancelled",
            "canceled",
            "rejected",
            "void",
            "voided"
        ].includes(
            String(status || "").trim().toLowerCase()
        );
    }

    function generateInvoiceId() {
        return (
            "INV-" +
            Date.now() +
            "-" +
            Math.floor(Math.random() * 1000)
        );
    }

    function getSelectedPatient() {
        if (patientSelect.value === "") return null;

        return patients[Number(patientSelect.value)] || null;
    }

    // =====================================
    // 6. POPULATE PATIENTS
    // =====================================

    function populatePatients() {
        patientSelect.innerHTML =
            '<option value="">Select a patient</option>';

        patients.forEach((patient, index) => {
            const name = getPatientName(patient);

            if (!name) return;

            const option = document.createElement("option");

            option.value = String(index);

            option.textContent =
                `${name} (${getPatientId(patient) || "No ID"})`;

            patientSelect.appendChild(option);
        });
    }

    function handlePatientSelection() {
        const patient = getSelectedPatient();

        invoiceItems = [];

        if (!patient) {
            patientIdInput.value = "";
            patientNameInput.value = "";
            patientPhoneInput.value = "";

            renderInvoiceItems();

            requestSummary.textContent =
                "Select a patient to load pending requests and prescriptions.";

            return;
        }

        patientIdInput.value = getPatientId(patient);
        patientNameInput.value = getPatientName(patient);
        patientPhoneInput.value = getPatientPhone(patient);

        loadPatientCharges(patient);
    }

    // =====================================
    // 7. SERVICE PRICE MATCHING
    // =====================================

    function findService(serviceName, category) {
        const requestedName = normalize(serviceName);

        const aliases = {
            cbc: "completebloodcount",
            lft: "liverfunctiontest",
            kft: "kidneyfunctiontest"
        };

        const searchName =
            aliases[requestedName] || requestedName;

        return services.find(service => {
            const serviceCategory =
                String(service.category || "").toLowerCase();

            const serviceNameNormalized =
                normalize(service.serviceName);

            const serviceAlias =
                aliases[serviceNameNormalized] ||
                serviceNameNormalized;

            return (
                serviceCategory === category.toLowerCase() &&
                serviceAlias === searchName &&
                service.status === "active" &&
                isValidPrice(service.charge)
            );
        }) || null;
    }

    // =====================================
    // 8. EXISTING INVOICE CHECKS
    // =====================================

    function getValidInvoices() {
        return invoices.filter(invoice =>
            !isCancelled(invoice.status) &&
            !isCancelled(invoice.paymentStatus)
        );
    }

    function isAlreadyInvoiced(sourceType, requestId, itemName) {
        const key = normalize(itemName);

        return getValidInvoices().some(invoice => {
            const items = Array.isArray(invoice.items)
                ? invoice.items
                : [];

            return items.some(item => {
                return (
                    item.sourceType === sourceType &&
                    String(item.sourceRequestId) === String(requestId) &&
                    normalize(item.sourceItemName) === key
                );
            });
        });
    }

    function getPreviouslyBilledMedicineQuantity(
        prescriptionId,
        prescriptionLineId
    ) {
        return getValidInvoices().reduce((total, invoice) => {
            const items = Array.isArray(invoice.items)
                ? invoice.items
                : [];

            const billed = items
                .filter(item =>
                    item.sourceType === "Pharmacy" &&
                    String(item.prescriptionId) === String(prescriptionId) &&
                    String(item.prescriptionLineId) === String(prescriptionLineId)
                )
                .reduce(
                    (sum, item) => sum + Math.max(0, Number(item.quantity) || 0),
                    0
                );

            return total + billed;
        }, 0);
    }

    // =====================================
    // 9. PATIENT MATCHING
    // =====================================

    function belongsToPatient(record, patient) {
        const selectedId = getPatientId(patient);

        return (
            String(record.patientId || "") === selectedId
        );
    }

    // =====================================
    // 10. LAB REQUEST ITEMS
    // =====================================

    function loadLabItems(patient) {
        const patientRequests = labRequests.filter(request =>
            belongsToPatient(request, patient) && isTodayRecord(request) &&
            !isCancelled(request.status)
        );

        patientRequests.forEach(request => {
            const requestId =
                request.requestId || request.id;

            const tests = Array.isArray(request.tests)
                ? request.tests
                : [];

            tests.forEach(testName => {
                if (
                    isAlreadyInvoiced(
                        "Laboratory",
                        requestId,
                        testName
                    )
                ) {
                    return;
                }

                const service = findService(
                    testName,
                    "Laboratory"
                );

                invoiceItems.push({
                    key: `LAB-${requestId}-${normalize(testName)}`,

                    sourceType: "Laboratory",
                    department: "Laboratory",

                    sourceRequestId: requestId,
                    sourceItemName: testName,

                    serviceId: service?.id || "",
                    serviceCode: service?.serviceCode || "",
                    serviceName: service?.serviceName || testName,

                    unitPrice: service
                        ? Number(service.charge)
                        : null,

                    quantity: 1,

                    selected: Boolean(service),

                    available: Boolean(service),

                    unavailableReason: service
                        ? ""
                        : "Service inactive or price not configured"
                });
            });
        });
    }

    // =====================================
    // 11. RADIOLOGY REQUEST ITEMS
    // =====================================

    function loadRadiologyItems(patient) {
        const patientRequests = radiologyRequests.filter(request =>
            belongsToPatient(request, patient) && isTodayRecord(request) &&
            !isCancelled(request.status)
        );

        patientRequests.forEach(request => {
            const requestId =
                request.requestId || request.id;

            const examinations = Array.isArray(request.examinations)
                ? request.examinations
                : [];

            examinations.forEach(examination => {
                if (
                    isAlreadyInvoiced(
                        "Radiology",
                        requestId,
                        examination
                    )
                ) {
                    return;
                }

                const service = findService(
                    examination,
                    "Radiology"
                );

                invoiceItems.push({
                    key: `RAD-${requestId}-${normalize(examination)}`,

                    sourceType: "Radiology",
                    department: "Radiology",

                    sourceRequestId: requestId,
                    sourceItemName: examination,

                    serviceId: service?.id || "",
                    serviceCode: service?.serviceCode || "",
                    serviceName: service?.serviceName || examination,

                    unitPrice: service
                        ? Number(service.charge)
                        : null,

                    quantity: 1,

                    selected: Boolean(service),

                    available: Boolean(service),

                    unavailableReason: service
                        ? ""
                        : "Service inactive or price not configured"
                });
            });
        });
    }

    // =====================================
    // 12. PHARMACY PRESCRIPTION ITEMS
    // =====================================

    function loadPharmacyItems(patient) {
        const patientPrescriptions = prescriptions.filter(
            prescription =>
                belongsToPatient(prescription, patient) && isTodayRecord(prescription) &&
                !isCancelled(prescription.status)
        );

        patientPrescriptions.forEach(prescription => {
            const prescriptionId = prescription.id;

            const prescriptionMedicines =
                Array.isArray(prescription.medicines)
                    ? prescription.medicines
                    : [];

            prescriptionMedicines.forEach((line, index) => {
                const prescribedQuantity = Math.max(
                    0,
                    Number(line.quantity) || 0
                );

                const dispensedQuantity = Math.max(
                    0,
                    Number(line.dispensedQuantity) || 0
                );

                // Stable line reference for future payment
                // and dispensing integration.
                const prescriptionLineId =
                    `${prescriptionId}-MED-${index + 1}`;

                const alreadyBilled =
                    getPreviouslyBilledMedicineQuantity(
                        prescriptionId,
                        prescriptionLineId
                    );

                const remainingQuantity = Math.max(
                    0,
                    prescribedQuantity -
                    dispensedQuantity -
                    alreadyBilled
                );

                if (remainingQuantity <= 0) return;

                const medicine = medicines.find(item =>
                    String(item.id) === String(line.medicineId)
                ) || medicines.find(item =>
                    normalize(item.name) ===
                    normalize(line.medicineName)
                );

                const priceAvailable =
                    medicine && isValidPrice(medicine.unitPrice);

                invoiceItems.push({
                    key: `RX-${prescriptionId}-${index}`,

                    sourceType: "Pharmacy",
                    department: "Pharmacy",

                    prescriptionId: prescriptionId,
                    prescriptionLineId: prescriptionLineId,

                    medicineId: medicine?.id || line.medicineId || "",

                    serviceName:
                        medicine?.name ||
                        line.medicineName ||
                        "Unknown Medicine",

                    serviceCode:
                        medicine?.medicineCode || "",

                    unitPrice: priceAvailable
                        ? Number(medicine.unitPrice)
                        : null,

                    quantity: remainingQuantity,

                    prescribedQuantity: prescribedQuantity,
                    previouslyDispensedQuantity: dispensedQuantity,
                    previouslyBilledQuantity: alreadyBilled,

                    maximumQuantity: remainingQuantity,

                    selected: Boolean(priceAvailable),

                    available: Boolean(priceAvailable),

                    unavailableReason: priceAvailable
                        ? ""
                        : "Medicine inventory record or valid price not found"
                });
            });
        });
    }

    // =====================================
    // 13. LOAD ALL PATIENT CHARGES
    // =====================================

    function loadPatientCharges(patient) {
        invoiceItems = [];

        loadAllData();

        loadLabItems(patient);
        loadRadiologyItems(patient);
        loadPharmacyItems(patient);

        renderInvoiceItems();

        const availableCount = invoiceItems.filter(
            item => item.available
        ).length;

        const unavailableCount = invoiceItems.filter(
            item => !item.available
        ).length;

        requestSummary.textContent =
            `${invoiceItems.length} pending item(s) found. ` +
            `${availableCount} billable. ` +
            `${unavailableCount} unavailable due to missing or inactive pricing.`;
    }

    // =====================================
    // 14. CREATE TABLE CELL
    // =====================================

    function createCell(value) {
        const cell = document.createElement("td");

        cell.textContent = value ?? "-";

        return cell;
    }

    // =====================================
    // 15. RENDER INVOICE ITEMS
    // =====================================

    function renderInvoiceItems() {
        invoiceItemsBody.replaceChildren();

        if (invoiceItems.length === 0) {
            const row = document.createElement("tr");
            row.className = "empty-row";

            const cell = document.createElement("td");
            cell.colSpan = 6;

            cell.textContent =
                "No pending billable items found for this patient.";

            row.appendChild(cell);
            invoiceItemsBody.appendChild(row);

            calculateTotal();
            return;
        }

        invoiceItems.forEach(item => {
            const row = document.createElement("tr");

            if (!item.available) {
                row.classList.add("unavailable-item");
            }

            // Department
            const departmentCell = document.createElement("td");

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = item.selected;
            checkbox.disabled = !item.available;

            checkbox.addEventListener("change", () => {
                item.selected = checkbox.checked;
                calculateTotal();
            });

            const departmentLabel = document.createElement("span");
            departmentLabel.textContent = ` ${item.department}`;

            departmentCell.append(checkbox, departmentLabel);

            // Service / Medicine
            const serviceCell = createCell(item.serviceName);

            if (!item.available) {
                const warning = document.createElement("small");

                warning.textContent =
                    ` (${item.unavailableReason})`;

                warning.style.color = "#dc2626";
                serviceCell.appendChild(warning);
            }

            // Reference ID
            const referenceCell = createCell(
                item.sourceType === "Pharmacy"
                    ? item.prescriptionId
                    : item.sourceRequestId
            );

            // Unit Price
            const priceCell = createCell(
                item.available
                    ? formatCurrency(item.unitPrice)
                    : "Not configured"
            );

            // Quantity
            const quantityCell = document.createElement("td");

            const quantityInput = document.createElement("input");

            quantityInput.type = "number";
            quantityInput.min = "1";
            quantityInput.step = "1";
            quantityInput.value = String(item.quantity);

            quantityInput.disabled =
                !item.available || !item.selected;

            if (item.sourceType === "Pharmacy") {
                quantityInput.max =
                    String(item.maximumQuantity);
            } else {
                quantityInput.max = "1";
                quantityInput.readOnly = true;
            }

            quantityInput.addEventListener("change", () => {
                const quantity = Number(quantityInput.value);

                if (
                    !Number.isInteger(quantity) ||
                    quantity < 1 ||
                    quantity > item.maximumQuantity
                ) {
                    alert(
                        `Enter a quantity between 1 and ${item.maximumQuantity}.`
                    );

                    quantityInput.value = String(item.quantity);
                    return;
                }

                item.quantity = quantity;

                calculateTotal();
            });

            quantityCell.appendChild(quantityInput);

            // Amount
            const amountCell = createCell(
                item.available
                    ? formatCurrency(item.unitPrice * item.quantity)
                    : "-"
            );

            row.append(
                departmentCell,
                serviceCell,
                referenceCell,
                priceCell,
                quantityCell,
                amountCell
            );

            invoiceItemsBody.appendChild(row);
        });

        calculateTotal();
    }

    // =====================================
    // 16. CALCULATE TOTAL
    // =====================================

    function calculateTotal() {
        const total = invoiceItems.reduce((sum, item) => {
            if (!item.selected || !item.available) {
                return sum;
            }

            return sum +
                Number(item.unitPrice) *
                Number(item.quantity);
        }, 0);

        subtotalElement.textContent = formatCurrency(total);
        totalElement.textContent = formatCurrency(total);

        return total;
    }

    // =====================================
    // 17. VALIDATE INVOICE ITEMS
    // =====================================

    function getSelectedInvoiceItems() {
        return invoiceItems.filter(item =>
            item.selected && item.available
        );
    }

    function validateSelectedItems(items) {
        if (items.length === 0) {
            showMessage(
                "Please select at least one available invoice item."
            );

            return false;
        }

        for (const item of items) {
            if (!isValidPrice(item.unitPrice)) {
                showMessage(
                    `Invalid price for ${item.serviceName}.`
                );

                return false;
            }

            if (
                !Number.isInteger(Number(item.quantity)) ||
                Number(item.quantity) <= 0
            ) {
                showMessage(
                    `Invalid quantity for ${item.serviceName}.`
                );

                return false;
            }

            if (
                item.sourceType === "Pharmacy" &&
                Number(item.quantity) > Number(item.maximumQuantity)
            ) {
                showMessage(
                    `Quantity exceeds the remaining prescribed quantity for ${item.serviceName}.`
                );

                return false;
            }
        }

        return true;
    }

    // =====================================
    // 18. BUILD INVOICE ITEM RECORDS
    // =====================================

    function buildInvoiceItems(items) {
        return items.map(item => {
            const amount =
                Number(item.unitPrice) *
                Number(item.quantity);

            const invoiceItem = {
                sourceType: item.sourceType,
                department: item.department,

                serviceId: item.serviceId || "",
                serviceCode: item.serviceCode || "",
                serviceName: item.serviceName,

                sourceItemName: item.sourceItemName || "",

                unitPrice: Number(item.unitPrice),
                quantity: Number(item.quantity),
                amount: amount
            };

            if (
                item.sourceType === "Laboratory" ||
                item.sourceType === "Radiology"
            ) {
                invoiceItem.sourceRequestId =
                    item.sourceRequestId;
            }

            if (item.sourceType === "Pharmacy") {
                invoiceItem.prescriptionId =
                    item.prescriptionId;

                invoiceItem.prescriptionLineId =
                    item.prescriptionLineId;

                invoiceItem.medicineId =
                    item.medicineId;

                // No payment or dispensing has happened yet.
                invoiceItem.paidQuantity = 0;
                invoiceItem.dispensedQuantity = 0;
            }

            return invoiceItem;
        });
    }

    // =====================================
    // 19. SAVE INVOICE
    // =====================================

    function saveInvoice(event) {
        event.preventDefault();

        showMessage("");

        loadAllData();

        const patient = getSelectedPatient();

        if (!patient) {
            showMessage("Please select a patient.");
            return;
        }

        const selectedItems = getSelectedInvoiceItems();

        if (!validateSelectedItems(selectedItems)) {
            return;
        }

        const invoiceItemsData =
            buildInvoiceItems(selectedItems);

        const totalAmount = invoiceItemsData.reduce(
            (sum, item) => sum + item.amount,
            0
        );

        if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
            showMessage("Invoice total must be greater than zero.");
            return;
        }

        // Final duplicate check before saving.
        for (const item of invoiceItemsData) {
            if (
                item.sourceType === "Laboratory" ||
                item.sourceType === "Radiology"
            ) {
                if (
                    isAlreadyInvoiced(
                        item.sourceType,
                        item.sourceRequestId,
                        item.sourceItemName
                    )
                ) {
                    showMessage(
                        `${item.serviceName} has already been invoiced. Refresh the charges and try again.`
                    );

                    return;
                }
            }

            if (item.sourceType === "Pharmacy") {
                const billedQuantity =
                    getPreviouslyBilledMedicineQuantity(
                        item.prescriptionId,
                        item.prescriptionLineId
                    );

                const prescription = prescriptions.find(
                    current =>
                        String(current.id) ===
                        String(item.prescriptionId)
                );

                const lineIndex = Number(
                    item.prescriptionLineId.split("-MED-").pop()
                ) - 1;

                const line = prescription?.medicines?.[lineIndex];

                const prescribed = Math.max(
                    0,
                    Number(line?.quantity) || 0
                );

                const dispensed = Math.max(
                    0,
                    Number(line?.dispensedQuantity) || 0
                );

                const remaining =
                    prescribed - dispensed - billedQuantity;

                if (item.quantity > remaining) {
                    showMessage(
                        `The available quantity for ${item.serviceName} has changed. Refresh the charges.`
                    );

                    return;
                }
            }
        }

        const now = new Date().toISOString();
        const invoiceId = generateInvoiceId();

        const departments = [
            ...new Set(
                invoiceItemsData.map(item => item.department)
            )
        ];

        const invoice = {
            id: invoiceId,
            invoiceId: invoiceId,

            patientId: getPatientId(patient),
            patientName: getPatientName(patient),
            patientPhone: getPatientPhone(patient),

            department:
                departments.length === 1
                    ? departments[0]
                    : "Multiple",

            departments: departments,

            billingType: billingTypeInput.value,

            invoiceDate: invoiceDateInput.value,
            createdAt: now,
            updatedAt: now,

            items: invoiceItemsData,

            subtotal: totalAmount,
            totalAmount: totalAmount,
            amount: totalAmount,

            paidAmount: 0,
            paymentStatus: "Unpaid",
            status: "Unpaid",

            notes: invoiceNotesInput.value.trim()
        };

        try {
            invoices.push(invoice);

            saveStorage(KEYS.invoices, invoices);

            window.dispatchEvent(
                new CustomEvent("semasacare:invoicesUpdated", {
                    detail: {
                        invoiceId: invoiceId
                    }
                })
            );

            alert(
                `Invoice ${invoiceId} created successfully.\n` +
                `Total: ${formatCurrency(totalAmount)}\n` +
                `Payment Status: Unpaid`
            );

            window.location.href = `payments.html?invoiceId=${encodeURIComponent(invoiceId)}`;

        } catch (error) {
            console.error("Invoice creation error:", error);

            showMessage(
                "Unable to save invoice. Please check browser storage."
            );
        }
    }

    // =====================================
    // 20. REFRESH CHARGES
    // =====================================

    function refreshCharges() {
        const patient = getSelectedPatient();

        if (!patient) {
            showMessage("Please select a patient first.");
            return;
        }

        loadAllData();
        loadPatientCharges(patient);

        showMessage("Patient charges refreshed.", "success");
    }

    // =====================================
    // 21. EVENT LISTENERS
    // =====================================

    patientSelect.addEventListener(
        "change",
        handlePatientSelection
    );

    refreshItemsBtn.addEventListener(
        "click",
        refreshCharges
    );

    invoiceForm.addEventListener(
        "submit",
        saveInvoice
    );

    // =====================================
    // 22. INITIALIZE
    // =====================================

    loadAllData();
    populatePatients();

    try {
        const handoff = JSON.parse(sessionStorage.getItem("semasacareBillingHandoff") || "null");
        if (handoff && handoff.patientId) {
            const index = patients.findIndex(p => getPatientId(p) === String(handoff.patientId));
            if (index >= 0) { patientSelect.value = String(index); handlePatientSelection(); }
            sessionStorage.removeItem("semasacareBillingHandoff");
        }
    } catch (error) { console.warn("Unable to apply billing handoff", error); }

    const today = new Date();

    invoiceDateInput.value = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
    ].join("-");

    renderInvoiceItems();

});
