/* ==========================================
   SEMASACARE - DOCTOR LAB REQUEST HISTORY
   Report matching fix:
   - Results are saved per sample, not per request.
   - Match by requestId first, then sampleId -> sample.requestId.
   - Do not reject a valid requestId match due to patient field formatting.
========================================== */

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const currentUser =
    typeof SemasaAuth !== "undefined"
      ? SemasaAuth.getCurrentUser()
      : window.SemasaAuth?.getCurrentUser?.();

  const historyBody = document.getElementById("doctorLabHistoryBody");
  const requestCount = document.getElementById("doctorLabRequestCount");
  const searchInput = document.getElementById("doctorLabSearch");
  const statusFilter = document.getElementById("doctorLabStatusFilter");

  const dateFromInput = document.getElementById("doctorLabDateFrom");
  const dateToInput = document.getElementById("doctorLabDateTo");

  const dateRangeSelect = document.getElementById("doctorLabDateRange");

  const customDateRange = document.getElementById("doctorLabCustomRange");

  const dateApplyButton = document.getElementById("doctorLabDateApply");

  const modal = document.getElementById("doctorLabReportModal");
  const modalContent = document.getElementById("doctorLabReportContent");
  const closeModal = document.getElementById("closeDoctorLabReport");
  const closeModalButton = document.getElementById("closeDoctorLabReportBtn");
  const printButton = document.getElementById("printDoctorLabReport");

  if (!historyBody) {
    console.error("Doctor Lab History: #doctorLabHistoryBody was not found.");
    return;
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  }

  function showMessage(message) {
    historyBody.innerHTML = `<tr><td colspan="7" class="empty-message">${escapeHTML(message)}</td></tr>`;
    if (requestCount) requestCount.textContent = "0 Requests";
  }

  if (
    !currentUser ||
    String(currentUser.role || "").toLowerCase() !== "doctor"
  ) {
    showMessage("Doctor login session not found. Please sign in again.");
    return;
  }

  const doctorId = String(currentUser.id ?? "").trim();
  const doctorEmail = String(currentUser.email || "")
    .trim()
    .toLowerCase();

  const REQUEST_KEY = "semasacareLabRequests";
  const SAMPLE_KEY = "semasacareLabSamples";
  const RESULT_KEY = "semasacareLabResults";

  let activeReport = null;

  function readArray(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error("Doctor Lab History: unable to read", key, error);
      return [];
    }
  }

  function normalize(value) {
    return String(value ?? "")
      .trim()
      .toLowerCase();
  }

  function firstValue(record, keys, fallback = "") {
    for (const key of keys) {
      const value = record?.[key];
      if (value !== undefined && value !== null && String(value).trim() !== "")
        return value;
    }
    return fallback;
  }

  function requestIdOf(record) {
    return String(
      firstValue(record, ["requestId", "labRequestId", "orderId", "id"]),
    ).trim();
  }

  function sampleIdOf(record) {
    return String(firstValue(record, ["sampleId", "id", "labSampleId"])).trim();
  }

  function belongsToDoctor(record) {
    const recordDoctorId = String(record?.doctorId ?? "").trim();
    const recordDoctorEmail = normalize(record?.doctorEmail);
    return Boolean(
      (doctorId && recordDoctorId && recordDoctorId === doctorId) ||
      (doctorEmail && recordDoctorEmail && recordDoctorEmail === doctorEmail),
    );
  }

  function getTestNames(request) {
    const tests = request.tests || request.testNames || request.investigations;
    if (Array.isArray(tests)) {
      return tests
        .map((test) =>
          typeof test === "string"
            ? test
            : firstValue(test, ["testName", "name", "label"], "Lab Test"),
        )
        .join(", ");
    }
    return String(
      firstValue(
        request,
        ["testName", "test", "investigation"],
        "Not specified",
      ),
    );
  }

  function getRequestStatus(status) {
    const value = normalize(status).replace(/[_-]+/g, " ");
    if (value.includes("cancel"))
      return { label: "Cancelled", className: "cancelled" };
    if (/complete|verified|released|finalized/.test(value))
      return { label: "Completed", className: "completed" };
    if (value.includes("process"))
      return { label: "Processing", className: "processing" };
    if (value.includes("collect") && !value.includes("await"))
      return { label: "Sample Collected", className: "collected" };
    if (/await|pending|accepted|requested|ordered/.test(value))
      return { label: "Awaiting Sample", className: "awaiting" };
    return { label: status || "Submitted", className: "neutral" };
  }

  function formatDate(value) {
    if (!value) return "—";
    const raw = String(value);
    let date;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [year, month, day] = raw.split("-").map(Number);
      date = new Date(year, month - 1, day);
    } else {
      date = new Date(raw);
    }
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function formatDateTime(value) {
    if (!value) return "—";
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

    let from = "";
    let to = getLocalDateKey(today);

    switch (preset) {
      case "today":
        from = to;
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
        from = dateFromInput?.value || "";
        to = dateToInput?.value || "";
        break;

      case "all":
        from = "";
        to = "";
        break;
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
    const all = readArray(REQUEST_KEY);
    const own = all.filter(belongsToDoctor);
    console.info("Doctor Lab History diagnostic:", {
      doctorId,
      doctorEmail,
      totalRequests: all.length,
      ownRequests: own.length,
      samples: readArray(SAMPLE_KEY).length,
      results: readArray(RESULT_KEY).length,
    });
    return own.sort(
      (a, b) =>
        new Date(b.requestedAt || b.createdAt || b.requestDate || 0) -
        new Date(a.requestedAt || a.createdAt || a.requestDate || 0),
    );
  }

  function getSubmittedResultsForRequest(request) {
    const requestId = requestIdOf(request);
    const samples = readArray(SAMPLE_KEY);
    const results = readArray(RESULT_KEY);

    return results
      .filter((result) => {
        // Lab workflow advances submitted results to Verified/Released.
        // These are final doctor-visible report states; Draft remains hidden.
        const resultStatus = normalize(result.status);
        const visibleReportStatuses = [
          "submitted",
          "verified",
          "completed",
          "released",
          "finalized",
        ];
        if (!result || !visibleReportStatuses.includes(resultStatus))
          return false;

        // Primary link: result writer copies requestId directly from its sample.
        const resultRequestId = String(
          result.requestId || result.labRequestId || "",
        ).trim();
        if (requestId && resultRequestId) {
          return resultRequestId === requestId;
        }

        // Fallback: resolve the request through the sample linked to the result.
        const resultSampleId = String(result.sampleId || "").trim();
        if (resultSampleId) {
          const sample = samples.find(
            (item) => sampleIdOf(item) === resultSampleId,
          );
          if (sample) {
            const sampleRequestId = requestIdOf(sample);
            if (requestId && sampleRequestId)
              return sampleRequestId === requestId;
          }
        }

        // Last-resort legacy fallback only when no request/sample link exists.
        // Patient identity alone is not used if the record has a conflicting ID.
        const resultPatientId = String(result.patientId || "").trim();
        const requestPatientId = String(request.patientId || "").trim();
        if (resultRequestId || resultSampleId) return false;
        return Boolean(
          resultPatientId &&
          requestPatientId &&
          resultPatientId === requestPatientId,
        );
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || 0) -
          new Date(a.updatedAt || a.createdAt || 0),
      );
  }

  function renderHistory() {
    const allRequests = getDoctorRequests();
    const search = searchInput?.value.trim().toLowerCase() || "";
    const selectedStatus = statusFilter?.value || "all";

    const filtered = allRequests.filter((request) => {
      const status = getRequestStatus(request.status);
      const searchable = [
        requestIdOf(request),
        request.patientName,
        request.patientId,
        getTestNames(request),
        request.priority,
        request.status,
      ]
        .join(" ")
        .toLowerCase();
      const requestDate = firstValue(
        request,
        ["requestDate", "requestedAt", "createdAt"],
        "",
      );
      const activeDateRange = getDateRange(dateRangeSelect?.value || "today");
      const matchesDate = isWithinDateRange(
        requestDate,
        activeDateRange.from,
        activeDateRange.to,
      );

      return (
        (!search || searchable.includes(search)) &&
        (selectedStatus === "all" || status.className === selectedStatus) &&
        matchesDate
      );
    });

    if (requestCount) {
      requestCount.textContent = `${filtered.length} Request${filtered.length === 1 ? "" : "s"}`;
    }

    if (!filtered.length) {
      historyBody.innerHTML = `<tr><td colspan="7" class="empty-message">${
        allRequests.length
          ? "No laboratory requests match your search or filter."
          : "No laboratory requests found for this doctor."
      }</td></tr>`;
      return;
    }

    historyBody.innerHTML = filtered
      .map((request) => {
        const status = getRequestStatus(request.status);
        const reports = getSubmittedResultsForRequest(request);
        const reportAction = reports.length
          ? reports
              .map((result, index) => {
                const id = String(result.resultId || "");
                const label =
                  reports.length > 1
                    ? `View ${escapeHTML(result.testName || `Report ${index + 1}`)}`
                    : "View Report";
                return `<button type="button" class="doctor-lab-report-btn" data-lab-result-id="${escapeHTML(id)}">${label}</button>`;
              })
              .join(" ")
          : `<span class="doctor-lab-report-pending">Not submitted</span>`;

        return `<tr>
                <td class="lab-primary-cell">${escapeHTML(requestIdOf(request) || "N/A")}</td>
                <td>${escapeHTML(request.patientName || "Unknown Patient")}</td>
                <td>${escapeHTML(getTestNames(request))}</td>
                <td>${escapeHTML(formatDate(request.requestDate || request.requestedAt || request.createdAt))}</td>
                <td>${escapeHTML(request.priority || "Routine")}</td>
                <td><span class="doctor-lab-status ${escapeHTML(status.className)}">${escapeHTML(status.label)}</span></td>
                <td>${reportAction}</td>
            </tr>`;
      })
      .join("");
  }

  function openReport(result) {
    if (!modal || !modalContent) {
      console.error("Doctor Lab History: report modal markup is missing.");
      return;
    }
    activeReport = result;

    const details = [
      ["Result ID", result.resultId],
      ["Request ID", result.requestId],
      ["Sample ID", result.sampleId],
      ["Patient", result.patientName],
      ["Patient ID", result.patientId],
      ["Test", result.testName],
      ["Specimen", result.specimenType],
      ["Result", [result.resultValue, result.unit].filter(Boolean).join(" ")],
      ["Reference Range", result.referenceRange],
      ["Flag", result.flag],
      ["Entered By", result.enteredBy],
      ["Result Date", formatDateTime(result.updatedAt || result.createdAt)],
    ];

    modalContent.innerHTML = `
            <div class="doctor-lab-report-summary">
                <p><strong>Patient:</strong> ${escapeHTML(result.patientName || "—")}</p>
                <p><strong>Patient ID:</strong> ${escapeHTML(result.patientId || "—")}</p>
                <p><strong>Request ID:</strong> ${escapeHTML(result.requestId || "—")}</p>
                <p><strong>Sample ID:</strong> ${escapeHTML(result.sampleId || "—")}</p>
            </div>
            <section class="doctor-lab-report-item">
                <h4>${escapeHTML(result.testName || "Laboratory Test Result")}</h4>
                <div class="doctor-lab-report-grid">
                    ${details
                      .slice(5)
                      .map(
                        ([label, value]) => `
                        <p><strong>${escapeHTML(label)}:</strong> ${escapeHTML(value || "—")}</p>
                    `,
                      )
                      .join("")}
                </div>
                <div class="doctor-lab-report-notes">
                    <strong>Remarks</strong>
                    <p>${escapeHTML(result.remarks || "No remarks recorded.")}</p>
                </div>
                <p class="doctor-lab-report-status">Status: ${escapeHTML(result.status || "Verified")}</p>
            </section>`;
    modal.classList.add("active");
    document.body.style.overflow = "hidden";
  }

  function closeReport() {
    modal?.classList.remove("active");
    document.body.style.overflow = "";
    activeReport = null;
  }

  function printReport() {
    if (!activeReport) return;
    const r = activeReport;
    const printWindow = window.open("", "_blank", "width=900,height=750");
    if (!printWindow) {
      alert("Please allow pop-ups to print the laboratory report.");
      return;
    }
    const fields = [
      ["Result ID", r.resultId],
      ["Request ID", r.requestId],
      ["Sample ID", r.sampleId],
      ["Patient", r.patientName],
      ["Patient ID", r.patientId],
      ["Test", r.testName],
      ["Specimen", r.specimenType],
      ["Result", [r.resultValue, r.unit].filter(Boolean).join(" ")],
      ["Reference Range", r.referenceRange],
      ["Flag", r.flag],
      ["Entered By", r.enteredBy],
      ["Result Date", formatDateTime(r.updatedAt || r.createdAt)],
      ["Remarks", r.remarks],
    ];
    printWindow.document
      .write(`<!doctype html><html><head><meta charset="utf-8"><title>Laboratory Report</title>
        <style>body{font:14px Arial,sans-serif;color:#183b4a;padding:28px}h1{color:#087f78;border-bottom:2px solid #087f78;padding-bottom:12px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px 24px}.field{padding:8px 0;border-bottom:1px solid #e5e7eb}.label{font-weight:bold;color:#526273}.value{margin-top:5px;white-space:pre-wrap}@page{size:A4;margin:15mm}</style>
        </head><body><h1>SemasaCare - Laboratory Report</h1><div class="grid">${fields.map(([k, v]) => `<div class="field"><div class="label">${escapeHTML(k)}</div><div class="value">${escapeHTML(v || "—")}</div></div>`).join("")}</div></body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  historyBody.addEventListener("click", (event) => {
    const button = event.target.closest("[data-lab-result-id]");
    if (!button) return;
    const resultId = button.dataset.labResultId;
    const result = getDoctorRequests()
      .flatMap(getSubmittedResultsForRequest)
      .find((item) => String(item.resultId || "") === resultId);
    if (result) openReport(result);
  });

  searchInput?.addEventListener("input", renderHistory);
  statusFilter?.addEventListener("change", renderHistory);
  dateRangeSelect?.addEventListener("change", () => {
    const isCustom = dateRangeSelect.value === "custom";
    customDateRange?.classList.toggle("active", isCustom);
    renderHistory();
  });

  dateApplyButton?.addEventListener("click", () => {
    const from = dateFromInput?.value || "";
    const to = dateToInput?.value || "";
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
  closeModal?.addEventListener("click", closeReport);
  closeModalButton?.addEventListener("click", closeReport);
  printButton?.addEventListener("click", printReport);
  modal?.addEventListener("click", (event) => {
    if (event.target === modal) closeReport();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal?.classList.contains("active"))
      closeReport();
  });

  window.addEventListener("storage", (event) => {
    if (!event.key || [REQUEST_KEY, SAMPLE_KEY, RESULT_KEY].includes(event.key))
      renderHistory();
  });
  ["semasacare:labRequestsUpdated", "labResultsUpdated"].forEach((name) =>
    window.addEventListener(name, renderHistory),
  );

  if (dateRangeSelect) dateRangeSelect.value = "today";
  if (customDateRange) customDateRange.classList.remove("active");
  renderHistory();
  console.log("Doctor Lab History report matching fix initialized.");
});
