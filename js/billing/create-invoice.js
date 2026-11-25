
/* ==========================================
   SEMASACARE - CREATE INVOICE
========================================== */

const PATIENTS_KEY = "semasacarePatients";
const SERVICES_KEY = "semasacareServices";
const INVOICES_KEY = "semasacareInvoices";

const patientSelect = document.getElementById("patientSelect");
const patientIdInput = document.getElementById("patientId");
const patientNameInput = document.getElementById("patientName");
const patientPhoneInput = document.getElementById("patientPhone");

const departmentSelect = document.getElementById("department");
const invoiceItemsBody = document.getElementById("invoiceItemsBody");
const invoiceMessage = document.getElementById("invoiceMessage");

const invoiceForm = document.getElementById("invoiceForm");
const addItemBtn = document.getElementById("addItemBtn");

let patients = [];
let services = [];
let invoiceItems = [];

function readStorage(key) {
    try {
        const data = JSON.parse(localStorage.getItem(key));
        return Array.isArray(data) ? data : [];
    } catch (error) {
        console.error(`Unable to read ${key}:`, error);
        return [];
    }
}

function getPatientId(patient) {
    return patient.patientId || patient.id || "";
}

function getPatientName(patient) {
    return patient.patientName || patient.name || patient.fullName || "";
}

function getPatientPhone(patient) {
    return patient.phone || patient.phoneNumber || patient.mobile || "";
}

function loadInitialData() {
    patients = readStorage(PATIENTS_KEY);
    services = readStorage(SERVICES_KEY);

    populatePatients();

    document.getElementById("invoiceDate").value =
        new Date().toISOString().split("T")[0];
}

function populatePatients() {
    patientSelect.innerHTML =
        '<option value="">Select a patient</option>';

    patients.forEach((patient, index) => {
        const name = getPatientName(patient);
        const id = getPatientId(patient);

        if (!name) return;

        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = `${name}${id ? ` (${id})` : ""}`;

        patientSelect.appendChild(option);
    });
}

function handlePatientSelection() {
    const selectedIndex = patientSelect.value;

    if (selectedIndex === "") {
        patientIdInput.value = "";
        patientNameInput.value = "";
        patientPhoneInput.value = "";
        return;
    }

    const patient = patients[Number(selectedIndex)];

    if (!patient) return;

    patientIdInput.value = getPatientId(patient);
    patientNameInput.value = getPatientName(patient);
    patientPhoneInput.value = getPatientPhone(patient);
}

function getAvailableServices(department) {
    return services.filter(service => {
        const category = String(service.category || "")
            .trim()
            .toLowerCase();

        const charge = Number(service.charge);

        return (
            category === department.toLowerCase() &&
            service.status === "active" &&
            Number.isFinite(charge) &&
            charge > 0
        );
    });
}

function addInvoiceItem() {
    const department = departmentSelect.value;

    if (!department) {
        showMessage("Please select a department first.");
        return;
    }

    const availableServices = getAvailableServices(department);

    if (availableServices.length === 0) {
        showMessage(
            `No active, priced services are available for ${department}.`
        );
        return;
    }

    invoiceItems.push({
        serviceId: "",
        quantity: 1
    });

    renderInvoiceItems();
    showMessage("");
}

function renderInvoiceItems() {
    invoiceItemsBody.innerHTML = "";

    if (invoiceItems.length === 0) {
        invoiceItemsBody.innerHTML = `
            <tr class="empty-row">
                <td colspan="6">No invoice items added.</td>
            </tr>
        `;

        calculateTotal();
        return;
    }

    const department = departmentSelect.value;
    const availableServices = getAvailableServices(department);

    invoiceItems.forEach((item, index) => {
        const selectedService = services.find(
            service => service.id === item.serviceId
        );

        const row = document.createElement("tr");

        const serviceCell = document.createElement("td");
        const serviceSelect = document.createElement("select");

        serviceSelect.innerHTML =
            '<option value="">Select service</option>';

        availableServices.forEach(service => {
            const option = document.createElement("option");
            option.value = service.id;
            option.textContent = service.serviceName;
            serviceSelect.appendChild(option);
        });

        serviceSelect.value = item.serviceId;

        serviceSelect.addEventListener("change", () => {
            item.serviceId = serviceSelect.value;
            renderInvoiceItems();
        });

        serviceCell.appendChild(serviceSelect);

        const codeCell = document.createElement("td");
        codeCell.textContent = selectedService
            ? selectedService.serviceCode
            : "-";

        const chargeCell = document.createElement("td");
        chargeCell.textContent = selectedService
            ? formatCurrency(selectedService.charge)
            : "-";

        const quantityCell = document.createElement("td");
        const quantityInput = document.createElement("input");

        quantityInput.type = "number";
        quantityInput.min = "1";
        quantityInput.step = "1";
        quantityInput.value = item.quantity;

        quantityInput.addEventListener("change", () => {
            const quantity = Number(quantityInput.value);

            item.quantity =
                Number.isInteger(quantity) && quantity > 0
                    ? quantity
                    : 1;

            renderInvoiceItems();
        });

        quantityCell.appendChild(quantityInput);

        const amountCell = document.createElement("td");
        const amount = selectedService
            ? Number(selectedService.charge) * item.quantity
            : 0;

        amountCell.textContent = formatCurrency(amount);

        const actionCell = document.createElement("td");
        const removeButton = document.createElement("button");

        removeButton.type = "button";
        removeButton.className = "remove-item-btn";
        removeButton.textContent = "Remove";

        removeButton.addEventListener("click", () => {
            invoiceItems.splice(index, 1);
            renderInvoiceItems();
        });

        actionCell.appendChild(removeButton);

        row.append(
            serviceCell,
            codeCell,
            chargeCell,
            quantityCell,
            amountCell,
            actionCell
        );

        invoiceItemsBody.appendChild(row);
    });

    calculateTotal();
}

