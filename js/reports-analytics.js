// =============================================
// SEMASACARE - REPORTS & ANALYTICS
// =============================================

document.addEventListener("DOMContentLoaded", function () {
  // =============================================
  // 1. ADMIN AUTHENTICATION
  // =============================================

  const currentUser = SemasaAuth.getCurrentUser();

  if (!currentUser || currentUser.role !== "admin") {
    window.location.href = "../login.html";
    return;
  }

  const adminName = document.getElementById("adminName");

  if (adminName) {
    adminName.textContent = currentUser.name || "Administrator";
  }

  // =============================================
  // 2. ELEMENTS
  // =============================================

  const currentDate = document.getElementById("currentDate");
  const monthlyChart = document.getElementById("monthlyChart");
  const statusList = document.querySelector(".report-status-list");

  const STORAGE_KEYS = {
    patients: "semasacarePatients",
    users: "semasacareUsers",
    doctors: "semasacareDoctorProfiles",
    appointments: "semasacareAppointments",
  };

  // =============================================
  // 3. DISPLAY CURRENT DATE
  // =============================================

  if (currentDate) {
    currentDate.textContent = new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  // =============================================
  // 4. READ LOCAL STORAGE SAFELY
  // =============================================

  function readStorage(key) {
    try {
      const data = JSON.parse(localStorage.getItem(key) || "[]");

      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error("Unable to read " + key, error);
      return [];
    }
  }

  // =============================================
  // 5. HELPER FUNCTIONS
  // =============================================

  function updateValue(id, value) {
    const element = document.getElementById(id);

    if (element) {
      element.textContent = Number(value).toLocaleString("en-IN");
    }
  }

  function getRole(user) {
    return String(user.role || "")
      .trim()
      .toLowerCase();
  }

  function getIdentity(record) {
    return String(
      record.userId || record.id || record.email || record.userEmail || "",
    )
      .trim()
      .toLowerCase();
  }

  function uniqueRecords(records) {
    const seen = new Set();

    return records.filter(function (record) {
      const identity = getIdentity(record);

      if (!identity) return true;
      if (seen.has(identity)) return false;

      seen.add(identity);
      return true;
    });
  }

  // =============================================
  // 6. APPOINTMENT STATUS NORMALIZATION
  // =============================================

  const knownStatuses = {
    pending: {
      label: "Pending",
      className: "pending-dot",
    },

    confirmed: {
      label: "Confirmed",
      className: "confirmed-dot",
    },

    scheduled: {
      label: "Scheduled",
      className: "confirmed-dot",
    },

    completed: {
      label: "Completed",
      className: "completed-dot",
    },

    cancelled: {
      label: "Cancelled",
      className: "cancelled-dot",
    },

    canceled: {
      label: "Cancelled",
      className: "cancelled-dot",
    },

    "checked-in": {
      label: "Checked In",
      className: "completed-dot",
    },

    "in-progress": {
      label: "In Progress",
      className: "pending-dot",
    },

    "no-show": {
      label: "No Show",
      className: "cancelled-dot",
    },
  };

  function normalizeStatus(value) {
    const status = String(value || "Not Set")
      .trim()
      .toLowerCase()
      .replace(/[_\s]+/g, "-");

    return status || "not-set";
  }

  function formatStatusLabel(status) {
    return status
      .split("-")
      .map(function (word) {
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(" ");
  }

  // =============================================
  // 7. APPOINTMENT STATUS REPORT
  // =============================================

  function renderAppointmentStatuses(appointments) {
    if (!statusList) return;

    const statusCounts = {};

    appointments.forEach(function (appointment) {
      const status = normalizeStatus(appointment.status);

      statusCounts[status] = (statusCounts[status] || 0) + 1;
    });

    // Clear existing static status rows
    statusList.textContent = "";

    const preferredOrder = [
      "confirmed",
      "scheduled",
      "pending",
      "completed",
      "cancelled",
      "canceled",
    ];

    const displayedStatuses = [];

    preferredOrder.forEach(function (status) {
      if (
        Object.prototype.hasOwnProperty.call(statusCounts, status) &&
        !displayedStatuses.includes(status)
      ) {
        displayedStatuses.push(status);
      }
    });

    // Add any unfamiliar statuses automatically
    Object.keys(statusCounts)
      .filter(function (status) {
        return !displayedStatuses.includes(status);
      })
      .sort()
      .forEach(function (status) {
        displayedStatuses.push(status);
      });

    if (displayedStatuses.length === 0) {
      const emptyMessage = document.createElement("p");
      emptyMessage.textContent = "No appointment records available.";
      statusList.appendChild(emptyMessage);
      return;
    }

    displayedStatuses.forEach(function (status) {
      const known = knownStatuses[status];

      const item = document.createElement("div");
      item.className = "report-status-item";

      const labelContainer = document.createElement("div");

      const dot = document.createElement("span");
      dot.className = "status-dot " + (known ? known.className : "pending-dot");

      const label = document.createElement("span");
      label.textContent = known ? known.label : formatStatusLabel(status);

      const count = document.createElement("strong");
      count.textContent = statusCounts[status];

      labelContainer.append(dot, label);
      item.append(labelContainer, count);

      statusList.appendChild(item);
    });
  }

  // =============================================
  // 8. NORMALIZE APPOINTMENT DATE
  // =============================================

  function parseAppointmentDate(value) {
    if (!value) return null;

    const dateString = String(value).trim();

    let year;
    let month;
    let day;

    // YYYY-MM-DD
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(dateString)) {
      [year, month, day] = dateString.split("-").map(Number);
    }

    // DD-MM-YYYY or DD/MM/YYYY
    else if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(dateString)) {
      [day, month, year] = dateString.split(/[-/]/).map(Number);
    }

    // ISO date-time
    else if (/^\d{4}-\d{2}-\d{2}T/.test(dateString)) {
      const datePart = dateString.substring(0, 10);
      [year, month, day] = datePart.split("-").map(Number);
    } else {
      return null;
    }

    const parsedDate = new Date(year, month - 1, day);

    if (
      parsedDate.getFullYear() !== year ||
      parsedDate.getMonth() !== month - 1 ||
      parsedDate.getDate() !== day
    ) {
      return null;
    }

    return parsedDate;
  }

  // =============================================
  // 9. APPOINTMENT STATISTICS - WEEKLY / MONTHLY
  // =============================================

  function renderAppointmentStatistics(appointments) {
    if (!monthlyChart) return;

    const periodSelect = document.getElementById("appointmentPeriod");
    const subtitle = document.getElementById("appointmentChartSubtitle");

    const selectedPeriod = periodSelect ? periodSelect.value : "monthly";

    monthlyChart.textContent = "";

    const today = new Date();

    const chartData = [];

    // =============================================
    // WEEKLY VIEW - LAST 7 DAYS
    // =============================================

    if (selectedPeriod === "weekly") {
      if (subtitle) {
        subtitle.textContent = "Last 7 days";
      }

      for (let i = 6; i >= 0; i--) {
        const date = new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate() - i,
        );

        chartData.push({
          date: date,
          label: date.toLocaleDateString("en-IN", {
            weekday: "short",
          }),
          count: 0,
        });
      }

      appointments.forEach(function (appointment) {
        const appointmentDate = parseAppointmentDate(appointment.date);

        if (!appointmentDate) return;

        const data = chartData.find(function (item) {
          return (
            item.date.getFullYear() === appointmentDate.getFullYear() &&
            item.date.getMonth() === appointmentDate.getMonth() &&
            item.date.getDate() === appointmentDate.getDate()
          );
        });

        if (data) {
          data.count++;
        }
      });
    }

    // =============================================
    // MONTHLY VIEW - LAST 6 MONTHS
    // =============================================
    else {
      if (subtitle) {
        subtitle.textContent = "Last 6 months";
      }

      for (let i = 5; i >= 0; i--) {
        const date = new Date(today.getFullYear(), today.getMonth() - i, 1);

        chartData.push({
          year: date.getFullYear(),
          month: date.getMonth(),

          label: date.toLocaleDateString("en-IN", {
            month: "short",
          }),

          count: 0,
        });
      }

      appointments.forEach(function (appointment) {
        const appointmentDate = parseAppointmentDate(appointment.date);

        if (!appointmentDate) return;

        const data = chartData.find(function (item) {
          return (
            item.year === appointmentDate.getFullYear() &&
            item.month === appointmentDate.getMonth()
          );
        });

        if (data) {
          data.count++;
        }
      });
    }

    // =============================================
    // RENDER CHART
    // =============================================

    const maxCount = Math.max(
      ...chartData.map(function (item) {
        return item.count;
      }),
      1,
    );

    monthlyChart.classList.add("monthly-chart");

    monthlyChart.classList.toggle("weekly-chart", selectedPeriod === "weekly");

    chartData.forEach(function (item) {
      const barItem = document.createElement("div");
      barItem.className = "monthly-bar-item";

      const count = document.createElement("strong");
      count.textContent = item.count;

      const bar = document.createElement("div");
      bar.className = "monthly-bar";

      const height = Math.max((item.count / maxCount) * 130, 4);

      bar.style.height = height + "px";

      bar.title = item.count + " appointments";

      const label = document.createElement("span");
      label.textContent = item.label;

      barItem.append(count, bar, label);

      monthlyChart.appendChild(barItem);
    });
  }

  // =============================================
  // 10. LOAD AND RENDER REPORTS
  // =============================================

  function loadReports() {
    const patients = readStorage(STORAGE_KEYS.patients);
    const users = readStorage(STORAGE_KEYS.users);
    const doctorProfiles = readStorage(STORAGE_KEYS.doctors);
    const appointments = readStorage(STORAGE_KEYS.appointments);

    // Patient records are maintained centrally
    const uniquePatients = uniqueRecords(patients);

    // Get doctor accounts
    const doctorUsers = users.filter(function (user) {
      return getRole(user) === "doctor";
    });

    // Merge doctor profiles and doctor accounts
    // without counting the same doctor twice
    const allDoctors = uniqueRecords([...doctorProfiles, ...doctorUsers]);

    // Staff excludes patients, doctors and administrators
    const staff = users.filter(function (user) {
      const role = getRole(user);

      return role !== "patient" && role !== "doctor" && role !== "admin";
    });

    // Summary cards
    updateValue("reportPatients", uniquePatients.length);
    updateValue("reportDoctors", allDoctors.length);
    updateValue("reportAppointments", appointments.length);
    updateValue("reportStaff", staff.length);

    // User overview
    updateValue("registeredPatients", uniquePatients.length);
    updateValue("registeredDoctors", allDoctors.length);

    // Appointment statuses
    renderAppointmentStatuses(appointments);

    // Monthly statistics
    renderAppointmentStatistics(appointments);
  }

  // =============================================
  // 11. MOBILE SIDEBAR
  // =============================================

  const menuToggle = document.getElementById("menuToggle");
  const sidebar = document.querySelector(".sidebar");

  if (menuToggle && sidebar) {
    menuToggle.addEventListener("click", function () {
      sidebar.classList.toggle("active");
    });

    sidebar.querySelectorAll(".menu-item").forEach(function (link) {
      link.addEventListener("click", function () {
        sidebar.classList.remove("active");
      });
    });
  }

  // =============================================
  // 12. LOGOUT
  // =============================================

  const logoutBtn = document.getElementById("logoutBtn");

  if (logoutBtn) {
    logoutBtn.addEventListener("click", function () {
      SemasaAuth.logout();
    });
  }

  // =============================================
  // 13. REFRESH REPORTS WHEN DATA CHANGES
  // =============================================

  window.addEventListener("storage", function (event) {
    if (event.key === null || Object.values(STORAGE_KEYS).includes(event.key)) {
      loadReports();
    }
  });

  window.addEventListener("focus", loadReports);

  // Appointment period filter

  const appointmentPeriod = document.getElementById("appointmentPeriod");

  if (appointmentPeriod) {
    appointmentPeriod.addEventListener("change", function () {
      const appointments = readStorage(STORAGE_KEYS.appointments);

      renderAppointmentStatistics(appointments);
    });
  }

  // =============================================
  // 14. INITIALIZE
  // =============================================

  loadReports();
});
