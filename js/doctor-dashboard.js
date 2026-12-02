
/* =====================================
   SemasaCare - Doctor Dashboard
   Dashboard Overview and Appointments
===================================== */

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
    SemasaAuth.redirectByRole(currentUser.role);
    return;
  }


  // =====================================
  // 2. ELEMENTS
  // =====================================

  const appointmentsTable =
    document.getElementById("doctorAppointments");


  // =====================================
  // 3. CURRENT DATE
  // =====================================

  function getTodayString() {

    const today = new Date();

    return [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0")
    ].join("-");
  }


  function updateCurrentDate() {

    const dateElement =
      document.getElementById("currentDate");

    if (!dateElement) return;

    dateElement.textContent =
      new Date().toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      });
  }


  // =====================================
  // 4. DOCTOR INFORMATION
  // =====================================

  function loadDoctorInfo() {

    const doctorName = currentUser.name || "Doctor";

    document.getElementById("doctorName").textContent =
      doctorName;

    document.getElementById("headerName").textContent =
      doctorName;

    document.getElementById("welcomeHeading").textContent =
      `Welcome, ${doctorName}!`;
  }


  // =====================================
  // 5. DATE NORMALIZATION
  // =====================================

  function normalizeDate(value) {

    const date = String(value || "").trim();

    // YYYY-MM-DD
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(date)) {

      const [year, month, day] =
        date.split("-").map(Number);

      return [
        year,
        String(month).padStart(2, "0"),
        String(day).padStart(2, "0")
      ].join("-");
    }

    // DD-MM-YYYY or DD/MM/YYYY
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(date)) {

      const [day, month, year] =
        date.split(/[-/]/).map(Number);

      return [
        year,
        String(month).padStart(2, "0"),
        String(day).padStart(2, "0")
      ].join("-");
    }

    return "";
  }


  // =====================================
  // 6. APPOINTMENT TIMESTAMP
  // =====================================

  function getAppointmentTimestamp(appointment) {

    const normalizedDate =
      normalizeDate(appointment.date);

    if (!normalizedDate) return 0;

    const time =
      String(appointment.time || "").trim();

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

    const [year, month, day] =
      normalizedDate.split("-").map(Number);

    return new Date(
      year,
      month - 1,
      day,
      hours,
      minutes
    ).getTime();
  }


  // =====================================
  // 7. LOAD APPOINTMENTS
  // =====================================

  function loadAppointments() {

    try {

      const data = JSON.parse(
        localStorage.getItem("semasacareAppointments") || "[]"
      );

      return Array.isArray(data) ? data : [];

    } catch (error) {

      console.error(
        "Unable to load appointments:",
        error
      );

      return [];
    }
  }


  // =====================================
  // 8. MATCH APPOINTMENTS TO DOCTOR
  // =====================================

  function getDoctorAppointments() {

    const allAppointments = loadAppointments();

    const doctorId =
      String(currentUser.id || "");

    const doctorEmail =
      String(currentUser.email || "")
        .trim()
        .toLowerCase();

    return allAppointments.filter(appointment => {

      const appointmentDoctorId =
        String(appointment.doctorId || "");

      const appointmentDoctorEmail =
        String(appointment.doctorEmail || "")
          .trim()
          .toLowerCase();

      return (
        (doctorId && appointmentDoctorId === doctorId) ||
        (
          doctorEmail &&
          appointmentDoctorEmail === doctorEmail
        )
      );
    });
  }


  function getPatientForAppointment(appointment) {

    const registeredPatients = (() => {
      try {
        const data = JSON.parse(
          localStorage.getItem("semasacarePatients") || "[]"
        );

        return Array.isArray(data) ? data : [];

      } catch (error) {
        console.error("Patient loading error:", error);
        return [];
      }
    })();

    const patientId = String(appointment.patientId || "");

    const email = String(
      appointment.patientEmail || appointment.email || ""
    ).trim().toLowerCase();

    const phone = String(
      appointment.patientPhone || appointment.phone || ""
    ).trim();

    const name = String(
      appointment.patientName || ""
    ).trim().toLowerCase();

    let patient = registeredPatients.find(item =>
      patientId && String(item.id) === patientId
    );

    if (!patient && email) {
      patient = registeredPatients.find(item =>
        String(item.email || item.patientEmail || "")
          .trim().toLowerCase() === email
      );
    }

    if (!patient && phone) {
      patient = registeredPatients.find(item =>
        String(item.phone || item.patientPhone || "")
          .trim() === phone
      );
    }

    if (!patient && name) {
      patient = registeredPatients.find(item =>
        String(item.name || item.patientName || "")
          .trim().toLowerCase() === name
      );
    }

    const patientRecord = patient || {
      id: patientId,
      name: appointment.patientName || "Unknown Patient",
      email,
      phone
    };

    // Must match the patient key used by Consultation
    const patientKey = String(
      patientRecord.id ||
      patientRecord.email ||
      patientRecord.phone ||
      patientRecord.name
    ).toLowerCase();

    return {
      ...patientRecord,
      _key: patientKey
    };
  }


  // =====================================
  // 9. STATUS BADGE
  // =====================================

  function createStatusBadge(status) {

    const badge = document.createElement("span");

    const safeStatus =
      String(status || "Pending").trim();

    const normalized =
      safeStatus.toLowerCase();

    const statusClasses = {

      "pending": "pending",
      "checked in": "checked-in",
      "in consultation": "in-consultation",
      "awaiting results": "awaiting-results",
      "result review": "result-review",
      "awaiting pharmacy": "awaiting-pharmacy",
      "completed": "completed",
      "cancelled": "cancelled",
      "no show": "no-show",
      "no-show": "no-show"
    };

    badge.className = "doctor-appointment-status";

    badge.textContent = safeStatus;

    badge.classList.add(
      statusClasses[normalized] || "pending"
    );

    return badge;
  }


  // =====================================
  // 10. DISPLAY TODAY'S APPOINTMENTS
  // =====================================


  function renderAppointments(appointments) {

    appointmentsTable.replaceChildren();

    const todayString = getTodayString();

    const todaysAppointments = appointments
      .filter(appointment =>
        normalizeDate(appointment.date) === todayString
      )
      .sort((a, b) =>
        getAppointmentTimestamp(a) -
        getAppointmentTimestamp(b)
      );

    if (!todaysAppointments.length) {

      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 6;
      cell.className = "empty-message";
      cell.textContent = "No appointments scheduled for today.";

      row.appendChild(cell);
      appointmentsTable.appendChild(row);

      return;
    }

    todaysAppointments.forEach(appointment => {

      const row = document.createElement("tr");

      const patient = getPatientForAppointment(appointment);

      // Patient Name
      const nameCell = document.createElement("td");
      nameCell.textContent =
        patient.name || appointment.patientName || "N/A";

      // Patient ID
      const idCell = document.createElement("td");
      idCell.textContent = patient.id || "Not Available";

      // Date
      const dateCell = document.createElement("td");
      dateCell.textContent = appointment.date || "N/A";

      // Time
      const timeCell = document.createElement("td");
      timeCell.textContent = appointment.time || "N/A";

      // Status
      const statusCell = document.createElement("td");
      statusCell.appendChild(
        createStatusBadge(appointment.status)
      );

      // Action
      const actionCell = document.createElement("td");

      const viewButton = document.createElement("button");

      viewButton.type = "button";
      viewButton.className = "doctor-view-patient-btn";
      viewButton.innerHTML =
        '<i class="fas fa-eye"></i> View Patient';

      viewButton.addEventListener("click", () => {

        if (!patient._key || patient.name === "Unknown Patient") {
          alert("Unable to identify this patient. Please check the patient registration.");
          return;
        }

        sessionStorage.setItem(
          "semasacareSelectedConsultationPatient",
          JSON.stringify({
            patientId: patient.id || "",
            patientKey: patient._key,
            patientEmail: patient.email || "",
            patientPhone: patient.phone || "",
            patientName: patient.name || ""
          })
        );

        window.location.href =
          "../doctor/medical-records.html";
      });

      actionCell.appendChild(viewButton);

      row.append(
        nameCell,
        idCell,
        dateCell,
        timeCell,
        statusCell,
        actionCell
      );

      appointmentsTable.appendChild(row);
    });
  }

  // =====================================
  // 11. UPDATE DASHBOARD STATISTICS
  // =====================================




  function updateDashboard() {

    const appointments = getDoctorAppointments();
    const todayString = getTodayString();

    // Get only today's appointments
    const todaysAppointments = appointments.filter(appointment =>
      normalizeDate(appointment.date) === todayString
    );

    // Pending appointments today
    const pendingToday = todaysAppointments.filter(appointment => {
      const status = String(
        appointment.status || "Pending"
      ).trim().toLowerCase();

      return status === "pending";
    });

    // Completed appointments today
    const completedToday = todaysAppointments.filter(appointment => {
      const status = String(
        appointment.status || ""
      ).trim().toLowerCase();

      return status === "completed";
    });

    // Cancelled appointments today
    const cancelledToday = todaysAppointments.filter(appointment => {
      const status = String(
        appointment.status || ""
      ).trim().toLowerCase();

      return status === "cancelled";
    });

    // Update dashboard cards
    document.getElementById("todayAppointments").textContent =
      todaysAppointments.length;

    document.getElementById("pendingAppointments").textContent =
      pendingToday.length;

    document.getElementById("completedAppointments").textContent =
      completedToday.length;

    document.getElementById("cancelledAppointments").textContent =
      cancelledToday.length;

    // Display today's appointments
    renderAppointments(appointments);

    updateCurrentDate();
  }



  // =====================================
  // 12. MOBILE SIDEBAR
  // =====================================

  document.getElementById("menuToggle")
    ?.addEventListener("click", () => {

      document.getElementById("sidebar")
        ?.classList.toggle("active");
    });


  // =====================================
  // 13. LOGOUT
  // =====================================

  document.getElementById("logoutBtn")
    ?.addEventListener("click", () => {

      SemasaAuth.logout();
    });


  // =====================================
  // 14. AUTOMATIC DATA REFRESH
  // =====================================

  window.addEventListener("storage", event => {

    if (
      event.key === "semasacareAppointments" ||
      event.key === null
    ) {
      updateDashboard();
    }
  });


  window.addEventListener("pageshow", () => {

    loadDoctorInfo();

    updateDashboard();
  });


  window.addEventListener("focus", updateDashboard);


  document.addEventListener("visibilitychange", () => {

    if (!document.hidden) {
      updateDashboard();
    }
  });


  // Refresh every 15 seconds
  setInterval(() => {

    if (!document.hidden) {
      updateDashboard();
    }

  }, 15000);


  // =====================================
  // 15. INITIALIZE DASHBOARD
  // =====================================

  loadDoctorInfo();

  updateDashboard();

});
