
/* ==========================================
   SEMASACARE - RECEPTION DOCTORS
   Read-only Doctor Directory
========================================== */

document.addEventListener("DOMContentLoaded", () => {

    // ======================================
    // 1. AUTHENTICATION
    // ======================================

    const currentUser = SemasaAuth.getCurrentUser();

    if (!currentUser) {
        window.location.href = "login.html";
        return;
    }

    if (currentUser.role !== "receptionist") {
        SemasaAuth.redirectByRole(currentUser.role);
        return;
    }


    // ======================================
    // 2. STORAGE KEYS
    // ======================================

    const USERS_KEY = "semasacareUsers";
    const PROFILES_KEY = "semasacareDoctorProfiles";
    const SCHEDULES_KEY = "semasacareDoctorSchedules";

    const DEMO_DOCTOR = {
        id: 3,
        name: "Doctor",
        email: "doctor@semasacare.com",
        phone: "Not provided",
        role: "doctor",
        isDemo: true,
        isActive: true
    };


    // ======================================
    // 3. HTML ELEMENTS
    // ======================================

    const searchInput =
        document.getElementById("searchDoctor");

    const specialtyFilter =
        document.getElementById("specializationFilter");

    const statusFilter =
        document.getElementById("statusFilter");

    const tableBody =
        document.getElementById("doctorsTableBody");

    const doctorCount =
        document.getElementById("doctorCount");

    const doctorDetails =
        document.getElementById("doctorDetails");

    const doctorDetailsContent =
        document.getElementById("doctorDetailsContent");


    // ======================================
    // 4. RECEPTIONIST PROFILE
    // ======================================

    const receptionistName =
        currentUser.name || "Receptionist";

    document.getElementById("staffName").textContent =
        receptionistName;

    document.getElementById("staffRole").textContent =
        "Receptionist";

    document.getElementById("headerName").textContent =
        receptionistName;

    document.getElementById("headerRole").textContent =
        "Receptionist";


    // ======================================
    // 5. STORAGE HELPERS
    // ======================================

    function readArray(key) {

        try {

            const value = JSON.parse(
                localStorage.getItem(key) || "[]"
            );

            return Array.isArray(value) ? value : [];

        } catch (error) {

            console.error("Storage read error:", key, error);

            return [];

        }

    }


    function readSchedules() {

        try {

            const value = JSON.parse(
                localStorage.getItem(SCHEDULES_KEY) || "{}"
            );

            return value &&
                typeof value === "object" &&
                !Array.isArray(value)
                ? value
                : {};

        } catch (error) {

            console.error("Schedule read error:", error);

            return {};

        }

    }


    let users = [];
    let profiles = [];
    let schedules = {};
    let doctors = [];


    // ======================================
    // 6. DATE HELPERS
    // ======================================

    function getTodayDateString() {

        const today = new Date();

        const year = today.getFullYear();

        const month = String(
            today.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
            today.getDate()
        ).padStart(2, "0");

        return `${year}-${month}-${day}`;

    }


    // Supports both old string entries and new object entries.
    function getLeaveDateValue(leaveEntry) {
        if (typeof leaveEntry === "string") {
            return leaveEntry;
        }

        if (leaveEntry && typeof leaveEntry === "object") {
            return leaveEntry.date ||
                leaveEntry.leaveDate ||
                leaveEntry.startDate ||
                "";
        }

        return "";
    }


    // Format leave date for display.
    function formatDate(value) {
        const dateValue = getLeaveDateValue(value);

        if (!dateValue) return "Not configured";

        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateValue))) {
            return String(dateValue);
        }

        const [year, month, day] = String(dateValue).split("-").map(Number);

        return new Date(year, month - 1, day)
            .toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric"
            });
    }


    // Convert leave entries into a consistent format.
    function getNormalizedLeaveDates(schedule) {
        if (!Array.isArray(schedule?.leaveDates)) {
            return [];
        }

        return schedule.leaveDates
            .map(entry => ({
                date: getLeaveDateValue(entry),
                reason: entry && typeof entry === "object"
                    ? String(entry.reason || "").trim()
                    : ""
            }))
            .filter(entry =>
                /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
            )
            .sort((a, b) => a.date.localeCompare(b.date));
    }


    // ======================================
    // 7. GET DOCTOR PROFILE
    // ======================================

    function getProfile(userId) {

        return profiles.find(profile =>
            String(profile.userId) === String(userId)
        ) || {};

    }


    // ======================================
    // 8. GET DOCTOR ATTENDANCE
    // ======================================

    function getDoctorAttendance(userId, profile) {
        const schedule = schedules[String(userId)];

        const leaveDates = getNormalizedLeaveDates(schedule);
        const today = getTodayDateString();

        // Check whether today is included in the doctor's leave dates.
        if (leaveDates.some(leave => leave.date === today)) {
            return "On Leave";
        }

        if (profile?.attendance === "On Leave") {
            return "Not Set";
        }

        return profile?.attendance || "Not Set";
    }


    // ======================================
    // 9. LOAD DOCTORS
    // ======================================

    function loadDoctors() {

        users = readArray(USERS_KEY);

        profiles = readArray(PROFILES_KEY);

        schedules = readSchedules();


        const registered = users.filter(user =>
            user && user.role === "doctor"
        );


        // Match Admin's demo doctor handling.

        const hasDemoEmail = registered.some(user =>
            String(user.email || "").toLowerCase() ===
            DEMO_DOCTOR.email
        );

        const list = hasDemoEmail
            ? registered
            : [DEMO_DOCTOR, ...registered];


        doctors = list.map(user => {

            const profile = getProfile(user.id);

            return {

                ...user,

                specialization:
                    profile.specialization || "",

                qualification:
                    profile.qualification || "",

                experience:
                    profile.experience ?? "",

                department:
                    profile.department || "",

                registrationNumber:
                    profile.registrationNumber || "",

                attendance:
                    getDoctorAttendance(user.id, profile),

                isActive:
                    user.isActive !== false,

                schedule:
                    schedules[String(user.id)] || null

            };

        });

    }


    // ======================================
    // 10. DOCTOR ID
    // ======================================

    function getDoctorId(doctor) {

        const id = String(doctor.id);

        return id.startsWith("DOC-")
            ? id
            : `DOC-${id}`;

    }


    // ======================================
    // 11. ATTENDANCE BADGE
    // ======================================

    function createAttendanceBadge(status) {

        const badge = document.createElement("span");

        badge.className = "doctor-status";

        const classes = {
            "Present": "present",
            "Absent": "absent",
            "On Leave": "leave",
            "Not Set": "not-updated"
        };

        badge.classList.add(
            classes[status] || "not-updated"
        );

        badge.textContent = status || "Not Set";

        return badge;

    }


    // ======================================
    // 12. ACCOUNT STATUS BADGE
    // ======================================

    function createAccountBadge(isActive) {

        const badge = document.createElement("span");

        badge.className = "doctor-account-status";

        badge.classList.add(
            isActive ? "active" : "inactive"
        );

        badge.textContent = isActive
            ? "Active"
            : "Inactive";

        return badge;

    }


    // ======================================
    // 13. UPDATE STATISTICS
    // ======================================

    function updateStatistics() {

        document.getElementById("totalDoctors").textContent =
            doctors.length;

        document.getElementById("presentDoctors").textContent =
            doctors.filter(d =>
                d.attendance === "Present"
            ).length;

        document.getElementById("absentDoctors").textContent =
            doctors.filter(d =>
                d.attendance === "Absent"
            ).length;

        document.getElementById("leaveDoctors").textContent =
            doctors.filter(d =>
                d.attendance === "On Leave"
            ).length;

    }


    // ======================================
    // 14. SPECIALIZATION FILTER
    // ======================================

    function populateSpecializations() {

        const selected = specialtyFilter.value;

        const specializations = [
            ...new Set(
                doctors
                    .map(d => d.specialization)
                    .filter(Boolean)
            )
        ].sort();

        specialtyFilter.replaceChildren();

        const allOption = document.createElement("option");

        allOption.value = "all";
        allOption.textContent = "All Specializations";

        specialtyFilter.appendChild(allOption);

        specializations.forEach(specialty => {

            const option = document.createElement("option");

            option.value = specialty;
            option.textContent = specialty;

            specialtyFilter.appendChild(option);

        });

        if (specializations.includes(selected)) {
            specialtyFilter.value = selected;
        }

    }


    // ======================================
    // 15. DISPLAY DOCTORS
    // ======================================

    function renderDoctors() {

        const search = searchInput.value
            .trim()
            .toLowerCase();

        const specialty = specialtyFilter.value;

        const attendance = statusFilter.value;


        const filtered = doctors.filter(doctor => {

            const matchesSearch = [

                doctor.name,
                doctor.email,
                doctor.id,
                doctor.phone

            ].some(value =>
                String(value || "")
                    .toLowerCase()
                    .includes(search)
            );


            const matchesSpecialty =
                specialty === "all" ||
                doctor.specialization === specialty;


            const matchesAttendance =
                attendance === "all" ||
                doctor.attendance === attendance;


            return (
                matchesSearch &&
                matchesSpecialty &&
                matchesAttendance
            );

        });


        tableBody.replaceChildren();

        doctorCount.textContent =
            `Showing ${filtered.length} of ${doctors.length} doctors`;


        if (!filtered.length) {

            const row = document.createElement("tr");

            const cell = document.createElement("td");

            cell.colSpan = 8;
            cell.className = "empty-message";

            cell.textContent = doctors.length
                ? "No matching doctors found."
                : "No doctors registered yet.";

            row.appendChild(cell);

            tableBody.appendChild(row);

            return;

        }


        filtered.forEach(doctor => {

            const row = document.createElement("tr");


            // Doctor ID

            const idCell = document.createElement("td");

            idCell.textContent = getDoctorId(doctor);

            idCell.className = "doctor-id";

            row.appendChild(idCell);


            // Doctor Name

            const nameCell = document.createElement("td");

            nameCell.textContent =
                doctor.name || "Unnamed Doctor";

            nameCell.className = "doctor-name-cell";

            row.appendChild(nameCell);


            // Specialization

            const specialtyCell = document.createElement("td");

            const specialtyLabel =
                document.createElement("span");

            specialtyLabel.className =
                "specialization-label";

            specialtyLabel.textContent =
                doctor.specialization || "Not completed";

            specialtyCell.appendChild(specialtyLabel);

            row.appendChild(specialtyCell);


            // Department

            const departmentCell =
                document.createElement("td");

            departmentCell.textContent =
                doctor.department || "Not provided";

            row.appendChild(departmentCell);


            // Email

            const emailCell = document.createElement("td");

            emailCell.textContent =
                doctor.email || "Not provided";

            row.appendChild(emailCell);


            // Attendance

            const attendanceCell =
                document.createElement("td");

            attendanceCell.appendChild(
                createAttendanceBadge(doctor.attendance)
            );

            row.appendChild(attendanceCell);


            // Account Status

            const accountCell =
                document.createElement("td");

            accountCell.appendChild(
                createAccountBadge(doctor.isActive)
            );

            row.appendChild(accountCell);


            // View Profile

            const actionCell =
                document.createElement("td");

            const viewButton =
                document.createElement("button");

            viewButton.type = "button";

            viewButton.className = "view-doctor-btn";

            viewButton.innerHTML =
                '<i class="fas fa-eye"></i> View';

            viewButton.addEventListener("click", () => {
                showDoctorDetails(doctor);
            });

            actionCell.appendChild(viewButton);

            row.appendChild(actionCell);


            tableBody.appendChild(row);

        });

    }


    // ======================================
    // 16. DOCTOR PROFILE DETAILS
    // ======================================

    function showDoctorDetails(doctor) {

        doctorDetailsContent.replaceChildren();

        const schedule = schedules[String(doctor.id)];

        const details = [

            ["Doctor ID", getDoctorId(doctor)],

            ["Full Name", doctor.name],

            ["Email Address", doctor.email],

            ["Phone Number", doctor.phone],

            ["Specialization", doctor.specialization],

            ["Qualification", doctor.qualification],

            ["Experience",
                doctor.experience !== ""
                    ? `${doctor.experience} years`
                    : "Not provided"],

            ["Department", doctor.department],

            ["Registration Number", doctor.registrationNumber],

            ["Attendance", doctor.attendance],

            ["Account Status",
                doctor.isActive ? "Active" : "Inactive"],

            ["Working Days",
                schedule?.workingDays?.join(", ")],

            ["Duty Hours",
                schedule?.dutyStart && schedule?.dutyEnd
                    ? `${schedule.dutyStart} – ${schedule.dutyEnd}`
                    : "Not configured"],

            ["Break Time",
                schedule?.breakStart && schedule?.breakEnd
                    ? `${schedule.breakStart} – ${schedule.breakEnd}`
                    : "No scheduled break"],

            ["Appointment Duration",
                schedule?.slotDuration
                    ? `${schedule.slotDuration} minutes`
                    : "Not configured"]

        ];


        const grid = document.createElement("div");

        grid.className = "doctor-profile-grid";


        details.forEach(([label, value]) => {

            const item = document.createElement("div");

            item.className = "doctor-profile-item";

            const heading = document.createElement("label");

            heading.textContent = label;

            const content = document.createElement("p");

            content.textContent = value || "Not available";

            item.append(heading, content);

            grid.appendChild(item);

        });


        doctorDetailsContent.appendChild(grid);


        // ======================================
        // RECORDED LEAVE DATES
        // ======================================

        const leaveSection = document.createElement("div");

        leaveSection.className = "doctor-profile-item";
        leaveSection.style.marginTop = "15px";

        const leaveHeading = document.createElement("label");

        leaveHeading.textContent = "Recorded Leave Dates";

        const leaveContent = document.createElement("p");

        const leaveDates = getNormalizedLeaveDates(schedule);

        if (leaveDates.length) {
            leaveContent.textContent = leaveDates.map(leave => {
                const formattedDate = formatDate(leave.date);

                return leave.reason
                    ? `${formattedDate} (${leave.reason})`
                    : formattedDate;
            }).join(", ");
        } else {
            leaveContent.textContent = "No leave dates recorded";
        }

        leaveSection.append(leaveHeading, leaveContent);

        doctorDetailsContent.appendChild(leaveSection);

        doctorDetails.style.display = "block";

        doctorDetails.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }


    // ======================================
    // 17. CLOSE PROFILE
    // ======================================

    document
        .getElementById("closeDoctorDetails")
        .addEventListener("click", () => {

            doctorDetails.style.display = "none";

        });


    // ======================================
    // 18. SEARCH AND FILTER EVENTS
    // ======================================

    searchInput.addEventListener("input", renderDoctors);

    specialtyFilter.addEventListener("change", renderDoctors);

    statusFilter.addEventListener("change", renderDoctors);


    // ======================================
    // 19. REFRESH DATA
    // ======================================

    function refreshPage() {

        const previousSpecialty = specialtyFilter.value;

        loadDoctors();

        updateStatistics();

        populateSpecializations();

        specialtyFilter.value =
            [...specialtyFilter.options].some(option =>
                option.value === previousSpecialty
            )
                ? previousSpecialty
                : "all";

        renderDoctors();

    }


    // ======================================
    // 20. CROSS-PAGE DATA UPDATES
    // ======================================

    window.addEventListener("storage", event => {

        if (
            [
                USERS_KEY,
                PROFILES_KEY,
                SCHEDULES_KEY
            ].includes(event.key)
        ) {
            refreshPage();
        }

    });


    window.addEventListener("focus", refreshPage);

    window.addEventListener("pageshow", refreshPage);

    document.addEventListener("visibilitychange", () => {

        if (!document.hidden) {
            refreshPage();
        }

    });


    // ======================================
    // 21. MOBILE SIDEBAR
    // ======================================

    document.getElementById("menuToggle")
        ?.addEventListener("click", () => {

            document.getElementById("sidebar")
                ?.classList.toggle("active");

        });


    // ======================================
    // 22. LOGOUT
    // ======================================

    document.getElementById("logoutBtn")
        ?.addEventListener("click", () => {

            SemasaAuth.logout();

        });


    // ======================================
    // 23. INITIALIZE
    // ======================================

    refreshPage();

});
