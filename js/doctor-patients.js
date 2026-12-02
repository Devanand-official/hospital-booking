
/* ==========================================
   SEMASACARE - DOCTOR MY PATIENTS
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
        window.location.href = "../login.html";
        return;
    }

    // =====================================
    // 2. HTML ELEMENTS
    // =====================================

    const doctorName = document.getElementById("doctorName");
    const headerName = document.getElementById("headerName");

    const tableBody = document.getElementById("patientsTableBody");
    const searchInput = document.getElementById("searchPatient");

    const dateRangeFilter = document.getElementById("dateRangeFilter");
    const sortPatients = document.getElementById("sortPatients");

    const customDateFilters = document.getElementById("customDateFilters");
    const startDateFilter = document.getElementById("startDateFilter");
    const endDateFilter = document.getElementById("endDateFilter");

    const resetPatientFilters = document.getElementById(
        "resetPatientFilters"
    );

    const totalPatients = document.getElementById("totalPatients");
    const totalAppointments = document.getElementById("totalAppointments");

    const recordsCount = document.getElementById("recordsCount");

    const patientDetails = document.getElementById("patientDetails");
    const patientDetailsContent = document.getElementById(
        "patientDetailsContent"
    );

    const closeDetails = document.getElementById("closeDetails");

    // =====================================
    // 3. DOCTOR INFORMATION
    // =====================================

    const name = currentUser.name || "Doctor";

    if (doctorName) doctorName.textContent = name;
    if (headerName) headerName.textContent = name;

    // =====================================
    // 4. STORAGE FUNCTIONS
    // =====================================

    function getStorageData(key) {
        try {
            const data = JSON.parse(
                localStorage.getItem(key) || "[]"
            );

            return Array.isArray(data) ? data : [];

        } catch (error) {
            console.error("Unable to load " + key, error);
            return [];
        }
    }

    function getAppointments() {
        return getStorageData("semasacareAppointments");
    }

    function getPatients() {
        return getStorageData("semasacarePatients");
    }

    // =====================================
    // 5. DATE HELPERS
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

    function formatAppointmentDate(value) {
        const normalized = normalizeDate(value);

        if (!normalized) return value || "N/A";

        const [year, month, day] = normalized.split("-").map(Number);

        return new Date(year, month - 1, day).toLocaleDateString(
            "en-IN",
            {
                day: "numeric",
                month: "short",
                year: "numeric"
            }
        );
    }

    function getAppointmentTimestamp(appointment) {

        const date = normalizeDate(appointment.date);

        if (!date) return 0;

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
    // 6. DATE RANGE FILTER
    // =====================================

    function getSelectedDateRange() {

        const selectedRange = dateRangeFilter?.value || "allTime";

        if (selectedRange === "allTime") {
            return {
                start: null,
                end: null
            };
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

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

    // =====================================
    // 7. GET DOCTOR'S APPOINTMENTS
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
    // 8. GET ASSIGNED PATIENTS
    // =====================================

    function getAssignedPatients() {

        const appointments = getDoctorAppointments();
        const registeredPatients = getPatients();

        const patientMap = new Map();

        appointments.forEach((appointment) => {

            const patientId = String(
                appointment.patientId || ""
            ).trim();

            const patientEmail = String(
                appointment.patientEmail || appointment.email || ""
            ).trim().toLowerCase();

            const patientPhone = String(
                appointment.patientPhone || appointment.phone || ""
            ).trim();

            const appointmentPatientName = String(
                appointment.patientName || "Unknown Patient"
            ).trim();

            // Match using permanent patient ID first
            let patient = patientId
                ? registeredPatients.find((item) =>
                    String(item.id) === patientId ||
                    String(item.patientId) === patientId
                )
                : null;

            // Fallback: email
            if (!patient && patientEmail) {

                patient = registeredPatients.find((item) =>
                    String(item.email || "")
                        .trim()
                        .toLowerCase() === patientEmail
                );
            }

            // Fallback: phone and name
            if (!patient && patientPhone) {

                patient = registeredPatients.find((item) =>
                    String(item.phone || item.mobile || "").trim() ===
                    patientPhone &&
                    String(item.name || item.fullName || "")
                        .trim()
                        .toLowerCase() === appointmentPatientName.toLowerCase()
                );
            }

            // Stable patient grouping key
            const uniqueKey = patient
                ? String(patient.id || patient.patientId)
                : patientId
                    ? patientId
                    : patientEmail
                        ? "EMAIL:" + patientEmail
                        : patientPhone
                            ? "PHONE:" + patientPhone +
                            "|NAME:" + appointmentPatientName.toLowerCase()
                            : "APPOINTMENT:" + String(appointment.id || "");

            if (!patientMap.has(uniqueKey)) {

                patientMap.set(uniqueKey, {

                    id: patient?.id || patient?.patientId || patientId || "N/A",

                    name: patient?.name ||
                        patient?.fullName ||
                        appointmentPatientName,

                    email: patient?.email || patientEmail || "N/A",

                    phone: patient?.phone ||
                        patient?.mobile ||
                        patientPhone ||
                        "N/A",

                    gender: patient?.gender ||
                        appointment.patientGender ||
                        appointment.gender ||
                        "N/A",

                    dob: patient?.dob || "",

                    bloodGroup: patient?.bloodGroup || "N/A",

                    address: patient?.address || "N/A",

                    emergencyContact: patient?.emergencyContact || "N/A",

                    appointmentCount: 0,

                    appointments: []
                });
            }

            const patientRecord = patientMap.get(uniqueKey);

            patientRecord.appointmentCount += 1;
            patientRecord.appointments.push(appointment);
        });

        return Array.from(patientMap.values());
    }

    // =====================================
    // 9. FILTER PATIENT APPOINTMENTS
    // =====================================

    function getPatientsInSelectedRange() {

        const patients = getAssignedPatients();
        const selectedRange = getSelectedDateRange();

        if (!selectedRange) {
            return null;
        }

        return patients
            .map((patient) => {

                const matchingAppointments = patient.appointments.filter(
                    (appointment) => {

                        const appointmentDate = normalizeDate(
                            appointment.date
                        );

                        // All Time
                        if (!selectedRange.start && !selectedRange.end) {
                            return Boolean(appointmentDate);
                        }

                        return (
                            appointmentDate &&
                            appointmentDate >= selectedRange.start &&
                            appointmentDate <= selectedRange.end
                        );
                    }
                );

                if (matchingAppointments.length === 0) {
                    return null;
                }

                const sortedAppointments = [...matchingAppointments].sort(
                    (a, b) =>
                        getAppointmentTimestamp(b) -
                        getAppointmentTimestamp(a)
                );

                return {
                    ...patient,
                    appointments: sortedAppointments,
                    appointmentCount: sortedAppointments.length,
                    latestAppointment: sortedAppointments[0].date,
                    latestAppointmentTimestamp:
                        getAppointmentTimestamp(sortedAppointments[0])
                };
            })
            .filter(Boolean);
    }

    // =====================================
    // 10. SORT PATIENTS
    // =====================================

    function sortPatientList(patients) {

        const sortValue = sortPatients?.value || "newest";

        return [...patients].sort((a, b) => {

            switch (sortValue) {

                case "oldest":
                    return (
                        a.latestAppointmentTimestamp -
                        b.latestAppointmentTimestamp
                    );

                case "nameAsc":
                    return String(a.name || "").localeCompare(
                        String(b.name || ""),
                        undefined,
                        { sensitivity: "base" }
                    );

                case "nameDesc":
                    return String(b.name || "").localeCompare(
                        String(a.name || ""),
                        undefined,
                        { sensitivity: "base" }
                    );

                case "mostAppointments":
                    return (
                        b.appointmentCount - a.appointmentCount ||
                        b.latestAppointmentTimestamp -
                        a.latestAppointmentTimestamp
                    );

                case "leastAppointments":
                    return (
                        a.appointmentCount - b.appointmentCount ||
                        b.latestAppointmentTimestamp -
                        a.latestAppointmentTimestamp
                    );

                case "newest":
                default:
                    return (
                        b.latestAppointmentTimestamp -
                        a.latestAppointmentTimestamp
                    );
            }
        });
    }

    // =====================================
    // 11. DISPLAY PATIENTS
    // =====================================

    function displayPatients(searchTerm = "") {

        if (!tableBody) return;

        const patientsInRange = getPatientsInSelectedRange();

        tableBody.replaceChildren();

        // Invalid custom date range
        if (patientsInRange === null) {

            totalPatients.textContent = "0";
            totalAppointments.textContent = "0";

            recordsCount.textContent = "Select a valid date range";

            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 8;
            cell.className = "empty-message";
            cell.textContent =
                "Please select valid From and To dates.";

            row.appendChild(cell);
            tableBody.appendChild(row);

            return;
        }

        // Update statistics based on date range, not search
        totalPatients.textContent = patientsInRange.length;

        totalAppointments.textContent = patientsInRange.reduce(
            (total, patient) => total + patient.appointmentCount,
            0
        );

        // Search
        const searchText = String(searchTerm || "")
            .trim()
            .toLowerCase();

        const searchedPatients = patientsInRange.filter((patient) => {

            return (
                String(patient.name || "").toLowerCase().includes(searchText) ||
                String(patient.id || "").toLowerCase().includes(searchText) ||
                String(patient.email || "").toLowerCase().includes(searchText) ||
                String(patient.phone || "").toLowerCase().includes(searchText)
            );
        });

        // Sort
        const sortedPatients = sortPatientList(searchedPatients);

        recordsCount.textContent =
            `Showing ${sortedPatients.length} of ${patientsInRange.length} patient(s)`;

        if (sortedPatients.length === 0) {

            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 8;
            cell.className = "empty-message";

            cell.textContent = patientsInRange.length === 0
                ? "No patients found in the selected date range."
                : "No matching patients found.";

            row.appendChild(cell);
            tableBody.appendChild(row);

            return;
        }

        sortedPatients.forEach((patient) => {

            const row = document.createElement("tr");

            const values = [
                patient.id || "N/A",
                patient.name || "N/A",
                patient.phone || "N/A",
                patient.email || "N/A",
                patient.gender || "N/A",
                formatAppointmentDate(patient.latestAppointment),
                patient.appointmentCount
            ];

            values.forEach((value) => {

                const cell = document.createElement("td");
                cell.textContent = value;

                row.appendChild(cell);
            });

            // VIEW PATIENT ACTION
            const actionCell = document.createElement("td");

            const viewButton = document.createElement("button");

            viewButton.type = "button";
            viewButton.className = "patient-view-btn";
            viewButton.innerHTML = '<i class="fas fa-eye"></i> View';

            viewButton.addEventListener("click", () => {
                showPatientDetails(patient);
            });

            actionCell.appendChild(viewButton);
            row.appendChild(actionCell);

            tableBody.appendChild(row);
        });
    }

    // =====================================
    // 12. SHOW PATIENT DETAILS
    // =====================================

    function showPatientDetails(patient) {

        if (!patientDetails || !patientDetailsContent) return;

        patientDetails.style.display = "block";
        patientDetailsContent.replaceChildren();

        const details = [
            ["Patient ID", patient.id],
            ["Full Name", patient.name],
            ["Email", patient.email],
            ["Phone", patient.phone],
            ["Date of Birth", patient.dob],
            ["Gender", patient.gender],
            ["Blood Group", patient.bloodGroup],
            ["Address", patient.address],
            ["Emergency Contact", patient.emergencyContact]
        ];

        const detailsGrid = document.createElement("div");
        detailsGrid.className = "patient-details-grid";

        details.forEach(([label, value]) => {

            const item = document.createElement("div");
            item.className = "patient-detail-item";

            const title = document.createElement("span");
            title.textContent = label;

            const content = document.createElement("strong");
            content.textContent = value || "N/A";

            item.appendChild(title);
            item.appendChild(content);

            detailsGrid.appendChild(item);
        });

        patientDetailsContent.appendChild(detailsGrid);

        // APPOINTMENT HISTORY
        const historySection = document.createElement("div");
        historySection.className = "patient-history";

        const historyTitle = document.createElement("h4");
        historyTitle.textContent = "Appointment History";

        historySection.appendChild(historyTitle);

        const historyTable = document.createElement("table");
        historyTable.className = "dashboard-table";

        const thead = document.createElement("thead");
        const headerRow = document.createElement("tr");

        ["Appointment Date", "Time", "Status"].forEach((heading) => {

            const th = document.createElement("th");
            th.textContent = heading;

            headerRow.appendChild(th);
        });

        thead.appendChild(headerRow);
        historyTable.appendChild(thead);

        const tbody = document.createElement("tbody");

        const historyAppointments = [...patient.appointments].sort(
            (a, b) =>
                getAppointmentTimestamp(b) -
                getAppointmentTimestamp(a)
        );

        historyAppointments.forEach((appointment) => {

            const row = document.createElement("tr");

            const dateCell = document.createElement("td");
            dateCell.textContent = formatAppointmentDate(appointment.date);

            const timeCell = document.createElement("td");
            timeCell.textContent = appointment.time || "N/A";

            const statusCell = document.createElement("td");
            statusCell.textContent = appointment.status || "Pending";

            row.appendChild(dateCell);
            row.appendChild(timeCell);
            row.appendChild(statusCell);

            tbody.appendChild(row);
        });

        historyTable.appendChild(tbody);
        historySection.appendChild(historyTable);

        patientDetailsContent.appendChild(historySection);

        patientDetails.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    // =====================================
    // 13. SEARCH AND FILTER EVENTS
    // =====================================

    searchInput?.addEventListener("input", () => {
        displayPatients(searchInput.value);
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

        displayPatients(searchInput?.value || "");
    });

    startDateFilter?.addEventListener("change", () => {
        displayPatients(searchInput?.value || "");
    });

    endDateFilter?.addEventListener("change", () => {
        displayPatients(searchInput?.value || "");
    });

    sortPatients?.addEventListener("change", () => {
        displayPatients(searchInput?.value || "");
    });

    resetPatientFilters?.addEventListener("click", () => {

        if (searchInput) searchInput.value = "";

        if (dateRangeFilter) {
            dateRangeFilter.value = "allTime";
        }

        if (sortPatients) {
            sortPatients.value = "newest";
        }

        if (startDateFilter) startDateFilter.value = "";
        if (endDateFilter) endDateFilter.value = "";

        if (customDateFilters) {
            customDateFilters.hidden = true;
        }

        displayPatients();
    });

    // =====================================
    // 14. CLOSE PATIENT DETAILS
    // =====================================

    closeDetails?.addEventListener("click", () => {

        if (patientDetails) {
            patientDetails.style.display = "none";
        }
    });

    // =====================================
    // 15. SIDEBAR
    // =====================================

    document.getElementById("menuToggle")?.addEventListener("click", () => {

        document.getElementById("sidebar")?.classList.toggle("active");
    });

    // =====================================
    // 16. LOGOUT
    // =====================================

    document.getElementById("logoutBtn")?.addEventListener("click", () => {

        localStorage.removeItem("semasacareSession");

        window.location.replace("../login.html");
    });

    // =====================================
    // 17. STORAGE REFRESH
    // =====================================

    window.addEventListener("storage", (event) => {

        if (
            event.key === "semasacareAppointments" ||
            event.key === "semasacarePatients"
        ) {
            displayPatients(searchInput?.value || "");
        }
    });

    // =====================================
    // 18. INITIALIZE
    // =====================================

    if (dateRangeFilter) {
        dateRangeFilter.value = "allTime";
    }

    if (sortPatients) {
        sortPatients.value = "newest";
    }

    if (customDateFilters) {
        customDateFilters.hidden = true;
    }

    displayPatients();

});
