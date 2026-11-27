document.addEventListener("DOMContentLoaded", function () {
    // 1. AUTHENTICATION AND ROLE ACCESS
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
        window.location.href = roleDashboards[currentUser.role] || "login.html";
        return;
    }

    // 2. STAFF INFORMATION
    const staffName = currentUser.name || currentUser.email || "Staff";
    const roleNames = {
        admin: "System Admin",
        receptionist: "Receptionist",
        doctor: "Doctor",
        pharmacist: "Pharmacist",
        laboratory: "Laboratory Technician",
        accountant: "Accountant"
    };
    ["staffName", "headerName"].forEach(id => {
        const element = document.getElementById(id);
        if (element) element.textContent = staffName;
    });
    ["staffRole", "headerRole"].forEach(id => {
        const element = document.getElementById(id);
        if (element) element.textContent = roleNames[currentUser.role] || currentUser.role;
    });

    // 3. ELEMENTS
    const patientIdInput = document.getElementById("patientId");
    const lookupButton = document.getElementById("lookupPatientBtn");
    const patientDetails = document.getElementById("patientDetails");
    const pageMessage = document.getElementById("pageMessage");
    const appointmentForm = document.getElementById("receptionAppointmentForm");
    const doctorSelect = document.getElementById("doctorSelect");
    const appointmentDate = document.getElementById("appointmentDate");
    const bookingSuccess = document.getElementById("bookingSuccess");
    const bookingDetails = document.getElementById("bookingDetails");
    const submitButton = document.getElementById("bookAppointmentBtn");

    let selectedPatient = null;
    let doctors = [];

    function showMessage(message, type) {
        pageMessage.textContent = message;
        pageMessage.className = "page-message " + (type || "");
    }

    // 4. SHARED PATIENT STORAGE
    function getPatients() {
        try {
            const records = JSON.parse(localStorage.getItem("semasacarePatients") || "[]");
            return Array.isArray(records) ? records : [];
        } catch (error) {
            console.error("Unable to read patient records:", error);
            return [];
        }
    }

    function calculateAge(dob) {
        if (!dob) return "";
        const birthDate = new Date(dob + "T00:00:00");
        if (Number.isNaN(birthDate.getTime())) return "";
        const today = new Date();
        let age = today.getFullYear() - birthDate.getFullYear();
        const monthDifference = today.getMonth() - birthDate.getMonth();
        if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birthDate.getDate())) age--;
        return age >= 0 ? age : "";
    }

    function clearPatientDetails() {
        selectedPatient = null;
        patientDetails.hidden = true;
        submitButton.disabled = true;
        [
            "patientName", "patientDob", "patientAge", "patientGender",
            "patientPhone", "patientEmail", "patientBloodGroup",
            "patientEmergencyContact", "patientAddress"
        ].forEach(id => {
            document.getElementById(id).value = "";
        });
    }

    function lookupPatient() {
        clearPatientDetails();
        const enteredId = patientIdInput.value.trim();
        if (!enteredId) {
            showMessage("Enter a Patient ID to search.", "error");
            return;
        }

        const patient = getPatients().find(record =>
            String(record.id || "").trim().toLowerCase() === enteredId.toLowerCase()
        );

        if (!patient) {
            showMessage("Patient ID not found. Register the patient before booking an appointment.", "error");
            return;
        }

        selectedPatient = patient;
        document.getElementById("patientName").value = patient.name || "";
        document.getElementById("patientDob").value = patient.dob || "";
        document.getElementById("patientAge").value = calculateAge(patient.dob);
        document.getElementById("patientGender").value = patient.gender || "";
        document.getElementById("patientPhone").value = patient.phone || "";
        document.getElementById("patientEmail").value = patient.email || "";
        document.getElementById("patientBloodGroup").value = patient.bloodGroup || "";
        document.getElementById("patientEmergencyContact").value = patient.emergencyContact || "";
        document.getElementById("patientAddress").value = patient.address || "";
        document.getElementById("verifiedPatientId").textContent = patient.id;
        patientDetails.hidden = false;
        submitButton.disabled = false;
        showMessage("Patient verified. You can now create an appointment.", "success");
    }

    lookupButton.addEventListener("click", lookupPatient);
    patientIdInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            lookupPatient();
        }
    });
    patientIdInput.addEventListener("input", function () {
        clearPatientDetails();
        pageMessage.textContent = "";
        pageMessage.className = "page-message";
    });

    // 5. LOAD DOCTORS USING THE SAME USER/PROFILE STORAGE AS ONLINE BOOKING
    function getDoctors() {
        try {
            const users = JSON.parse(localStorage.getItem("semasacareUsers") || "[]");
            const profiles = JSON.parse(localStorage.getItem("semasacareDoctorProfiles") || "[]");
            const registeredDoctors = users
                .filter(user => user.role === "doctor")
                .map(user => {
                    const profile = profiles.find(item => String(item.userId) === String(user.id));
                    return {
                        id: String(user.id),
                        name: user.name || user.email || "Doctor",
                        email: user.email || "",
                        specialty: profile?.specialization || "Not specified"
                    };
                });

            const demoProfile = profiles.find(item => String(item.userId) === "3");
            const demoDoctor = {
                id: "3",
                name: "Doctor",
                email: "doctor@semasacare.com",
                specialty: demoProfile?.specialization || "General Medicine"
            };

            const combined = [demoDoctor, ...registeredDoctors];
            return combined.filter((doctor, index, list) =>
                list.findIndex(item => item.id === doctor.id) === index
            );
        } catch (error) {
            console.error("Unable to load doctors:", error);
            return [];
        }
    }

    function populateDoctorDropdown() {
        doctors = getDoctors();
        doctorSelect.replaceChildren();
        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = doctors.length ? "Choose a doctor" : "No doctors available";
        doctorSelect.appendChild(placeholder);

        doctors.forEach(doctor => {
            const option = document.createElement("option");
            option.value = doctor.id;
            option.textContent = `${doctor.name} - ${doctor.specialty}`;
            doctorSelect.appendChild(option);
        });
    }
    populateDoctorDropdown();

    // 6. APPOINTMENT DATE
    const today = new Date();
    const localToday = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
    ].join("-");
    appointmentDate.min = localToday;

    // 7. APPOINTMENT STORAGE HELPERS
    function getAppointments() {
        try {
            const records = JSON.parse(localStorage.getItem("semasacareAppointments") || "[]");
            return Array.isArray(records) ? records : [];
        } catch (error) {
            console.error("Unable to read appointments:", error);
            return [];
        }
    }

    function generateAppointmentID() {
        const existing = getAppointments();
        let id;
        do {
            id = "SC" + Date.now().toString().slice(-8) + Math.floor(Math.random() * 100);
        } while (existing.some(item => String(item.id) === id));
        return id;
    }

    function appendBookingDetail(label, value) {
        const paragraph = document.createElement("p");
        const strong = document.createElement("strong");
        strong.textContent = label + ": ";
        paragraph.append(strong, document.createTextNode(String(value || "-")));
        bookingDetails.appendChild(paragraph);
    }

    // 8. CREATE APPOINTMENT FOR AN EXISTING PATIENT ONLY
    appointmentForm.addEventListener("submit", function (event) {
        event.preventDefault();

        if (!selectedPatient || String(selectedPatient.id).toLowerCase() !== patientIdInput.value.trim().toLowerCase()) {
            showMessage("Verify a registered Patient ID before booking.", "error");
            return;
        }

        // Re-read the patient record to avoid saving a stale/deleted record.
        const latestPatient = getPatients().find(item => String(item.id) === String(selectedPatient.id));
        if (!latestPatient) {
            clearPatientDetails();
            showMessage("This patient record is no longer available. Search again.", "error");
            return;
        }

        const doctor = doctors.find(item => item.id === String(doctorSelect.value));
        const date = appointmentDate.value;
        const time = document.getElementById("appointmentTime").value;
        const reason = document.getElementById("appointmentReason").value.trim();

        if (!doctor || !date || !time) {
            showMessage("Please complete the required appointment fields.", "error");
            return;
        }
        if (date < localToday) {
            showMessage("Appointment date cannot be earlier than today.", "error");
            return;
        }

        const appointment = {
            id: generateAppointmentID(),
            patientId: latestPatient.id,
            patientName: latestPatient.name || "",
            patientEmail: latestPatient.email || "",
            patientPhone: latestPatient.phone || "",
            patientGender: latestPatient.gender || "",
            age: calculateAge(latestPatient.dob),
            email: latestPatient.email || "",
            phone: latestPatient.phone || "",
            gender: latestPatient.gender || "",
            doctorId: doctor.id,
            doctorName: doctor.name,
            doctorEmail: doctor.email || "",
            specialty: doctor.specialty || "Not specified",
            date,
            time,
            reason,
            status: "Pending",
            bookedAt: new Date().toISOString(),
            bookingSource: "Reception",
            bookedBy: currentUser.email || currentUser.name || "Staff"
        };

        try {
            const appointments = getAppointments();
            appointments.push(appointment);
            localStorage.setItem("semasacareAppointments", JSON.stringify(appointments));
        } catch (error) {
            console.error("Unable to save appointment:", error);
            showMessage("Unable to save the appointment. Check browser storage and try again.", "error");
            return;
        }

        bookingDetails.replaceChildren();
        appendBookingDetail("Appointment ID", appointment.id);
        appendBookingDetail("Patient ID", appointment.patientId);
        appendBookingDetail("Patient", appointment.patientName);
        appendBookingDetail("Doctor", appointment.doctorName);
        appendBookingDetail("Specialty", appointment.specialty);
        appendBookingDetail("Date", appointment.date);
        appendBookingDetail("Time", appointment.time);
        appendBookingDetail("Status", appointment.status);

        appointmentForm.hidden = true;
        document.querySelector(".patient-lookup").hidden = true;
        patientDetails.hidden = true;
        bookingSuccess.hidden = false;
        showMessage("Appointment saved successfully.", "success");
        bookingSuccess.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    // 9. RESET / BOOK ANOTHER
    appointmentForm.addEventListener("reset", function () {
        window.setTimeout(() => {
            patientIdInput.value = "";
            clearPatientDetails();
            pageMessage.textContent = "";
            pageMessage.className = "page-message";
        }, 0);
    });

    document.getElementById("bookAnotherBtn").addEventListener("click", function () {
        appointmentForm.reset();
        appointmentForm.hidden = false;
        document.querySelector(".patient-lookup").hidden = false;
        bookingSuccess.hidden = true;
        doctorSelect.value = "";
        window.scrollTo({ top: 0, behavior: "smooth" });
    });

    // 10. SIDEBAR AND LOGOUT
    const menuToggle = document.getElementById("menuToggle");
    const sidebar = document.querySelector(".sidebar");
    if (menuToggle && sidebar) {
        menuToggle.addEventListener("click", () => sidebar.classList.toggle("active"));
    }

    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", function (event) {
            event.preventDefault();
            localStorage.removeItem("semasacareSession");
            window.location.href = "login.html";
        });
    }
});
