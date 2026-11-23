
/* ==========================================
   SEMASACARE - DOCTOR RADIOLOGY HISTORY
========================================== */

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const REQUEST_KEY = "semasacareRadiologyRequests";
    const REPORT_KEY = "semasacareRadiologyReports";

    const currentUser = SemasaAuth?.getCurrentUser?.();

    if (!currentUser || currentUser.role !== "doctor") return;

    const doctorId = String(currentUser.id ?? "");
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

    let activeReport = null;

    function readStorage(key) {
        try {
            const data = JSON.parse(localStorage.getItem(key) || "[]");
            return Array.isArray(data) ? data : [];
        } catch (error) {
            console.error("Radiology history storage error:", key, error);
            return [];
        }
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function belongsToDoctor(record) {
        const recordDoctorId = String(record.doctorId ?? "");
        const recordDoctorEmail = String(record.doctorEmail || "")
            .trim().toLowerCase();

        return (
            (doctorId && recordDoctorId === doctorId) ||
            (doctorEmail && recordDoctorEmail === doctorEmail)
        );
    }

    function getPatientKey(record) {
        if (record.patientId) return "id:" + String(record.patientId);

        if (record.patientEmail) {
            return "email:" + String(record.patientEmail).trim().toLowerCase();
        }

        return "name:" + String(record.patientName || "").trim().toLowerCase();
    }

    function getRequestId(request) {
        return String(request.requestId || request.id || "N/A");
    }

    function getExamination(record) {
        return record.examination ||
            record.examinationType ||
            record.scanName ||
            record.testName ||
            (Array.isArray(record.examinations)
                ? record.examinations.join(", ")
                : "") ||
            "Imaging Examination";
    }

    function formatDate(value) {
        if (!value) return "N/A";

        const text = String(value);
        let date;

        if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
            const [year, month, day] = text.split("-").map(Number);
            date = new Date(year, month - 1, day);
        } else {
            date = new Date(text);
        }

        if (Number.isNaN(date.getTime())) return "N/A";

        return date.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    function getStatus(record) {
        const value = String(record.status || "Pending")
            .trim()
            .toLowerCase()
            .replace(/[_-]+/g, " ");

        if (/cancel|reject/.test(value)) return "cancelled";
        if (/complete|released|verified|finalized/.test(value)) return "completed";
        if (/progress|scanning|imaging|performing/.test(value)) return "progress";
        if (/schedule|booked|accepted|confirmed/.test(value)) return "scheduled";

        return "pending";
    }

    function isReleased(report) {
        const status = String(report.status || report.reportStatus || "")
            .trim()
            .toLowerCase();

        return (
            ["released", "verified", "finalized", "completed"].includes(status) ||
            Boolean(report.releasedAt || report.verifiedAt || report.finalizedAt)
        );
    }

    function getDoctorRequests() {
        return readStorage(REQUEST_KEY)
            .filter(belongsToDoctor)
            .sort((a, b) =>
                String(b.requestDate || b.createdAt || "")
                    .localeCompare(String(a.requestDate || a.createdAt || ""))
            );
    }

    function getMatchingReport(request) {
        const requestId = getRequestId(request);
        const patientKey = getPatientKey(request);

        return readStorage(REPORT_KEY).find(report => {
            const reportRequestId = String(
                report.requestId || report.radiologyRequestId || ""
            );

            const sameRequest = reportRequestId
                ? reportRequestId === requestId
                : (
                    getPatientKey(report) === patientKey &&
                    String(getExamination(report)).toLowerCase() ===
                    String(getExamination(request)).toLowerCase()
                );

            return sameRequest &&
                getPatientKey(report) === patientKey &&
                belongsToDoctor(report) &&
                isReleased(report);
        }) || null;
    }

    function renderHistory() {
        if (!elements.table) return;

        const search = elements.search?.value.trim().toLowerCase() || "";
        const selectedStatus = elements.filter?.value || "all";

        const requests = getDoctorRequests().filter(request => {
            const content = [
                getRequestId(request),
                request.patientName,
                getExamination(request)
            ].join(" ").toLowerCase();

            return (
                (!search || content.includes(search)) &&
                (selectedStatus === "all" || getStatus(request) === selectedStatus)
            );
        });

        if (elements.count) {
            elements.count.textContent =
                `${requests.length} Request${requests.length === 1 ? "" : "s"}`;
        }

        if (!requests.length) {
            elements.table.innerHTML = `
                <tr>
                    <td colspan="7" class="empty-message">
                        No radiology requests found.
                    </td>
                </tr>
            `;
            return;
        }

        elements.table.innerHTML = requests.map(request => {
            const report = getMatchingReport(request);
            const status = getStatus(request);
            const priority = String(request.priority || "Routine");

            return `
                <tr>
                    <td><strong>${escapeHTML(getRequestId(request))}</strong></td>
                    <td>${escapeHTML(request.patientName || "Unknown Patient")}</td>
                    <td>${escapeHTML(getExamination(request))}</td>
                    <td>${escapeHTML(formatDate(
                request.requestDate || request.requestedAt || request.createdAt
            ))}</td>
                    <td>${escapeHTML(priority)}</td>
                    <td>
                        <span class="lab-status-badge ${status}">
                            ${escapeHTML(status === "progress" ? "In Progress" :
                status.charAt(0).toUpperCase() + status.slice(1))}
                        </span>
                    </td>
                    <td>
                        ${report
                    ? `<button type="button"
                                    class="medical-view-btn"
                                    data-report-id="${escapeHTML(report.reportId || report.id)}">
                                    <i class="fas fa-eye"></i> View Report
                                   </button>`
                    : `<span class="radiology-report-pending">
                                    Not Released
                                   </span>`
                }
                    </td>
                </tr>
            `;
        }).join("");
    }

    function openReport(report) {
        activeReport = report;

        const fields = [
            ["Report ID", report.reportId || report.id],
            ["Patient", report.patientName],
            ["Patient ID", report.patientId],
            ["Examination", getExamination(report)],
            ["Doctor", report.doctorName],
            ["Report Date", formatDate(
                report.releasedAt || report.updatedAt || report.createdAt
            )],
            ["Reviewer", report.reviewerName],
            ["Findings", report.findings],
            ["Impression", report.impression],
            ["Recommendations", report.recommendations],
            ["Report Summary", report.content]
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
        elements.modal.classList.remove("show");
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
            ["Patient Name", report.patientName],
            ["Patient ID", report.patientId],
            ["Examination", getExamination(report)],
            ["Doctor", report.doctorName],
            ["Report Date", formatDate(report.releasedAt || report.createdAt)],
            ["Reviewer", report.reviewerName],
            ["Findings", report.findings],
            ["Impression", report.impression],
            ["Recommendations", report.recommendations],
            ["Report Summary", report.content]
        ];

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Radiology Report</title>
                <style>
                    body { font-family: Arial, sans-serif; margin: 35px; color: #183b4a; }
                    h1 { color: #087f78; border-bottom: 2px solid #087f78; padding-bottom: 12px; }
                    .field { margin: 18px 0; page-break-inside: avoid; }
                    .field strong { display: block; color: #087f78; margin-bottom: 5px; }
                    .field p { white-space: pre-wrap; line-height: 1.6; }
                    @page { size: A4; margin: 15mm; }
                </style>
            </head>
            <body>
                <h1>SemasaCare - Radiology Report</h1>
                <p>Report ID: ${escapeHTML(report.reportId || report.id)}</p>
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
        printWindow.setTimeout(() => printWindow.print(), 700);
    }

    elements.table?.addEventListener("click", event => {
        const button = event.target.closest("[data-report-id]");
        if (!button) return;

        const reportId = button.dataset.reportId;

        const report = readStorage(REPORT_KEY).find(item =>
            String(item.reportId || item.id) === reportId &&
            belongsToDoctor(item) &&
            isReleased(item)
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

    // Refresh when another page updates radiology data.
    window.addEventListener("storage", event => {
        if (
            !event.key ||
            event.key === REQUEST_KEY ||
            event.key === REPORT_KEY
        ) {
            renderHistory();
        }
    });

    window.addEventListener(
        "semasacare:radiologyRequestsUpdated",
        renderHistory
    );

    window.addEventListener(
        "semasacare:radiologyReportsUpdated",
        renderHistory
    );

    renderHistory();
});
