
/* ==========================================
   SemasaCare - Doctor Appointment Management
========================================== */

document.addEventListener("DOMContentLoaded", () => {

    // =====================================
    // 1. AUTHENTICATION
    // =====================================

    const currentUser = SemasaAuth.getCurrentUser();

    if (!currentUser) {
        window.location.href = "../login.html";
        return;
    }

    if (currentUser.role !== "doctor") {
        const dashboardPaths = {
            admin: "../admin-dashboard.html",
            receptionist: "../dashboards/receptionist-dashboard.html",
            patient: "../patient-dashboard.html",
            pharmacist: "../pharmacist-dashboard.html",
            laboratory: "../laboratory-dashboard.html",
            accountant: "../accountant-dashboard.html"
        };

        window.location.href =
            dashboardPaths[currentUser.role] || "../login.html";

        return;
    }

    // =====================================
    // 2. HTML ELEMENTS
    // =====================================

    const doctorName = document.getElementById("doctorName");
    const headerName = document.getElementById("headerName");
    const currentDate = document.getElementById("currentDate");

    const tableBody = document.getElementById("appointmentsTableBody");

    const searchPatient = document.getElementById("searchPatient");
    const dateRangeFilter = document.getElementById("dateRangeFilter");
    const customDateFilters = document.getElementById("customDateFilters");
    const startDateFilter = document.getElementById("startDateFilter");
    const endDateFilter = document.getElementById("endDateFilter");
    const statusFilter = document.getElementById("statusFilter");
    const resetFilters = document.getElementById("resetFilters");

    const totalAppointments = document.getElementById("totalAppointments");
    const pendingAppointments = document.getElementById("pendingAppointments");
    const completedAppointments = document.getElementById("completedAppointments");
    const cancelledAppointments = document.getElementById("cancelledAppointments");
    const showingCount = document.getElementById("showingCount");

    // =====================================
    // 3. DOCTOR INFORMATION
    // =====================================

    const name = currentUser.name || "Doctor";

    if (doctorName) doctorName.textContent = name;
    if (headerName) headerName.textContent = name;

    if (currentDate) {
        currentDate.textContent = new Date().toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    }

    // =====================================
    // 4. LOAD APPOINTMENTS
    // =====================================

    function getAppointments() {
        try {
            const data = JSON.parse(
                localStorage.getItem("semasacareAppointments") || "[]"
            );

            return Array.isArray(data) ? data : [];

        } catch (error) {
            console.error("Unable to load appointments:", error);
            return [];
        }
    }

    function saveAppointments(appointments) {
        try {
            localStorage.setItem(
                "semasacareAppointments",
                JSON.stringify(appointments)
            );

            return true;

        } catch (error) {
            console.error("Unable to save appointments:", error);
            alert("Unable to update appointment.");
            return false;
        }
    }

    // =====================================
    // 5. MATCH LOGGED-IN DOCTOR
    // =====================================

    function getDoctorAppointments() {
        const appointments = getAppointments();

        const doctorId = String(currentUser.id ?? "");

        const doctorEmail = String(currentUser.email || "")
            .trim()
            .toLowerCase();

        return appointments.filter((appointment) => {

            const appointmentDoctorId =
                String(appointment.doctorId ?? "");

            const appointmentDoctorEmail =
                String(appointment.doctorEmail || "")
                    .trim()
                    .toLowerCase();

            return (
                (doctorId && appointmentDoctorId === doctorId) ||
                (doctorEmail && appointmentDoctorEmail === doctorEmail)
            );
        });
    }

    // =====================================
    // FIND PATIENT FOR AN APPOINTMENT
    // =====================================

    function getPatientForAppointment(appointment) {
        try {
            const patients = JSON.parse(
                localStorage.getItem("semasacarePatients") || "[]"
            );

            if (!Array.isArray(patients)) return null;

            const appointmentPatientId = String(
                appointment.patientId || ""
            ).trim().toLowerCase();

            const appointmentEmail = String(
                appointment.patientEmail || appointment.email || ""
            ).trim().toLowerCase();

            const appointmentPhone = String(
                appointment.patientPhone || appointment.phone || ""
            ).trim();

            const appointmentName = String(
                appointment.patientName || ""
            ).trim().toLowerCase();

            const patient = patients.find((item) => {

                const patientId = String(
                    item.patientId || item.id || ""
                ).trim().toLowerCase();

                const patientEmail = String(
                    item.email || ""
                ).trim().toLowerCase();

                const patientPhone = String(
                    item.phone || item.mobile || ""
                ).trim();

                const patientName = String(
                    item.name || item.fullName || ""
                ).trim().toLowerCase();

                return (
                    (appointmentPatientId &&
                        patientId === appointmentPatientId) ||
                    (appointmentEmail &&
                        patientEmail === appointmentEmail) ||
                    (appointmentPhone &&
                        patientPhone === appointmentPhone) ||
                    (appointmentName &&
                        patientName === appointmentName)
                );
            });

            if (!patient) return null;

            const patientKey = String(
                patient.id ||
                patient.patientId ||
                patient.email ||
                patient.phone ||
                patient.name ||
                ""
            ).trim().toLowerCase();

            return {
                patient,
                patientKey
            };

        } catch (error) {
            console.error("Unable to find appointment patient:", error);
            return null;
        }
    }

    // =====================================
    // 6. DATE FORMATTING
    // =====================================

    function normalizeDate(value) {
        const date = String(value || "").trim();

        // YYYY-MM-DD
        if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(date)) {
            const [year, month, day] = date.split("-").map(Number);

            return [
                year,
                String(month).padStart(2, "0"),
                String(day).padStart(2, "0")
            ].join("-");
        }

        // DD-MM-YYYY or DD/MM/YYYY
        if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(date)) {
            const [day, month, year] = date.split(/[-/]/).map(Number);

            return [
                year,
                String(month).padStart(2, "0"),
                String(day).padStart(2, "0")
            ].join("-");
        }

        return "";
    }

    function getLocalDateString(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function getSelectedDateRange() {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const todayString = getLocalDateString(today);
        const selectedRange = dateRangeFilter?.value || "today";

        let startDate = new Date(today);
        let endDate = new Date(today);

        switch (selectedRange) {
            case "yesterday":
                startDate.setDate(startDate.getDate() - 1);
                endDate = new Date(startDate);
                break;

            case "last7days":
                startDate.setDate(startDate.getDate() - 6);
                break;

            case "last30days":
                startDate.setDate(startDate.getDate() - 29);
                break;

            case "thisMonth":
                startDate = new Date(
                    today.getFullYear(),
                    today.getMonth(),
                    1
                );
                break;

            case "lastMonth":
                startDate = new Date(
                    today.getFullYear(),
                    today.getMonth() - 1,
                    1
                );

                endDate = new Date(
                    today.getFullYear(),
                    today.getMonth(),
                    0
                );
                break;

            case "custom": {
                const from = startDateFilter?.value || "";
                const to = endDateFilter?.value || "";

                if (!from || !to || from > to) {
                    return null;
                }

                return {
                    start: from,
                    end: to
                };
            }

            case "today":
            default:
                break;
        }

        return {
            start: getLocalDateString(startDate),
            end: getLocalDateString(endDate)
        };
    }

    function getAppointmentsInSelectedRange(appointments) {
        const range = getSelectedDateRange();

        if (!range) return [];

        return appointments.filter((appointment) => {
            const appointmentDate = normalizeDate(appointment.date);

            return (
                appointmentDate &&
                appointmentDate >= range.start &&
                appointmentDate <= range.end
            );
        });
    }

    function getTodayDateString() {

        const today = new Date();

        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, "0");
        const day = String(today.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }


    function formatDate(value) {
        const normalized = normalizeDate(value);

        if (!normalized) return value || "N/A";

        const [year, month, day] = normalized.split("-").map(Number);

        return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    // =====================================
    // 7. APPOINTMENT DATE AND TIME SORTING
    // =====================================

    function getAppointmentTimestamp(appointment) {

        const date = normalizeDate(appointment.date);

        if (!date) return Number.MAX_SAFE_INTEGER;

        const time = String(appointment.time || "").trim();

        let hours = 0;
        let minutes = 0;

        const match = time.match(
            /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i
        );

        if (match) {
            hours = Number(match[1]);
            minutes = Number(match[2]);

            const period = match[3]?.toUpperCase();

            if (period === "PM" && hours < 12) {
                hours += 12;
            }

            if (period === "AM" && hours === 12) {
                hours = 0;
            }
        }

        const [year, month, day] = date.split("-").map(Number);

        return new Date(
            year,
            month - 1,
            day,
            hours,
            minutes
        ).getTime();
    }

    // =====================================
    // 8. STATUS BADGE
    // =====================================

    function createStatusBadge(status) {

        const badge = document.createElement("span");

        const safeStatus = String(status || "Pending");

        badge.className = "doctor-appointment-status";

        const normalized = safeStatus.toLowerCase();

        const statusClasses = {
            pending: "pending",
            "checked in": "checked-in",
            "in consultation": "in-consultation",
            "awaiting results": "awaiting-results",
            "result review": "result-review",
            "awaiting pharmacy": "awaiting-pharmacy",
            completed: "completed",
            cancelled: "cancelled",
            "no show": "no-show",
        };

        badge.classList.add(
            statusClasses[normalized] || "pending"
        );

        badge.textContent = safeStatus;

        return badge;
    }

    // =====================================
    // 9. UPDATE STATISTICS
    // =====================================


    function updateStatistics(appointments) {

        const rangeAppointments =
            getAppointmentsInSelectedRange(appointments);

        if (totalAppointments) {
            totalAppointments.textContent = rangeAppointments.length;
        }

        if (pendingAppointments) {
            pendingAppointments.textContent =
                rangeAppointments.filter(item =>
                    String(item.status || "Pending")
                        .trim()
                        .toLowerCase() === "pending"
                ).length;
        }

        if (completedAppointments) {
            completedAppointments.textContent =
                rangeAppointments.filter(item =>
                    String(item.status || "")
                        .trim()
                        .toLowerCase() === "completed"
                ).length;
        }

        if (cancelledAppointments) {
            cancelledAppointments.textContent =
                rangeAppointments.filter(item =>
                    String(item.status || "")
                        .trim()
                        .toLowerCase() === "cancelled"
                ).length;
        }
    }

    // =====================================
    // 10. RENDER APPOINTMENT TABLE
    // =====================================

    function renderAppointments() {

        if (!tableBody || !searchPatient ||
            !dateRangeFilter || !statusFilter || !showingCount) {
            console.error("Appointment table elements are missing.");
            return;
        }

        const appointments = getDoctorAppointments();

        const searchText = searchPatient.value.trim().toLowerCase();

        // Default to today's date if no date is selected
        const selectedRange = getSelectedDateRange();

        const selectedStatus = statusFilter.value;

        const filteredAppointments = appointments.filter((appointment) => {

            const patientName = String(
                appointment.patientName || ""
            ).toLowerCase();

            const appointmentDate = normalizeDate(appointment.date);

            const appointmentStatus = String(
                appointment.status || "Pending"
            );

            const matchesSearch = patientName.includes(searchText);

            const matchesDate = selectedRange
                ? (
                    appointmentDate >= selectedRange.start &&
                    appointmentDate <= selectedRange.end
                )
                : false;

            const matchesStatus =
                selectedStatus === "all" ||
                appointmentStatus.toLowerCase() ===
                selectedStatus.toLowerCase();

            return matchesSearch && matchesDate && matchesStatus;
        });

        // SORT BY DATE AND TIME - EARLIEST FIRST
        filteredAppointments.sort((a, b) => {
            return (
                getAppointmentTimestamp(a) -
                getAppointmentTimestamp(b)
            );
        });

        tableBody.replaceChildren();

        showingCount.textContent = filteredAppointments.length;

        if (filteredAppointments.length === 0) {

            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 7;
            cell.className = "empty-message";

            cell.textContent =
                appointments.length === 0
                    ? "No appointments assigned to you yet."
                    : "No appointments match your filters.";

            row.appendChild(cell);
            tableBody.appendChild(row);

            return;
        }

        filteredAppointments.forEach((appointment) => {

            const row = document.createElement("tr");

            const values = [
                appointment.id || "N/A",
                appointment.patientName || "N/A",
                appointment.phone || "N/A",
                formatDate(appointment.date),
                appointment.time || "N/A"
            ];

            values.forEach((value) => {

                const cell = document.createElement("td");

                cell.textContent = value;

                row.appendChild(cell);
            });

            // STATUS
            const statusCell = document.createElement("td");

            statusCell.appendChild(
                createStatusBadge(appointment.status)
            );

            row.appendChild(statusCell);

            // =====================================
            // ACTION - VIEW PATIENT
            // =====================================

            const actionCell = document.createElement("td");

            const viewButton = document.createElement("button");

            viewButton.type = "button";
            viewButton.className = "appointment-action-btn";
            viewButton.innerHTML = `
    <i class="fas fa-eye"></i>
    View Patient
`;

            viewButton.addEventListener("click", () => {

                const patientData = getPatientForAppointment(appointment);

                if (!patientData) {
                    alert("Patient record not found. Please check the patient registration.");
                    return;
                }

                const patient = patientData.patient;

                const selectedPatient = {
                    patientId: patient.patientId || patient.id || "",
                    patientKey: patientData.patientKey,
                    patientEmail: patient.email || "",
                    patientPhone: patient.phone || patient.mobile || "",
                    patientName: patient.name || patient.fullName || ""
                };

                sessionStorage.setItem(
                    "semasacareSelectedConsultationPatient",
                    JSON.stringify(selectedPatient)
                );

                window.location.href = "medical-records.html";
            });

            actionCell.appendChild(viewButton);
            row.appendChild(actionCell);

            tableBody.appendChild(row);
        });
    }

    // =====================================
    // 11. UPDATE APPOINTMENT STATUS
    // =====================================

    // function updateAppointmentStatus(appointmentId, newStatus) {

    //     const appointments = getAppointments();

    //     const appointment = appointments.find(
    //         (item) => String(item.id) === String(appointmentId)
    //     );

    //     if (!appointment) {
    //         alert("Appointment not found.");
    //         return;
    //     }

    //     const belongsToDoctor =
    //         String(appointment.doctorId ?? "") ===
    //         String(currentUser.id ?? "") ||
    //         String(appointment.doctorEmail || "").toLowerCase() ===
    //         String(currentUser.email || "").toLowerCase();

    //     if (!belongsToDoctor) {
    //         alert("You cannot update another doctor's appointment.");
    //         return;
    //     }

    //     const validStatuses = [
    //         "Pending",
    //         "Checked In",
    //         "In Consultation",
    //         "Completed",
    //         "Cancelled",
    //         "No Show"
    //     ];

    //     const matchedStatus = validStatuses.find(
    //         (status) => status.toLowerCase() === newStatus.toLowerCase()
    //     );

    //     if (!matchedStatus) {
    //         alert("Invalid appointment status.");
    //         return;
    //     }

    //     appointment.status = matchedStatus;

    //     if (saveAppointments(appointments)) {
    //         refreshDashboard();
    //     }
    // }

    // =====================================
    // 12. TABLE ACTION EVENTS
    // =====================================

    // if (tableBody) {
    //     tableBody.addEventListener("change", (event) => {

    //         const select = event.target.closest(
    //             ".appointment-status-select"
    //         );

    //         if (!select) return;

    //         updateAppointmentStatus(
    //             select.dataset.appointmentId,
    //             select.value
    //         );
    //     });
    // }

    // =====================================
    // 13. SEARCH AND FILTER EVENTS
    // =====================================

    searchPatient?.addEventListener("input", () => {
        renderAppointments();
    });

    dateRangeFilter?.addEventListener("change", () => {

        const isCustom = dateRangeFilter.value === "custom";

        if (customDateFilters) {
            customDateFilters.hidden = !isCustom;
        }

        if (isCustom) {
            const today = getLocalDateString(new Date());

            if (startDateFilter && !startDateFilter.value) {
                startDateFilter.value = today;
            }

            if (endDateFilter && !endDateFilter.value) {
                endDateFilter.value = today;
            }
        }

        refreshDashboard();
    });

    startDateFilter?.addEventListener("change", refreshDashboard);
    endDateFilter?.addEventListener("change", refreshDashboard);

    statusFilter?.addEventListener("change", renderAppointments);

    resetFilters?.addEventListener("click", () => {

        if (searchPatient) searchPatient.value = "";

        if (dateRangeFilter) {
            dateRangeFilter.value = "today";
        }

        if (startDateFilter) startDateFilter.value = "";
        if (endDateFilter) endDateFilter.value = "";

        if (customDateFilters) {
            customDateFilters.hidden = true;
        }

        if (statusFilter) {
            statusFilter.value = "all";
        }

        refreshDashboard();
    });


    // =====================================
    // 14. SIDEBAR
    // =====================================

    document.getElementById("menuToggle")?.addEventListener("click", () => {
        document.getElementById("sidebar")?.classList.toggle("active");
    });

    // =====================================
    // 15. LOGOUT
    // =====================================

    document.getElementById("logoutBtn")?.addEventListener("click", () => {

        localStorage.removeItem("semasacareSession");

        window.location.replace("../login.html");
    });

    // =====================================
    // 16. REFRESH DASHBOARD
    // =====================================

    function refreshDashboard() {

        const appointments = getDoctorAppointments();

        updateStatistics(appointments);

        renderAppointments();
    }

    // Refresh when appointments change in another browser tab
    window.addEventListener("storage", (event) => {

        if (event.key === "semasacareAppointments") {
            refreshDashboard();
        }
    });

    // =====================================
    // 17. INITIALIZE
    // =====================================

    // Set today's date by default
    // if (dateFilter) {
    //     dateFilter.value = getTodayDateString();
    // }

    if (dateRangeFilter) {
        dateRangeFilter.value = "today";
    }

    if (customDateFilters) {
        customDateFilters.hidden = true;
    }

    refreshDashboard();

});
