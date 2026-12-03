
/* =====================================
   SemasaCare - Doctor Management
   Admin creates doctor account + profile
   Doctor schedules and leave data are not modified.
===================================== */

document.addEventListener("DOMContentLoaded", () => {
  const USERS_KEY = "semasacareUsers";
  const PROFILES_KEY = "semasacareDoctorProfiles";
  const SCHEDULES_KEY = "semasacareDoctorSchedules";

  const DEMO_DOCTOR = {
    id: 3,
    name: "Doctor",
    email: "doctor@semasacare.com",
    phone: "Not provided",
    role: "doctor",
    accountType: "Demo Account",
    isDemo: true,
    isActive: true
  };

  const tableBody = document.getElementById("doctorsTableBody");
  const searchInput = document.getElementById("doctorSearch");
  const specialtyFilter = document.getElementById("specialtyFilter");
  const addDoctorBtn = document.getElementById("addDoctorBtn");

  if (!tableBody || !searchInput || !specialtyFilter) return;

  // =====================================
  // STORAGE HELPERS
  // =====================================

  function readArray(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error(`Unable to read ${key}:`, error);
      return [];
    }
  }

  function saveArray(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(`Unable to save ${key}:`, error);
      return false;
    }
  }

  function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]);
  }

  let users = readArray(USERS_KEY);
  let profiles = readArray(PROFILES_KEY);
  let doctors = [];

  // =====================================
  // LOAD DOCTORS
  // =====================================

  function getProfile(userId) {
    return profiles.find(
      p => String(p.userId) === String(userId)
    ) || null;
  }


  function getTodayDateString() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  // =====================================
  // NORMALIZE DOCTOR LEAVE DATES
  // =====================================

  function getNormalizedLeaveDates(schedule) {
    if (!Array.isArray(schedule?.leaveDates)) {
      return [];
    }

    return schedule.leaveDates
      .map(entry => {
        if (typeof entry === "string") {
          return {
            date: entry,
            reason: ""
          };
        }

        if (entry && typeof entry === "object") {
          return {
            date: entry.date || entry.leaveDate || entry.startDate || "",
            reason: entry.reason || ""
          };
        }

        return null;
      })
      .filter(entry =>
        entry &&
        /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  function getDoctorAttendance(userId, profile) {
    const schedules = readSchedules();
    const schedule = schedules[String(userId)];

    const leaveDates = getNormalizedLeaveDates(schedule);
    const today = getTodayDateString();

    // Doctor's scheduled leave takes priority.
    if (leaveDates.some(leave => leave.date === today)) {
      return "On Leave";
    }

    // Do not retain an old manually selected On Leave status.
    if (profile?.attendance === "On Leave") {
      return "Not Set";
    }

    return profile?.attendance || "Not Set";
  }

  function loadDoctors() {
    users = readArray(USERS_KEY);
    profiles = readArray(PROFILES_KEY);

    const registered = users.filter(
      user => user && user.role === "doctor"
    );

    const hasDemoEmail = registered.some(
      user =>
        String(user.email).toLowerCase() === DEMO_DOCTOR.email
    );

    const list = hasDemoEmail
      ? registered
      : [DEMO_DOCTOR, ...registered];

    doctors = list.map(user => {
      const profile = getProfile(user.id) || {};

      return {
        ...user,
        specialization: profile.specialization || "",
        qualification: profile.qualification || "",
        experience: profile.experience ?? "",
        department: profile.department || "",
        registrationNumber: profile.registrationNumber || "",

        // Automatically derived from doctor's leave dates.
        attendance: getDoctorAttendance(user.id, profile),

        isActive: user.isActive !== false
      };
    });
  }

  // =====================================
  // DOCTOR WORK DETAILS - READ ONLY
  // =====================================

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
      console.error("Unable to read doctor schedules:", error);
      return {};
    }
  }

  function formatScheduleDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) {
      return String(value || "");
    }

    const [year, month, day] = value.split("-").map(Number);

    return new Date(year, month - 1, day)
      .toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
      });
  }

  function showSchedule(doctor) {
    const schedule = readSchedules()[String(doctor.id)];

    document.getElementById("doctorScheduleModal")?.remove();

    const detail = (label, value) => `
      <div class="doctor-schedule-detail">
        <span>${label}</span>
        <strong>${escapeHTML(value || "Not configured")}</strong>
      </div>
    `;

    const days =
      Array.isArray(schedule?.workingDays) &&
        schedule.workingDays.length
        ? schedule.workingDays.join(", ")
        : "Not configured";

    const duty =
      schedule?.dutyStart && schedule?.dutyEnd
        ? `${schedule.dutyStart} – ${schedule.dutyEnd}`
        : "Not configured";

    const breaks =
      schedule?.breakStart && schedule?.breakEnd
        ? `${schedule.breakStart} – ${schedule.breakEnd}`
        : "No scheduled break";

    const leaves = getNormalizedLeaveDates(schedule);

    const leaveMarkup = leaves.length
      ? `<ul class="doctor-leave-readonly-list">
        ${leaves.map(leave => `
            <li>
                <strong>${escapeHTML(formatScheduleDate(leave.date))}</strong>
                ${leave.reason
          ? `<span> - ${escapeHTML(leave.reason)}</span>`
          : ""}
            </li>
        `).join("")}
      </ul>`
      : '<p class="doctor-schedule-empty">No leave dates recorded.</p>';

    const updated = schedule?.updatedAt
      ? new Date(schedule.updatedAt).toLocaleString("en-IN")
      : "Not available";

    document.body.insertAdjacentHTML("beforeend", `
      <div class="doctor-modal doctor-schedule-modal show"
           id="doctorScheduleModal"
           role="dialog"
           aria-modal="true">

        <div class="doctor-modal-content">

          <div class="modal-heading">
            <div>
              <h2>Doctor Work Details</h2>
              <p>
                ${escapeHTML(doctor.name || "Doctor")}
                · DOC-${escapeHTML(doctor.id)}
              </p>
            </div>

            <button type="button"
                    class="close-modal"
                    id="closeDoctorSchedule">
              &times;
            </button>
          </div>

          ${schedule ? `
            <div class="doctor-schedule-readonly-grid">
              ${detail("Working Days", days)}
              ${detail("Duty Hours", duty)}
              ${detail("Break Time", breaks)}
              ${detail(
      "Appointment Duration",
      schedule.slotDuration
        ? `${schedule.slotDuration} minutes`
        : "Not configured"
    )}
            </div>

            <section class="doctor-schedule-leaves">
              <h3>Leave Dates</h3>
              ${leaveMarkup}
            </section>

            <p class="doctor-schedule-updated">
              Last updated: ${escapeHTML(updated)}
            </p>

          ` : `
            <div class="doctor-schedule-empty-state">
              <i class="fas fa-calendar-xmark"></i>
              <h3>Schedule not configured</h3>
              <p>
                This doctor has not saved working hours
                or leave dates yet.
              </p>
            </div>
          `}

          <div class="modal-actions">
            <button type="button"
                    class="cancel-btn"
                    id="closeDoctorScheduleFooter">
              Close
            </button>
          </div>

        </div>
      </div>
    `);

    const close = () => {
      document.getElementById("doctorScheduleModal")?.remove();
    };

    document
      .getElementById("closeDoctorSchedule")
      .addEventListener("click", close);

    document
      .getElementById("closeDoctorScheduleFooter")
      .addEventListener("click", close);

    document
      .getElementById("doctorScheduleModal")
      .addEventListener("click", event => {
        if (event.target.id === "doctorScheduleModal") {
          close();
        }
      });
  }

  // =====================================
  // STATISTICS
  // =====================================

  function updateStatistics() {
    const byId = id => document.getElementById(id);

    if (byId("totalDoctors")) {
      byId("totalDoctors").textContent = doctors.length;
    }

    if (byId("presentDoctors")) {
      byId("presentDoctors").textContent =
        doctors.filter(d => d.attendance === "Present").length;
    }

    if (byId("absentDoctors")) {
      byId("absentDoctors").textContent =
        doctors.filter(d => d.attendance === "Absent").length;
    }

    if (byId("leaveDoctors")) {
      byId("leaveDoctors").textContent =
        doctors.filter(d => d.attendance === "On Leave").length;
    }
  }

  // =====================================
  // ATTENDANCE BADGE
  // =====================================

  function attendanceBadge(status) {
    const cls = {
      Present: "present",
      Absent: "absent",
      "On Leave": "leave"
    }[status] || "";

    return `
      <span class="doctor-status ${cls}">
        ${escapeHTML(status)}
      </span>
    `;
  }


  // =====================================
  // DOCTOR DIRECTORY
  // =====================================

  function renderDoctors() {
    const search = searchInput.value.trim().toLowerCase();
    const specialty = specialtyFilter.value;

    const filtered = doctors.filter(d => {
      const matchesSearch = [
        d.name,
        d.email,
        d.id
      ].some(value =>
        String(value || "").toLowerCase().includes(search)
      );

      return matchesSearch &&
        (!specialty || d.specialization === specialty);
    });

    if (!filtered.length) {
      tableBody.innerHTML = `
            <tr>
                <td colspan="8" class="empty-message">
                    No doctor accounts found.
                </td>
            </tr>
        `;
      return;
    }

    tableBody.innerHTML = filtered.map(d => {

      const profileCompleted = Boolean(
        d.specialization &&
        d.qualification &&
        d.experience !== ""
      );

      const accountStatus = d.isActive
        ? '<span class="doctor-account-status active">Active</span>'
        : '<span class="doctor-account-status inactive">Inactive</span>';

      const toggle = d.isDemo
        ? '<span class="demo-account-note">Demo account</span>'
        : `
                <button
                    class="doctor-action doctor-toggle-action"
                    data-action="toggle"
                    data-id="${escapeHTML(d.id)}">
                    ${d.isActive ? "Deactivate" : "Activate"}
                </button>
            `;

      return `
            <tr>
                <td>DOC-${escapeHTML(d.id)}</td>
                <td>${escapeHTML(d.name || "Unnamed Doctor")}</td>
                <td>${escapeHTML(d.specialization || "Not completed")}</td>
                <td>${escapeHTML(d.email || "Not provided")}</td>
                <td>${escapeHTML(d.phone || "Not provided")}</td>
                <td>${attendanceBadge(d.attendance || "Not Set")}</td>
                <td>${accountStatus}</td>
                <td>
                    <button
                        class="doctor-action"
                        data-action="schedule"
                        data-id="${escapeHTML(d.id)}">
                        <i class="fas fa-briefcase"></i> Work Details
                    </button>

                    <button
                        class="doctor-action"
                        data-action="edit"
                        data-id="${escapeHTML(d.id)}">
                        <i class="fas fa-edit"></i>
                        ${profileCompleted ? "Edit Profile" : "Complete Profile"}
                    </button>

                    ${toggle}
                </td>
            </tr>
        `;
    }).join("");
  }

  // =====================================
  // DOCTOR MODAL
  // =====================================

  function createModal() {
    if (document.getElementById("doctorModal")) return;

    document.body.insertAdjacentHTML("beforeend", `
      <div class="doctor-modal"
           id="doctorModal"
           role="dialog"
           aria-modal="true"
           aria-labelledby="modalTitle">

        <div class="doctor-modal-content">

          <div class="modal-heading">
            <div>
              <h2 id="modalTitle">Add Doctor</h2>
              <p id="modalDescription">
                Create the doctor's login and professional profile.
              </p>
            </div>

            <button type="button"
                    id="closeModal"
                    class="close-modal">
              &times;
            </button>
          </div>

          <form id="doctorForm">
            <input type="hidden" id="doctorId">

            <div class="form-grid">

              <div class="form-group">
                <label for="doctorName">Full Name *</label>
                <input id="doctorName"
                       type="text"
                       maxlength="100"
                       required>
              </div>

              <div class="form-group">
                <label for="doctorEmail">Email Address *</label>
                <input id="doctorEmail"
                       type="email"
                       maxlength="150"
                       required>
              </div>

              <div class="form-group">
                <label for="doctorPhone">Phone Number *</label>
                <input id="doctorPhone"
                       type="tel"
                       inputmode="numeric"
                       pattern="[0-9]{10}"
                       maxlength="10"
                       required>
              </div>

              <div class="form-group account-password-group">
                <label for="doctorPassword">Temporary Password *</label>
                <input id="doctorPassword"
                       type="password"
                       minlength="8"
                       autocomplete="new-password">
                <small>
                  At least 8 characters. Share securely with the doctor.
                </small>
              </div>

              <div class="form-group">
                <label for="doctorSpecialty">Specialization *</label>
                <select id="doctorSpecialty" required>
                  <option value="">Select Specialization</option>
                  <option>Cardiology</option>
                  <option>Neurology</option>
                  <option>Orthopedics</option>
                  <option>Pediatrics</option>
                  <option>General Medicine</option>
                  <option>Dermatology</option>
                  <option>ENT</option>
                  <option>Ophthalmology</option>
                  <option>Gynecology</option>
                  <option>Psychiatry</option>
                  <option>Radiology</option>
                  <option>Other</option>
                </select>
              </div>

              <div class="form-group">
                <label for="doctorQualification">Qualification *</label>
                <input id="doctorQualification"
                       type="text"
                       maxlength="100"
                       placeholder="e.g. MBBS, MD"
                       required>
              </div>

              <div class="form-group">
                <label for="doctorExperience">Experience (Years) *</label>
                <input id="doctorExperience"
                       type="number"
                       min="0"
                       max="70"
                       step="1"
                       required>
              </div>

              <div class="form-group">
                <label for="doctorDepartment">Department *</label>
                <select id="doctorDepartment" required>
                  <option value="">Select Department</option>
                  <option>General Medicine</option>
                  <option>Cardiology</option>
                  <option>Neurology</option>
                  <option>Orthopedics</option>
                  <option>Pediatrics</option>
                  <option>Dermatology</option>
                  <option>ENT</option>
                  <option>Ophthalmology</option>
                  <option>Gynecology</option>
                  <option>Psychiatry</option>
                  <option>Radiology</option>
                  <option>Emergency Medicine</option>
                  <option>General Surgery</option>
                  <option>Other</option>
                </select>
              </div>

              <!-- ATTENDANCE STATUS DROPDOWN -->
              <div class="form-group">
                <label for="doctorAttendance">Attendance Status *</label>
                <select id="doctorAttendance" required>
                  <option value="Not Set">Not Set</option>
                  <option value="Present">Present</option>
                  <option value="Absent">Absent</option>
                </select>
              </div>

              <div class="form-group full-width">
                <label for="doctorRegistration">
                  Medical Registration Number
                </label>
                <input id="doctorRegistration"
                       type="text"
                       maxlength="80"
                       placeholder="Enter registration number">
              </div>

            </div>

            <div class="modal-actions">
              <button type="button"
                      id="cancelModal"
                      class="cancel-btn">
                Cancel
              </button>

              <button type="submit"
                      class="add-doctor-btn"
                      id="saveDoctorBtn">
                Create Doctor
              </button>
            </div>

            <p id="doctorFormMessage"
               class="doctor-form-message"
               aria-live="polite"></p>
          </form>

        </div>
      </div>
    `);

    document
      .getElementById("closeModal")
      .addEventListener("click", closeModal);

    document
      .getElementById("cancelModal")
      .addEventListener("click", closeModal);

    document
      .getElementById("doctorModal")
      .addEventListener("click", event => {
        if (event.target.id === "doctorModal") {
          closeModal();
        }
      });

    document
      .getElementById("doctorForm")
      .addEventListener("submit", saveDoctor);
  }

  // =====================================
  // OPEN ADD DOCTOR
  // =====================================

  function setField(id, value) {
    document.getElementById(id).value = value ?? "";
  }

  function openAddModal() {
    createModal();

    const form = document.getElementById("doctorForm");
    form.reset();

    setField("doctorId", "");
    setField("doctorAttendance", "Not Set");

    document.getElementById("doctorName").readOnly = false;
    document.getElementById("doctorEmail").readOnly = false;
    document.getElementById("doctorPhone").readOnly = false;

    document.getElementById("modalTitle").textContent = "Add Doctor";

    document.getElementById("modalDescription").textContent =
      "Create the doctor's login and professional profile.";

    document.getElementById("doctorPassword").required = true;

    document.querySelector(".account-password-group").hidden = false;

    document.getElementById("saveDoctorBtn").textContent =
      "Create Doctor";

    document.getElementById("doctorFormMessage").textContent = "";

    document.getElementById("doctorModal").classList.add("show");
  }

  // =====================================
  // OPEN EDIT DOCTOR
  // =====================================

  function openEditModal(doctor) {
    if (doctor.isDemo) {
      alert(
        "The built-in demo doctor profile cannot be edited as a registered staff account."
      );
      return;
    }

    createModal();

    document.getElementById("doctorForm").reset();

    setField("doctorId", doctor.id);
    setField("doctorName", doctor.name);
    setField("doctorEmail", doctor.email);
    setField("doctorPhone", doctor.phone);
    setField("doctorSpecialty", doctor.specialization);
    setField("doctorQualification", doctor.qualification);
    setField("doctorExperience", doctor.experience);
    setField("doctorDepartment", doctor.department);

    // Restore saved attendance status
    setField("doctorAttendance", doctor.attendance || "Not Set");

    setField("doctorRegistration", doctor.registrationNumber);

    document.getElementById("doctorName").readOnly = true;
    document.getElementById("doctorEmail").readOnly = true;
    document.getElementById("doctorPhone").readOnly = true;

    document.getElementById("doctorPassword").required = false;

    document.querySelector(".account-password-group").hidden = true;

    document.getElementById("modalTitle").textContent =
      "Edit Doctor Profile";

    document.getElementById("modalDescription").textContent =
      "Update professional details. Schedule and leave settings are not changed here.";

    document.getElementById("saveDoctorBtn").textContent =
      "Save Profile";

    document.getElementById("doctorFormMessage").textContent = "";

    document.getElementById("doctorModal").classList.add("show");
  }

  // =====================================
  // CLOSE MODAL
  // =====================================

  function closeModal() {
    document.getElementById("doctorModal")?.classList.remove("show");

    const form = document.getElementById("doctorForm");

    if (form) form.reset();

    ["doctorName", "doctorEmail", "doctorPhone"].forEach(id => {
      const element = document.getElementById(id);

      if (element) element.readOnly = false;
    });
  }


  // -------------------------------------
  // DOCTOR WORK DETAILS MODAL
  // -------------------------------------

  function getAppointments() {
    try {
      const records = JSON.parse(
        localStorage.getItem("semasacareAppointments") || "[]"
      );

      return Array.isArray(records) ? records : [];
    } catch (error) {
      console.error("Unable to load appointments:", error);
      return [];
    }
  }

  function formatAppointmentDate(dateString) {
    if (!dateString) return "-";

    const parts = String(dateString).split("-");
    if (parts.length !== 3) return dateString;

    const [year, month, day] = parts;
    const date = new Date(Number(year), Number(month) - 1, Number(day));

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  }

  function createWorkDetailsModal() {
    if (document.getElementById("doctorWorkModal")) return;

    document.body.insertAdjacentHTML("beforeend", `
      <div class="doctor-modal" id="doctorWorkModal">
        <div class="doctor-modal-content work-modal-content">

          <div class="modal-heading">
            <div>
              <h2 id="workDoctorName">Doctor Work Details</h2>
              <p>Professional information and appointment activity</p>
            </div>

            <button type="button"
              class="close-modal"
              id="closeWorkModal">&times;</button>
          </div>

          <section class="work-profile-section">
            <h3>Professional Information</h3>
            <div class="work-profile-grid" id="workProfileDetails"></div>
          </section>

          <section class="work-stats-grid">
            <div class="work-stat-card">
              <span>Total Appointments</span>
              <strong id="workTotalAppointments">0</strong>
            </div>

            <div class="work-stat-card">
              <span>Pending</span>
              <strong id="workPendingAppointments">0</strong>
            </div>

            <div class="work-stat-card">
              <span>Completed</span>
              <strong id="workCompletedAppointments">0</strong>
            </div>

            <div class="work-stat-card">
              <span>Cancelled</span>
              <strong id="workCancelledAppointments">0</strong>
            </div>
          </section>

          <section class="work-history-section">
            <h3>Appointment History</h3>

            <div class="table-container">
              <table class="dashboard-table work-history-table">
                <thead>
                  <tr>
                    <th>Appointment ID</th>
                    <th>Patient ID</th>
                    <th>Patient Name</th>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody id="workAppointmentBody"></tbody>
              </table>
            </div>
          </section>

          <div class="modal-actions">
            <button type="button"
              class="cancel-btn"
              id="closeWorkModalBtn">Close</button>
          </div>

        </div>
      </div>
    `);

    document.getElementById("closeWorkModal")
      .addEventListener("click", closeWorkDetailsModal);

    document.getElementById("closeWorkModalBtn")
      .addEventListener("click", closeWorkDetailsModal);

    document.getElementById("doctorWorkModal")
      .addEventListener("click", event => {
        if (event.target.id === "doctorWorkModal") {
          closeWorkDetailsModal();
        }
      });
  }

  function closeWorkDetailsModal() {
    document.getElementById("doctorWorkModal")
      ?.classList.remove("show");
  }

  function openWorkDetails(doctor) {
    createWorkDetailsModal();

    const profile = getProfile(doctor.id);

    const appointments = getAppointments().filter(appointment => {
      const sameDoctorId =
        appointment.doctorId != null &&
        String(appointment.doctorId) === String(doctor.id);

      const sameDoctorEmail =
        appointment.doctorEmail &&
        doctor.email &&
        appointment.doctorEmail.toLowerCase() ===
        doctor.email.toLowerCase();

      return sameDoctorId || sameDoctorEmail;
    });

    const statusCounts = {
      Pending: 0,
      Completed: 0,
      Cancelled: 0
    };

    appointments.forEach(appointment => {
      const status = String(appointment.status || "").trim().toLowerCase();

      if (status === "pending") statusCounts.Pending++;
      if (status === "completed") statusCounts.Completed++;
      if (status === "cancelled") statusCounts.Cancelled++;
    });

    document.getElementById("workDoctorName").textContent =
      doctor.name || "Doctor";

    document.getElementById("workTotalAppointments").textContent =
      appointments.length;

    document.getElementById("workPendingAppointments").textContent =
      statusCounts.Pending;

    document.getElementById("workCompletedAppointments").textContent =
      statusCounts.Completed;

    document.getElementById("workCancelledAppointments").textContent =
      statusCounts.Cancelled;

    const profileDetails = [
      ["Doctor ID", `DOC-${doctor.id}`],
      ["Full Name", doctor.name],
      ["Email", doctor.email],
      ["Phone", doctor.phone || "Not provided"],
      ["Specialization", profile?.specialization || "Not completed"],
      ["Qualification", profile?.qualification || "Not provided"],
      ["Experience", profile?.experience !== undefined &&
        profile?.experience !== "" ? `${profile.experience} years` : "Not provided"],
      ["Department", doctor.department || "Not provided"],
      ["Attendance", doctor.attendance || "Not Set"]
    ];

    const profileContainer =
      document.getElementById("workProfileDetails");

    profileContainer.replaceChildren();

    profileDetails.forEach(([label, value]) => {
      const item = document.createElement("div");
      item.className = "work-profile-item";

      const heading = document.createElement("span");
      heading.textContent = label;

      const detail = document.createElement("strong");
      detail.textContent = value || "-";

      item.append(heading, detail);
      profileContainer.appendChild(item);
    });

    const historyBody =
      document.getElementById("workAppointmentBody");

    historyBody.replaceChildren();

    const sortedAppointments = [...appointments].sort((a, b) => {
      const dateCompare = String(b.date || "").localeCompare(
        String(a.date || "")
      );

      return dateCompare ||
        String(b.time || "").localeCompare(String(a.time || ""));
    });

    if (sortedAppointments.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 6;
      cell.className = "empty-message";
      cell.textContent = "No appointments found for this doctor.";

      row.appendChild(cell);
      historyBody.appendChild(row);
    } else {
      sortedAppointments.forEach(appointment => {
        const row = document.createElement("tr");

        const values = [
          appointment.id || "-",
          appointment.patientId || "-",
          appointment.patientName || "-",
          formatAppointmentDate(appointment.date),
          appointment.time || "-",
          appointment.status || "Not Set"
        ];

        values.forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });

        historyBody.appendChild(row);
      });
    }
    const workModal = document.getElementById("doctorWorkModal");

    // Reset modal and page scroll positions
    workModal.scrollTop = 0;

    const modalContent = workModal.querySelector(".doctor-modal-content");

    if (modalContent) {
      modalContent.scrollTop = 0;
    }

    // Display modal
    workModal.classList.add("show");

    // Start the modal at the top
    requestAnimationFrame(() => {
      workModal.scrollTop = 0;

      if (modalContent) {
        modalContent.scrollTop = 0;
      }
    });

  }


  // =====================================
  // SAVE DOCTOR ACCOUNT + PROFILE
  // =====================================

  function saveDoctor(event) {
    event.preventDefault();

    const id = document.getElementById("doctorId").value;
    const isEdit = Boolean(id);

    const name = document.getElementById("doctorName").value.trim();
    const email = document.getElementById("doctorEmail").value.trim().toLowerCase();
    const phone = document.getElementById("doctorPhone").value.trim();
    const password = document.getElementById("doctorPassword").value;

    const specialization = document.getElementById("doctorSpecialty").value;
    const qualification = document.getElementById("doctorQualification").value.trim();
    const experience = Number(document.getElementById("doctorExperience").value);

    const department = document.getElementById("doctorDepartment").value;
    const attendance = document.getElementById("doctorAttendance").value;
    const registrationNumber = document.getElementById("doctorRegistration").value.trim();

    const message = document.getElementById("doctorFormMessage");

    const fail = text => {
      message.textContent = text;
      message.style.color = "#c0392b";
    };

    if (
      !name ||
      !email ||
      !phone ||
      !specialization ||
      !qualification ||
      !department ||
      !attendance ||
      document.getElementById("doctorExperience").value === ""
    ) {
      return fail("Please complete all required fields.");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return fail("Enter a valid email address.");
    }

    if (!/^\d{10}$/.test(phone)) {
      return fail("Enter a valid 10-digit phone number.");
    }

    if (
      !Number.isInteger(experience) ||
      experience < 0 ||
      experience > 70
    ) {
      return fail("Enter experience between 0 and 70 whole years.");
    }

    let nextUsers = readArray(USERS_KEY);
    let nextProfiles = readArray(PROFILES_KEY);

    let userId = id;

    if (!isEdit) {
      if (password.length < 8) {
        return fail(
          "Temporary password must contain at least 8 characters."
        );
      }

      const duplicate = nextUsers.some(
        user =>
          String(user.email || "").toLowerCase() === email
      ) || email === DEMO_DOCTOR.email;

      if (duplicate) {
        return fail("An account with this email already exists.");
      }

      userId = `DOC-${Date.now()}`;

      nextUsers.push({
        id: userId,
        name,
        email,
        phone,
        role: "doctor",
        password,
        isActive: true,
        accountType: "Registered Account",
        createdAt: new Date().toISOString()
      });

    } else {
      const account = nextUsers.find(
        user =>
          String(user.id) === String(userId) &&
          user.role === "doctor"
      );

      if (!account) {
        return fail(
          "Doctor account not found. Refresh and try again."
        );
      }
    }

    const profile = {
      userId: String(userId),
      specialization,
      qualification,
      experience,
      department,
      attendance,
      registrationNumber
    };

    const index = nextProfiles.findIndex(
      p => String(p.userId) === String(userId)
    );

    if (index >= 0) {
      nextProfiles[index] = {
        ...nextProfiles[index],
        ...profile
      };
    } else {
      nextProfiles.push(profile);
    }

    // Save both records. Roll back account write if profile save fails.
    const oldUsers = localStorage.getItem(USERS_KEY);

    if (!saveArray(USERS_KEY, nextUsers)) {
      return fail(
        "Could not save the doctor account. Check browser storage."
      );
    }

    if (!saveArray(PROFILES_KEY, nextProfiles)) {
      if (oldUsers === null) {
        localStorage.removeItem(USERS_KEY);
      } else {
        localStorage.setItem(USERS_KEY, oldUsers);
      }

      return fail(
        "Could not save the doctor profile. No account changes were kept."
      );
    }

    closeModal();
    refreshPage();

    alert(
      isEdit
        ? "Doctor profile updated successfully."
        : "Doctor account and profile created successfully."
    );
  }

  // =====================================
  // ACTIVATE / DEACTIVATE ACCOUNT
  // =====================================

  function toggleAccount(id) {
    const account = users.find(
      user =>
        String(user.id) === String(id) &&
        user.role === "doctor"
    );

    if (!account) return;

    const nextActive = account.isActive === false;
    const action = nextActive ? "activate" : "deactivate";

    if (
      !confirm(
        `Are you sure you want to ${action} this doctor's account?`
      )
    ) {
      return;
    }

    account.isActive = nextActive;

    if (!saveArray(USERS_KEY, users)) {
      alert("Unable to update account status.");
      return;
    }

    refreshPage();
  }



  // =====================================
  // TABLE ACTIONS
  // =====================================

  tableBody.addEventListener("click", function (event) {

    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const doctorId = button.dataset.id;

    const doctor = doctors.find(
      d => String(d.id) === String(doctorId)
    );

    if (!doctor) {
      console.error("Doctor not found:", doctorId);
      return;
    }

    const action = button.dataset.action;

    // EDIT DOCTOR PROFILE
    if (action === "edit") {
      openEditModal(doctor);
      return;
    }

    // VIEW DOCTOR ACTIVITY AND WORK DETAILS
    if (action === "schedule") {
      openWorkDetails(doctor);
      return;
    }

    // ACTIVATE / DEACTIVATE DOCTOR
    if (action === "toggle") {
      toggleAccount(doctor.id);
      return;
    }

  });

  // =====================================
  // SEARCH AND FILTER
  // =====================================

  if (addDoctorBtn) {
    addDoctorBtn.addEventListener("click", openAddModal);
  }

  searchInput.addEventListener("input", renderDoctors);
  specialtyFilter.addEventListener("change", renderDoctors);

  // =====================================
  // REFRESH DATA
  // =====================================

  function refreshPage() {
    loadDoctors();
    updateStatistics();
    renderDoctors();
  }

  window.addEventListener("storage", event => {
    if (
      [USERS_KEY, PROFILES_KEY, SCHEDULES_KEY].includes(event.key)
    ) {
      refreshPage();
    }
  });

  // =====================================
  // MOBILE SIDEBAR
  // =====================================

  document
    .getElementById("menuToggle")
    ?.addEventListener("click", () => {
      document
        .getElementById("sidebar")
        ?.classList.toggle("active");
    });

  // =====================================
  // LOGOUT
  // =====================================

  document
    .getElementById("logoutBtn")
    ?.addEventListener("click", () => {
      if (confirm("Are you sure you want to logout?")) {
        localStorage.removeItem("semasacareSession");
        window.location.replace("../login.html");
      }
    });


  // Refresh when Admin returns to the page.
  window.addEventListener("focus", refreshPage);

  window.addEventListener("pageshow", refreshPage);

  // Refresh when another page/tab updates doctor schedules.
  window.addEventListener("storage", function (event) {
    if (
      event.key === "semasacareDoctorSchedules" ||
      event.key === "semasacareUsers" ||
      event.key === "semasacareDoctorProfiles"
    ) {
      refreshPage();
    }
  });

  // Refresh when the page becomes visible again.
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
      refreshPage();
    }
  });


  // =====================================
  // INITIALIZE
  // =====================================

  refreshPage();
});
