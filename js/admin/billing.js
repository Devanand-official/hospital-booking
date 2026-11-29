/* SemasaCare - Admin Billing Monitoring
   Read-only reporting over the existing invoice and payment ledger.
   Storage read only: semasacareInvoices, semasacarePayments.
*/
(function () {
  "use strict";

  const INVOICES_KEY = "semasacareInvoices";
  const PAYMENTS_KEY = "semasacarePayments";
  const $ = (id) => document.getElementById(id);

  const setText = (id, value) => {
    const element = $(id);

    if (element) {
      element.textContent = String(value);
    } else {
      console.warn(`Billing HTML element not found: #${id}`);
    }
  };

  let invoices = [];
  let payments = [];

  const number = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  };
  const money = (value) =>
    "₹" +
    number(value).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const escapeHTML = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (ch) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[ch],
    );
  const readArray = (key) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error("Unable to read " + key, error);
      return [];
    }
  };

  const invoiceId = (invoice) => String(invoice.invoiceId || invoice.id || "");
  const patientName = (invoice) => invoice.patientName || "Unknown Patient";
  const invoiceDate = (invoice) =>
    invoice.invoiceDate || invoice.createdAt || "";
  const invoiceTotal = (invoice) =>
    number(invoice.totalAmount ?? invoice.amount ?? invoice.subtotal);
  const itemTotal = (item) => {
    if (
      item.amount !== undefined &&
      item.amount !== null &&
      Number.isFinite(Number(item.amount))
    ) {
      return number(item.amount);
    }
    return number(item.unitPrice) * Math.max(1, number(item.quantity || 1));
  };
  const itemName = (item) =>
    item.serviceName ||
    item.medicineName ||
    item.testName ||
    item.examination ||
    item.name ||
    "Invoice item";
  const itemDepartment = (item, invoice) =>
    String(
      item.department ||
        item.category ||
        item.sourceType ||
        invoice.department ||
        "General",
    );
  const departmentGroup = (value) => {
    const v = String(value || "").toLowerCase();
    if (v.includes("laboratory") || v === "lab") return "Laboratory";
    if (v.includes("radiology")) return "Radiology";
    if (v.includes("pharmacy")) return "Pharmacy";
    return "General";
  };
  const invoicePaid = (invoice) =>
    Math.min(
      invoiceTotal(invoice),
      (Array.isArray(invoice.items) ? invoice.items : []).reduce(
        (sum, item) => sum + number(item.paidAmount),
        0,
      ),
    );
  const invoiceBalance = (invoice) =>
    Math.max(0, invoiceTotal(invoice) - invoicePaid(invoice));
  const invoiceStatus = (invoice) => {
    const total = invoiceTotal(invoice);
    const paid = invoicePaid(invoice);
    if (total > 0 && paid >= total - 0.009) return "Paid";
    return paid > 0 ? "Partially Paid" : "Unpaid";
  };
  const formatDate = (value) => {
    if (!value) return "—";
    const d = new Date(
      String(value).length === 10 ? value + "T00:00:00" : value,
    );
    return Number.isNaN(d.getTime())
      ? escapeHTML(value)
      : d.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
  };
  const departmentOfInvoice = (invoice) => {
    const groups = [
      ...new Set(
        (Array.isArray(invoice.items) ? invoice.items : []).map((item) =>
          departmentGroup(itemDepartment(item, invoice)),
        ),
      ),
    ];
    if (!groups.length) return departmentGroup(invoice.department);
    return groups.length > 1 ? "Multiple Departments" : groups[0];
  };
  const invoiceIsActive = (invoice) =>
    !["cancelled", "void", "deleted"].includes(
      String(invoice.status || "").toLowerCase(),
    );

  function updateProfile() {
    let session = null;
    try {
      session = JSON.parse(localStorage.getItem("semasacareSession") || "null");
    } catch (_) {}
    const name =
      session && (session.name || session.fullName || session.username);
    if (name) {
      if ($("adminName")) $("adminName").textContent = name;
      if ($("headerAdminName")) $("headerAdminName").textContent = name;
    }
  }

  function renderStats() {
    const activeInvoices = invoices.filter(invoiceIsActive);

    setText("totalInvoices", activeInvoices.length);

    setText(
      "paidInvoices",
      activeInvoices.filter((i) => invoiceStatus(i) === "Paid").length,
    );

    setText(
      "openInvoices",
      activeInvoices.filter((i) => invoiceBalance(i) > 0.009).length,
    );

    setText(
      "totalCollection",
      money(payments.reduce((sum, payment) => sum + number(payment.amount), 0)),
    );
  }

  function renderDepartments() {
    const summary = {
      Laboratory: { balance: 0, count: 0 },
      Radiology: { balance: 0, count: 0 },
      Pharmacy: { balance: 0, count: 0 },
      General: { balance: 0, count: 0 },
    };
    invoices.filter(invoiceIsActive).forEach((invoice) => {
      (Array.isArray(invoice.items) ? invoice.items : []).forEach((item) => {
        const total = itemTotal(item);
        const paid = Math.min(total, number(item.paidAmount));
        const balance = Math.max(0, total - paid);
        if (balance <= 0.009) return;
        const dept = departmentGroup(itemDepartment(item, invoice));
        summary[dept].balance += balance;
        summary[dept].count += 1;
      });
    });

    Object.entries(summary).forEach(([dept, data]) => {
      const key = dept.toLowerCase();

      setText(key + "Outstanding", money(data.balance));

      setText(
        key + "PendingCount",
        data.count + " unpaid item" + (data.count === 1 ? "" : "s"),
      );
    });
  }

  function statusClass(status) {
    return status.toLowerCase().replaceAll(" ", "-");
  }

  function renderInvoices() {
    const body = $("invoiceTableBody");
    const search = $("invoiceSearch").value.trim().toLowerCase();
    const statusFilter = $("invoiceStatusFilter").value;
    const deptFilter = $("invoiceDepartmentFilter").value;

    const rows = invoices
      .filter(invoiceIsActive)
      .filter((invoice) => {
        const status = invoiceStatus(invoice);
        const searchable = [
          invoiceId(invoice),
          patientName(invoice),
          invoice.patientId,
          invoice.patientPhone,
          departmentOfInvoice(invoice),
        ]
          .join(" ")
          .toLowerCase();
        const deptMatch =
          deptFilter === "all" ||
          (Array.isArray(invoice.items) ? invoice.items : []).some(
            (item) =>
              departmentGroup(itemDepartment(item, invoice)) === deptFilter,
          );
        return (
          (!search || searchable.includes(search)) &&
          (statusFilter === "all" || status === statusFilter) &&
          deptMatch
        );
      })
      .sort(
        (a, b) => new Date(invoiceDate(b) || 0) - new Date(invoiceDate(a) || 0),
      );

    $("invoiceRecordCount").textContent = rows.length + " records";
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="8" class="empty-message">${
        invoices.length
          ? "No invoices match these filters."
          : "No invoices found."
      }</td></tr>`;
      return;
    }

    body.innerHTML = rows
      .map((invoice) => {
        const total = invoiceTotal(invoice);
        const paid = invoicePaid(invoice);
        const balance = invoiceBalance(invoice);
        const status = invoiceStatus(invoice);
        return `<tr>
        <td><strong>${escapeHTML(invoiceId(invoice) || "—")}</strong></td>
        <td>${escapeHTML(patientName(invoice))}<small class="billing-subtext">${escapeHTML(invoice.patientId || "")}</small></td>
        <td>${escapeHTML(departmentOfInvoice(invoice))}</td>
        <td>${formatDate(invoiceDate(invoice))}</td>
        <td>${money(total)}</td>
        <td class="billing-paid-cell">${money(paid)}</td>
        <td class="${balance > 0.009 ? "billing-balance-cell" : ""}">${money(balance)}</td>
        <td><span class="billing-status ${statusClass(status)}">${escapeHTML(status)}</span></td>
      </tr>`;
      })
      .join("");
  }

  function paymentDepartments(payment) {
    const allocations = Array.isArray(payment.allocations)
      ? payment.allocations
      : [];
    const depts = [
      ...new Set(
        allocations.map((a) => departmentGroup(a.department || a.sourceType)),
      ),
    ];
    if (!depts.length) return "—";
    return depts.length > 1 ? "Multiple Departments" : depts[0];
  }

  function renderPayments() {
    const body = $("paymentTableBody");
    const search = $("paymentSearch").value.trim().toLowerCase();
    const deptFilter = $("paymentDepartmentFilter").value;
    const rows = payments
      .filter((payment) => {
        const dept = paymentDepartments(payment);
        const searchable = [
          payment.paymentId,
          payment.id,
          payment.invoiceId,
          payment.patientName,
          payment.patientId,
          payment.method,
          payment.receivedBy,
          dept,
        ]
          .join(" ")
          .toLowerCase();
        const allocations = Array.isArray(payment.allocations)
          ? payment.allocations
          : [];
        const deptMatch =
          deptFilter === "all" ||
          allocations.some(
            (a) => departmentGroup(a.department || a.sourceType) === deptFilter,
          );
        return (!search || searchable.includes(search)) && deptMatch;
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt || b.paymentDate || 0) -
          new Date(a.createdAt || a.paymentDate || 0),
      );

    $("paymentRecordCount").textContent = rows.length + " records";
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="8" class="empty-message">${
        payments.length
          ? "No payment transactions match these filters."
          : "No payment transactions found."
      }</td></tr>`;
      return;
    }

    body.innerHTML = rows
      .map(
        (payment) => `<tr>
      <td><strong>${escapeHTML(payment.paymentId || payment.id || "—")}</strong></td>
      <td>${escapeHTML(payment.invoiceId || "—")}</td>
      <td>${escapeHTML(payment.patientName || "Unknown Patient")}<small class="billing-subtext">${escapeHTML(payment.patientId || "")}</small></td>
      <td>${formatDate(payment.paymentDate || payment.createdAt)}</td>
      <td>${escapeHTML(payment.method || "—")}</td>
      <td>${escapeHTML(paymentDepartments(payment))}</td>
      <td>${escapeHTML(payment.receivedBy || "—")}</td>
      <td class="billing-paid-cell">${money(payment.amount)}</td>
    </tr>`,
      )
      .join("");
  }

  function renderAll() {
    renderStats();
    renderDepartments();
    renderInvoices();
    renderPayments();
    $("billingCurrentDate").textContent = new Date().toLocaleDateString(
      "en-IN",
      {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      },
    );
  }

  function loadData() {
    invoices = readArray(INVOICES_KEY);
    payments = readArray(PAYMENTS_KEY);
    renderAll();
  }

  // Read-only Admin guard.
  function guardAdmin() {
    if (
      !window.SemasaAuth ||
      typeof window.SemasaAuth.getCurrentUser !== "function"
    )
      return;
    const user = window.SemasaAuth.getCurrentUser();
    if (!user) {
      window.location.href = "../login.html";
      return;
    }
    const role = String(user.role || "").toLowerCase();
    if (role !== "admin" && role !== "administrator") {
      window.location.href = "../login.html";
      return;
    }
  }

  const sidebar = $("sidebar");
  const menuToggle = $("menuToggle");
  if (sidebar && menuToggle) {
    menuToggle.addEventListener("click", () =>
      sidebar.classList.toggle("active"),
    );
    sidebar
      .querySelectorAll(".menu-item")
      .forEach((link) =>
        link.addEventListener("click", () =>
          sidebar.classList.remove("active"),
        ),
      );
  }

  $("logoutBtn").addEventListener("click", () => {
    if (!window.confirm("Are you sure you want to logout?")) return;
    if (window.SemasaAuth && typeof window.SemasaAuth.logout === "function") {
      window.SemasaAuth.logout();
    } else {
      localStorage.removeItem("semasacareSession");
      window.location.href = "../login.html";
    }
  });

  $("refreshBilling").addEventListener("click", loadData);
  $("invoiceSearch").addEventListener("input", renderInvoices);
  $("invoiceStatusFilter").addEventListener("change", renderInvoices);
  $("invoiceDepartmentFilter").addEventListener("change", renderInvoices);
  $("paymentSearch").addEventListener("input", renderPayments);
  $("paymentDepartmentFilter").addEventListener("change", renderPayments);

  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === INVOICES_KEY || event.key === PAYMENTS_KEY)
      loadData();
  });
  window.addEventListener("semasacare:invoicesUpdated", loadData);
  window.addEventListener("semasacare:paymentsUpdated", loadData);

  guardAdmin();
  updateProfile();
  loadData();
})();
