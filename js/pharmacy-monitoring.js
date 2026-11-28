/* ==========================================
   SEMASACARE - ADMIN PHARMACY MONITORING
   Read-only view of Pharmacist module data
========================================== */

document.addEventListener("DOMContentLoaded", function () {
  // 1. ADMIN AUTHENTICATION
  const currentUser = SemasaAuth.getCurrentUser();

  if (!currentUser || currentUser.role !== "admin") {
    window.location.href = "../login.html";
    return;
  }

  const adminName = document.getElementById("adminName");
  if (adminName) {
    adminName.textContent =
      currentUser.name || currentUser.fullName || "Hospital Admin";
  }

  const dateElement = document.getElementById("pharmacyCurrentDate");
  if (dateElement) {
    dateElement.textContent = new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  // 2. EXISTING PHARMACY STORAGE KEYS
  const KEYS = {
    medicines: "semasacareMedicines",
    prescriptions: "semasacarePrescriptions",
    dispensing: "semasacareDispensingHistory",
    stockTransactions: "semasacareStockTransactions",
    invoices: "semasacareInvoices",
  };

  function readArray(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error("Unable to read " + key, error);
      return [];
    }
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[character],
    );
  }

  function getStock(medicine) {
    const value = Number(
      medicine.stockQuantity ?? medicine.quantity ?? medicine.stock ?? 0,
    );
    return Number.isFinite(value) ? value : 0;
  }

  function getReorderLevel(medicine) {
    const value = Number(medicine.reorderLevel ?? medicine.minimumStock ?? 10);
    return Number.isFinite(value) ? value : 10;
  }

  function getMedicineName(medicine) {
    return (
      medicine.name ||
      medicine.medicineName ||
      medicine.medicine ||
      "Unnamed Medicine"
    );
  }

  function formatDate(value) {
    if (!value) return "N/A";
    const raw = String(value);
    const parts = raw.split("-");
    if (parts.length === 3 && /^\d{4}$/.test(parts[0])) {
      const date = new Date(
        Number(parts[0]),
        Number(parts[1]) - 1,
        Number(parts[2]),
      );
      return Number.isNaN(date.getTime())
        ? "N/A"
        : date.toLocaleDateString("en-IN");
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "N/A"
      : date.toLocaleDateString("en-IN");
  }

  function formatDateTime(value) {
    if (!value) return "N/A";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "N/A" : date.toLocaleString("en-IN");
  }

  function getExpiryState(medicine) {
    if (!medicine.expiryDate) return "none";
    const parts = String(medicine.expiryDate).split("-");
    if (parts.length !== 3) return "none";

    const [year, month, day] = parts.map(Number);
    const expiry = new Date(year, month - 1, day);
    if (
      !Number.isFinite(expiry.getTime()) ||
      expiry.getFullYear() !== year ||
      expiry.getMonth() !== month - 1 ||
      expiry.getDate() !== day
    )
      return "none";

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    expiry.setHours(0, 0, 0, 0);

    const days = Math.round((expiry - today) / 86400000);
    if (days < 0) return "expired";
    if (days <= 30) return "expiring";
    return "valid";
  }

  // Keep the same stock-status priority as Pharmacist inventory.js:
  // Expired -> Out of Stock -> Low Stock -> Expiring Soon -> Available.
  function getStockStatus(medicine) {
    const expiry = getExpiryState(medicine);
    if (expiry === "expired") return { label: "Expired", className: "expired" };

    const stock = getStock(medicine);
    if (stock <= 0) return { label: "Out of Stock", className: "out" };
    if (stock <= getReorderLevel(medicine))
      return { label: "Low Stock", className: "low" };
    if (expiry === "expiring")
      return { label: "Expiring Soon", className: "expiring" };
    return { label: "Available", className: "available" };
  }

  // 3. PRESCRIPTION STATUS: mirror pharmacist prescription.js logic.
  function getLineQuantity(line) {
    return Math.max(0, Number(line.quantity) || 0);
  }

  function getDispensedQuantity(line) {
    return Math.max(0, Number(line.dispensedQuantity) || 0);
  }

  function getPrescriptionStatus(prescription) {
    const lines = Array.isArray(prescription.medicines)
      ? prescription.medicines
      : [];
    if (lines.length === 0) return "pending";

    const remaining = lines.reduce(
      (sum, line) =>
        sum + Math.max(0, getLineQuantity(line) - getDispensedQuantity(line)),
      0,
    );
    const dispensed = lines.reduce(
      (sum, line) => sum + getDispensedQuantity(line),
      0,
    );

    if (remaining === 0 && dispensed > 0) return "dispensed";
    if (dispensed > 0) return "partial";
    return "pending";
  }

  function prescriptionStatusLabel(status) {
    return (
      {
        pending: "Pending",
        partial: "Partially Dispensed",
        dispensed: "Dispensed",
      }[status] || "Pending"
    );
  }

  // 4. SUMMARY
  function updateSummary() {
    const medicines = readArray(KEYS.medicines);
    const prescriptions = readArray(KEYS.prescriptions);

    const totalStock = medicines.reduce(
      (sum, medicine) => sum + getStock(medicine),
      0,
    );
    const lowStock = medicines.filter(
      (medicine) =>
        getStock(medicine) > 0 &&
        getStock(medicine) <= getReorderLevel(medicine) &&
        getExpiryState(medicine) !== "expired",
    ).length;
    const outOfStock = medicines.filter(
      (medicine) => getStock(medicine) <= 0,
    ).length;
    const expired = medicines.filter(
      (medicine) => getExpiryState(medicine) === "expired",
    ).length;
    const pending = prescriptions.filter((item) => {
      const status = getPrescriptionStatus(item);
      return status === "pending" || status === "partial";
    }).length;

    document.getElementById("totalMedicines").textContent = medicines.length;
    document.getElementById("totalStockUnits").textContent =
      totalStock.toLocaleString("en-IN");
    document.getElementById("lowStockCount").textContent = lowStock;
    document.getElementById("outOfStockCount").textContent = outOfStock;
    document.getElementById("expiredCount").textContent = expired;
    document.getElementById("pendingPrescriptionCount").textContent = pending;
  }

  // 5. INVENTORY TABLE
  function renderInventory() {
    const medicines = readArray(KEYS.medicines);
    const search = document
      .getElementById("inventorySearch")
      .value.trim()
      .toLowerCase();
    const filter = document.getElementById("inventoryStatusFilter").value;

    const filtered = medicines
      .filter((medicine) => {
        const searchable = [
          getMedicineName(medicine),
          medicine.medicineCode,
          medicine.genericName,
          medicine.batchNumber,
          medicine.manufacturer,
        ]
          .join(" ")
          .toLowerCase();

        const status = getStockStatus(medicine);
        const matchesStatus =
          filter === "all" ||
          (filter === "expiring"
            ? getExpiryState(medicine) === "expiring"
            : status.className === filter);

        return searchable.includes(search) && matchesStatus;
      })
      .sort((a, b) => getMedicineName(a).localeCompare(getMedicineName(b)));

    const body = document.getElementById("adminInventoryBody");
    body.replaceChildren();

    if (!filtered.length) {
      body.innerHTML = `<tr><td colspan="6" class="empty-message">No matching inventory records found.</td></tr>`;
    } else {
      filtered.forEach((medicine) => {
        const status = getStockStatus(medicine);
        const row = document.createElement("tr");
        row.innerHTML = `
          <td class="pharmacy-medicine-name">
            <strong>${escapeHTML(getMedicineName(medicine))}</strong>
            <span>${escapeHTML(medicine.medicineCode || medicine.genericName || "No code")}</span>
          </td>
          <td>${escapeHTML(medicine.batchNumber || "N/A")}</td>
          <td>${getStock(medicine).toLocaleString("en-IN")}</td>
          <td>${getReorderLevel(medicine).toLocaleString("en-IN")}</td>
          <td>${formatDate(medicine.expiryDate)}</td>
          <td><span class="pharmacy-status ${status.className}">${status.label}</span></td>
        `;
        body.appendChild(row);
      });
    }

    document.getElementById("inventoryCount").textContent =
      `Showing ${filtered.length} of ${medicines.length} medicines`;
  }

  // 6. PRESCRIPTION TABLE
  function renderPrescriptions() {
    const prescriptions = readArray(KEYS.prescriptions);
    const search = document
      .getElementById("prescriptionSearch")
      .value.trim()
      .toLowerCase();
    const filter = document.getElementById("prescriptionStatusFilter").value;

    const filtered = prescriptions
      .filter((prescription) => {
        const status = getPrescriptionStatus(prescription);
        const searchable = [
          prescription.id,
          prescription.patientName,
          prescription.patientId,
          prescription.doctorName,
          prescription.diagnosis,
        ]
          .join(" ")
          .toLowerCase();

        return (
          searchable.includes(search) && (filter === "all" || status === filter)
        );
      })
      .sort((a, b) =>
        String(b.prescriptionDate || "").localeCompare(
          String(a.prescriptionDate || ""),
        ),
      );

    const body = document.getElementById("adminPrescriptionsBody");
    body.replaceChildren();

    if (!filtered.length) {
      body.innerHTML = `<tr><td colspan="6" class="empty-message">No prescriptions found.</td></tr>`;
    } else {
      filtered.forEach((prescription) => {
        const status = getPrescriptionStatus(prescription);
        const medicines = Array.isArray(prescription.medicines)
          ? prescription.medicines
          : [];
        const row = document.createElement("tr");
        row.innerHTML = `
          <td>${escapeHTML(prescription.id || "N/A")}</td>
          <td>${escapeHTML(prescription.patientName || "Unknown")}<br><small>${escapeHTML(prescription.patientId || "N/A")}</small></td>
          <td>${escapeHTML(prescription.doctorName || "N/A")}</td>
          <td>${formatDate(prescription.prescriptionDate)}</td>
          <td>${medicines.length}</td>
          <td><span class="pharmacy-fulfilment ${status}">${prescriptionStatusLabel(status)}</span></td>
        `;
        body.appendChild(row);
      });
    }

    document.getElementById("prescriptionCount").textContent =
      `Showing ${filtered.length} of ${prescriptions.length} prescriptions`;
  }

  // 7. DISPENSING HISTORY
  function renderDispensingHistory() {
    const history = readArray(KEYS.dispensing)
      .slice()
      .sort(
        (a, b) =>
          new Date(b.dispensedAt || b.date || 0) -
          new Date(a.dispensedAt || a.date || 0),
      )
      .slice(0, 50);

    const body = document.getElementById("adminDispensingBody");
    body.replaceChildren();

    if (!history.length) {
      body.innerHTML = `<tr><td colspan="7" class="empty-message">No dispensing activity recorded.</td></tr>`;
      return;
    }

    history.forEach((item) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${escapeHTML(item.id || item.transactionId || "N/A")}</td>
        <td>${escapeHTML(item.patientName || "N/A")}</td>
        <td>${escapeHTML(item.prescriptionId || "N/A")}</td>
        <td>${escapeHTML(item.medicineName || "N/A")}</td>
        <td>${Number(item.quantity) || 0}</td>
        <td>${escapeHTML(item.dispensedBy || "N/A")}</td>
        <td>${formatDateTime(item.dispensedAt || item.date)}</td>
      `;
      body.appendChild(row);
    });
  }

  // 8. STOCK MOVEMENT HISTORY
  function renderStockHistory() {
    const transactions = readArray(KEYS.stockTransactions)
      .slice()
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
      .slice(0, 50);

    const body = document.getElementById("adminStockHistoryBody");
    body.replaceChildren();

    if (!transactions.length) {
      body.innerHTML = `<tr><td colspan="7" class="empty-message">No stock movements recorded.</td></tr>`;
      return;
    }

    transactions.forEach((item) => {
      const isIn = item.type === "in";
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${escapeHTML(item.id || "N/A")}</td>
        <td>${escapeHTML(item.medicineName || "N/A")}</td>
        <td><span class="movement-type ${isIn ? "in" : "out"}">${isIn ? "Stock In" : "Stock Out"}</span></td>
        <td>${isIn ? "+" : "-"}${Number(item.quantity) || 0}</td>
        <td>${escapeHTML(item.reason || "N/A")}</td>
        <td>${escapeHTML(item.updatedBy || "N/A")}</td>
        <td>${formatDateTime(item.date)}</td>
      `;
      body.appendChild(row);
    });
  }

  // 9. REFRESH ALL DATA
  function refreshDashboard() {
    updateSummary();
    renderInventory();
    renderPrescriptions();
    renderDispensingHistory();
    renderStockHistory();
  }

  document
    .getElementById("inventorySearch")
    .addEventListener("input", renderInventory);
  document
    .getElementById("inventoryStatusFilter")
    .addEventListener("change", renderInventory);
  document
    .getElementById("prescriptionSearch")
    .addEventListener("input", renderPrescriptions);
  document
    .getElementById("prescriptionStatusFilter")
    .addEventListener("change", renderPrescriptions);

  // 10. SIDEBAR AND LOGOUT
  const sidebar = document.getElementById("sidebar");
  const menuToggle = document.getElementById("menuToggle");

  if (menuToggle && sidebar) {
    menuToggle.addEventListener("click", () =>
      sidebar.classList.toggle("active"),
    );
  }

  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => SemasaAuth.logout());
  }

  // 11. REFRESH WHEN PHARMACIST DATA CHANGES IN ANOTHER TAB
  window.addEventListener("storage", (event) => {
    if (event.key === null || Object.values(KEYS).includes(event.key)) {
      refreshDashboard();
    }
  });

  window.addEventListener("focus", refreshDashboard);

  refreshDashboard();
});
