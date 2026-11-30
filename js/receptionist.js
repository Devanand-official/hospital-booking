
document.addEventListener("DOMContentLoaded", function () {

    // ------------------------------------
    // 1. Authentication and permissions
    // ------------------------------------

    const currentUser = SemasaAuth.getCurrentUser();

    if (!currentUser) {
        window.location.href = "../login.html";
        return;
    }

    const allowedRoles = ["receptionist", "admin"];

    if (!allowedRoles.includes(currentUser.role)) {
        const dashboards = {
            admin: "admin-dashboard.html",
            receptionist: "receptionist-dashboard.html",
            doctor: "doctor-dashboard.html",
            patient: "patient-dashboard.html",
            pharmacist: "pharmacist-dashboard.html",
            laboratory: "laboratory-dashboard.html",
            accountant: "accountant-dashboard.html"
        };

        window.location.href =
            dashboards[currentUser.role] || "../login.html";

        return;
    }

    // ------------------------------------
    // 2. Receptionist information
    // ------------------------------------

    const receptionistName =
        currentUser.name || currentUser.email || "Receptionist";

    ["receptionistName", "headerName"].forEach(id => {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = receptionistName;
        }
    });

    // ------------------------------------
    // 3. Common helpers
    // ------------------------------------

    const $ = id => document.getElementById(id);

    function readStorage(key) {
        try {
            const data = JSON.parse(localStorage.getItem(key));
            return Array.isArray(data) ? data : [];
        } catch (error) {
            console.error(`Unable to read ${key}:`, error);
            return [];
        }
    }

    function updateNumber(id, value) {
        const element = $(id);

        if (element) {
            element.textContent = value;
        }
    }

    function pad(value) {
        return String(value).padStart(2, "0");
    }

    function dateToKey(date) {
        return [
            date.getFullYear(),
            pad(date.getMonth() + 1),
            pad(date.getDate())
        ].join("-");
    }

    function getDateKey(value) {
        if (!value) return "";

        const text = String(value).trim();

        // Handles YYYY-MM-DD and ISO date strings.
        const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);

        if (isoMatch) {
            return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
        }

        // Handles DD/MM/YYYY.
        const indianMatch = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

        if (indianMatch) {
            return `${indianMatch[3]}-${indianMatch[2]}-${indianMatch[1]}`;
        }

        const parsed = new Date(value);

        if (Number.isNaN(parsed.getTime())) {
            return "";
        }

        return dateToKey(parsed);
    }

    function formatDate(value) {
        const key = getDateKey(value);

        if (!key) return "—";

        const [year, month, day] = key.split("-").map(Number);

        return new Date(year, month - 1, day).toLocaleDateString("en-IN");
    }

    function addCell(row, value) {
        const cell = document.createElement("td");
        cell.textContent = value || "—";
        row.appendChild(cell);
    }

    // ------------------------------------
    // 4. Load users and appointments
    // ------------------------------------

    const demoUsers = [
        {
            name: "Administrator",
            email: "admin@semasacare.com",
            role: "admin"
        },
        {
            name: "Receptionist",
            email: "reception@semasacare.com",
            role: "receptionist"
        },
        {
            name: "Doctor",
            email: "doctor@semasacare.com",
            role: "doctor"
        },
        {
            name: "Patient",
            email: "patient@semasacare.com",
            role: "patient"
        },
        {
            name: "Pharmacist",
            email: "pharmacist@semasacare.com",
            role: "pharmacist"
        },
        {
            name: "Laboratory Technician",
            email: "lab@semasacare.com",
            role: "laboratory"
        },
        {
            name: "Accountant",
            email: "accountant@semasacare.com",
            role: "accountant"
        }
    ];

    function getUsers() {
        return [
            ...demoUsers,
            ...readStorage("semasacareUsers")
        ];
    }

    function getAppointments() {
        return readStorage("semasacareAppointments");
    }

    // ------------------------------------
    // 5. Date filter
    // ------------------------------------

    const dateFilter = $("dashboardDateFilter");
    const customRange = $("customDateRange");
    const startDateInput = $("filterStartDate");
    const endDateInput = $("filterEndDate");

    function getSelectedDateRange() {
        const today = new Date();
        const todayKey = dateToKey(today);
        const selected = dateFilter ? dateFilter.value : "today";

        if (selected === "today") {
            return {
                start: todayKey,
                end: todayKey,
                description: "Showing today's activity"
            };
        }

        if (selected === "yesterday") {
            const yesterday = new Date(today);
            yesterday.setDate(today.getDate() - 1);

            const key = dateToKey(yesterday);

            return {
                start: key,
                end: key,
                description: "Showing yesterday's activity"
            };
        }

        if (selected === "last7") {
            const start = new Date(today);
            start.setDate(today.getDate() - 6);

            return {
                start: dateToKey(start),
                end: todayKey,
                description: "Showing the last 7 days"
            };
        }

        if (selected === "thisMonth") {
            const start = new Date(
                today.getFullYear(),
                today.getMonth(),
                1
            );

            return {
                start: dateToKey(start),
                end: todayKey,
                description: "Showing this month's activity"
            };
        }

        if (selected === "custom") {
            const start = startDateInput.value;
            const end = endDateInput.value;

            if (!start || !end) {
                return null;
            }

            if (start > end) {
                return {
                    error: "Start date cannot be after end date."
                };
            }

            return {
                start,
                end,
                description: `Showing ${formatDate(start)} to ${formatDate(end)}`
            };
        }

        return {
            start: "",
            end: "",
            description: "Showing all available records"
        };
    }

    function filterAppointments(appointments, range) {
        if (!range) return [];

        if (range.error) return [];

        if (!range.start && !range.end) {
            return [...appointments];
        }

        return appointments.filter(appointment => {
            const appointmentDate = getDateKey(appointment.date);

            return (
                appointmentDate &&
                appointmentDate >= range.start &&
                appointmentDate <= range.end
            );
        });
    }

    // ------------------------------------
    // 6. Render appointments
    // ------------------------------------


    function convertTimeToMinutes(timeValue) {
        if (!timeValue) return -1;

        const time = String(timeValue).trim().toUpperCase();

        // Supports 12-hour format: 10:30 AM, 2:15 PM
        const twelveHour = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);

        if (twelveHour) {
            let hours = Number(twelveHour[1]);
            const minutes = Number(twelveHour[2]);
            const period = twelveHour[3];

            if (hours === 12) hours = 0;
            if (period === "PM") hours += 12;

            return hours * 60 + minutes;
        }

        // Supports 24-hour format: 09:30, 14:15
        const twentyFourHour = time.match(/^(\d{1,2}):(\d{2})$/);

        if (twentyFourHour) {
            return Number(twentyFourHour[1]) * 60 +
                Number(twentyFourHour[2]);
        }

        return -1;
    }

    function renderAppointments(appointments) {
        const table = $("recentAppointments");

        if (!table) return;

        table.textContent = "";

        // Sort earliest appointment first.
        const sortedAppointments = [...appointments].sort((a, b) => {
            const timeA = convertTimeToMinutes(a.time);
            const timeB = convertTimeToMinutes(b.time);

            // Unrecognized times appear after valid times.
            if (timeA === -1) return 1;
            if (timeB === -1) return -1;

            return timeA - timeB;
        });

        if (!sortedAppointments.length) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 5;
            cell.className = "empty-message";
            cell.textContent = "No appointments scheduled for today.";

            row.appendChild(cell);
            table.appendChild(row);
            return;
        }

        sortedAppointments.forEach(appointment => {
            const row = document.createElement("tr");

            addCell(row, appointment.patientName);
            addCell(row, appointment.doctorName);
            addCell(row, formatDate(appointment.date));
            addCell(row, appointment.time);

            const statusCell = document.createElement("td");
            const status = document.createElement("span");

            const statusText = appointment.status || "Pending";
            const statusClass = String(statusText)
                .toLowerCase()
                .replace(/\s+/g, "-");

            status.textContent = statusText;
            status.className = `status ${statusClass}`;

            statusCell.appendChild(status);
            row.appendChild(statusCell);

            table.appendChild(row);
        });
    }

    // ------------------------------------
    // 7. Update dashboard
    // ------------------------------------

    function updateDashboard() {
        const users = getUsers();
        const appointments = getAppointments();

        const doctors = users.filter(
            user => user.role === "doctor"
        );

        const range = getSelectedDateRange();
        // Update appointment table heading based on selected filter.
        const appointmentsHeading = $("appointmentsHeading");

        if (appointmentsHeading) {
            appointmentsHeading.textContent =
                dateFilter.value === "today"
                    ? "Today's Appointments"
                    : "Appointments";
        }

        if (range && range.error) {
            $("filterDescription").textContent = range.error;
            renderAppointments([]);
            updateNumber("totalPatients", 0);
            updateNumber("totalAppointments", 0);
            updateNumber("pendingAppointments", 0);
            return;
        }

        const filteredAppointments =
            filterAppointments(appointments, range);

        // Count unique patients with appointments in the selected period.
        const uniquePatients = new Set(
            filteredAppointments.map(appointment =>
                appointment.patientId ||
                appointment.patientEmail ||
                appointment.patientName
            ).filter(Boolean)
        );

        const pendingAppointments = filteredAppointments.filter(
            appointment =>
                String(appointment.status || "").toLowerCase() === "pending"
        );

        updateNumber("totalPatients", uniquePatients.size);
        updateNumber("totalDoctors", doctors.length);
        updateNumber("totalAppointments", filteredAppointments.length);
        updateNumber("pendingAppointments", pendingAppointments.length);

        if ($("filterDescription")) {
            $("filterDescription").textContent = range.description;
        }

        // Always display today's appointments in the table.
        const todayKey = dateToKey(new Date());

        const todaysAppointments = appointments.filter(appointment =>
            getDateKey(appointment.date) === todayKey
        );

        renderAppointments(todaysAppointments);
    }

    // ------------------------------------
    // 8. Date filter events
    // ------------------------------------

    function handleFilterChange() {
        if (customRange && dateFilter) {
            customRange.hidden = dateFilter.value !== "custom";
        }

        updateDashboard();
    }

    if (dateFilter) {
        dateFilter.addEventListener("change", handleFilterChange);
    }

    if (startDateInput) {
        startDateInput.addEventListener("change", updateDashboard);
    }

    if (endDateInput) {
        endDateInput.addEventListener("change", updateDashboard);
    }

    // ------------------------------------
    // 9. Current date
    // ------------------------------------

    if ($("currentDate")) {
        $("currentDate").textContent =
            new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            });
    }

    // ------------------------------------
    // 10. Mobile sidebar
    // ------------------------------------

    const menuToggle = $("menuToggle");
    const sidebar = document.querySelector(".sidebar");

    if (menuToggle && sidebar) {
        menuToggle.addEventListener("click", function () {
            sidebar.classList.toggle("active");
        });
    }

    // ------------------------------------
    // 11. Logout
    // ------------------------------------

    const logoutButton = $("logoutBtn");

    if (logoutButton) {
        logoutButton.addEventListener("click", function () {
            SemasaAuth.logout();
        });
    }

    // ------------------------------------
    // 12. Initial dashboard load
    // ------------------------------------

    updateDashboard();

    // Refresh dashboard if another page updates localStorage.
    window.addEventListener("storage", function (event) {
        if (
            !event.key ||
            event.key === "semasacareAppointments" ||
            event.key === "semasacareUsers"
        ) {
            updateDashboard();
        }
    });

});