function calculateTotal() {
    const total = invoiceItems.reduce((sum, item) => {
        const service = services.find(
            current => current.id === item.serviceId
        );

        if (!service) return sum;

        return sum + Number(service.charge) * item.quantity;
    }, 0);

    document.getElementById("invoiceSubtotal").textContent =
        formatCurrency(total);

    document.getElementById("invoiceTotal").textContent =
        formatCurrency(total);

    return total;
}

function formatCurrency(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR"
    }).format(Number(amount) || 0);
}

function showMessage(message) {
    invoiceMessage.textContent = message;
}

function generateInvoiceId() {
    return "INV-" + Date.now();
}

function saveInvoice(event) {
    event.preventDefault();
    showMessage("");

    const selectedPatient = patients[Number(patientSelect.value)];

    if (!selectedPatient) {
        showMessage("Please select a patient.");
        return;
    }

    if (!departmentSelect.value) {
        showMessage("Please select a department.");
        return;
    }

    if (invoiceItems.length === 0) {
        showMessage("Please add at least one invoice item.");
        return;
    }

    const invoiceServices = invoiceItems.map(item => {
        const service = services.find(
            current => current.id === item.serviceId
        );

        if (!service) return null;

        return {
            serviceId: service.id,
            serviceCode: service.serviceCode,
            serviceName: service.serviceName,
            category: service.category,
            unitPrice: Number(service.charge),
            quantity: item.quantity,
            amount: Number(service.charge) * item.quantity
        };
    });

    if (invoiceServices.some(item => item === null)) {
        showMessage("One or more selected services are invalid.");
        return;
    }

    const totalAmount = invoiceServices.reduce(
        (sum, item) => sum + item.amount,
        0
    );

    if (totalAmount <= 0) {
        showMessage("Invoice total must be greater than zero.");
        return;
    }

    const invoices = readStorage(INVOICES_KEY);

    const invoiceDate = document.getElementById("invoiceDate").value;
    const billingType = document.getElementById("billingType").value;

    const invoice = {
        id: generateInvoiceId(),
        invoiceId: "",
        patientId: getPatientId(selectedPatient),
        patientName: getPatientName(selectedPatient),
        patientPhone: getPatientPhone(selectedPatient),

        department: departmentSelect.value,
        billingType,

        invoiceDate,
        createdAt: new Date().toISOString(),

        items: invoiceServices,

        subtotal: totalAmount,
        totalAmount,
        amount: totalAmount,

        paidAmount: 0,
        paymentStatus: "Unpaid",
        status: "Unpaid",

        notes: document.getElementById("invoiceNotes").value.trim()
    };

    invoice.invoiceId = invoice.id;

    invoices.push(invoice);

    localStorage.setItem(INVOICES_KEY, JSON.stringify(invoices));

    alert(`Invoice ${invoice.invoiceId} created successfully.`);

    window.location.href = "invoices.html";
}

function handleDepartmentChange() {
    invoiceItems = [];
    renderInvoiceItems();
    showMessage("");
}

patientSelect.addEventListener("change", handlePatientSelection);
departmentSelect.addEventListener("change", handleDepartmentChange);
addItemBtn.addEventListener("click", addInvoiceItem);
invoiceForm.addEventListener("submit", saveInvoice);

loadInitialData();
renderInvoiceItems();
// MOBILE SIDEBAR TOGGLE

const sidebar = document.getElementById("sidebar");
const menuToggle = document.getElementById("menuToggle");

if (sidebar && menuToggle) {
    menuToggle.addEventListener("click", () => {
        sidebar.classList.toggle("active");
    });
}

// Close sidebar when clicking outside on mobile
document.addEventListener("click", (event) => {
    if (
        sidebar &&
        menuToggle &&
        window.innerWidth <= 850 &&
        !sidebar.contains(event.target) &&
        !menuToggle.contains(event.target)
    ) {
        sidebar.classList.remove("active");
    }
});
// =====================================
// LOGOUT
// =====================================

const logoutBtn = document.getElementById("logoutBtn");

if (logoutBtn) {
    logoutBtn.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();

        const confirmLogout = window.confirm(
            "Are you sure you want to logout?"
        );

        // Cancel means stay on the Scheduling page
        if (!confirmLogout) {
            return;
        }

        // Only remove session after confirmation
        localStorage.removeItem("semasacareSession");

        window.location.replace("../login.html");
    });
}