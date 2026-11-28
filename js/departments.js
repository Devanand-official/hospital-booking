/* =============================================
   SEMASACARE - DEPARTMENT MANAGEMENT
============================================= */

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
  // 2. STORAGE
  // =============================================

  const STORAGE_KEY = "semasacareDepartments";
  const USERS_KEY = "semasacareUsers";
  const DOCTORS_KEY = "semasacareDoctorProfiles";

  function readStorage(key) {
    try {
      const data = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error("Unable to read " + key, error);
      return [];
    }
  }

  function saveDepartments(departments) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(departments));
      return true;
    } catch (error) {
      console.error("Unable to save departments:", error);
      alert("Unable to save department information.");
      return false;
    }
  }

  // =============================================
  // 3. ELEMENTS
  // =============================================

  const tableBody = document.getElementById("departmentsTableBody");

  const departmentModal = document.getElementById("departmentModal");
  const viewModal = document.getElementById("viewDepartmentModal");

  const departmentForm = document.getElementById("departmentForm");

  const departmentSearch = document.getElementById("departmentSearch");
  const statusFilter = document.getElementById("departmentStatusFilter");

  const departmentName = document.getElementById("departmentName");
  const departmentDescription = document.getElementById(
    "departmentDescription",
  );
  const departmentHead = document.getElementById("departmentHead");
  const departmentContact = document.getElementById("departmentContact");
  const assignedDoctors = document.getElementById("assignedDoctors");
  const departmentStatus = document.getElementById("departmentStatus");

  const departmentIdInput = document.getElementById("departmentId");

  const formMessage = document.getElementById("departmentFormMessage");

  let departments = readStorage(STORAGE_KEY);

  // =============================================
  // 4. DOCTOR DATA
  // =============================================

  function getDoctors() {
    const users = readStorage(USERS_KEY);

    const profiles = readStorage(DOCTORS_KEY);

    const doctorUsers = users.filter(function (user) {
      return String(user.role || "").toLowerCase() === "doctor";
    });

    const doctorMap = new Map();

    doctorUsers.forEach(function (user) {
      const id = String(user.id || user.userId || user.email || "");

      if (!id) return;

      doctorMap.set(id, {
        id: id,
        name: user.name || "Unnamed Doctor",
        email: user.email || "",
        active: user.isActive !== false,
      });
    });

    profiles.forEach(function (profile) {
      const linkedUserId = String(
        profile.userId || profile.id || profile.email || "",
      );

      if (!linkedUserId) return;

      const linkedUser = doctorUsers.find(function (user) {
        return (
          String(user.id || user.userId || "") === linkedUserId ||
          String(user.email || "").toLowerCase() ===
            String(profile.email || "").toLowerCase()
        );
      });

      // Prefer the linked user ID for consistency
      const id = linkedUser
        ? String(linkedUser.id || linkedUser.userId || linkedUser.email)
        : linkedUserId;

      if (linkedUser && linkedUser.isActive === false) {
        return;
      }

      doctorMap.set(id, {
        id: id,
        name:
          profile.name || (linkedUser && linkedUser.name) || "Unnamed Doctor",
        email: profile.email || (linkedUser && linkedUser.email) || "",
        active: !linkedUser || linkedUser.isActive !== false,
      });
    });

    return Array.from(doctorMap.values()).filter(function (doctor) {
      return doctor.active;
    });
  }

  function populateDoctorOptions(selectedIds = [], selectedHead = "") {
    const doctors = getDoctors();

    assignedDoctors.textContent = "";
    departmentHead.textContent = "";

    const defaultHead = document.createElement("option");
    defaultHead.value = "";
    defaultHead.textContent = "Select department head";

    departmentHead.appendChild(defaultHead);

    doctors.forEach(function (doctor) {
      const option = document.createElement("option");

      option.value = doctor.id;
      option.textContent =
        doctor.name + (doctor.email ? " (" + doctor.email + ")" : "");

      option.selected = selectedIds.includes(doctor.id);

      assignedDoctors.appendChild(option);

      const headOption = document.createElement("option");

      headOption.value = doctor.id;
      headOption.textContent = doctor.name;

      headOption.selected = selectedHead === doctor.id;

      departmentHead.appendChild(headOption);
    });
  }

  // =============================================
  // 5. HELPER FUNCTIONS
  // =============================================

  function generateDepartmentId() {
    let id;

    do {
      id = "DEPT-" + Date.now().toString().slice(-8);
    } while (
      departments.some(function (department) {
        return department.id === id;
      })
    );

    return id;
  }

  function getDoctorName(id) {
    const doctor = getDoctors().find(function (item) {
      return item.id === id;
    });

    return doctor ? doctor.name : "Doctor unavailable";
  }

  function getAssignedDoctorNames(department) {
    return (department.assignedDoctorIds || []).map(function (id) {
      return getDoctorName(id);
    });
  }

  function escapeHTML(value) {
    return String(value == null ? "" : value).replace(
      /[&<>"']/g,
      function (character) {
        return {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[character];
      },
    );
  }

  //   function updateSummary() {
  //     const active = departments.filter(function (department) {
  //       return department.status === "active";
  //     });

  function updateSummary() {
    // Always get the latest department records
    departments = readStorage(STORAGE_KEY);

    const total = departments.length;

    const active = departments.filter(function (department) {
      return (
        String(department.status || "")
          .trim()
          .toLowerCase() === "active"
      );
    }).length;

    // Count unique assigned doctors across departments
    const uniqueAssignedDoctors = new Set();

    departments.forEach(function (department) {
      const doctorIds = Array.isArray(department.assignedDoctorIds)
        ? department.assignedDoctorIds
        : [];

      doctorIds.forEach(function (doctorId) {
        if (doctorId) {
          uniqueAssignedDoctors.add(String(doctorId));
        }
      });
    });

    // Update summary cards
    const totalElement = document.getElementById("totalDepartments");
    const activeElement = document.getElementById("activeDepartments");
    const doctorsElement = document.getElementById("assignedDoctorsCount");

    if (totalElement) {
      totalElement.textContent = total;
    }

    if (activeElement) {
      activeElement.textContent = active;
    }

    if (doctorsElement) {
      doctorsElement.textContent = uniqueAssignedDoctors.size;
    }
  }
  //   }

  // =============================================
  // 6. RENDER DEPARTMENTS
  // =============================================

  function renderDepartments() {
    const searchTerm = departmentSearch.value.trim().toLowerCase();

    const selectedStatus = statusFilter.value;

    const filteredDepartments = departments.filter(function (department) {
      const matchesSearch = [
        department.id,
        department.name,
        department.description,
        department.contact,
      ].some(function (value) {
        return String(value || "")
          .toLowerCase()
          .includes(searchTerm);
      });

      const matchesStatus =
        selectedStatus === "all" || department.status === selectedStatus;

      return matchesSearch && matchesStatus;
    });

    tableBody.textContent = "";

    if (filteredDepartments.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 7;
      cell.className = "empty-table";

      cell.textContent =
        departments.length === 0
          ? "No departments added yet. Click Add Department to get started."
          : "No matching departments found.";

      row.appendChild(cell);
      tableBody.appendChild(row);
    } else {
      filteredDepartments.forEach(function (department) {
        const row = document.createElement("tr");

        const headName = department.departmentHeadId
          ? getDoctorName(department.departmentHeadId)
          : "Not assigned";

        const doctorCount = (department.assignedDoctorIds || []).length;

        const status = department.status === "inactive" ? "inactive" : "active";

        row.innerHTML = `
          <td>
            <span class="department-id">
              ${escapeHTML(department.id)}
            </span>
          </td>

          <td>
            <span class="department-name">
              ${escapeHTML(department.name)}
            </span>
          </td>

          <td>${escapeHTML(headName)}</td>

          <td>
            <span class="doctor-count">${doctorCount}</span>
          </td>

          <td>${escapeHTML(department.contact || "—")}</td>

          <td>
            <span class="department-status ${status}">
              ${status === "active" ? "Active" : "Inactive"}
            </span>
          </td>

          <td>
            <div class="department-actions">

              <button type="button"
                class="department-action-btn view-department-btn"
                data-action="view"
                data-id="${escapeHTML(department.id)}"
                title="View Department">
                <i class="fas fa-eye"></i>
              </button>

              <button type="button"
                class="department-action-btn edit-department-btn"
                data-action="edit"
                data-id="${escapeHTML(department.id)}"
                title="Edit Department">
                <i class="fas fa-pen"></i>
              </button>

              <button type="button"
                class="department-action-btn toggle-department-btn ${status === "active" ? "deactivate" : ""}"
                data-action="toggle"
                data-id="${escapeHTML(department.id)}"
                title="${status === "active" ? "Deactivate" : "Activate"} Department">
                <i class="fas ${status === "active" ? "fa-ban" : "fa-check"}"></i>
              </button>

            </div>
          </td>
        `;

        tableBody.appendChild(row);
      });
    }

    document.getElementById("departmentCount").textContent =
      "Showing " +
      filteredDepartments.length +
      " of " +
      departments.length +
      " departments";

    updateSummary();
  }

  // =============================================
  // 7. OPEN ADD DEPARTMENT MODAL
  // =============================================

  function openAddModal() {
    departmentForm.reset();

    departmentIdInput.value = "";

    document.getElementById("modalTitle").textContent = "Add Department";

    departmentStatus.value = "active";

    populateDoctorOptions();

    formMessage.textContent = "";
    formMessage.className = "";

    departmentModal.classList.add("show");
  }

  // =============================================
  // 8. OPEN EDIT DEPARTMENT MODAL
  // =============================================

  function openEditModal(id) {
    const department = departments.find(function (item) {
      return item.id === id;
    });

    if (!department) return;

    departmentForm.reset();

    departmentIdInput.value = department.id;

    departmentName.value = department.name || "";

    departmentDescription.value = department.description || "";

    departmentContact.value = department.contact || "";

    departmentStatus.value = department.status || "active";

    populateDoctorOptions(
      department.assignedDoctorIds || [],
      department.departmentHeadId || "",
    );

    document.getElementById("modalTitle").textContent = "Edit Department";

    formMessage.textContent = "";
    formMessage.className = "";

    departmentModal.classList.add("show");
  }

  // =============================================
  // 9. SAVE DEPARTMENT
  // =============================================

  departmentForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const id = departmentIdInput.value;

    const name = departmentName.value.trim();

    const description = departmentDescription.value.trim();

    const contact = departmentContact.value.trim();

    const assignedDoctorIds = Array.from(assignedDoctors.selectedOptions).map(
      function (option) {
        return option.value;
      },
    );

    const departmentHeadId = departmentHead.value;

    const status = departmentStatus.value;

    if (!name) {
      showFormMessage("Department name is required.", "error");
      return;
    }

    if (departmentHeadId && !assignedDoctorIds.includes(departmentHeadId)) {
      showFormMessage(
        "The department head must also be included in assigned doctors.",
        "error",
      );
      return;
    }

    const duplicate = departments.some(function (department) {
      return (
        department.name.toLowerCase() === name.toLowerCase() &&
        department.id !== id
      );
    });

    if (duplicate) {
      showFormMessage("This department already exists.", "error");
      return;
    }

    const now = new Date().toISOString();

    if (id) {
      const index = departments.findIndex(function (department) {
        return department.id === id;
      });

      if (index === -1) return;

      departments[index] = {
        ...departments[index],
        name: name,
        description: description,
        contact: contact,
        departmentHeadId: departmentHeadId,
        assignedDoctorIds: assignedDoctorIds,
        status: status,
        updatedAt: now,
      };
    } else {
      departments.push({
        id: generateDepartmentId(),
        name: name,
        description: description,
        contact: contact,
        departmentHeadId: departmentHeadId,
        assignedDoctorIds: assignedDoctorIds,
        status: status,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (!saveDepartments(departments)) return;

    renderDepartments();

    showFormMessage("Department saved successfully.", "success");

    setTimeout(function () {
      closeDepartmentModal();
    }, 600);
  });

  function showFormMessage(message, type) {
    formMessage.textContent = message;
    formMessage.className = type;
  }

  // =============================================
  // 10. VIEW DEPARTMENT DETAILS
  // =============================================

  function viewDepartment(id) {
    const department = departments.find(function (item) {
      return item.id === id;
    });

    if (!department) return;

    const doctorNames = getAssignedDoctorNames(department);

    const doctorHTML = doctorNames.length
      ? doctorNames
          .map(function (name) {
            return `<span class="department-doctor-tag">${escapeHTML(name)}</span>`;
          })
          .join("")
      : "<span>No doctors assigned.</span>";

    const headName = department.departmentHeadId
      ? getDoctorName(department.departmentHeadId)
      : "Not assigned";

    const status = department.status === "inactive" ? "Inactive" : "Active";

    document.getElementById("departmentDetails").innerHTML = `

      <div class="department-detail-grid">

        <div class="department-detail-item">
          <span>Department ID</span>
          <strong>${escapeHTML(department.id)}</strong>
        </div>

        <div class="department-detail-item">
          <span>Department Name</span>
          <strong>${escapeHTML(department.name)}</strong>
        </div>

        <div class="department-detail-item">
          <span>Department Head</span>
          <strong>${escapeHTML(headName)}</strong>
        </div>

        <div class="department-detail-item">
          <span>Contact Number</span>
          <strong>${escapeHTML(department.contact || "Not provided")}</strong>
        </div>

        <div class="department-detail-item">
          <span>Status</span>
          <strong>${status}</strong>
        </div>

        <div class="department-detail-item">
          <span>Assigned Doctors</span>
          <strong>${doctorNames.length}</strong>
        </div>

        <div class="department-detail-item full-width">
          <span>Description</span>
          <strong>${escapeHTML(department.description || "No description provided.")}</strong>
        </div>

        <div class="department-detail-item full-width">
          <span>Assigned Doctors</span>
          <div class="department-doctor-list">
            ${doctorHTML}
          </div>
        </div>

      </div>

    `;

    viewModal.classList.add("show");
  }

  // =============================================
  // 11. ACTIVATE / DEACTIVATE DEPARTMENT
  // =============================================

  function toggleDepartment(id) {
    const department = departments.find(function (item) {
      return item.id === id;
    });

    if (!department) return;

    const currentlyActive = department.status === "active";

    const action = currentlyActive ? "deactivate" : "activate";

    const confirmation = confirm(
      "Are you sure you want to " + action + " " + department.name + "?",
    );

    if (!confirmation) return;

    department.status = currentlyActive ? "inactive" : "active";

    department.updatedAt = new Date().toISOString();

    if (!saveDepartments(departments)) return;

    renderDepartments();
  }

  // =============================================
  // 12. TABLE ACTION EVENTS
  // =============================================

  tableBody.addEventListener("click", function (event) {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id;

    if (action === "view") {
      viewDepartment(id);
    }

    if (action === "edit") {
      openEditModal(id);
    }

    if (action === "toggle") {
      toggleDepartment(id);
    }
  });

  // =============================================
  // 13. CLOSE MODALS
  // =============================================

  function closeDepartmentModal() {
    departmentModal.classList.remove("show");
  }

  function closeViewModal() {
    viewModal.classList.remove("show");
  }

  document
    .getElementById("addDepartmentBtn")
    .addEventListener("click", openAddModal);

  document
    .getElementById("closeDepartmentModal")
    .addEventListener("click", closeDepartmentModal);

  document
    .getElementById("cancelDepartmentBtn")
    .addEventListener("click", closeDepartmentModal);

  document
    .getElementById("closeViewModal")
    .addEventListener("click", closeViewModal);

  departmentModal.addEventListener("click", function (event) {
    if (event.target === departmentModal) {
      closeDepartmentModal();
    }
  });

  viewModal.addEventListener("click", function (event) {
    if (event.target === viewModal) {
      closeViewModal();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeDepartmentModal();
      closeViewModal();
    }
  });

  // =============================================
  // 14. SEARCH AND FILTER
  // =============================================

  departmentSearch.addEventListener("input", renderDepartments);

  statusFilter.addEventListener("change", renderDepartments);

  // =============================================
  // 15. MOBILE SIDEBAR
  // =============================================

  const menuToggle = document.getElementById("menuToggle");
  const sidebar = document.getElementById("sidebar");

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
  // 16. LOGOUT
  // =============================================

  const logoutBtn = document.getElementById("logoutBtn");

  if (logoutBtn) {
    logoutBtn.addEventListener("click", function () {
      SemasaAuth.logout();
    });
  }

  // =============================================
  // 17. REFRESH DATA
  // =============================================

  window.addEventListener("storage", function (event) {
    if (
      event.key === null ||
      event.key === STORAGE_KEY ||
      event.key === USERS_KEY ||
      event.key === DOCTORS_KEY
    ) {
      departments = readStorage(STORAGE_KEY);
      renderDepartments();
    }
  });

  window.addEventListener("focus", function () {
    departments = readStorage(STORAGE_KEY);
    renderDepartments();
  });

  // =============================================
  // 18. INITIALIZE
  // =============================================

  renderDepartments();
});
