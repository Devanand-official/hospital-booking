/* ==========================================
   SEMASACARE - DOCTOR RADIOLOGY HISTORY
   Reads completed reports from:
   semasacareRadiologyResults
========================================== */

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const REQUEST_KEY = "semasacareRadiologyRequests";
    const RESULTS_KEY = "semasacareRadiologyResults";

    const currentUser = window.SemasaAuth?.getCurrentUser?.();
    if (!currentUser || currentUser.role !== "doctor") return;

    const doctorId = String(currentUser.id ?? "").trim();
    const doctorEmail = String(currentUser.email || "").trim().toLowerCase();

    const elements = {
        count: document.getElementById("doctorRadiologyRequestCount"),
        search: document.getElementById("doctorRadiologySearch"),
        filter: document.getElementById("doctorRadiologyStatusFilter"),
        table: document.getElementById("doctorRadiologyHistoryBody"),
        modal: document.getElementById("doctorRadiologyReportModal"),
        reportContent: document.getElementById("doctorRadiologyReportContent"),
        close: document.getElementById("closeDoctorRadiologyReport"),
        closeButton: document.getElementById("closeDoctorRadiologyReportBtn"),
        print: document.getElementById("printDoctorRadiologyReport")
    };

    if (!elements.table) return;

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

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function normalize(value) {
        return String(value ?? "").trim().toLowerCase();
    }

    function belongsToDoctor(record) {
        const recordDoctorId = String(record.doctorId ?? "").trim();
        const recordDoctorEmail = normalize(record.doctorEmail);
        return Boolean(
            (doctorId && recordDoctorId && recordDoctorId === doctorId) ||
            (doctorEmail && recordDoctorEmail && recordDoctorEmail === doctorEmail)
        );
    }

    function getPatientKey(record) {
        if (record.patientId) return `id:${String(record.patientId).trim()}`;
        if (record.patientEmail) return `email:${normalize(record.patientEmail)}`;
        return `name:${normalize(record.patientName)}`;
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
        return record.examination ||
            record.examinationType ||
            record.scanName ||
            record.procedureName ||
            record.testName ||
            (Array.isArray(record.examinations) ? record.examinations.join(", ") : "") ||
            "Imaging Examination";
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
            day: "2-digit", month: "short", year: "numeric"
        });
    }

    function formatDateTime(value) {
        if (!value) return "N/A";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return formatDate(value);
        return date.toLocaleString("en-IN", {
            day: "2-digit", month: "short", year: "numeric",
            hour: "2-digit", minute: "2-digit"
        });
    }

    function getRequestStatus(record) {
        const value = normalize(record.status).replace(/[_-]+/g, " ");
        if (/cancel|reject/.test(value)) return "cancelled";
        if (/complete|released|verified|finalized/.test(value)) return "completed";
        if (/progress|scanning|imaging|performing/.test(value)) return "progress";
        if (/schedule|booked|accepted|confirmed/.test(value)) return "scheduled";
        return "pending";
    }

    // Drafts are deliberately excluded. Only submitted/completed reports
    // from the Radiology Results module are visible to the doctor.
    function isSubmittedResult(result) {
        const status = normalize(result.status);
        return ["completed", "released", "verified", "finalized"].includes(status) ||
            Boolean(result.releasedAt || result.verifiedAt || result.finalizedAt);
    }

    function getDoctorRequests() {
        return readStorage(REQUEST_KEY)
            .filter(belongsToDoctor)
            .sort((a, b) =>
                String(b.requestDate || b.createdAt || "")
                    .localeCompare(String(a.requestDate || a.createdAt || ""))
            );
    }

    function getMatchingResults(request) {
        const requestId = getRequestId(request);
        const results = readStorage(RESULTS_KEY).filter(result => {
            if (!result || !isSubmittedResult(result)) return false;

            const resultRequestId = getResultRequestId(result);
            const hasRequestReference = Boolean(resultRequestId && requestId);
            const requestMatches = hasRequestReference
                ? resultRequestId === requestId
                : samePatient(result, request) &&
                normalize(getExamination(result)) === normalize(getExamination(request));

            if (!requestMatches || !samePatient(result, request)) return false;

            // If the result carries doctor ownership, it must agree with this doctor.
            // If those fields are absent, the exact doctor-owned request link is used.
            const resultHasDoctor = Boolean(
                String(result.doctorId ?? "").trim() || normalize(result.doctorEmail)
            );
            return !resultHasDoctor || belongsToDoctor(result);
        });

        return results.sort((a, b) =>
            new Date(b.completedAt || b.updatedAt || b.createdAt || 0) -
            new Date(a.completedAt || a.updatedAt || a.createdAt || 0)
        );
    }

    function renderHistory() {
        const search = elements.search?.value.trim().toLowerCase() || "";
        const selectedStatus = elements.filter?.value || "all";

        const requests = getDoctorRequests().filter(request => {
            const searchable = [
                getRequestId(request),
                request.patientName,
                request.patientId,
                getExamination(request)
            ].join(" ").toLowerCase();

            return (!search || searchable.includes(search)) &&
                (selectedStatus === "all" || getRequestStatus(request) === selectedStatus);
        });

        if (elements.count) {
            elements.count.textContent =
                `${requests.length} Request${requests.length === 1 ? "" : "s"}`;
        }

        if (!requests.length) {
            elements.table.innerHTML = `
                <tr><td colspan="7" class="empty-message">No radiology requests found.</td></tr>
            `;
            return;
        }

        elements.table.innerHTML = requests.map(request => {
            const reports = getMatchingResults(request);
            const status = getRequestStatus(request);
            const priority = String(request.priority || "Routine");
            const reportActions = reports.length
                ? reports.map((report, index) => {
                    const reportId = String(report.resultId || report.id || "");
                    const label = reports.length > 1
                        ? `View ${escapeHTML(getExamination(report))}`
                        : "View Report";
                    return `
                        <button type="button"
                            class="medical-view-btn"
                            data-report-id="${escapeHTML(reportId)}">
                            <i class="fas fa-eye"></i> ${label}
                        </button>
                    `;
                }).join(" ")
                : `<span class="radiology-report-pending">Not Released</span>`;

            return `
                <tr>
                    <td><strong>${escapeHTML(getRequestId(request) || "N/A")}</strong></td>
                    <td>${escapeHTML(request.patientName || "Unknown Patient")}</td>
                    <td>${escapeHTML(getExamination(request))}</td>
                    <td>${escapeHTML(formatDate(
                request.requestDate || request.requestedAt || request.createdAt
            ))}</td>
                    <td>${escapeHTML(priority)}</td>
                    <td>
                        <span class="lab-status-badge ${escapeHTML(status)}">
                            ${escapeHTML(status === "progress" ? "In Progress" :
                status.charAt(0).toUpperCase() + status.slice(1))}
                        </span>
                    </td>
                    <td>${reportActions}</td>
                </tr>
            `;
        }).join("");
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
            ["Additional Notes", report.notes]
        ];

        elements.reportContent.innerHTML = fields.map(([label, value]) => `
            <div class="doctor-radiology-report-field">
                <span>${escapeHTML(label)}</span>
                <p>${escapeHTML(value || "N/A")}</p>
            </div>
        `).join("");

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
            ["Additional Notes", report.notes]
        ];

        printWindow.document.write(`
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <title>Radiology Report - ${escapeHTML(report.resultId || report.id)}</title>
                <style>
                    body { font-family: Arial, sans-serif; margin: 35px; color: #183b4a; }
                    h1 { color: #087f78; border-bottom: 2px solid #087f78; padding-bottom: 12px; }
                    .field { margin: 18px 0; page-break-inside: avoid; }
                    .field strong { display: block; color: #087f78; margin-bottom: 5px; }
                    .field p { white-space: pre-wrap; line-height: 1.6; margin: 0; }
                    @page { size: A4; margin: 15mm; }
                </style>
            </head>
            <body>
                <h1>SemasaCare - Radiology Report</h1>
                ${fields.map(([label, value]) => `
                    <div class="field">
                        <strong>${escapeHTML(label)}</strong>
                        <p>${escapeHTML(value || "N/A")}</p>
                    </div>
                `).join("")}
                <hr>
                <small>SemasaCare Hospital Management System</small>
            </body>
            </html>
        `);

        printWindow.document.close();
        printWindow.focus();
        printWindow.setTimeout(() => printWindow.print(), 500);
    }

    elements.table.addEventListener("click", event => {
        const button = event.target.closest("[data-report-id]");
        if (!button) return;

        const reportId = button.dataset.reportId;
        const requestOwnedReports = getDoctorRequests().flatMap(getMatchingResults);
        const report = requestOwnedReports.find(item =>
            String(item.resultId || item.id || "") === reportId
        );

        if (report) openReport(report);
    });

    elements.search?.addEventListener("input", renderHistory);
    elements.filter?.addEventListener("change", renderHistory);
    elements.close?.addEventListener("click", closeReport);
    elements.closeButton?.addEventListener("click", closeReport);
    elements.print?.addEventListener("click", printReport);

    elements.modal?.addEventListener("click", event => {
        if (event.target === elements.modal) closeReport();
    });

    window.addEventListener("storage", event => {
        if (!event.key || event.key === REQUEST_KEY || event.key === RESULTS_KEY) {
            renderHistory();
        }
    });

    window.addEventListener("semasacare:radiologyRequestsUpdated", renderHistory);
    window.addEventListener("semasacare:radiologyResultsUpdated", renderHistory);

    renderHistory();
});
