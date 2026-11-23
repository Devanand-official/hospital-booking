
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

        const paid = invoices.filter(invoice =>
            getStatus(invoice) === "paid"
        );

        const unpaid = invoices.filter(invoice =>
            ["unpaid", "failed", ""].includes(getStatus(invoice))
        );

        const collection = paid.reduce((sum, invoice) => {
            return sum + Number(
                invoice.paidAmount ?? invoice.totalAmount ?? invoice.amount ?? 0
            );
        }, 0);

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

                const invoiceDepartment = getDepartment(invoice);
                const status = getStatus(invoice);

                return (
                    invoiceDepartment === department &&
                    status !== "paid"
                );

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

    // =====================================
    // 8. REFRESH DASHBOARD
    // =====================================

    function refreshDashboard() {

        const invoices = getInvoices();

        updateStatistics(invoices);
        updateDepartmentTracker(invoices);
        renderRecentInvoices(invoices);
    }

    refreshDashboard();

    // Refresh when another tab updates invoices.
    window.addEventListener("storage", event => {
        if (event.key === INVOICE_KEY) {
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
