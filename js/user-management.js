document.addEventListener("DOMContentLoaded", () => {
  const USERS_KEY = "semasacareUsers";

  const demoUsers = [
    {
      id: 1,
      name: "Administrator",
      email: "admin@semasacare.com",
      phone: "Not provided",
      role: "admin",
      isDemo: true,
    },
    {
      id: 2,
      name: "Receptionist",
      email: "reception@semasacare.com",
      phone: "Not provided",
      role: "receptionist",
      isDemo: true,
    },
    {
      id: 3,
      name: "Doctor",
      email: "doctor@semasacare.com",
      phone: "Not provided",
      role: "doctor",
      isDemo: true,
    },
    {
      id: 4,
      name: "Patient",
      email: "patient@semasacare.com",
      phone: "Not provided",
      role: "patient",
      isDemo: true,
    },
    {
      id: 5,
      name: "Pharmacist",
      email: "pharmacist@semasacare.com",
      phone: "Not provided",
      role: "pharmacist",
      isDemo: true,
    },
    {
      id: 6,
      name: "Laboratory Technician",
      email: "lab@semasacare.com",
      phone: "Not provided",
      role: "laboratory",
      isDemo: true,
    },
    {
      id: 7,
      name: "Accountant",
      email: "accountant@semasacare.com",
      phone: "Not provided",
      role: "accountant",
      isDemo: true,
    },
    {
      id: 8,
      name: "Radiology Technician",
      email: "radiology@semasacare.com",
      phone: "Not provided",
      role: "radiology",
      isDemo: true,
    },
  ];

  const currentUser = SemasaAuth.getCurrentUser();

  if (!currentUser || currentUser.role !== "admin") {
    window.location.href = "../login.html";
    return;
  }

  const $ = (id) => document.getElementById(id);

  const tableBody = $("usersTableBody");
  const searchInput = $("searchUser");
  const roleFilter = $("roleFilter");
  const userMessage = $("userMessage");

  const totalUsers = $("totalUsers");
  const totalPatients = $("totalPatients");
  const totalStaff = $("totalStaff");

  const createStaffForm = $("createStaffForm");
  const staffMessage = $("staffMessage");

  if (!tableBody || !searchInput || !roleFilter || !createStaffForm) {
    console.error("User Management: Required HTML elements are missing.");
    return;
  }

  // -----------------------------------------
  // STORAGE
  // -----------------------------------------

  function getUsers() {
    try {
      const data = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error("Unable to read users:", error);
      return [];
    }
  }

  function saveUsers(users) {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
      return true;
    } catch (error) {
      console.error("Unable to save users:", error);
      return false;
    }
  }

  // -----------------------------------------
  // COMBINE DEMO AND REGISTERED USERS
  // Avoid duplicate demo emails.
  // -----------------------------------------

  function getAllUsers() {
    const registered = getUsers();

    const registeredEmails = new Set(
      registered.map((user) => String(user.email || "").toLowerCase()),
    );

    const demos = demoUsers
      .filter((user) => !registeredEmails.has(user.email.toLowerCase()))
      .map((user) => ({
        ...user,
        accountType: "Demo Account",
        isActive: true,
      }));

    const actualUsers = registered.map((user) => ({
      ...user,
      accountType: "Registered Account",
      isActive: user.isActive !== false,
      isDemo: false,
    }));

    return [...demos, ...actualUsers];
  }

  // -----------------------------------------
  // HELPERS
  // -----------------------------------------

  function showMessage(element, message, success = false) {
    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "#16803c" : "#c0392b";
  }

  function createCell(value) {
    const cell = document.createElement("td");
    cell.textContent = value || "-";
    return cell;
  }

  function getRoleLabel(role) {
    const labels = {
      admin: "Administrator",
      patient: "Patient",
      doctor: "Doctor",
      receptionist: "Receptionist",
      pharmacist: "Pharmacist",
      laboratory: "Laboratory Technician",
      radiology: "Radiology Technician",
      accountant: "Accountant",
    };

    return labels[role] || role;
  }

  // -----------------------------------------
  // SUMMARY CARDS
  // -----------------------------------------

  function updateSummary() {
    const users = getAllUsers();

    if (totalUsers) totalUsers.textContent = users.length;

    if (totalPatients) {
      totalPatients.textContent = users.filter(
        (user) => user.role === "patient",
      ).length;
    }

    if (totalStaff) {
      totalStaff.textContent = users.filter(
        (user) => user.role !== "patient",
      ).length;
    }
  }

  // -----------------------------------------
  // USER TABLE
  // -----------------------------------------

  function displayUsers(users) {
    tableBody.replaceChildren();

    if (!users.length) {
      const row = document.createElement("tr");
      const cell = createCell("No users found.");
      cell.colSpan = 7;
      cell.style.textAlign = "center";
      row.appendChild(cell);
      tableBody.appendChild(row);
      return;
    }

    users.forEach((user) => {
      const row = document.createElement("tr");

      row.append(
        createCell(user.name),
        createCell(user.email),
        createCell(user.phone),
        createCell(getRoleLabel(user.role)),
        createCell(user.accountType),
      );

      const statusCell = document.createElement("td");
      const status = document.createElement("span");

      status.className = user.isActive
        ? "user-status active"
        : "user-status inactive";

      status.textContent = user.isActive ? "Active" : "Inactive";
      statusCell.appendChild(status);
      row.appendChild(statusCell);

      const actionCell = document.createElement("td");

      if (user.isDemo) {
        actionCell.textContent = "Demo account";
      } else if (user.role === "doctor") {
        actionCell.textContent = "Manage in Doctors";
      } else {
        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "user-action-btn";
        editButton.textContent = "Edit";
        editButton.dataset.action = "edit";
        editButton.dataset.id = user.id;

        const toggleButton = document.createElement("button");
        toggleButton.type = "button";
        toggleButton.className = "user-action-btn";
        toggleButton.textContent = user.isActive ? "Deactivate" : "Activate";
        toggleButton.dataset.action = "toggle";
        toggleButton.dataset.id = user.id;

        actionCell.append(editButton, toggleButton);
      }

      row.appendChild(actionCell);
      tableBody.appendChild(row);
    });
  }

  // -----------------------------------------
  // SEARCH AND ROLE FILTER
  // -----------------------------------------

  function filterUsers() {
    const allUsers = getAllUsers();

    const search = searchInput.value.trim().toLowerCase();
    const role = roleFilter.value;

    const filtered = allUsers.filter((user) => {
      const matchesSearch = [user.name, user.email, user.phone, user.id].some(
        (value) =>
          String(value || "")
            .toLowerCase()
            .includes(search),
      );

      const matchesRole = role === "all" || user.role === role;

      return matchesSearch && matchesRole;
    });

    displayUsers(filtered);

    if (userMessage) {
      userMessage.textContent = `Showing ${filtered.length} of ${allUsers.length} users.`;
    }
  }

  searchInput.addEventListener("input", filterUsers);
  roleFilter.addEventListener("change", filterUsers);

  // -----------------------------------------
  // EDIT USER
  // -----------------------------------------

  function openEditModal(user) {
    document.getElementById("editUserModal")?.remove();

    const modal = document.createElement("div");
    modal.id = "editUserModal";
    modal.className = "user-edit-modal";

    modal.innerHTML = `
            <div class="user-edit-content">
                <h2>Edit User</h2>

                <form id="editUserForm">
                    <label for="editUserName">Full Name</label>
                    <input id="editUserName" maxlength="100" required>

                    <label for="editUserEmail">Email Address</label>
                    <input id="editUserEmail" type="email" maxlength="150" required>

                    <label for="editUserPhone">Phone Number</label>
                    <input id="editUserPhone" type="tel" maxlength="10" required>

                    <div class="user-edit-actions">
                        <button type="button" id="cancelUserEdit">Cancel</button>
                        <button type="submit">Save Changes</button>
                    </div>

                    <p id="editUserMessage" aria-live="polite"></p>
                </form>
            </div>
        `;

    document.body.appendChild(modal);

    $("editUserName").value = user.name || "";
    $("editUserEmail").value = user.email || "";
    $("editUserPhone").value = user.phone || "";

    $("cancelUserEdit").addEventListener("click", () => modal.remove());

    modal.addEventListener("click", (event) => {
      if (event.target === modal) modal.remove();
    });

    $("editUserForm").addEventListener("submit", (event) => {
      event.preventDefault();

      const name = $("editUserName").value.trim();
      const email = $("editUserEmail").value.trim().toLowerCase();
      const phone = $("editUserPhone").value.trim();

      if (!name || !email || !phone) {
        showMessage($("editUserMessage"), "Complete all fields.");
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showMessage($("editUserMessage"), "Enter a valid email.");
        return;
      }

      if (!/^\d{10}$/.test(phone)) {
        showMessage(
          $("editUserMessage"),
          "Enter a valid 10-digit phone number.",
        );
        return;
      }

      const users = getUsers();

      const duplicate =
        users.some(
          (account) =>
            String(account.id) !== String(user.id) &&
            String(account.email || "").toLowerCase() === email,
        ) ||
        demoUsers.some(
          (demo) =>
            demo.email.toLowerCase() === email &&
            email !== String(user.email || "").toLowerCase(),
        );

      if (duplicate) {
        showMessage($("editUserMessage"), "This email is already in use.");
        return;
      }

      const index = users.findIndex(
        (account) => String(account.id) === String(user.id),
      );

      if (index === -1) {
        showMessage($("editUserMessage"), "User account not found.");
        return;
      }

      users[index] = {
        ...users[index],
        name,
        email,
        phone,
      };

      if (!saveUsers(users)) {
        showMessage($("editUserMessage"), "Unable to save changes.");
        return;
      }

      modal.remove();
      refreshPage();
      showMessage(userMessage, "User details updated successfully.", true);
    });
  }

  // -----------------------------------------
  // ACTIVATE / DEACTIVATE
  // -----------------------------------------

  function toggleAccount(id) {
    const users = getUsers();

    const user = users.find((account) => String(account.id) === String(id));

    if (!user) return;

    const isActive = user.isActive !== false;

    // Do not allow an Admin to deactivate their own account.
    const isCurrentAdmin =
      user.role === "admin" &&
      (String(user.id) === String(currentUser.id) ||
        String(user.email).toLowerCase() ===
          String(currentUser.email).toLowerCase());

    if (isActive && isCurrentAdmin) {
      alert("You cannot deactivate your own administrator account.");
      return;
    }

    // Protect the last active administrator.
    if (isActive && user.role === "admin") {
      const activeAdmins = users.filter(
        (account) => account.role === "admin" && account.isActive !== false,
      );

      if (activeAdmins.length <= 1) {
        alert("You cannot deactivate the last active administrator account.");
        return;
      }
    }

    const nextStatus = !isActive;
    const action = nextStatus ? "activate" : "deactivate";

    if (
      !confirm(`Are you sure you want to ${action} ${user.name}'s account?`)
    ) {
      return;
    }

    user.isActive = nextStatus;

    if (!saveUsers(users)) {
      alert("Unable to update account status.");
      return;
    }

    refreshPage();

    showMessage(
      userMessage,
      `${user.name}'s account has been ${action}d.`,
      true,
    );
  }

  // -----------------------------------------
  // TABLE ACTIONS
  // -----------------------------------------

  tableBody.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const user = getUsers().find(
      (account) => String(account.id) === String(button.dataset.id),
    );

    if (!user) return;

    if (button.dataset.action === "edit") {
      openEditModal(user);
    }

    if (button.dataset.action === "toggle") {
      toggleAccount(user.id);
    }
  });

  // -----------------------------------------
  // CREATE STAFF ACCOUNT
  // Doctor accounts must be created through
  // Doctor Management to create both records.
  // -----------------------------------------

  createStaffForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const name = $("staffName").value.trim();
    const email = $("staffEmail").value.trim().toLowerCase();
    const phone = $("staffPhone").value.trim();
    const role = $("staffRole").value;
    const password = $("staffPassword").value;

    const allowedRoles = [
      "receptionist",
      "pharmacist",
      "laboratory",
      "radiology",
      "accountant",
    ];

    if (!name || !email || !phone || !role || !password) {
      showMessage(staffMessage, "Please complete all fields.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showMessage(staffMessage, "Enter a valid email address.");
      return;
    }

    if (!/^\d{10}$/.test(phone)) {
      showMessage(staffMessage, "Enter a valid 10-digit phone number.");
      return;
    }

    if (password.length < 8) {
      showMessage(staffMessage, "Password must contain at least 8 characters.");
      return;
    }

    if (!allowedRoles.includes(role)) {
      showMessage(staffMessage, "Select a valid staff role.");
      return;
    }

    const users = getUsers();

    const duplicate = [...users, ...demoUsers].some(
      (user) => String(user.email || "").toLowerCase() === email,
    );

    if (duplicate) {
      showMessage(staffMessage, "An account with this email already exists.");
      return;
    }

    const newUser = {
      id: `USER-${Date.now()}`,
      name,
      email,
      phone,
      role,
      password,
      isActive: true,
      accountType: "Registered Account",
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);

    if (!saveUsers(users)) {
      showMessage(
        staffMessage,
        "Unable to save account. Check browser storage.",
      );
      return;
    }

    createStaffForm.reset();
    refreshPage();

    showMessage(staffMessage, "Staff account created successfully.", true);
  });

  // -----------------------------------------
  // REFRESH
  // -----------------------------------------

  function refreshPage() {
    updateSummary();
    filterUsers();
  }

  window.addEventListener("storage", (event) => {
    if (event.key === USERS_KEY) refreshPage();
  });

  // -----------------------------------------
  // LOGOUT
  // -----------------------------------------

  $("logoutBtn")?.addEventListener("click", () => {
    SemasaAuth.logout();
  });

  // -----------------------------------------
  // MOBILE SIDEBAR
  // -----------------------------------------

  $("menuToggle")?.addEventListener("click", () => {
    document.querySelector(".sidebar")?.classList.toggle("active");
  });

  refreshPage();
});
