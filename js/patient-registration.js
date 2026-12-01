
document.addEventListener("DOMContentLoaded", function () {

    /* =========================================
       1. AUTHENTICATION AND ROLE ACCESS
    ========================================= */

    const currentUser = SemasaAuth.getCurrentUser();

    if (!currentUser) {
        window.location.href = "login.html";
        return;
    }

    const allowedRoles = ["admin", "receptionist"];

    if (!allowedRoles.includes(currentUser.role)) {
        const roleDashboards = {
            admin: "dashboards/admin-dashboard.html",
            receptionist: "dashboards/receptionist-dashboard.html",
            doctor: "dashboards/doctor-dashboard.html",
            patient: "dashboards/patient-dashboard.html",
            pharmacist: "dashboards/pharmacist-dashboard.html",
            laboratory: "dashboards/laboratory-dashboard.html",
            accountant: "dashboards/accountant-dashboard.html"
        };

        window.location.href =
            roleDashboards[currentUser.role] || "login.html";
        return;
    }

    /* =========================================
       2. STAFF INFORMATION
    ========================================= */

    const staffName = currentUser.name || currentUser.email;

    const roleNames = {
        admin: "System Admin",
        receptionist: "Receptionist",
        doctor: "Doctor",
        pharmacist: "Pharmacist",
        laboratory: "Laboratory Technician",
        radiology: "Radiology Technician",
        accountant: "Accountant"
    };

    const displayRole =
        roleNames[currentUser.role] || currentUser.role;

    const staffNameElement = document.getElementById("staffName");
    const headerNameElement = document.getElementById("headerName");
    const staffRoleElement = document.getElementById("staffRole");
    const headerRoleElement = document.getElementById("headerRole");

    if (staffNameElement) staffNameElement.textContent = staffName;
    if (headerNameElement) headerNameElement.textContent = staffName;
    if (staffRoleElement) staffRoleElement.textContent = displayRole;
    if (headerRoleElement) headerRoleElement.textContent = displayRole;

    /* =========================================
       3. DATE OF BIRTH VALIDATION
    ========================================= */

    const dobInput = document.getElementById("dob");

    if (dobInput) {
        const today = new Date();

        dobInput.max = [
            today.getFullYear(),
            String(today.getMonth() + 1).padStart(2, "0"),
            String(today.getDate()).padStart(2, "0")
        ].join("-");
    }

    /* =========================================
       4. FORM ELEMENTS
    ========================================= */

    const registrationForm =
        document.getElementById("patientRegistrationForm");

    const registrationMessage =
        document.getElementById("registrationMessage");

    const notificationPreview =
        document.getElementById("notificationPreview");

    const whatsappConsent =
        document.getElementById("whatsappConsent");

    const emailConsent =
        document.getElementById("emailConsent");

    const emailInput = document.getElementById("email");

    if (!registrationForm || !registrationMessage) {
        console.error("Patient registration form was not found.");
        return;
    }

    /* =========================================
       5. MESSAGE HELPERS
    ========================================= */

    function showMessage(message, type) {
        registrationMessage.textContent = message;
        registrationMessage.className = "form-message " + type;
    }

    function showNotificationPreview(patient) {
        if (!notificationPreview) return;

        const channels = [];

        channels.push(
            patient.communicationPreferences.whatsapp
                ? "WhatsApp (consented)"
                : "SMS"
        );

        if (patient.communicationPreferences.email) {
            channels.push("Email");
        }

        notificationPreview.replaceChildren();
        notificationPreview.style.display = "block";
        notificationPreview.className = "notification-preview";

        const heading = document.createElement("h4");
        heading.textContent = "Registration Notification Preview";

        const message = document.createElement("p");
        message.textContent =
            `Hello ${patient.name}, your registration at SemasaCare ` +
            `is successful. Your Patient ID is ${patient.id}.`;

        const channelText = document.createElement("p");
        channelText.textContent =
            "Simulated notification channels: " + channels.join(" + ");

        const status = document.createElement("p");
        status.textContent =
            "Demo status: Notification prepared (not actually sent).";

        notificationPreview.append(
            heading,
            message,
            channelText,
            status
        );
    }

    /* =========================================
       6. PATIENT STORAGE
    ========================================= */

    function getPatients() {
        try {
            const patients = JSON.parse(
                localStorage.getItem("semasacarePatients") || "[]"
            );

            return Array.isArray(patients) ? patients : [];

        } catch (error) {
            console.error("Unable to read patient records:", error);
            return [];
        }
    }

    function generatePatientID(patients) {
        let id;

        do {
            id = "PAT-" + Date.now() + "-" +
                Math.floor(Math.random() * 10000);

        } while (
            patients.some(patient => String(patient.id) === id)
        );

        return id;
    }

    /* =========================================
       7. EMAIL PREFERENCE VALIDATION
    ========================================= */

    function updateEmailPreference() {
        if (!emailInput || !emailConsent) return;

        if (!emailInput.value.trim()) {
            emailConsent.checked = false;
            emailConsent.disabled = true;
        } else {
            emailConsent.disabled = false;
        }
    }

    if (emailInput && emailConsent) {
        emailInput.addEventListener("input", updateEmailPreference);
        updateEmailPreference();
    }

    /* =========================================
       8. REGISTER PATIENT
    ========================================= */

    registrationForm.addEventListener("submit", function (event) {

        event.preventDefault();

        notificationPreview.style.display = "none";

        const name =
            document.getElementById("fullName").value.trim();

        const email =
            emailInput.value.trim().toLowerCase();

        const phone =
            document.getElementById("phone").value.trim();

        const dob =
            document.getElementById("dob").value;

        const gender =
            document.getElementById("gender").value;

        const bloodGroup =
            document.getElementById("bloodGroup").value;

        const address =
            document.getElementById("address").value.trim();

        const emergencyContact =
            document.getElementById("emergencyContact").value.trim();

        /* Required fields */

        if (!name || !phone || !dob || !gender || !address) {
            showMessage(
                "Please complete all required fields.",
                "error"
            );
            return;
        }

        /* Phone validation */

        if (!/^\d{10}$/.test(phone)) {
            showMessage(
                "Phone number must contain exactly 10 digits.",
                "error"
            );
            return;
        }

        if (
            emergencyContact &&
            !/^\d{10}$/.test(emergencyContact)
        ) {
            showMessage(
                "Emergency contact must contain exactly 10 digits.",
                "error"
            );
            return;
        }

        /* Optional email validation */

        if (
            email &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            showMessage(
                "Please enter a valid email address.",
                "error"
            );
            return;
        }

        if (emailConsent.checked && !email) {
            showMessage(
                "Enter an email address before enabling email notifications.",
                "error"
            );
            return;
        }

        /* DOB validation */

        const birthDate = new Date(dob + "T00:00:00");
        const today = new Date();

        today.setHours(0, 0, 0, 0);

        if (
            Number.isNaN(birthDate.getTime()) ||
            birthDate >= today
        ) {
            showMessage(
                "Date of birth must be earlier than today.",
                "error"
            );
            return;
        }

        /* Load existing patients */

        const patients = getPatients();

        /* Duplicate email validation */

        const duplicateEmail = email && patients.some(patient =>
            String(patient.email || "")
                .trim()
                .toLowerCase() === email
        );

        if (duplicateEmail) {
            showMessage(
                "A patient with this email address is already registered.",
                "error"
            );
            return;
        }

        /* =========================================
           COMMUNICATION PREFERENCES
        ========================================= */

        const communicationPreferences = {
            whatsapp: whatsappConsent.checked,
            sms: !whatsappConsent.checked,
            email: Boolean(email && emailConsent.checked)
        };

        /* =========================================
           CREATE PATIENT RECORD
        ========================================= */

        const newPatient = {
            id: generatePatientID(patients),

            name: name,
            email: email,
            phone: phone,
            dob: dob,
            gender: gender,
            bloodGroup: bloodGroup,
            address: address,
            emergencyContact: emergencyContact,

            communicationPreferences: communicationPreferences,

            role: "patient",

            registeredBy:
                currentUser.email || currentUser.name || "Staff",

            registrationDate: new Date().toISOString()
        };

        /* =========================================
           SAVE PATIENT
        ========================================= */

        try {

            patients.push(newPatient);

            localStorage.setItem(
                "semasacarePatients",
                JSON.stringify(patients)
            );

            showMessage(
                "Patient registered successfully! Patient ID: " +
                newPatient.id,
                "success"
            );

            showNotificationPreview(newPatient);

            registrationForm.reset();

            // Restore email checkbox availability.
            updateEmailPreference();

        } catch (error) {

            console.error("Unable to save patient:", error);

            showMessage(
                "Unable to save the patient record. Please try again.",
                "error"
            );
        }
    });

    /* =========================================
       9. RESET FORM
    ========================================= */

    registrationForm.addEventListener("reset", function () {

        registrationMessage.textContent = "";
        registrationMessage.className = "form-message";

        if (notificationPreview) {
            notificationPreview.style.display = "none";
            notificationPreview.replaceChildren();
        }

        setTimeout(updateEmailPreference, 0);
    });

    /* =========================================
       10. MOBILE SIDEBAR
    ========================================= */

    const menuToggle = document.getElementById("menuToggle");
    const sidebar = document.querySelector(".sidebar");

    if (menuToggle && sidebar) {
        menuToggle.addEventListener("click", function () {
            sidebar.classList.toggle("active");
        });
    }

    /* =========================================
       11. LOGOUT
    ========================================= */

    const logoutBtn = document.getElementById("logoutBtn");

    if (logoutBtn) {
        logoutBtn.addEventListener("click", function (event) {
            event.preventDefault();
            SemasaAuth.logout();
        });
    }

});
