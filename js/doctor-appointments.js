/* ==========================================
   SEMASACARE - DOCTOR APPOINTMENTS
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
      accountant: "../accountant-dashboard.html",
    };

    window.location.href = dashboardPaths[currentUser.role] || "../login.html";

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
  const statusFilter = document.getElementById("statusFilter");
  const resetFilters = document.getElementById("resetFilters");

  const customDateFilters = document.getElementById("customDateFilters");
  const startDateFilter = document.getElementById("startDateFilter");
  const endDateFilter = document.getElementById("endDateFilter");

  const totalAppointments = document.getElementById("totalAppointments");
  const pendingAppointments = document.getElementById("pendingAppointments");
  const completedAppointments = document.getElementById(
    "completedAppointments",
  );
  const cancelledAppointments = document.getElementById(
    "cancelledAppointments",
  );

  const showingCount = document.getElementById("showingCount");

  // =====================================
  // 3. DOCTOR INFORMATION
  // =====================================

  const name = currentUser.name || "Doctor";

  if (doctorName) doctorName.textContent = name;
  if (headerName) headerName.textContent = name;

  function updateCurrentDate() {
    if (!currentDate) return;

    currentDate.textContent = new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  updateCurrentDate();

  // =====================================
  // 4. LOAD APPOINTMENTS
  // =====================================

  function getAppointments() {
    try {
      const data = JSON.parse(
        localStorage.getItem("semasacareAppointments") || "[]",
      );

      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error("Unable to load appointments:", error);
      return [];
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
      const appointmentDoctorId = String(appointment.doctorId ?? "");

      const appointmentDoctorEmail = String(appointment.doctorEmail || "")
        .trim()
        .toLowerCase();

      return (
        (doctorId && appointmentDoctorId === doctorId) ||
        (doctorEmail && appointmentDoctorEmail === doctorEmail)
      );
    });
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
        String(day).padStart(2, "0"),
      ].join("-");
    }

    // DD-MM-YYYY or DD/MM/YYYY
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(date)) {
      const [day, month, year] = date.split(/[-/]/).map(Number);

      return [
        year,
        String(month).padStart(2, "0"),
        String(day).padStart(2, "0"),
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

  function formatDate(value) {
    const normalized = normalizeDate(value);

    if (!normalized) return value || "N/A";

    const [year, month, day] = normalized.split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  // =====================================
  // 7. DATE RANGE FILTER
  // =====================================

  function getSelectedDateRange() {
    const selectedRange = dateRangeFilter?.value || "today";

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
        startDate = new Date(today.getFullYear(), today.getMonth(), 1);

        break;

      case "lastMonth":
        startDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);

        endDate = new Date(today.getFullYear(), today.getMonth(), 0);

        break;

      case "custom": {
        const from = startDateFilter?.value || "";
        const to = endDateFilter?.value || "";

        if (!from || !to || from > to) {
          return null;
        }

        return {
          start: from,
          end: to,
        };
      }

      case "today":
      default:
        break;
    }

    return {
      start: getLocalDateString(startDate),
      end: getLocalDateString(endDate),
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

  // =====================================
  // 8. APPOINTMENT DATE AND TIME SORTING
  // =====================================

  function getAppointmentTimestamp(appointment) {
    const date = normalizeDate(appointment.date);

    if (!date) return Number.MAX_SAFE_INTEGER;

    const time = String(appointment.time || "").trim();

    let hours = 0;
    let minutes = 0;

    const match = time.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);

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

    return new Date(year, month - 1, day, hours, minutes).getTime();
  }

  // =====================================
  // 9. STATUS BADGES
  // =====================================

  function createStatusBadge(status) {
    const badge = document.createElement("span");

    const safeStatus = String(status || "Pending").trim();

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
      "no-show": "no-show",
    };

    badge.classList.add(statusClasses[normalized] || "pending");

    badge.textContent = safeStatus;

    return badge;
  }

  // =====================================
  // 10. UPDATE STATISTICS
  // =====================================

  function updateStatistics(appointments) {
    const rangeAppointments = getAppointmentsInSelectedRange(appointments);

    if (totalAppointments) {
      totalAppointments.textContent = rangeAppointments.length;
    }

    if (pendingAppointments) {
      pendingAppointments.textContent = rangeAppointments.filter(
        (item) =>
          String(item.status || "Pending")
            .trim()
            .toLowerCase() === "pending",
      ).length;
    }

    if (completedAppointments) {
      completedAppointments.textContent = rangeAppointments.filter(
        (item) =>
          String(item.status || "")
            .trim()
            .toLowerCase() === "completed",
      ).length;
    }

    if (cancelledAppointments) {
      cancelledAppointments.textContent = rangeAppointments.filter(
        (item) =>
          String(item.status || "")
            .trim()
            .toLowerCase() === "cancelled",
      ).length;
    }
  }

  // =====================================
  // 11. FIND PATIENT FOR APPOINTMENT
  // =====================================

  function getPatientForAppointment(appointment) {
    try {
      const patients = JSON.parse(
        localStorage.getItem("semasacarePatients") || "[]",
      );

      if (!Array.isArray(patients)) return null;

      const appointmentPatientId = String(appointment.patientId || "")
        .trim()
        .toLowerCase();

      const appointmentEmail = String(
        appointment.patientEmail || appointment.email || "",
      )
        .trim()
        .toLowerCase();

      const appointmentPhone = String(
        appointment.patientPhone || appointment.phone || "",
      ).trim();

      const appointmentName = String(appointment.patientName || "")
        .trim()
        .toLowerCase();

      // Match by permanent patient ID first
      let patient = appointmentPatientId
        ? patients.find(
            (item) =>
              String(item.id || item.patientId || "")
                .trim()
                .toLowerCase() === appointmentPatientId,
          )
        : null;

      // Match by email
      if (!patient && appointmentEmail) {
        patient = patients.find(
          (item) =>
            String(item.email || "")
              .trim()
              .toLowerCase() === appointmentEmail,
        );
      }

      // Match by phone
      if (!patient && appointmentPhone) {
        patient = patients.find(
          (item) =>
            String(item.phone || item.mobile || "").trim() === appointmentPhone,
        );
      }

      // Last fallback: name
      if (!patient && appointmentName) {
        patient = patients.find(
          (item) =>
            String(item.name || item.fullName || "")
              .trim()
              .toLowerCase() === appointmentName,
        );
      }

      if (!patient) return null;

      const patientKey = String(
        patient.id ||
          patient.patientId ||
          patient.email ||
          patient.phone ||
          patient.name ||
          "",
      ).trim();

      return {
        patient,
        patientKey,
      };
    } catch (error) {
      console.error("Unable to find patient:", error);
      return null;
    }
  }

  // =====================================
  // 12. VIEW PATIENT
  // =====================================

  function viewPatient(appointment) {
    const patientData = getPatientForAppointment(appointment);

    if (!patientData) {
      alert("Patient record not found. Please check patient registration.");

      return;
    }

    const patient = patientData.patient;

    const selectedPatient = {
      patientId: patient.patientId || patient.id || "",
      patientKey: patientData.patientKey,
      patientEmail: patient.email || "",
      patientPhone: patient.phone || patient.mobile || "",
      patientName: patient.name || patient.fullName || "",
    };

    sessionStorage.setItem(
      "semasacareSelectedConsultationPatient",
      JSON.stringify(selectedPatient),
    );

    window.location.href = "medical-records.html";
  }

  // =====================================
  // 13. RENDER APPOINTMENT TABLE
  // =====================================

  function renderAppointments() {
    if (!tableBody) return;

    const appointments = getDoctorAppointments();

    const range = getSelectedDateRange();

    const searchText = String(searchPatient?.value || "")
      .trim()
      .toLowerCase();

    const selectedStatus = statusFilter?.value || "all";

    tableBody.replaceChildren();

    if (!range) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 7;
      cell.className = "empty-message";
      cell.textContent = "Please select valid From and To dates.";

      row.appendChild(cell);
      tableBody.appendChild(row);

      if (showingCount) showingCount.textContent = "0";

      return;
    }

    const filteredAppointments = appointments.filter((appointment) => {
      const patientName = String(appointment.patientName || "").toLowerCase();

      const appointmentDate = normalizeDate(appointment.date);

      const appointmentStatus = String(appointment.status || "Pending").trim();

      const matchesSearch = patientName.includes(searchText);

      const matchesDate =
        appointmentDate &&
        appointmentDate >= range.start &&
        appointmentDate <= range.end;

      const matchesStatus =
        selectedStatus === "all" ||
        appointmentStatus.toLowerCase() === selectedStatus.toLowerCase();

      return matchesSearch && matchesDate && matchesStatus;
    });

    // Earliest appointment first
    filteredAppointments.sort((a, b) => {
      return getAppointmentTimestamp(a) - getAppointmentTimestamp(b);
    });

    if (showingCount) {
      showingCount.textContent = filteredAppointments.length;
    }

    if (filteredAppointments.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 7;
      cell.className = "empty-message";

      cell.textContent =
        appointments.length === 0
          ? "No appointments assigned to you yet."
          : "No appointments match your selected filters.";

      row.appendChild(cell);
      tableBody.appendChild(row);

      return;
    }

    filteredAppointments.forEach((appointment) => {
      const row = document.createElement("tr");

      const values = [
        appointment.id || "N/A",
        appointment.patientName || "N/A",
        appointment.patientPhone || appointment.phone || "N/A",
        formatDate(appointment.date),
        appointment.time || "N/A",
      ];

      values.forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;

        row.appendChild(cell);
      });

      // STATUS
      const statusCell = document.createElement("td");

      statusCell.appendChild(createStatusBadge(appointment.status));

      row.appendChild(statusCell);

      // ACTION - VIEW PATIENT
      const actionCell = document.createElement("td");

      const viewButton = document.createElement("button");

      viewButton.type = "button";
      viewButton.className = "appointment-action-btn";

      viewButton.innerHTML = `
                <i class="fas fa-eye"></i>
                View Patient
            `;

      viewButton.addEventListener("click", () => {
        viewPatient(appointment);
      });

      actionCell.appendChild(viewButton);
      row.appendChild(actionCell);

      tableBody.appendChild(row);
    });
  }

  // =====================================
  // 14. REFRESH PAGE DATA
  // =====================================

  function refreshDashboard() {
    const appointments = getDoctorAppointments();

    updateStatistics(appointments);
    renderAppointments();
    updateCurrentDate();
  }

  // =====================================
  // 15. SEARCH AND FILTER EVENTS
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
  // 16. SIDEBAR
  // =====================================

  document.getElementById("menuToggle")?.addEventListener("click", () => {
    document.getElementById("sidebar")?.classList.toggle("active");
  });

  // =====================================
  // 17. LOGOUT
  // =====================================

  document.getElementById("logoutBtn")?.addEventListener("click", () => {
    localStorage.removeItem("semasacareSession");

    window.location.replace("../login.html");
  });

  // =====================================
  // 18. AUTOMATIC DATA REFRESH
  // =====================================

  window.addEventListener("storage", (event) => {
    if (
      event.key === "semasacareAppointments" ||
      event.key === "semasacarePatients" ||
      event.key === null
    ) {
      refreshDashboard();
    }
  });

  window.addEventListener("pageshow", refreshDashboard);
  window.addEventListener("focus", refreshDashboard);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      refreshDashboard();
    }
  });

  // =====================================
  // 19. INITIALIZE
  // =====================================

  if (dateRangeFilter) {
    dateRangeFilter.value = "today";
  }

  if (statusFilter) {
    statusFilter.value = "all";
  }

  if (customDateFilters) {
    customDateFilters.hidden = true;
  }

  refreshDashboard();
});
