/* =====================================================
   SEMASACARE - ADMIN LABORATORY MONITORING
   Read-only Admin Module
===================================================== */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  // =================================================
  // 1. AUTHENTICATION AND ADMIN ACCESS
  // =================================================

  const auth = window.SemasaAuth;
  const currentUser = auth?.getCurrentUser?.();

  if (!currentUser || String(currentUser.role).toLowerCase() !== "admin") {
    window.location.href = "../login.html";
    return;
  }

  const adminName = currentUser.name || "Hospital Admin";

  document.getElementById("adminName").textContent = adminName;
  document.getElementById("sidebarAdminName").textContent = adminName;

  // =================================================
  // 2. STORAGE KEYS
  // =================================================

  const STORAGE = {
    requests: "semasacareLabRequests",
    samples: "semasacareLabSamples",
    results: "semasacareLabResults",
    reports: "semasacareLabReports",
  };

  let labData = {
    requests: [],
    samples: [],
    results: [],
    reports: [],
  };

  // =================================================
  // 3. COMMON HELPERS
  // =================================================

  const $ = (id) => document.getElementById(id);

  function readStorage(key) {
    try {
      const data = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error(`Error reading ${key}:`, error);
      return [];
    }
  }

  function getValue(record, fields, fallback = "—") {
    if (!record) return fallback;

    for (const field of fields) {
      const value = record[field];

      if (value !== undefined && value !== null && value !== "") {
        return value;
      }
    }

    return fallback;
  }

  function text(value) {
    if (value === null || value === undefined || value === "") {
      return "—";
    }

    return String(value);
  }

  function escapeHTML(value) {
    return text(value).replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );
  }

  function normalize(value) {
    return text(value).trim().toLowerCase();
  }

  function formatDate(value) {
    if (!value || value === "—") return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return text(value);
    }

    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function formatDateOnly(value) {
    if (!value || value === "—") return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return text(value);
    }

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function emptyRow(columns, message) {
    return `
            <tr>
                <td colspan="${columns}" class="empty-message">
                    ${escapeHTML(message)}
                </td>
            </tr>
        `;
  }

  function matchesSearch(record, fields, query) {
    if (!query) return true;

    const searchText = fields
      .map((field) => normalize(record[field]))
      .join(" ");

    return searchText.includes(normalize(query));
  }

  // =================================================
  // 4. STATUS BADGES
  // =================================================

  function getStatusClass(status) {
    const value = normalize(status);

    if (value.includes("cancel")) return "cancelled";

    if (
      value.includes("await") ||
      value === "pending" ||
      value === "requested" ||
      value === "draft"
    ) {
      return value === "draft" ? "draft" : "awaiting";
    }

    if (value.includes("collect") || value.includes("submit")) {
      return value.includes("submit") ? "submitted" : "collected";
    }

    if (
      value.includes("complete") ||
      value.includes("verified") ||
      value.includes("release")
    ) {
      if (value.includes("release")) return "released";
      if (value.includes("verified")) return "verified";
      return "completed";
    }

    return "neutral";
  }

  function statusBadge(status) {
    const label = text(status);
    const className = getStatusClass(label);

    return `
            <span class="laboratory-status ${className}">
                ${escapeHTML(label)}
            </span>
        `;
  }

  // =================================================
  // 5. LOAD LABORATORY DATA
  // =================================================

  function loadData() {
    labData.requests = readStorage(STORAGE.requests);
    labData.samples = readStorage(STORAGE.samples);
    labData.results = readStorage(STORAGE.results);
    labData.reports = readStorage(STORAGE.reports);

    console.log("ADMIN LAB DATA LOADED:", {
      requests: labData.requests.length,
      samples: labData.samples.length,
      results: labData.results.length,
      reports: labData.reports.length,
      resultRecords: labData.results,
    });

    renderDashboard();
    renderRequests();
    renderSamples();
    renderResults();
    renderReports();
    renderTechnicianActivity();

    $("lastUpdated").textContent =
      "Last updated: " + new Date().toLocaleString("en-IN");
  }

  // =================================================
  // 6. CURRENT DATE
  // =================================================

  function renderCurrentDate() {
    $("laboratoryCurrentDate").textContent = new Date().toLocaleDateString(
      "en-IN",
      {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      },
    );
  }

  // =================================================
  // 7. DASHBOARD STATISTICS
  // =================================================

  function renderDashboard() {
    const requests = labData.requests;
    const samples = labData.samples;
    const reports = labData.reports;

    const awaiting = requests.filter((request) => {
      const status = normalize(request.status);

      return (
        status.includes("await") ||
        status === "pending" ||
        status === "requested"
      );
    }).length;

    const inProgress = samples.filter((sample) => {
      const status = normalize(sample.processingStatus);

      return (
        status === "in progress" ||
        status === "in-progress" ||
        status === "processing"
      );
    }).length;

    const released = reports.filter(
      (report) => normalize(report.status) === "released",
    ).length;

    $("totalRequests").textContent = requests.length;
    $("awaitingSamples").textContent = awaiting;
    $("samplesCollected").textContent = samples.length;
    $("testsInProgress").textContent = inProgress;
    $("releasedReports").textContent = released;
  }

  // =================================================
  // 8. LABORATORY REQUESTS
  // =================================================

  function renderRequests() {
    const body = $("requestsTableBody");
    const query = $("requestSearch").value;
    const filter = normalize($("resultStatusFilter").value || "all");

    const filtered = labData.requests.filter((request) => {
      const searchMatch = matchesSearch(
        request,
        [
          "requestId",
          "id",
          "patientId",
          "patientName",
          "doctorId",
          "doctorName",
          "testName",
          "test",
          "status",
        ],
        query,
      );

      const status = normalize(request.status);

      let statusMatch = true;

      if (filter === "awaiting") {
        statusMatch =
          status.includes("await") ||
          status === "pending" ||
          status === "requested";
      } else if (filter === "collected") {
        statusMatch = status.includes("collect");
      } else if (filter === "released") {
        statusMatch = status.includes("release");
      } else if (filter === "cancelled") {
        statusMatch = status.includes("cancel");
      }

      return searchMatch && statusMatch;
    });

    $("requestCount").textContent = `Showing ${filtered.length} requests`;

    if (!filtered.length) {
      body.innerHTML = emptyRow(7, "No laboratory requests found.");
      return;
    }

    body.innerHTML = filtered
      .map((request) => {
        const id = getValue(request, ["requestId", "id"]);
        const patient = getValue(request, ["patientName", "patientId"]);
        const test = getValue(request, ["testName", "test"]);
        const doctor = getValue(request, ["doctorName", "doctorId"]);
        const date = getValue(request, ["requestDate", "createdAt", "date"]);
        const status = getValue(request, ["status"]);

        return `
                <tr>
                    <td>${escapeHTML(id)}</td>
                    <td>${escapeHTML(patient)}</td>
                    <td>${escapeHTML(test)}</td>
                    <td>${escapeHTML(doctor)}</td>
                    <td>${escapeHTML(formatDateOnly(date))}</td>
                    <td>${statusBadge(status)}</td>
                    <td>
                        <button class="laboratory-view-btn"
                            data-type="request"
                            data-id="${escapeHTML(id)}">
                            <i class="fas fa-eye"></i> View
                        </button>
                    </td>
                </tr>
            `;
      })
      .join("");
  }

  // =================================================
  // 9. SAMPLE COLLECTION AND PROCESSING
  // =================================================

  function renderSamples() {
    const body = $("samplesTableBody");
    const query = $("sampleSearch").value;
    const filter = normalize($("sampleStatusFilter").value);

    const filtered = labData.samples.filter((sample) => {
      const searchMatch = matchesSearch(
        sample,
        [
          "sampleId",
          "requestId",
          "patientId",
          "patientName",
          "testName",
          "specimenType",
          "collectedBy",
          "processingStatus",
        ],
        query,
      );

      const status = normalize(sample.processingStatus);

      let statusMatch = true;

      if (filter === "completed") {
        statusMatch = status === "completed";
      } else if (filter === "in progress") {
        statusMatch =
          status === "in progress" ||
          status === "in-progress" ||
          status === "processing";
      }

      return searchMatch && statusMatch;
    });

    $("sampleCount").textContent = `Showing ${filtered.length} samples`;

    if (!filtered.length) {
      body.innerHTML = emptyRow(7, "No sample records found.");
      return;
    }

    body.innerHTML = filtered
      .map((sample) => {
        const sampleId = getValue(sample, ["sampleId"]);
        const requestId = getValue(sample, ["requestId"]);
        const patient = getValue(sample, ["patientName", "patientId"]);
        const test = getValue(sample, ["testName"]);
        const specimen = getValue(sample, ["specimenType"]);
        const collectedBy = getValue(sample, ["collectedBy"]);
        const processing = getValue(sample, ["processingStatus"]);

        return `
                <tr>
                    <td>${escapeHTML(sampleId)}</td>
                    <td>${escapeHTML(requestId)}</td>
                    <td>${escapeHTML(patient)}</td>
                    <td>${escapeHTML(test)}</td>
                    <td>${escapeHTML(specimen)}</td>
                    <td>${escapeHTML(collectedBy)}</td>
                    <td>${statusBadge(processing)}</td>
                </tr>
            `;
      })
      .join("");
  }

  // =================================================
  // 10. LABORATORY RESULTS
  // =================================================

  function renderResults() {
    const body = $("resultsTableBody");
    const query = $("resultSearch").value.trim().toLowerCase();
    const filter = $("resultStatusFilter").value;

    console.log("RESULT FILTER:", filter);

    const filtered = labData.results.filter((result) => {
      const searchMatch = matchesSearch(
        result,
        [
          "resultId",
          "sampleId",
          "requestId",
          "patientId",
          "patientName",
          "doctorName",
          "testName",
          "resultValue",
          "enteredBy",
          "status",
        ],
        query,
      );

      const statusMatch =
        filter === "all" || normalize(result.status) === normalize(filter);

      return searchMatch && statusMatch;
    });

    console.log("FILTERED RESULTS:", filtered);

    $("resultCount").textContent = `Showing ${filtered.length} results`;

    if (!filtered.length) {
      body.innerHTML = emptyRow(8, "No laboratory results found.");
      return;
    }

    // Keep your existing result row rendering code below this point.

    body.innerHTML = filtered
      .map((result) => {
        const id = getValue(result, ["resultId"]);
        const patient = getValue(result, ["patientName", "patientId"]);
        const test = getValue(result, ["testName"]);
        const value = getValue(result, ["resultValue"]);
        const flag = getValue(result, ["flag"]);
        const enteredBy = getValue(result, ["enteredBy"]);
        const status = getValue(result, ["status"]);

        return `
                <tr>
                    <td>${escapeHTML(id)}</td>
                    <td>${escapeHTML(patient)}</td>
                    <td>${escapeHTML(test)}</td>
                    <td>${escapeHTML(value)}</td>
                    <td>${escapeHTML(flag)}</td>
                    <td>${escapeHTML(enteredBy)}</td>
                    <td>${statusBadge(status)}</td>
                    <td>
                        <button class="laboratory-view-btn"
                            data-type="result"
                            data-id="${escapeHTML(id)}">
                            <i class="fas fa-eye"></i> View
                        </button>
                    </td>
                </tr>
            `;
      })
      .join("");
  }

  // =================================================
  // 11. RELEASED REPORTS
  // =================================================

  function renderReports() {
    const body = $("reportsTableBody");
    const query = $("reportSearch").value;

    const filtered = labData.reports.filter((report) =>
      matchesSearch(
        report,
        [
          "reportId",
          "resultId",
          "sampleId",
          "requestId",
          "patientId",
          "patientName",
          "doctorName",
          "testName",
          "verifiedBy",
          "releasedBy",
          "status",
        ],
        query,
      ),
    );

    $("reportCount").textContent = `Showing ${filtered.length} reports`;

    if (!filtered.length) {
      body.innerHTML = emptyRow(7, "No released reports found.");
      return;
    }

    body.innerHTML = filtered
      .map((report) => {
        const id = getValue(report, ["reportId"]);
        const patient = getValue(report, ["patientName", "patientId"]);
        const test = getValue(report, ["testName"]);
        const verifiedBy = getValue(report, ["verifiedBy"]);
        const releasedBy = getValue(report, ["releasedBy"]);
        const releasedAt = getValue(report, ["releasedAt"]);

        return `
                <tr>
                    <td>${escapeHTML(id)}</td>
                    <td>${escapeHTML(patient)}</td>
                    <td>${escapeHTML(test)}</td>
                    <td>${escapeHTML(verifiedBy)}</td>
                    <td>${escapeHTML(releasedBy)}</td>
                    <td>${escapeHTML(formatDate(releasedAt))}</td>
                    <td>
                        <button class="laboratory-view-btn"
                            data-type="report"
                            data-id="${escapeHTML(id)}">
                            <i class="fas fa-eye"></i> View
                        </button>
                    </td>
                </tr>
            `;
      })
      .join("");
  }

  // =================================================
  // 12. TECHNICIAN ACTIVITY
  // =================================================

  function renderTechnicianActivity() {
    const body = $("technicianTableBody");
    const activity = new Map();

    function recordActivity(name, type) {
      if (!name || name === "—") return;

      const key = text(name);

      if (!activity.has(key)) {
        activity.set(key, {
          name: key,
          samples: 0,
          results: 0,
          reports: 0,
        });
      }

      activity.get(key)[type]++;
    }

    labData.samples.forEach((sample) => {
      recordActivity(sample.collectedBy, "samples");
    });

    labData.results.forEach((result) => {
      recordActivity(result.enteredBy, "results");
    });

    labData.reports.forEach((report) => {
      recordActivity(report.verifiedBy, "reports");
    });

    const staff = Array.from(activity.values());

    if (!staff.length) {
      body.innerHTML = emptyRow(4, "No recorded technician activity found.");
      return;
    }

    body.innerHTML = staff
      .map(
        (person) => `
            <tr>
                <td>${escapeHTML(person.name)}</td>
                <td>${person.samples}</td>
                <td>${person.results}</td>
                <td>${person.reports}</td>
            </tr>
        `,
      )
      .join("");
  }

  // =================================================
  // 13. DETAILS MODAL
  // =================================================

  const modal = $("detailsModal");

  function detailItem(label, value, full = false) {
    return `
            <div class="laboratory-detail-item ${full ? "full" : ""}">
                <span>${escapeHTML(label)}</span>
                <strong>${escapeHTML(value)}</strong>
            </div>
        `;
  }

  function showDetails(type, record) {
    if (!record) return;

    let title = "Laboratory Details";
    let subtitle = "";
    let html = "";

    if (type === "request") {
      title = "Laboratory Request Details";
      subtitle = text(getValue(record, ["requestId", "id"]));

      html = `
                <div class="laboratory-detail-grid">
                    ${detailItem("Request ID", getValue(record, ["requestId", "id"]))}
                    ${detailItem("Patient ID", getValue(record, ["patientId"]))}
                    ${detailItem("Patient Name", getValue(record, ["patientName"]))}
                    ${detailItem("Doctor", getValue(record, ["doctorName"]))}
                    ${detailItem("Doctor ID", getValue(record, ["doctorId"]))}
                    ${detailItem("Test", getValue(record, ["testName", "test"]))}
                    ${detailItem("Request Date", formatDate(getValue(record, ["requestDate", "createdAt", "date"])))}
                    ${detailItem("Status", getValue(record, ["status"]))}
                    ${detailItem("Priority", getValue(record, ["priority"]))}
                    ${detailItem("Sample ID", getValue(record, ["sampleId"]))}
                    ${detailItem("Sample Count", getValue(record, ["sampleCount"]))}
                    ${detailItem("Report ID", getValue(record, ["reportId"]))}
                    ${detailItem("Reason / Notes", getValue(record, ["reason", "notes"]), true)}
                </div>
            `;
    }

    if (type === "result") {
      title = "Laboratory Result Details";
      subtitle = text(getValue(record, ["resultId"]));

      html = `
                <div class="laboratory-detail-grid">
                    ${detailItem("Result ID", getValue(record, ["resultId"]))}
                    ${detailItem("Sample ID", getValue(record, ["sampleId"]))}
                    ${detailItem("Request ID", getValue(record, ["requestId"]))}
                    ${detailItem("Patient ID", getValue(record, ["patientId"]))}
                    ${detailItem("Patient Name", getValue(record, ["patientName"]))}
                    ${detailItem("Doctor", getValue(record, ["doctorName"]))}
                    ${detailItem("Test", getValue(record, ["testName"]))}
                    ${detailItem("Specimen", getValue(record, ["specimenType"]))}
                    ${detailItem("Result Value", getValue(record, ["resultValue"]))}
                    ${detailItem("Unit", getValue(record, ["unit"]))}
                    ${detailItem("Reference Range", getValue(record, ["referenceRange"]))}
                    ${detailItem("Flag", getValue(record, ["flag"]))}
                    ${detailItem("Status", getValue(record, ["status"]))}
                    ${detailItem("Entered By", getValue(record, ["enteredBy"]))}
                    ${detailItem("Entered At", formatDate(getValue(record, ["createdAt", "updatedAt"])))}
                    ${detailItem("Remarks", getValue(record, ["remarks"]), true)}
                </div>
            `;
    }

    if (type === "report") {
      title = "Released Laboratory Report";
      subtitle = text(getValue(record, ["reportId"]));

      html = `
                <div class="laboratory-detail-grid">
                    ${detailItem("Report ID", getValue(record, ["reportId"]))}
                    ${detailItem("Result ID", getValue(record, ["resultId"]))}
                    ${detailItem("Sample ID", getValue(record, ["sampleId"]))}
                    ${detailItem("Request ID", getValue(record, ["requestId"]))}
                    ${detailItem("Patient ID", getValue(record, ["patientId"]))}
                    ${detailItem("Patient Name", getValue(record, ["patientName"]))}
                    ${detailItem("Doctor", getValue(record, ["doctorName"]))}
                    ${detailItem("Test", getValue(record, ["testName"]))}
                    ${detailItem("Specimen", getValue(record, ["specimenType"]))}
                    ${detailItem("Result", getValue(record, ["resultValue"]))}
                    ${detailItem("Unit", getValue(record, ["unit"]))}
                    ${detailItem("Reference Range", getValue(record, ["referenceRange"]))}
                    ${detailItem("Flag", getValue(record, ["flag"]))}
                    ${detailItem("Verified By", getValue(record, ["verifiedBy"]))}
                    ${detailItem("Verified At", formatDate(getValue(record, ["verifiedAt"])))}
                    ${detailItem("Released By", getValue(record, ["releasedBy"]))}
                    ${detailItem("Released At", formatDate(getValue(record, ["releasedAt"])))}
                    ${detailItem("Status", getValue(record, ["status"]))}
                    ${detailItem("Remarks", getValue(record, ["remarks"]), true)}
                </div>
            `;
    }

    $("modalTitle").textContent = title;
    $("modalSubtitle").textContent = subtitle;
    $("modalBody").innerHTML = html;

    modal.classList.add("show");
  }

  function closeModal() {
    modal.classList.remove("show");
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-type][data-id]");
    if (!button) return;

    const type = button.dataset.type;
    const id = button.dataset.id;

    const collections = {
      request: {
        data: labData.requests,
        fields: ["requestId", "id"],
      },
      result: {
        data: labData.results,
        fields: ["resultId"],
      },
      report: {
        data: labData.reports,
        fields: ["reportId"],
      },
    };

    const collection = collections[type];
    if (!collection) return;

    const record = collection.data.find((item) =>
      collection.fields.some((field) => text(item[field]) === id),
    );

    showDetails(type, record);
  });

  $("closeModalBtn").addEventListener("click", closeModal);
  $("modalDoneBtn").addEventListener("click", closeModal);

  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModal();
  });

  // =================================================
  // 14. SEARCH AND FILTER EVENTS
  // =================================================

  $("requestSearch").addEventListener("input", renderRequests);
  $("requestStatusFilter").addEventListener("change", renderRequests);

  $("sampleSearch").addEventListener("input", renderSamples);
  $("sampleStatusFilter").addEventListener("change", renderSamples);

  $("resultSearch").addEventListener("input", renderResults);
  $("resultStatusFilter").addEventListener("change", renderResults);

  $("reportSearch").addEventListener("input", renderReports);

  // =================================================
  // 15. REFRESH
  // =================================================

  $("refreshBtn").addEventListener("click", loadData);

  // Update when another tab modifies Laboratory data.
  window.addEventListener("storage", (event) => {
    if (!event.key || Object.values(STORAGE).includes(event.key)) {
      loadData();
    }
  });

  // Update when Laboratory modules dispatch custom events.
  [
    "labRequestsUpdated",
    "labSamplesUpdated",
    "labResultsUpdated",
    "labReportsUpdated",
  ].forEach((eventName) => {
    window.addEventListener(eventName, loadData);
  });

  // =================================================
  // 16. MOBILE SIDEBAR
  // =================================================

  const sidebar = $("sidebar");
  const menuToggle = $("menuToggle");

  menuToggle.addEventListener("click", () => {
    sidebar.classList.toggle("active");
  });

  // Close sidebar after selecting a navigation link on mobile.
  sidebar.querySelectorAll(".menu-item").forEach((link) => {
    link.addEventListener("click", () => {
      if (window.innerWidth <= 850) {
        sidebar.classList.remove("active");
      }
    });
  });

  // Close sidebar when clicking outside it on mobile.
  document.addEventListener("click", (event) => {
    if (
      window.innerWidth <= 850 &&
      sidebar.classList.contains("active") &&
      !sidebar.contains(event.target) &&
      !menuToggle.contains(event.target)
    ) {
      sidebar.classList.remove("active");
    }
  });

  // =================================================
  // 17. LOGOUT
  // =================================================

  $("logoutBtn").addEventListener("click", () => {
    auth.logout();
  });

  // =================================================
  // 18. INITIALIZE
  // =================================================

  renderCurrentDate();
  loadData();
});
