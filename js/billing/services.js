
/* ==========================================
   SEMASACARE - SERVICES & CHARGES
========================================== */

document.addEventListener("DOMContentLoaded", () => {

    const STORAGE_KEY = "semasacareServices";
    // =====================================
    // PREDEFINED DEPARTMENT SERVICE CATALOG
    // =====================================

    const DEPARTMENT_SERVICE_CATALOG = [
        // LABORATORY
        {
            serviceCode: "LAB-001",
            serviceName: "Complete Blood Count (CBC)",
            category: "Laboratory"
        },
        {
            serviceCode: "LAB-002",
            serviceName: "Blood Glucose",
            category: "Laboratory"
        },
        {
            serviceCode: "LAB-003",
            serviceName: "HbA1c",
            category: "Laboratory"
        },
        {
            serviceCode: "LAB-004",
            serviceName: "Lipid Profile",
            category: "Laboratory"
        },
        {
            serviceCode: "LAB-005",
            serviceName: "Liver Function Test (LFT)",
            category: "Laboratory"
        },
        {
            serviceCode: "LAB-006",
            serviceName: "Kidney Function Test (KFT)",
            category: "Laboratory"
        },
        {
            serviceCode: "LAB-007",
            serviceName: "Thyroid Profile",
            category: "Laboratory"
        },
        {
            serviceCode: "LAB-008",
            serviceName: "Urine Routine Examination",
            category: "Laboratory"
        },
        {
            serviceCode: "LAB-009",
            serviceName: "Electrolytes",
            category: "Laboratory"
        },
        {
            serviceCode: "LAB-010",
            serviceName: "ESR",
            category: "Laboratory"
        },

        // RADIOLOGY
        {
            serviceCode: "RAD-001",
            serviceName: "X-Ray",
            category: "Radiology"
        },
        {
            serviceCode: "RAD-002",
            serviceName: "Ultrasound",
            category: "Radiology"
        },
        {
            serviceCode: "RAD-003",
            serviceName: "CT Scan",
            category: "Radiology"
        },
        {
            serviceCode: "RAD-004",
            serviceName: "MRI Scan",
            category: "Radiology"
        },
        {
            serviceCode: "RAD-005",
            serviceName: "Mammography",
            category: "Radiology"
        },
        {
            serviceCode: "RAD-006",
            serviceName: "Fluoroscopy",
            category: "Radiology"
        },
        {
            serviceCode: "RAD-007",
            serviceName: "DEXA Scan",
            category: "Radiology"
        }
    ];
    // =====================================
    // 1. ELEMENTS
    // =====================================

    const elements = {
        tableBody: document.getElementById("servicesTableBody"),
        totalServices: document.getElementById("totalServices"),
        activeServices: document.getElementById("activeServices"),
        inactiveServices: document.getElementById("inactiveServices"),

        search: document.getElementById("serviceSearch"),
        categoryFilter: document.getElementById("categoryFilter"),
        statusFilter: document.getElementById("serviceStatusFilter"),

        modal: document.getElementById("serviceModal"),
        modalTitle: document.getElementById("serviceModalTitle"),
        form: document.getElementById("serviceForm"),
        formMessage: document.getElementById("serviceFormMessage"),

        serviceId: document.getElementById("serviceId"),
        serviceCode: document.getElementById("serviceCode"),
        serviceName: document.getElementById("serviceName"),
        serviceCategory: document.getElementById("serviceCategory"),
        serviceCharge: document.getElementById("serviceCharge"),
        serviceDescription: document.getElementById("serviceDescription"),
        serviceStatus: document.getElementById("serviceStatus")
    };

    let services = getServices();
    // =====================================
    // REGISTER DEPARTMENT SERVICES
    // =====================================

    function registerDepartmentServices() {

        let addedCount = 0;

        DEPARTMENT_SERVICE_CATALOG.forEach(item => {

            const existingService = services.find(
                service =>
                    String(service.serviceCode).toUpperCase() ===
                    item.serviceCode
            );

            // Preserve existing service and its configured price.
            if (existingService) {
                return;
            }

            services.push({
                id: item.serviceCode,

                serviceCode: item.serviceCode,
                serviceName: item.serviceName,
                category: item.category,

                charge: null,
                description: "Predefined department service",

                // Keep inactive until Billing assigns a price.
                status: "inactive",

                catalogSource: "department",
                catalogLocked: true,

                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            });

            addedCount++;
        });

        if (addedCount > 0) {
            saveServices();

            console.log(
                `${addedCount} department services registered.`
            );
        }
    }
    // =====================================
    // 2. AUTH PROFILE
    // =====================================

    const currentUser = window.SemasaAuth?.getCurrentUser?.();

    if (currentUser) {

        const name =
            currentUser.name ||
            currentUser.fullName ||
            "Billing Staff";

        document.getElementById("billingName").textContent = name;
        document.getElementById("headerName").textContent = name;
    }

    // =====================================
    // 3. STORAGE FUNCTIONS
    // =====================================

    function getServices() {

        try {

            const data = JSON.parse(
                localStorage.getItem(STORAGE_KEY) || "[]"
            );

            return Array.isArray(data) ? data : [];

        } catch (error) {

            console.error("Unable to load services:", error);
            return [];
        }
    }

    function saveServices() {

        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(services)
        );

        window.dispatchEvent(
            new CustomEvent("semasacare:servicesUpdated")
        );
    }

    // =====================================
    // 4. HELPERS
    // =====================================

    function generateServiceId() {

        return "SVC-" +
            Date.now().toString().slice(-8);
    }

    function formatCurrency(amount) {

        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 2
        }).format(Number(amount) || 0);
    }

    function createCell(value) {

        const cell = document.createElement("td");
        cell.textContent = value ?? "N/A";

        return cell;
    }

    function showMessage(message, type = "error") {

        elements.formMessage.textContent = message;

        elements.formMessage.style.color =
            type === "success" ? "#15803d" : "#dc2626";
    }

    // =====================================
    // 5. MODAL FUNCTIONS
    // =====================================

    function openModal() {

        elements.modal.classList.add("show");
        elements.formMessage.textContent = "";

        elements.serviceCode.focus();
    }

    function closeModal() {

        elements.modal.classList.remove("show");

        elements.form.reset();
        elements.serviceId.value = "";
        elements.formMessage.textContent = "";

        elements.modalTitle.textContent = "Add New Service";
    }

    function openAddModal() {

        elements.form.reset();
        elements.serviceId.value = "";
        elements.serviceStatus.value = "active";

        elements.serviceCode.readOnly = false;
        elements.serviceName.readOnly = false;
        elements.serviceCategory.disabled = false;

        elements.modalTitle.textContent = "Add New Service";

        openModal();
    }

    // =====================================
    // 6. STATISTICS
    // =====================================

    function updateStatistics() {

        const active = services.filter(
            service => service.status === "active"
        ).length;

        const inactive = services.length - active;

        elements.totalServices.textContent = services.length;
        elements.activeServices.textContent = active;
        elements.inactiveServices.textContent = inactive;
    }

    // =====================================
    // 7. FILTER SERVICES
    // =====================================

    function getFilteredServices() {

        const search = elements.search.value
            .trim()
            .toLowerCase();

        const category = elements.categoryFilter.value;
        const status = elements.statusFilter.value;

        return services.filter(service => {

            const matchesSearch =
                String(service.serviceName || "")
                    .toLowerCase()
                    .includes(search) ||

                String(service.serviceCode || "")
                    .toLowerCase()
                    .includes(search);

            const matchesCategory =
                category === "all" ||
                service.category === category;

            const matchesStatus =
                status === "all" ||
                service.status === status;

            return (
                matchesSearch &&
                matchesCategory &&
                matchesStatus
            );

        }).sort((a, b) =>
            String(a.serviceName || "").localeCompare(
                String(b.serviceName || "")
            )
        );
    }

    // =====================================
    // 8. RENDER SERVICES
    // =====================================

    function renderServices() {

        const filtered = getFilteredServices();

        elements.tableBody.replaceChildren();

        if (!filtered.length) {

            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 6;
            cell.className = "empty-message";

            cell.textContent = services.length
                ? "No matching services found."
                : "No services have been added yet.";

            row.appendChild(cell);
            elements.tableBody.appendChild(row);

            return;
        }

        filtered.forEach(service => {

            const row = document.createElement("tr");

            row.appendChild(
                createCell(service.serviceCode)
            );

            row.appendChild(
                createCell(service.serviceName)
            );

            row.appendChild(
                createCell(service.category)
            );

            row.appendChild(
                createCell(
                    service.charge === null ||
                        service.charge === undefined ||
                        service.charge === ""
                        ? "Price not set"
                        : formatCurrency(service.charge)
                )
            );
            // STATUS

            const statusCell = document.createElement("td");
            const statusBadge = document.createElement("span");

            statusBadge.className =
                `service-status ${service.status}`;

            statusBadge.textContent =
                service.status === "active"
                    ? "Active"
                    : "Inactive";

            statusCell.appendChild(statusBadge);
            row.appendChild(statusCell);

            // ACTIONS

            const actionCell = document.createElement("td");

            const actionGroup = document.createElement("div");

            actionGroup.className = "service-action-group";

            // EDIT BUTTON

            const editButton = document.createElement("button");

            editButton.type = "button";
            editButton.className =
                "service-action-btn service-edit-btn";

            editButton.innerHTML =
                '<i class="fas fa-pen"></i>';

            editButton.title = "Edit service";

            editButton.addEventListener("click", () => {
                editService(service.id);
            });

            // TOGGLE BUTTON

            const toggleButton = document.createElement("button");

            toggleButton.type = "button";

            toggleButton.className =
                "service-action-btn service-toggle-btn";

            toggleButton.innerHTML =
                service.status === "active"
                    ? '<i class="fas fa-ban"></i>'
                    : '<i class="fas fa-check"></i>';

            toggleButton.title =
                service.status === "active"
                    ? "Deactivate service"
                    : "Activate service";

            toggleButton.addEventListener("click", () => {
                toggleService(service.id);
            });

            actionGroup.append(editButton, toggleButton);
            actionCell.appendChild(actionGroup);

            row.appendChild(actionCell);

            elements.tableBody.appendChild(row);
        });
    }

    // =====================================
    // 9. ADD SERVICE
    // =====================================

    function addService(formData) {

        const duplicate = services.some(service =>
            String(service.serviceCode).toLowerCase() ===
            formData.serviceCode.toLowerCase()
        );
        if (
            ["Laboratory", "Radiology"].includes(formData.category)
        ) {
            showMessage(
                "Laboratory and Radiology services are registered automatically. Select an existing service to configure its price."
            );
            return;
        }

        if (duplicate) {

            showMessage("This service code already exists.");
            return;
        }

        const service = {

            id: generateServiceId(),

            serviceCode: formData.serviceCode,
            serviceName: formData.serviceName,
            category: formData.category,
            charge: formData.charge,
            description: formData.description,

            status: formData.status,

            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        services.push(service);

        saveServices();
        refreshPage();

        closeModal();
    }

    // =====================================
    // 10. EDIT SERVICE
    // =====================================

    function editService(id) {

        const service = services.find(
            item => item.id === id
        );

        if (!service) return;

        const isDepartmentService =
            service.catalogLocked === true ||
            ["Laboratory", "Radiology"].includes(service.category) &&
            DEPARTMENT_SERVICE_CATALOG.some(
                item => item.serviceCode === service.serviceCode
            );

        elements.serviceCode.readOnly = isDepartmentService;
        elements.serviceName.readOnly = isDepartmentService;
        elements.serviceCategory.disabled = isDepartmentService;

        elements.serviceId.value = service.id;

        elements.serviceCode.value = service.serviceCode;
        elements.serviceName.value = service.serviceName;
        elements.serviceCategory.value = service.category;
        elements.serviceCharge.value = service.charge;
        elements.serviceDescription.value =
            service.description || "";

        elements.serviceStatus.value = service.status;

        elements.modalTitle.textContent = "Edit Service";

        openModal();
    }

    // =====================================
    // 11. UPDATE SERVICE
    // =====================================

    function updateService(id, formData) {

        const duplicate = services.some(service =>

            service.id !== id &&

            String(service.serviceCode).toLowerCase() ===
            formData.serviceCode.toLowerCase()

        );

        if (duplicate) {

            showMessage("This service code already exists.");
            return;
        }

        const index = services.findIndex(
            service => service.id === id
        );

        if (index === -1) return;

        services[index] = {

            ...services[index],

            serviceCode: formData.serviceCode,
            serviceName: formData.serviceName,
            category: formData.category,
            charge: formData.charge,
            description: formData.description,
            status: formData.status,

            updatedAt: new Date().toISOString()
        };

        saveServices();
        refreshPage();

        closeModal();
    }

    // =====================================
    // 12. ACTIVATE / DEACTIVATE
    // =====================================

    function toggleService(id) {

        const service = services.find(
            item => item.id === id
        );

        if (!service) return;
        if (
            service.status !== "active" &&
            (
                service.charge === null ||
                service.charge === undefined ||
                service.charge === "" ||
                !Number.isFinite(Number(service.charge)) ||
                Number(service.charge) <= 0
            )
        ) {
            alert(
                "Please configure a valid service charge before activating this service."
            );
            return;
        }
        const action =
            service.status === "active"
                ? "deactivate"
                : "activate";

        if (!confirm(`Are you sure you want to ${action} this service?`)) {
            return;
        }

        service.status =
            service.status === "active"
                ? "inactive"
                : "active";

        service.updatedAt = new Date().toISOString();

        saveServices();
        refreshPage();
    }

    // =====================================
    // 13. FORM SUBMISSION
    // =====================================

    elements.form.addEventListener("submit", event => {

        event.preventDefault();

        const formData = {

            serviceCode: elements.serviceCode.value.trim(),
            serviceName: elements.serviceName.value.trim(),
            category: elements.serviceCategory.value,

            charge: Number(elements.serviceCharge.value),

            description:
                elements.serviceDescription.value.trim(),

            status: elements.serviceStatus.value
        };

        if (
            !formData.serviceCode ||
            !formData.serviceName ||
            !formData.category ||
            !Number.isFinite(formData.charge) ||
            formData.charge < 0
        ) {

            showMessage("Please enter valid service details.");
            return;
        }

        if (
            !["Consultation", "Laboratory", "Radiology", "Pharmacy"]
                .includes(formData.category)
        ) {

            showMessage("Please select a valid service category.");
            return;
        }

        const id = elements.serviceId.value;

        if (id) {
            updateService(id, formData);
        } else {
            addService(formData);
        }
    });

    // =====================================
    // 14. REFRESH
    // =====================================

    function refreshPage() {

        updateStatistics();
        renderServices();
    }

    // =====================================
    // 15. EVENT LISTENERS
    // =====================================

    document.getElementById("addServiceBtn")
        .addEventListener("click", openAddModal);

    document.getElementById("closeServiceModal")
        .addEventListener("click", closeModal);

    document.getElementById("cancelServiceBtn")
        .addEventListener("click", closeModal);

    elements.search.addEventListener("input", renderServices);

    elements.categoryFilter.addEventListener("change", renderServices);

    elements.statusFilter.addEventListener("change", renderServices);

    elements.modal.addEventListener("click", event => {

        if (event.target === elements.modal) {
            closeModal();
        }
    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" &&
            elements.modal.classList.contains("show")) {

            closeModal();
        }
    });

    // =====================================
    // 16. SIDEBAR
    // =====================================

    const menuToggle = document.getElementById("menuToggle");
    const sidebar = document.getElementById("sidebar");

    if (menuToggle && sidebar) {

        menuToggle.addEventListener("click", () => {
            sidebar.classList.toggle("active");
        });
    }

    // =====================================
    // 17. LOGOUT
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

    // =====================================
    // 18. INITIALIZE
    // =====================================

    registerDepartmentServices();
    refreshPage();

});
