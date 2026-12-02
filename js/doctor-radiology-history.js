/* ==========================================
   SEMASACARE - DOCTOR RADIOLOGY HISTORY
   Fixed auth binding and visible diagnostics
   Reads completed reports from semasacareRadiologyResults
========================================== */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const REQUEST_KEY = "semasacareRadiologyRequests";
  const RESULTS_KEY = "semasacareRadiologyResults";

  const elements = {
    count: document.getElementById("doctorRadiologyRequestCount"),
    search: document.getElementById("doctorRadiologySearch"),
    filter: document.getElementById("doctorRadiologyStatusFilter"),
    dateFrom: document.getElementById("doctorRadiologyDateFrom"),
    dateTo: document.getElementById("doctorRadiologyDateTo"),
    dateRange: document.getElementById("doctorRadiologyDateRange"),
    customRange: document.getElementById("doctorRadiologyCustomRange"),
    dateApply: document.getElementById("doctorRadiologyDateApply"),
    table: document.getElementById("doctorRadiologyHistoryBody"),
    modal: document.getElementById("doctorRadiologyReportModal"),
    reportContent: document.getElementById("doctorRadiologyReportContent"),
    close: document.getElementById("closeDoctorRadiologyReport"),
    closeButton: document.getElementById("closeDoctorRadiologyReportBtn"),
    print: document.getElementById("printDoctorRadiologyReport"),
  };

  function showMessage(message) {
    if (elements.table) {
      elements.table.innerHTML = `<tr><td colspan="7" class="empty-message">${escapeHTML(message)}</td></tr>`;
    }
    if (elements.count) elements.count.textContent = "0 Requests";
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
          "'": "&#039;",
        })[character],
    );
  }

  if (!elements.table) {
    console.error(
      "Doctor Radiology History: table body #doctorRadiologyHistoryBody was not found.",
    );
    return;
  }

  // Use the global binding pattern used by the other SemasaCare modules.
  // A top-level `const SemasaAuth` is not necessarily exposed as window.SemasaAuth.
  let currentUser = null;
  try {
    if (
      typeof SemasaAuth !== "undefined" &&
      typeof SemasaAuth.getCurrentUser === "function"
    ) {
      currentUser = SemasaAuth.getCurrentUser();
    } else if (window.SemasaAuth?.getCurrentUser) {
      currentUser = window.SemasaAuth.getCurrentUser();
    }
  } catch (error) {
    console.error(
      "Doctor Radiology History: authentication lookup failed.",
      error,
    );
    showMessage(
      "Unable to read your login session. Please refresh and sign in again.",
    );
    return;
  }

  if (!currentUser) {
    console.error(
      "Doctor Radiology History: no current user was returned by SemasaAuth.",
    );
    showMessage(
      "Login session not found. Please sign in again, then reopen Medical Records.",
    );
    return;
  }

  if (
    String(currentUser.role || "")
      .trim()
      .toLowerCase() !== "doctor"
  ) {
    console.error(
      "Doctor Radiology History: expected doctor role; received:",
      currentUser.role,
    );
    showMessage("This section is available to doctor accounts only.");
    return;
  }

  const doctorId = String(currentUser.id ?? "").trim();
  const doctorEmail = String(currentUser.email || "")
    .trim()
    .toLowerCase();
  let activeReport = null;

  function readStorage(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error("Radiology history storage error:", key, error);
      return [];
    }
  }

  function normalize(value) {
    return String(value ?? "")
      .trim()
      .toLowerCase();
  }

  function belongsToDoctor(record) {
    const recordDoctorId = String(record.doctorId ?? "").trim();
    const recordDoctorEmail = normalize(record.doctorEmail);
    return Boolean(
      (doctorId && recordDoctorId && recordDoctorId === doctorId) ||
      (doctorEmail && recordDoctorEmail && recordDoctorEmail === doctorEmail),
    );
  }

  function samePatient(a, b) {
    const aId = String(a.patientId ?? "").trim();
    const bId = String(b.patientId ?? "").trim();
    if (aId && bId) return aId === bId;

    const aEmail = normalize(a.patientEmail);
    const bEmail = normalize(b.patientEmail);
    if (aEmail && bEmail) return aEmail === bEmail;

    return normalize(a.patientName) === normalize(b.patientName);
  }

  function getRequestId(request) {
    return String(request.requestId || request.id || "");
  }

  function getResultRequestId(result) {
    return String(result.requestId || result.radiologyRequestId || "");
  }

  function getExamination(record) {
    const direct =
      record.examination ||
      record.examinationType ||
      record.scanName ||
      record.procedureName ||
      record.testName;
    if (direct)
      return typeof direct === "object"
        ? String(
            direct.name ||
              direct.label ||
              direct.examinationName ||
              "Imaging Examination",
          )
        : String(direct);

    const list = record.examinations || record.examinationItems;
    if (Array.isArray(list)) {
      return list
        .map((item) =>
          typeof item === "string"
            ? item
            : String(
                item?.name ||
                  item?.examinationName ||
                  item?.label ||
                  "Imaging Examination",
              ),
        )
        .join(", ");
    }
    return "Imaging Examination";
  }

  function formatDate(value) {
    if (!value) return "N/A";
    const raw = String(value);
    let date;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [year, month, day] = raw.split("-").map(Number);
      date = new Date(year, month - 1, day);
    } else {
      date = new Date(raw);
    }
    if (Number.isNaN(date.getTime())) return "N/A";
    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function formatDateTime(value) {
    if (!value) return "N/A";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return formatDate(value);
    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function getRequestStatus(record, matchingResults = []) {
    const requestStatus = normalize(record.status).replace(/[_-]+/g, " ");

    // A linked final result takes precedence over a stale request status.
    // "Completed" in the Radiology Results module means the result is ready
    // for the Doctor to review; no releasedAt field is required in this flow.
    if (
      matchingResults.some((result) => {
        const resultStatus = normalize(result.status);
        return (
          ["released", "verified", "finalized"].includes(resultStatus) ||
          Boolean(result.releasedAt || result.verifiedAt || result.finalizedAt)
        );
      }) ||
      /report released|released report/.test(requestStatus)
    ) {
      return "released";
    }

    if (
      matchingResults.some((result) => normalize(result.status) === "completed")
    ) {
      return "completed";
    }

    if (/reject/.test(requestStatus)) return "rejected";
    if (/cancel/.test(requestStatus)) return "cancelled";
    if (/complete|completed/.test(requestStatus)) return "completed";
    if (/progress|scanning|imaging|performing|in progress/.test(requestStatus))
      return "progress";
    if (/schedule|booked|confirmed/.test(requestStatus)) return "scheduled";
    if (/accept/.test(requestStatus)) return "accepted";
    if (/pending|submit|requested/.test(requestStatus)) return "pending";

    return "pending";
  }

  function getRequestStatusLabel(status) {
    const labels = {
      pending: "Pending",
      accepted: "Accepted",
      scheduled: "Scheduled",
      progress: "In Progress",
      completed: "Completed",
      released: "Report Released",
      cancelled: "Cancelled",
      rejected: "Rejected",
    };
    return labels[status] || "Pending";
  }

  function isSubmittedResult(result) {
    const status = normalize(result.status);
    return (
      ["completed", "released", "verified", "finalized"].includes(status) ||
      Boolean(result.releasedAt || result.verifiedAt || result.finalizedAt)
    );
  }

  function getLocalDateKey(value) {
    if (!value) return "";
    const raw = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return "";

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getDateRange(preset) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayKey = getLocalDateKey(today);
    let from = "";
    let to = todayKey;

    switch (preset) {
      case "today":
        from = todayKey;
        break;
      case "last7": {
        const start = new Date(today);
        start.setDate(start.getDate() - 6);
        from = getLocalDateKey(start);
        break;
      }
      case "thisMonth": {
        const start = new Date(today.getFullYear(), today.getMonth(), 1);
        from = getLocalDateKey(start);
        break;
      }
      case "lastMonth": {
        const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const end = new Date(today.getFullYear(), today.getMonth(), 0);
        from = getLocalDateKey(start);
        to = getLocalDateKey(end);
        break;
      }
      case "custom":
        from = elements.dateFrom?.value || "";
        to = elements.dateTo?.value || "";
        break;
      case "all":
        from = "";
        to = "";
        break;
      default:
        from = todayKey;
    }
    return { from, to };
  }

  function isWithinDateRange(recordDate, fromDate, toDate) {
    const dateKey = getLocalDateKey(recordDate);
    if (!dateKey) return !fromDate && !toDate;
    if (fromDate && dateKey < fromDate) return false;
    if (toDate && dateKey > toDate) return false;
    return true;
  }

  function getDoctorRequests() {
    const all = readStorage(REQUEST_KEY);
    const owned = all.filter(belongsToDoctor);
    console.info("Doctor Radiology History:", {
      currentDoctorId: doctorId,
      currentDoctorEmail: doctorEmail,
      storedRequests: all.length,
      matchingDoctorRequests: owned.length,
      resultsStored: readStorage(RESULTS_KEY).length,
    });
    return owned.sort((a, b) =>
      String(b.requestDate || b.requestedAt || b.createdAt || "").localeCompare(
        String(a.requestDate || a.requestedAt || a.createdAt || ""),
      ),
    );
  }

  function getMatchingResults(request) {
    const requestId = getRequestId(request);
    return readStorage(RESULTS_KEY)
      .filter((result) => {
        if (!result || !isSubmittedResult(result)) return false;

        const resultRequestId = getResultRequestId(result);
        const hasExactRequestLink = Boolean(
          resultRequestId && requestId && resultRequestId === requestId,
        );

        const requestMatches =
          hasExactRequestLink ||
          (!resultRequestId &&
            samePatient(result, request) &&
            normalize(getExamination(result)) ===
              normalize(getExamination(request)));

        // When requestId matches exactly, patientId may legitimately be blank
        // in older Doctor-created requests. Do not hide that linked report.
        if (!requestMatches) return false;
        if (!hasExactRequestLink && !samePatient(result, request)) return false;

        const resultHasDoctor = Boolean(
          String(result.doctorId ?? "").trim() || normalize(result.doctorEmail),
        );
        return !resultHasDoctor || belongsToDoctor(result);
      })
      .sort(
        (a, b) =>
          new Date(b.completedAt || b.updatedAt || b.createdAt || 0) -
          new Date(a.completedAt || a.updatedAt || a.createdAt || 0),
      );
  }

  function renderHistory() {
    const search = elements.search?.value.trim().toLowerCase() || "";
    const selectedStatus = elements.filter?.value || "all";

    const requests = getDoctorRequests().filter((request) => {
      const searchable = [
        getRequestId(request),
        request.patientName,
        request.patientId,
        getExamination(request),
      ]
        .join(" ")
        .toLowerCase();
      const requestDate =
        request.requestDate || request.requestedAt || request.createdAt || "";
      const activeDateRange = getDateRange(
        elements.dateRange?.value || "today",
      );
      const matchesDate = isWithinDateRange(
        requestDate,
        activeDateRange.from,
        activeDateRange.to,
      );

      return (
        (!search || searchable.includes(search)) &&
        (selectedStatus === "all" ||
          getRequestStatus(request, getMatchingResults(request)) ===
            selectedStatus) &&
        matchesDate
      );
    });

    if (elements.count) {
      elements.count.textContent = `${requests.length} Request${requests.length === 1 ? "" : "s"}`;
    }

    if (!requests.length) {
      elements.table.innerHTML = `<tr><td colspan="7" class="empty-message">No radiology requests found for this doctor.</td></tr>`;
      return;
    }

    elements.table.innerHTML = requests
      .map((request) => {
        const reports = getMatchingResults(request);
        const status = getRequestStatus(request, reports);
        const reportActions = reports.length
          ? reports
              .map((report) => {
                const reportId = String(report.resultId || report.id || "");
                const label =
                  reports.length > 1
                    ? `View ${escapeHTML(getExamination(report))}`
                    : "View Report";
                return `<button type="button" class="medical-view-btn" data-report-id="${escapeHTML(reportId)}">
                        <i class="fas fa-eye"></i> ${label}
                    </button>`;
              })
              .join(" ")
          : `<span class="radiology-report-pending">Not Released</span>`;

        return `<tr>
                <td><strong>${escapeHTML(getRequestId(request) || "N/A")}</strong></td>
                <td>${escapeHTML(request.patientName || "Unknown Patient")}</td>
                <td>${escapeHTML(getExamination(request))}</td>
                <td>${escapeHTML(formatDate(request.requestDate || request.requestedAt || request.createdAt))}</td>
                <td>${escapeHTML(request.priority || "Routine")}</td>
                <td><span class="lab-status-badge ${escapeHTML(status)}">${escapeHTML(getRequestStatusLabel(status))}</span></td>
                <td>${reportActions}</td>
            </tr>`;
      })
      .join("");
  }

  function openReport(report) {
    if (!elements.modal || !elements.reportContent) return;
    activeReport = report;
    const fields = [
      ["Report ID", report.resultId || report.id],
      ["Schedule ID", report.scheduleId],
      ["Request ID", getResultRequestId(report)],
      ["Patient", report.patientName],
      ["Patient ID", report.patientId],
      ["Examination", getExamination(report)],
      ["Doctor", report.doctorName],
      ["Completed Date", formatDateTime(report.completedAt)],
      ["Report Updated", formatDateTime(report.updatedAt || report.createdAt)],
      ["Technician", report.technician || report.recordedBy],
      ["Findings", report.findings],
      ["Impression / Conclusion", report.impression],
      ["Recommendations", report.recommendations],
      ["Additional Notes", report.notes],
    ];
    elements.reportContent.innerHTML = fields
      .map(
        ([label, value]) => `
            <div class="doctor-radiology-report-field"><span>${escapeHTML(label)}</span><p>${escapeHTML(value || "N/A")}</p></div>
        `,
      )
      .join("");
    elements.modal.classList.add("show");
  }

  function closeReport() {
    elements.modal?.classList.remove("show");
    activeReport = null;
  }

  function printReport() {
    if (!activeReport) return;
    const report = activeReport;
    const printWindow = window.open("", "_blank", "width=900,height=750");
    if (!printWindow) {
      alert("Please allow pop-ups to print the report.");
      return;
    }
    const fields = [
      ["Report ID", report.resultId || report.id],
      ["Schedule ID", report.scheduleId],
      ["Request ID", getResultRequestId(report)],
      ["Patient Name", report.patientName],
      ["Patient ID", report.patientId],
      ["Examination", getExamination(report)],
      ["Doctor", report.doctorName],
      ["Completed Date", formatDateTime(report.completedAt)],
      ["Technician", report.technician || report.recordedBy],
      ["Findings", report.findings],
      ["Impression / Conclusion", report.impression],
      ["Recommendations", report.recommendations],
      ["Additional Notes", report.notes],
    ];
    printWindow.document
      .write(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Radiology Report</title>
            <style>body{font-family:Arial,sans-serif;margin:35px;color:#183b4a}h1{color:#087f78;border-bottom:2px solid #087f78;padding-bottom:12px}.field{margin:18px 0;page-break-inside:avoid}.field strong{display:block;color:#087f78;margin-bottom:5px}.field p{white-space:pre-wrap;line-height:1.6;margin:0}@page{size:A4;margin:15mm}</style>
            </head><body><h1>SemasaCare - Radiology Report</h1>${fields.map(([label, value]) => `<div class="field"><strong>${escapeHTML(label)}</strong><p>${escapeHTML(value || "N/A")}</p></div>`).join("")}<hr><small>SemasaCare Hospital Management System</small></body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.setTimeout(() => printWindow.print(), 500);
  }

  elements.table.addEventListener("click", (event) => {
    const button = event.target.closest("[data-report-id]");
    if (!button) return;
    const reportId = button.dataset.reportId;
    const report = getDoctorRequests()
      .flatMap(getMatchingResults)
      .find((item) => String(item.resultId || item.id || "") === reportId);
    if (report) openReport(report);
  });

  elements.search?.addEventListener("input", renderHistory);
  elements.filter?.addEventListener("change", renderHistory);
  elements.dateRange?.addEventListener("change", () => {
    const isCustom = elements.dateRange.value === "custom";
    elements.customRange?.classList.toggle("active", isCustom);
    renderHistory();
  });

  elements.dateApply?.addEventListener("click", () => {
    const from = elements.dateFrom?.value || "";
    const to = elements.dateTo?.value || "";
    if (!from || !to) {
      alert("Please select both From and To dates.");
      return;
    }
    if (from > to) {
      alert("From date cannot be later than To date.");
      return;
    }
    renderHistory();
  });
  elements.close?.addEventListener("click", closeReport);
  elements.closeButton?.addEventListener("click", closeReport);
  elements.print?.addEventListener("click", printReport);
  elements.modal?.addEventListener("click", (event) => {
    if (event.target === elements.modal) closeReport();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && elements.modal?.classList.contains("show")) {
      closeReport();
    }
  });

  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === REQUEST_KEY || event.key === RESULTS_KEY)
      renderHistory();
  });
  [
    "semasacare:radiologyRequestsUpdated",
    "radiologyRequestsUpdated",
    "semasacare:radiologyResultsUpdated",
    "radiologyResultsUpdated",
  ].forEach((eventName) => window.addEventListener(eventName, renderHistory));

  if (elements.dateRange) elements.dateRange.value = "today";
  elements.customRange?.classList.remove("active");
  renderHistory();
  console.log("Doctor Radiology History initialized.");
});
