
/* ==========================================
   SEMASACARE - PHARMACIST DASHBOARD
========================================== */

document.addEventListener("DOMContentLoaded", function () {

    // =====================================
    // 1. AUTHENTICATION
    // =====================================

    const currentUser = SemasaAuth.getCurrentUser();

    if (!currentUser || currentUser.role !== "pharmacist") {
        window.location.href = "../login.html";
        return;
    }

    const pharmacistName =
        currentUser.name || currentUser.fullName || "Pharmacist";

    document.getElementById("pharmacistName").textContent = pharmacistName;
    document.getElementById("headerName").textContent = pharmacistName;

    // =====================================
    // 2. LOCAL STORAGE HELPERS
    // =====================================

    function getStorageArray(key) {
        try {
            const data = JSON.parse(localStorage.getItem(key) || "[]");
            return Array.isArray(data) ? data : [];
        } catch (error) {
            console.error(`Unable to read ${key}:`, error);
            return [];
        }
    }

    // =====================================
    // 3. DATE
    // =====================================

    function displayDashboardDate() {
        const dateElement = document.querySelector("#dashboardDate span");

        dateElement.textContent = new Date().toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    }

    // =====================================
    // 4. MEDICINE DATA
    // =====================================

    function getMedicines() {
        return getStorageArray("semasacareMedicines");
    }

    function getStock(medicine) {
        const value =
            medicine.stockQuantity ??
            medicine.quantity ??
            medicine.stock ??
            0;

        const quantity = Number(value);

        return Number.isFinite(quantity) ? quantity : 0;
    }

    function getMedicineName(medicine) {
        return (
            medicine.name ||
            medicine.medicineName ||
            medicine.medicine ||
            "Unnamed Medicine"
        );
    }

    // =====================================
    // 5. PRESCRIPTION DATA + LOCAL DATE HELPERS
    // =====================================

    function getPrescriptions() {
        return getStorageArray("semasacarePrescriptions");
    }

    function getLocalDateKey(value = new Date()) {
        if (!value) return "";
        const text = String(value);
        const dateOnly = text.match(/^(\\d{4}-\\d{2}-\\d{2})$/);
        if (dateOnly) return dateOnly[1];

        const date = value instanceof Date ? value : new Date(value);
        if (Number.isNaN(date.getTime())) return "";
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function getPrescriptionStatus(prescription) {
        const lines = Array.isArray(prescription.medicines)
            ? prescription.medicines
            : [];

        if (!lines.length) {
            const saved = String(prescription.status || "pending").toLowerCase();
            return saved.includes("dispens") && !saved.includes("partial")
                ? "dispensed"
                : saved.includes("partial")
                    ? "partial"
                    : "pending";
        }

        const prescribed = lines.reduce(
            (sum, line) => sum + Math.max(0, Number(line.quantity) || 0), 0
        );
        const dispensed = lines.reduce(
            (sum, line) => sum + Math.max(0, Number(line.dispensedQuantity) || 0), 0
        );

        if (prescribed > 0 && dispensed >= prescribed) return "dispensed";
        if (dispensed > 0) return "partial";
        return "pending";
    }

    // =====================================
    // 6. UPDATE TODAY'S DASHBOARD CARDS
    // =====================================

    function updateStatistics() {
        const todayKey = getLocalDateKey();
        const todayPrescriptions = getPrescriptions().filter(prescription =>
            getLocalDateKey(prescription.prescriptionDate || prescription.createdAt) === todayKey
        );

        const pending = todayPrescriptions.filter(item =>
            getPrescriptionStatus(item) === "pending"
        ).length;

        const partial = todayPrescriptions.filter(item =>
            getPrescriptionStatus(item) === "partial"
        ).length;

        const dispensed = todayPrescriptions.filter(item =>
            getPrescriptionStatus(item) === "dispensed"
        ).length;

        document.getElementById("todayPrescriptions").textContent =
            todayPrescriptions.length;
        document.getElementById("todayPendingPrescriptions").textContent = pending;
        document.getElementById("todayPartialPrescriptions").textContent = partial;
        document.getElementById("todayDispensedPrescriptions").textContent = dispensed;
        document.getElementById("pendingPrescriptionBadge").textContent = pending + partial;
    }

    // =====================================
    // 7. LOW STOCK ALERTS
    // =====================================

    function displayLowStock() {

        const medicines = getMedicines();

        const lowStock = medicines.filter(medicine => {
            const minimumStock = Number(
                medicine.reorderLevel ??
                medicine.minimumStock ??
                10
            );

            return getStock(medicine) <= minimumStock;
        });

        const container = document.getElementById("lowStockList");

        if (lowStock.length === 0) {
            container.innerHTML =
                `<p class="empty-message">No low-stock medicines.</p>`;
            return;
        }

        container.innerHTML = lowStock.slice(0, 5).map(medicine => `
            <div class="pharmacy-alert-item">
                <div>
                    <strong>${escapeHTML(getMedicineName(medicine))}</strong>
                    <span>Minimum stock: ${Number(medicine.reorderLevel ??
            medicine.minimumStock ?? 10)
            }</span>
                </div>

                <span class="alert-quantity">
                    ${getStock(medicine)} left
                </span>
            </div>
        `).join("");
    }

    // =====================================
    // 8. EXPIRY ALERTS
    // =====================================

    function displayExpiringMedicines() {

        const medicines = getMedicines();
        const container =
            document.getElementById("expiringMedicineList");

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const limit = new Date(today);
        limit.setDate(limit.getDate() + 30);

        const expiringMedicines = medicines
            .filter(medicine => {

                const expiryValue =
                    medicine.expiryDate || medicine.expiry;

                if (!expiryValue) return false;

                const expiryDate = new Date(expiryValue);

                if (Number.isNaN(expiryDate.getTime())) return false;

                expiryDate.setHours(0, 0, 0, 0);

                return expiryDate >= today && expiryDate <= limit;
            })
            .sort((a, b) => {
                const dateA = new Date(a.expiryDate || a.expiry);
                const dateB = new Date(b.expiryDate || b.expiry);
                return dateA - dateB;
            });

        if (expiringMedicines.length === 0) {
            container.innerHTML =
                `<p class="empty-message">No expiry alerts.</p>`;
            return;
        }

        container.innerHTML = expiringMedicines.slice(0, 5)
            .map(medicine => {

                const expiryDate = new Date(
                    medicine.expiryDate || medicine.expiry
                );

                return `
                    <div class="pharmacy-alert-item">
                        <div>
                            <strong>${escapeHTML(getMedicineName(medicine))}</strong>
                            <span>Expiry date: ${expiryDate.toLocaleDateString("en-IN")
                    }</span>
                        </div>

                        <span class="alert-expiry">
                            Expiring soon
                        </span>
                    </div>
                `;
            }).join("");
    }

    // =====================================
    // 9. RECENT DISPENSING ACTIVITY
    // =====================================

    function displayRecentActivity() {

        const history = getStorageArray(
            "semasacareDispensingHistory"
        );

        const tableBody =
            document.getElementById("recentActivityBody");

        const todayKey = getLocalDateKey();
        const todayHistory = history.filter(item =>
            getLocalDateKey(item.dispensedAt || item.date) === todayKey
        );

        if (todayHistory.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="empty-message">
                        No dispensing activity available.
                    </td>
                </tr>
            `;
            return;
        }

        const recentHistory = [...todayHistory]
            .sort((a, b) => {
                return new Date(b.dispensedAt || b.date || 0) -
                    new Date(a.dispensedAt || a.date || 0);
            })
            .slice(0, 5);

        tableBody.innerHTML = recentHistory.map(item => {

            const activityDate = new Date(
                item.dispensedAt || item.date
            );

            const formattedDate = Number.isNaN(activityDate.getTime())
                ? "N/A"
                : activityDate.toLocaleDateString("en-IN");

            return `
                <tr>
                    <td>${escapeHTML(item.id || item.transactionId || "N/A")}</td>
                    <td>${escapeHTML(item.patientName || "N/A")}</td>
                    <td>${escapeHTML(item.prescriptionId || "N/A")}</td>
                    <td>${formattedDate}</td>
                    <td>
                        <span class="activity-status">
                            ${escapeHTML(item.status || "Dispensed")}
                        </span>
                    </td>
                </tr>
            `;
        }).join("");
    }

    // =====================================
    // 10. HTML ESCAPE HELPER
    // =====================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    // =====================================
    // 11. SIDEBAR MENU
    // =====================================

    const menuToggle = document.getElementById("menuToggle");
    const sidebar = document.getElementById("sidebar");

    if (menuToggle && sidebar) {
        menuToggle.addEventListener("click", function () {
            sidebar.classList.toggle("active");
        });
    }

    // =====================================
    // 12. LOGOUT
    // =====================================

    document.getElementById("logoutBtn")
        .addEventListener("click", function () {

            // if (confirm("Are you sure you want to logout?")) {
            SemasaAuth.logout();
            // window.location.href = "../login.html";
        }
        );

    // =====================================
    // 13. INITIALIZE DASHBOARD
    // =====================================

    function initializeDashboard() {
        displayDashboardDate();
        updateStatistics();
        displayLowStock();
        displayExpiringMedicines();
        displayRecentActivity();
    }

    initializeDashboard();

});
