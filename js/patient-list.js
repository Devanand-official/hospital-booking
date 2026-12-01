
document.addEventListener("DOMContentLoaded", function () {
  /* =========================================
     1. AUTHENTICATION & ROLE ACCESS
  ========================================= */

  const currentUser = SemasaAuth.getCurrentUser();

  if (!currentUser) {
    window.location.href = "login.html";
    return;
  }

  const allowedRoles = ["admin", "receptionist"];

  if (!allowedRoles.includes(currentUser.role)) {
    window.location.href = "login.html";
    return;
  }

  const isAdmin = currentUser.role === "admin";

  const roleNames = {
    admin: "System Admin",
    receptionist: "Receptionist",
    doctor: "Doctor",
    pharmacist: "Pharmacist",
    laboratory: "Laboratory Technician",
    radiology: "Radiology Technician",
    accountant: "Accountant"
  };

  const displayName = isAdmin
    ? "Administrator"
    : currentUser.name || "Receptionist";

  const displayRole = roleNames[currentUser.role] || currentUser.role;

  /* =========================================
     2. PROFILE INFORMATION
  ========================================= */

  const staffName = document.getElementById("staffName");
  const staffRole = document.getElementById("staffRole");
  const headerName = document.getElementById("headerName");
  const headerRole = document.getElementById("headerRole");

  if (staffName) staffName.textContent = displayName;
  if (staffRole) staffRole.textContent = displayRole;

  if (headerName) {
    headerName.textContent = isAdmin
      ? "Hospital Admin"
      : displayName;
  }

  if (headerRole) headerRole.textContent = displayRole;

  const profileIcon = document.querySelector(".profile-icon i");
  const headerIcon = document.querySelector(".header-avatar i");

  if (profileIcon) {
    profileIcon.className = isAdmin
      ? "fas fa-user-shield"
      : "fas fa-user-tie";
  }

  if (headerIcon) {
    headerIcon.className = isAdmin
      ? "fas fa-user-shield"
      : "fas fa-user-tie";
  }

  /* =========================================
     3. ADMIN SIDEBAR
  ========================================= */

  const sidebarMenu = document.querySelector(".sidebar-menu");

  if (isAdmin && sidebarMenu) {
    sidebarMenu.innerHTML = `
            <p class="menu-heading">MAIN MENU</p>

            <a href="dashboards/admin-dashboard.html" class="menu-item">
                <i class="fas fa-chart-pie"></i>
                <span>Dashboard</span>
            </a>

            <a href="./admin/user-management.html" class="menu-item">
                <i class="fas fa-users"></i>
                <span>User Management</span>
            </a>

            <a href="patient-list.html" class="menu-item active">
                <i class="fas fa-user-injured"></i>
                <span>Patient Records</span>
            </a>

            <a href="./admin/manage-doctors.html" class="menu-item">
                <i class="fas fa-user-doctor"></i>
                <span>Doctors</span>
            </a>

            <a href="./admin/departments.html" class="menu-item">
                <i class="fas fa-hospital"></i>
                <span>Departments</span>
            </a>

            <p class="menu-heading">HOSPITAL SERVICES</p>

            <a href="./admin/pharmacy-monitoring.html" class="menu-item">
                <i class="fas fa-pills"></i>
                <span>Pharmacy</span>
            </a>

            <a href="./admin/laboratory-monitoring.html" class="menu-item">
                <i class="fas fa-flask"></i>
                <span>Laboratory</span>
            </a>

            <a href="./admin/radiology-monitoring.html" class="menu-item">
                <i class="fas fa-x-ray"></i>
                <span>Radiology</span>
            </a>

            <a href="./admin/billing.html" class="menu-item">
                <i class="fas fa-file-invoice-dollar"></i>
                <span>Billing & Payments</span>
            </a>

            <p class="menu-heading">SYSTEM</p>

            <a href="./admin/reports-analytics.html" class="menu-item">
                <i class="fas fa-chart-line"></i>
                <span>Reports & Analytics</span>
            </a>

            <a href="./admin/hospital-settings.html" class="menu-item">
                <i class="fas fa-cog"></i>
                <span>Hospital Settings</span>
            </a>
        `;
  }

  /* =========================================
     4. PAGE ELEMENTS
  ========================================= */

  const tableBody = document.getElementById("patientsTableBody");
  const searchInput = document.getElementById("searchPatient");
  const recordsCount = document.getElementById("recordsCount");
  const recordDetails = document.getElementById("recordDetails");

  const dateRangeFilter = document.getElementById("dateRangeFilter");
  const customDateRange = document.getElementById("customDateRange");
  const startDateFilter = document.getElementById("startDateFilter");
  const endDateFilter = document.getElementById("endDateFilter");

  const sortPatients = document.getElementById("sortPatients");

  if (
    !tableBody ||
    !searchInput ||
    !recordsCount ||
    !recordDetails ||
    !dateRangeFilter ||
    !customDateRange ||
    !startDateFilter ||
    !endDateFilter
  ) {
    console.error("Patient Records: Required HTML elements are missing.");
    return;
  }

  // Create a date-filter validation message.
  const filterError = document.createElement("p");
  filterError.className = "filter-error";
  filterError.style.display = "none";
  customDateRange.insertAdjacentElement("afterend", filterError);

  /* =========================================
     5. PATIENT STORAGE
  ========================================= */

  function getPatients() {
    try {
      const storedPatients = JSON.parse(
        localStorage.getItem("semasacarePatients") || "[]"
      );

      return Array.isArray(storedPatients)
        ? storedPatients
        : [];

    } catch (error) {
      console.error("Unable to read patient records:", error);
      return [];
    }
  }

  /* =========================================
     6. DATE HELPERS
  ========================================= */

  function getLocalDate(date = new Date()) {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );
  }

  function formatDateForInput(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function parseRegistrationDate(value) {
    if (!value) return null;

    // Handle ISO dates and ISO date-time strings.
    const isoMatch = String(value).match(
      /^(\d{4})-(\d{2})-(\d{2})/
    );

    if (isoMatch) {
      const date = new Date(
        Number(isoMatch[1]),
        Number(isoMatch[2]) - 1,
        Number(isoMatch[3])
      );

      return Number.isNaN(date.getTime()) ? null : date;
    }

    // Handle DD/MM/YYYY and DD-MM-YYYY.
    const localMatch = String(value).match(
      /^(\d{2})[/-](\d{2})[/-](\d{4})$/
    );

    if (localMatch) {
      const date = new Date(
        Number(localMatch[3]),
        Number(localMatch[2]) - 1,
        Number(localMatch[1])
      );

      return Number.isNaN(date.getTime()) ? null : date;
    }

    // Handle other valid date formats.
    const parsed = new Date(value);

    return Number.isNaN(parsed.getTime())
      ? null
      : getLocalDate(parsed);
  }

  function isSameDate(first, second) {
    return first.getTime() === second.getTime();
  }

  function isWithinDateRange(date, start, end) {
    return date >= start && date <= end;
  }

  function getDateFilterRange() {
    const today = getLocalDate();
    const yesterday = new Date(today);

    yesterday.setDate(today.getDate() - 1);

    const selectedFilter = dateRangeFilter.value;

    switch (selectedFilter) {
      case "today":
        return {
          start: today,
          end: today
        };

      case "yesterday":
        return {
          start: yesterday,
          end: yesterday
        };

      case "last7": {
        const start = new Date(today);
        start.setDate(today.getDate() - 6);

        return {
          start,
          end: today
        };
      }

      case "month": {
        const start = new Date(
          today.getFullYear(),
          today.getMonth(),
          1
        );

        return {
          start,
          end: today
        };
      }

      case "custom": {
        const startValue = startDateFilter.value;
        const endValue = endDateFilter.value;

        if (!startValue || !endValue) {
          return {
            error: "Please select both start date and end date."
          };
        }

        const start = getLocalDate(
          new Date(`${startValue}T00:00:00`)
        );

        const end = getLocalDate(
          new Date(`${endValue}T00:00:00`)
        );

        if (start > end) {
          return {
            error: "Start date cannot be later than end date."
          };
        }

        return {
          start,
          end
        };
      }

      case "all":
        return null;

      default:
        return {
          start: today,
          end: today
        };
    }
  }

  /* =========================================
     7. DATE FILTER VISIBILITY
  ========================================= */

  function toggleCustomDateRange() {
    const isCustom = dateRangeFilter.value === "custom";

    customDateRange.style.display = isCustom
      ? "flex"
      : "none";

    filterError.style.display = "none";

    displayPatients();
  }

  dateRangeFilter.addEventListener(
    "change",
    toggleCustomDateRange
  );

  /* =========================================
     8. PATIENT FILTERING
  ========================================= */

  function displayPatients() {
    const patients = getPatients();

    const searchText = searchInput.value
      .trim()
      .toLowerCase();

    const dateRange = getDateFilterRange();

    tableBody.innerHTML = "";
    recordDetails.style.display = "none";

    if (dateRange && dateRange.error) {
      filterError.textContent = dateRange.error;
      filterError.style.display = "block";

      recordsCount.textContent =
        `Total patients: ${patients.length}`;

      tableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty-message">
                        Select a valid date range to view patient records.
                    </td>
                </tr>
            `;

      return;
    }

    filterError.style.display = "none";

    const filteredPatients = patients.filter(function (patient) {
      // Search filter.
      const matchesSearch = [
        patient.id,
        patient.name,
        patient.email,
        patient.phone,
        patient.gender,
        patient.bloodGroup
      ].some(function (value) {
        return String(value || "")
          .toLowerCase()
          .includes(searchText);
      });

      if (!matchesSearch) return false;

      // All Time includes records without registration dates.
      if (!dateRange) return true;

      const registrationDate = parseRegistrationDate(
        patient.registrationDate
      );

      // Other date filters require a valid registration date.
      if (!registrationDate) return false;

      return isWithinDateRange(
        registrationDate,
        dateRange.start,
        dateRange.end
      );
    });

    // =====================================
    // SORT FILTERED PATIENT RECORDS
    // =====================================

    function getRegistrationTimestamp(patient) {
      const dateValue = patient.registrationDate
        ? new Date(patient.registrationDate).getTime()
        : NaN;

      if (Number.isFinite(dateValue)) {
        return dateValue;
      }

      // Fallback to timestamp in Patient ID.
      const match = String(patient.id || "")
        .match(/^PAT-(\d+)-/);

      return match ? Number(match[1]) : 0;
    }

    function sortPatientRecords(patients, sortOrder) {
      return [...patients].sort(function (a, b) {
        const dateA = getRegistrationTimestamp(a);
        const dateB = getRegistrationTimestamp(b);

        switch (sortOrder) {
          case "newest":
            return dateB - dateA; // LIFO

          case "oldest":
            return dateA - dateB; // FIFO

          case "nameAsc":
            return String(a.name || "").localeCompare(
              String(b.name || "")
            );

          case "nameDesc":
            return String(b.name || "").localeCompare(
              String(a.name || "")
            );

          default:
            return dateB - dateA;
        }
      });
    }

    const sortedPatients = sortPatientRecords(
      filteredPatients,
      sortPatients.value
    );

    filteredPatients.sort(function (a, b) {
      switch (sortPatients.value) {
        case "nameAsc":
          return String(a.name || "").localeCompare(
            String(b.name || "")
          );

        case "nameDesc":
          return String(b.name || "").localeCompare(
            String(a.name || "")
          );

        case "oldest":
          return (
            (parseRegistrationDate(a.registrationDate)?.getTime() || 0) -
            (parseRegistrationDate(b.registrationDate)?.getTime() || 0)
          );

        case "newest":
        default:
          return (
            (parseRegistrationDate(b.registrationDate)?.getTime() || 0) -
            (parseRegistrationDate(a.registrationDate)?.getTime() || 0)
          );
      }
    });
    recordsCount.textContent =
      `Showing ${filteredPatients.length} of ${patients.length} patient(s)`;

    if (filteredPatients.length === 0) {
      tableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty-message">
                        ${patients.length === 0
          ? "No patient records found. Register a patient first."
          : "No matching patients found for the selected filters."
        }
                    </td>
                </tr>
            `;

      return;
    }

    sortedPatients.forEach(function (patient) {
      const row = document.createElement("tr");

      const values = [
        patient.id || "N/A",
        patient.name || "N/A",
        patient.email || "N/A",
        patient.phone || "N/A",
        patient.gender || "N/A"
      ];

      values.forEach(function (value) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const actionCell = document.createElement("td");
      const viewButton = document.createElement("button");

      viewButton.type = "button";
      viewButton.className = "view-btn";
      viewButton.innerHTML =
        '<i class="fas fa-eye"></i> View';

      viewButton.addEventListener("click", function () {
        showPatientDetails(patient);
      });

      actionCell.appendChild(viewButton);
      row.appendChild(actionCell);

      tableBody.appendChild(row);
    });
  }

  /* =========================================
     9. PATIENT DETAILS
  ========================================= */


  function showPatientDetails(patient) {
    recordDetails.style.display = "block";
    recordDetails.replaceChildren();

    const heading = document.createElement("h3");
    heading.textContent = "Patient Details";
    recordDetails.appendChild(heading);

    const details = [
      ["Patient ID", patient.id],
      ["Full Name", patient.name],
      ["Email", patient.email],
      ["Phone", patient.phone],
      ["Date of Birth", patient.dob],
      ["Gender", patient.gender],
      ["Blood Group", patient.bloodGroup],
      ["Address", patient.address],
      ["Emergency Contact", patient.emergencyContact],
      ["Registered By", patient.registeredBy],
      [
        "Registration Date",
        patient.registrationDate
          ? new Date(patient.registrationDate).toLocaleString()
          : "N/A"
      ]
    ];

    details.forEach(function ([label, value]) {
      const paragraph = document.createElement("p");
      const strong = document.createElement("strong");

      strong.textContent = label + ": ";
      paragraph.appendChild(strong);
      paragraph.appendChild(
        document.createTextNode(value || "N/A")
      );

      recordDetails.appendChild(paragraph);
    });

    // COMMUNICATION PREFERENCES
    const preferences = patient.communicationPreferences || {};

    const communicationSection = document.createElement("div");
    communicationSection.className = "patient-communication";

    const communicationHeading = document.createElement("h3");
    communicationHeading.textContent = "Communication Preferences";
    communicationSection.appendChild(communicationHeading);

    const channels = [
      {
        key: "whatsapp",
        label: "WhatsApp",
        contact: patient.phone,
        enabled: preferences.whatsapp === true
      },
      {
        key: "sms",
        label: "SMS",
        contact: patient.phone,
        enabled: preferences.sms === true
      },
      {
        key: "email",
        label: "Email",
        contact: patient.email,
        enabled: preferences.email === true
      }
    ];

    const statusMessage = document.createElement("p");
    statusMessage.className = "notification-demo-status";
    statusMessage.setAttribute("aria-live", "polite");

    channels.forEach(function (channel) {
      const channelRow = document.createElement("div");
      channelRow.className = "communication-channel";

      const channelInfo = document.createElement("div");

      const channelName = document.createElement("strong");
      channelName.textContent = channel.label;

      const channelStatus = document.createElement("span");

      const isAvailable =
        channel.enabled && Boolean(String(channel.contact || "").trim());

      channelStatus.textContent = isAvailable
        ? "Enabled"
        : "Not enabled / contact unavailable";

      channelStatus.className = isAvailable
        ? "channel-enabled"
        : "channel-disabled";

      channelInfo.appendChild(channelName);
      channelInfo.appendChild(channelStatus);

      const actionButton = document.createElement("button");
      actionButton.type = "button";
      actionButton.className = "notification-demo-btn";
      actionButton.textContent = "Simulate " + channel.label;

      actionButton.disabled = !isAvailable;

      actionButton.addEventListener("click", function () {
        simulatePatientNotification(patient, channel, statusMessage);
      });

      channelRow.appendChild(channelInfo);
      channelRow.appendChild(actionButton);

      communicationSection.appendChild(channelRow);
    });

    communicationSection.appendChild(statusMessage);
    recordDetails.appendChild(communicationSection);

    recordDetails.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
  }

  // FRONTEND-ONLY NOTIFICATION SIMULATION
  function simulatePatientNotification(patient, channel, statusElement) {
    const demoLogKey = "semasacareNotificationLogs";

    const notification = {
      id: "NOT-" + Date.now(),
      patientId: patient.id,
      patientName: patient.name,
      channel: channel.label,
      notificationType: "Demo notification",
      status: "Simulated",
      createdAt: new Date().toISOString(),
      note: "Frontend simulation only. No message was sent."
    };

    try {
      const existingLogs = JSON.parse(
        localStorage.getItem(demoLogKey) || "[]"
      );

      const logs = Array.isArray(existingLogs) ? existingLogs : [];

      logs.push(notification);

      localStorage.setItem(demoLogKey, JSON.stringify(logs));

      statusElement.textContent =
        channel.label +
        " notification simulated successfully for " +
        (patient.name || "this patient") +
        ". No real message was sent.";

      statusElement.className =
        "notification-demo-status success";

    } catch (error) {
      console.error("Unable to save demo notification:", error);

      statusElement.textContent =
        "Unable to save the demo notification. Please try again.";

      statusElement.className =
        "notification-demo-status error";
    }
  }


  /* =========================================
     10. SEARCH & DATE EVENTS
  ========================================= */

  searchInput.addEventListener("input", displayPatients);
  sortPatients.addEventListener("change", displayPatients);
  startDateFilter.addEventListener("change", displayPatients);
  endDateFilter.addEventListener("change", displayPatients);

  /* =========================================
     11. MOBILE SIDEBAR
  ========================================= */

  const menuToggle = document.getElementById("menuToggle");
  const sidebar = document.querySelector(".sidebar");

  if (menuToggle && sidebar) {
    menuToggle.addEventListener("click", function () {
      sidebar.classList.toggle("active");
    });
  }

  /* =========================================
     12. LOGOUT
  ========================================= */

  const logoutBtn = document.getElementById("logoutBtn");

  if (logoutBtn) {
    logoutBtn.addEventListener("click", function () {
      SemasaAuth.logout();
    });
  }

  /* =========================================
     13. INITIAL DISPLAY
  ========================================= */

  displayPatients();
});
