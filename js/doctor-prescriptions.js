/* ==========================================
   SEMASACARE - DOCTOR PRESCRIPTIONS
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
    window.location.href = "../login.html";
    return;
  }

  const doctorId = String(currentUser.id ?? "");
  const doctorEmail = String(currentUser.email || "")
    .trim()
    .toLowerCase();
  const doctorNameValue = currentUser.name || "Doctor";

  // =====================================
  // 2. HTML ELEMENTS
  // =====================================

  const doctorName = document.getElementById("doctorName");
  const headerName = document.getElementById("headerName");

  const formSection = document.getElementById("prescriptionFormSection");
  const prescriptionForm = document.getElementById("prescriptionForm");

  const patientSelect = document.getElementById("patientSelect");
  const prescriptionDate = document.getElementById("prescriptionDate");
  const diagnosis = document.getElementById("diagnosis");
  const generalInstructions = document.getElementById("generalInstructions");

  const prescriptionIdInput = document.getElementById("prescriptionId");
  const medicineList = document.getElementById("medicineList");

  const newPrescriptionBtn = document.getElementById("newPrescriptionBtn");
  const addMedicineBtn = document.getElementById("addMedicineBtn");
  const cancelPrescriptionBtn = document.getElementById(
    "cancelPrescriptionBtn",
  );

  const searchInput = document.getElementById("searchPrescriptions");
  const tableBody = document.getElementById("prescriptionsTableBody");

  // Prescription history filters
  const prescriptionDateRange = document.getElementById(
    "prescriptionDateRange",
  );

  const prescriptionSortOrder = document.getElementById(
    "prescriptionSortOrder",
  );

  const prescriptionCustomRange = document.getElementById(
    "prescriptionCustomRange",
  );

  const prescriptionDateFrom = document.getElementById("prescriptionDateFrom");

  const prescriptionDateTo = document.getElementById("prescriptionDateTo");

  const filterPrescriptionsBtn = document.getElementById(
    "filterPrescriptionsBtn",
  );

  const clearPrescriptionFiltersBtn = document.getElementById(
    "clearPrescriptionFiltersBtn",
  );

  const totalPrescriptions = document.getElementById("totalPrescriptions");
  const patientsPrescribed = document.getElementById("patientsPrescribed");
  const prescriptionCount = document.getElementById("prescriptionCount");

  const prescriptionDetails = document.getElementById("prescriptionDetails");
  const prescriptionDetailsContent = document.getElementById(
    "prescriptionDetailsContent",
  );

  const closeDetailsBtn = document.getElementById("closeDetailsBtn");
  const printPrescriptionBtn = document.getElementById("printPrescriptionBtn");

  const prescriptionMessage = document.getElementById("prescriptionMessage");

  let assignedPatients = [];
  let selectedPrescriptionId = null;

  // =====================================
  // 3. DISPLAY DOCTOR INFORMATION
  // =====================================

  if (doctorName) doctorName.textContent = doctorNameValue;
  if (headerName) headerName.textContent = doctorNameValue;

  // =====================================
  // 4. STORAGE FUNCTIONS
  // =====================================

  function getStorageData(key) {
    try {
      const data = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error("Unable to read " + key, error);
      return [];
    }
  }

  function saveStorageData(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
  }

  function getAppointments() {
    return getStorageData("semasacareAppointments");
  }

  function getPatients() {
    return getStorageData("semasacarePatients");
  }

  function getPrescriptions() {
    return getStorageData("semasacarePrescriptions");
  }

  // Pharmacy inventory
  function getInventoryMedicines() {
    return getStorageData("semasacareMedicines");
  }

  // =====================================
  // 5. GET DOCTOR APPOINTMENTS
  // =====================================

  function getDoctorAppointments() {
    return getAppointments().filter((appointment) => {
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
  // 6. GET ASSIGNED PATIENTS
  // =====================================

  function getAssignedPatients() {
    const doctor = SemasaAuth.getCurrentUser();
    const appointments = getAppointments();
    const registeredPatients = getPatients();

    if (!doctor) return [];

    const doctorAppointments = appointments.filter((appointment) => {
      const doctorIdMatches =
        String(appointment.doctorId || "") === String(doctor.id);

      const doctorEmailMatches =
        (appointment.doctorEmail || "").toLowerCase() ===
        (doctor.email || "").toLowerCase();

      return doctorIdMatches || doctorEmailMatches;
    });

    const patientsMap = new Map();

    doctorAppointments.forEach((appointment) => {
      const email = (appointment.patientEmail || appointment.email || "")
        .trim()
        .toLowerCase();

      const phone = String(
        appointment.patientPhone || appointment.phone || "",
      ).trim();

      const patientId = appointment.patientId;

      const registeredPatient = registeredPatients.find((patient) => {
        if (patientId && String(patient.id) === String(patientId)) {
          return true;
        }

        const registeredEmail = (patient.email || patient.patientEmail || "")
          .trim()
          .toLowerCase();

        const registeredPhone = String(
          patient.phone || patient.patientPhone || "",
        ).trim();

        return (
          (email && registeredEmail === email) ||
          (phone && registeredPhone === phone)
        );
      });

      const patient = registeredPatient || {
        id: patientId || `APPT-${appointment.id || email || phone}`,
        name: appointment.patientName || "Unknown Patient",
        email,
        phone,
        age: appointment.age || "",
        gender: appointment.patientGender || appointment.gender || "",
      };

      const uniqueKey = patient.id || email || phone || appointment.id;

      if (!uniqueKey) return;

      if (!patientsMap.has(uniqueKey)) {
        patientsMap.set(uniqueKey, {
          ...patient,
          id: patient.id || uniqueKey,
          name:
            patient.name ||
            patient.patientName ||
            appointment.patientName ||
            "Unknown Patient",
          email: patient.email || patient.patientEmail || email,
          phone: patient.phone || patient.patientPhone || phone,
        });
      }
    });

    return Array.from(patientsMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  // =====================================
  // 7. POPULATE PATIENT DROPDOWN
  // =====================================

  function populatePatients() {
    assignedPatients = getAssignedPatients();

    patientSelect.replaceChildren();

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Select patient";

    patientSelect.appendChild(defaultOption);

    assignedPatients.forEach((patient) => {
      const option = document.createElement("option");

      option.value = String(patient.id);
      option.textContent = `${patient.name} (${patient.id})`;

      patientSelect.appendChild(option);
    });

    if (assignedPatients.length === 0) {
      const option = document.createElement("option");

      option.value = "";
      option.textContent = "No assigned patients available";
      option.disabled = true;

      patientSelect.appendChild(option);
    }
  }

  // =====================================
  // 8. GENERATE PRESCRIPTION ID
  // =====================================

  function generatePrescriptionID() {
    const prescriptions = getPrescriptions();

    let id;

    do {
      id =
        "RX-" +
        Date.now().toString().slice(-8) +
        Math.floor(Math.random() * 100);
    } while (prescriptions.some((item) => item.id === id));

    return id;
  }

  // =====================================
  // 9. DATE HELPERS
  // =====================================

  function getLocalDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function parseLocalDate(dateString) {
    if (!dateString) return null;

    const value = String(dateString).slice(0, 10);
    const parts = value.split("-").map(Number);

    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;

    const [year, month, day] = parts;
    const date = new Date(year, month - 1, day);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  function toDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getPrescriptionDateRange(preset) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (preset === "today") {
      const key = toDateKey(today);
      return { from: key, to: key };
    }

    if (preset === "last7") {
      const from = new Date(today);
      from.setDate(from.getDate() - 6);
      return { from: toDateKey(from), to: toDateKey(today) };
    }

    if (preset === "thisMonth") {
      const from = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: toDateKey(from), to: toDateKey(today) };
    }

    if (preset === "lastMonth") {
      const from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const to = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: toDateKey(from), to: toDateKey(to) };
    }

    if (preset === "custom") {
      return {
        from: prescriptionDateFrom.value,
        to: prescriptionDateTo.value,
      };
    }

    return { from: "", to: "" }; // All Time
  }

  function formatDate(date) {
    if (!date) return "N/A";

    const parts = String(date).split("-");

    if (parts.length !== 3) return date;

    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  // =====================================
  // 10. MEDICINE INVENTORY HELPERS
  // =====================================

  // function getMedicineDisplayName(medicine) {

  //     const name = medicine.name || "Unnamed Medicine";
  //     const strength = medicine.strength || "";

  //     return strength
  //         ? `${name} - ${strength}`
  //         : name;
  // }

  function getMedicineDisplayName(medicine) {
    const name = medicine.name || "Unnamed Medicine";
    const strength = medicine.strength || "";

    return strength ? `${name} ${strength}` : name;
  }

  // function getMedicineDisplayName(medicine) {
  //     return medicine.name || "Unnamed Medicine";
  // }

  function findInventoryMedicine(id) {
    return getInventoryMedicines().find(
      (item) => String(item.id) === String(id),
    );
  }

  // =====================================
  // 11. ADD MEDICINE ROW
  // =====================================

  function addMedicineRow(medicine = {}) {
    const row = document.createElement("div");
    row.className = "medicine-row";

    const inventoryMedicines = getInventoryMedicines();

    const fields = [
      {
        name: "medicineName",
        label: "Medicine Name",
        type: "medicine-select",
      },
      {
        name: "dosage",
        label: "Dosage",
        type: "text",
        placeholder: "e.g. 200 mg",
      },
      {
        name: "frequency",
        label: "Frequency",
        type: "select",
        options: [
          "Once daily",
          "Twice daily",
          "Three times daily",
          "Four times daily",
          "As needed",
          "Other",
        ],
      },
      {
        name: "duration",
        label: "Duration",
        type: "text",
        placeholder: "e.g. 5 days",
      },
      {
        name: "quantity",
        label: "Quantity",
        type: "number",
        placeholder: "e.g. 10",
      },
    ];

    let medicineSelect = null;
    let dosageInput = null;

    fields.forEach((field) => {
      const wrapper = document.createElement("div");
      wrapper.className = "medicine-field";

      const label = document.createElement("label");
      label.textContent = field.label;

      let input;

      // Medicine dropdown
      if (field.type === "medicine-select") {
        input = document.createElement("select");

        input.dataset.field = "medicineName";
        input.dataset.medicineSelect = "true";

        const defaultOption = document.createElement("option");

        defaultOption.value = "";
        defaultOption.textContent = "Select medicine";

        input.appendChild(defaultOption);

        inventoryMedicines.forEach((item) => {
          const option = document.createElement("option");

          option.value = String(item.id);
          option.dataset.medicineId = String(item.id);
          option.dataset.medicineName = item.name || "";
          option.dataset.strength = item.strength || "";
          option.dataset.stock = Number(item.stockQuantity) || 0;

          // option.textContent =
          //     `${getMedicineDisplayName(item)} (Stock: ${Number(item.stockQuantity) || 0})`;

          option.textContent = getMedicineDisplayName(item);

          // Prevent selecting medicines with no stock
          if (Number(item.stockQuantity) <= 0) {
            option.disabled = true;
            // option.textContent += " - Out of Stock";
          }

          input.appendChild(option);
        });

        medicineSelect = input;
      } else if (field.type === "select") {
        input = document.createElement("select");
        input.dataset.field = field.name;

        const defaultOption = document.createElement("option");

        defaultOption.value = "";
        defaultOption.textContent = "Select frequency";

        input.appendChild(defaultOption);

        field.options.forEach((optionText) => {
          const option = document.createElement("option");

          option.value = optionText;
          option.textContent = optionText;

          input.appendChild(option);
        });
      } else {
        input = document.createElement("input");

        input.type = field.type;
        input.dataset.field = field.name;
        input.placeholder = field.placeholder;

        if (field.type === "number") {
          input.min = "1";
          input.step = "1";
        }

        if (field.name === "dosage") {
          dosageInput = input;
        }
      }

      wrapper.append(label, input);
      row.appendChild(wrapper);
    });

    // =====================================
    // 12. AUTOMATIC DOSAGE POPULATION
    // =====================================

    function updateDosageFromMedicine() {
      if (!medicineSelect || !dosageInput) return;

      const selectedOption =
        medicineSelect.options[medicineSelect.selectedIndex];

      if (!selectedOption || !selectedOption.value) {
        dosageInput.value = "";
        return;
      }

      const strength = selectedOption.dataset.strength || "";

      // Automatically fill the strength.
      // The doctor can still edit this field manually.
      dosageInput.value = strength;
    }

    medicineSelect.addEventListener("change", () => {
      updateDosageFromMedicine();
    });

    // =====================================
    // 13. RESTORE SAVED MEDICINE DATA
    // =====================================

    if (medicine.medicineId) {
      const existingOption = Array.from(medicineSelect.options).find(
        (option) => option.value === String(medicine.medicineId),
      );

      // Preserve older prescriptions if the inventory
      // medicine is no longer available.
      if (!existingOption) {
        const legacyOption = document.createElement("option");

        legacyOption.value = String(medicine.medicineId);
        legacyOption.dataset.medicineId = String(medicine.medicineId);
        legacyOption.dataset.medicineName =
          medicine.medicineName || "Previously prescribed medicine";

        legacyOption.dataset.strength = "";
        legacyOption.textContent = `${medicine.medicineName} (Previously prescribed)`;

        medicineSelect.appendChild(legacyOption);
      }

      medicineSelect.value = String(medicine.medicineId);
    } else if (medicine.medicineName) {
      // Backward compatibility for old prescriptions
      // that only stored medicineName.
      const matchingMedicine = inventoryMedicines.find(
        (item) =>
          String(item.name || "")
            .trim()
            .toLowerCase() ===
          String(medicine.medicineName).trim().toLowerCase(),
      );

      if (matchingMedicine) {
        medicineSelect.value = String(matchingMedicine.id);
      } else {
        const legacyOption = document.createElement("option");

        legacyOption.value = `legacy-${Date.now()}-${Math.random()}`;
        legacyOption.dataset.medicineId = "";
        legacyOption.dataset.medicineName = medicine.medicineName;
        legacyOption.dataset.strength = "";

        legacyOption.textContent = `${medicine.medicineName} (Previously prescribed)`;

        medicineSelect.appendChild(legacyOption);
        medicineSelect.value = legacyOption.value;
      }
    }

    // Restore saved dosage. Do not overwrite a doctor's
    // previously entered dosage when editing a prescription.
    if (medicine.dosage) {
      dosageInput.value = medicine.dosage;
    } else {
      updateDosageFromMedicine();
    }

    // Restore frequency, duration and quantity
    row.querySelectorAll("[data-field]").forEach((input) => {
      const fieldName = input.dataset.field;

      if (fieldName !== "medicineName" && fieldName !== "dosage") {
        input.value = medicine[fieldName] || "";
      }
    });

    // =====================================
    // 14. REMOVE MEDICINE BUTTON
    // =====================================

    const removeButton = document.createElement("button");

    removeButton.type = "button";
    removeButton.className = "remove-medicine-btn";
    removeButton.innerHTML = '<i class="fas fa-trash"></i>';
    removeButton.title = "Remove medicine";

    removeButton.addEventListener("click", () => {
      row.remove();
    });

    row.appendChild(removeButton);
    medicineList.appendChild(row);
  }

  // =====================================
  // 15. GET MEDICINES FROM FORM
  // =====================================

  function getMedicinesFromForm() {
    const rows = medicineList.querySelectorAll(".medicine-row");
    const medicines = [];

    rows.forEach((row) => {
      const medicine = {};

      const medicineSelect = row.querySelector('[data-medicine-select="true"]');

      const selectedOption = medicineSelect
        ? medicineSelect.options[medicineSelect.selectedIndex]
        : null;

      if (selectedOption && selectedOption.value) {
        medicine.medicineId = selectedOption.dataset.medicineId || "";

        medicine.medicineName =
          selectedOption.dataset.medicineName ||
          selectedOption.textContent.split(" (Stock:")[0];
      }

      row.querySelectorAll("[data-field]").forEach((input) => {
        const fieldName = input.dataset.field;

        if (fieldName === "medicineName") return;

        medicine[fieldName] = input.value.trim();
      });

      if (
        medicine.medicineName ||
        medicine.dosage ||
        medicine.frequency ||
        medicine.duration ||
        medicine.quantity
      ) {
        medicines.push(medicine);
      }
    });

    return medicines;
  }

  // =====================================
  // 16. SHOW FORM
  // =====================================

  function openForm() {
    prescriptionForm.reset();

    prescriptionIdInput.value = "";
    medicineList.replaceChildren();

    addMedicineRow();

    prescriptionDate.value = getLocalDate();
    prescriptionDate.max = getLocalDate();

    document.getElementById("followUpDate").value = "";

    document.getElementById("formTitle").textContent = "Create Prescription";

    prescriptionMessage.textContent = "";

    formSection.style.display = "block";
    prescriptionDetails.style.display = "none";

    formSection.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }


  // =====================================
  // CONSULTATION -> PRESCRIPTION HANDOFF
  // =====================================

  function applyConsultationHandoff() {
    const handoffKey = "semasacarePendingPrescription";
    let handoff = null;

    try {
      handoff = JSON.parse(sessionStorage.getItem(handoffKey) || "null");
    } catch (error) {
      console.error("Unable to read consultation handoff:", error);
      sessionStorage.removeItem(handoffKey);
      return;
    }

    if (!handoff || typeof handoff !== "object") return;

    // Only accept handoffs created by the currently logged-in doctor.
    const handoffDoctorId = String(handoff.doctorId || "");
    const handoffDoctorEmail = String(handoff.doctorEmail || "")
      .trim()
      .toLowerCase();

    const belongsToDoctor =
      (!handoffDoctorId && !handoffDoctorEmail) ||
      (handoffDoctorId && handoffDoctorId === doctorId) ||
      (handoffDoctorEmail && handoffDoctorEmail === doctorEmail);

    if (!belongsToDoctor) {
      console.warn("Consultation handoff belongs to another doctor.");
      sessionStorage.removeItem(handoffKey);
      return;
    }

    const patientId = String(handoff.patientId || handoff.id || "");
    const patientEmail = String(handoff.patientEmail || handoff.email || "")
      .trim()
      .toLowerCase();
    const patientPhone = String(handoff.patientPhone || handoff.phone || "").trim();

    let patient = assignedPatients.find((item) =>
      (patientId && String(item.id) === patientId) ||
      (patientEmail && String(item.email || "").trim().toLowerCase() === patientEmail) ||
      (patientPhone && String(item.phone || "").trim() === patientPhone)
    );

    // If the patient is not in the appointment-derived dropdown, add the
    // verified handoff patient so the doctor does not have to reselect them.
    if (!patient && (patientId || patientEmail || patientPhone)) {
      patient = {
        id: patientId || `CONSULT-${patientEmail || patientPhone}`,
        name: handoff.patientName || handoff.name || "Patient",
        email: patientEmail,
        phone: patientPhone,
        age: handoff.age || "",
        gender: handoff.gender || ""
      };

      assignedPatients.push(patient);

      const option = document.createElement("option");
      option.value = String(patient.id);
      option.textContent = `${patient.name} (${patient.id})`;
      patientSelect.appendChild(option);
    }

    if (!patient) {
      alert("Consultation details were received, but the patient could not be identified. Please select the patient manually.");
      return;
    }

    openForm();
    patientSelect.value = String(patient.id);

    prescriptionDate.value = handoff.visitDate || handoff.consultationDate || getLocalDate();
    diagnosis.value = handoff.diagnosis || "";

    // Keep the consultation context available to the prescriber.
    // The doctor can edit this field before saving the prescription.
    const contextParts = [];

    if (handoff.symptoms) {
      contextParts.push(`Symptoms / Complaints: ${handoff.symptoms}`);
    }

    if (handoff.treatment) {
      contextParts.push(`Consultation Treatment / Advice: ${handoff.treatment}`);
    }

    if (handoff.notes) {
      contextParts.push(`Doctor's Consultation Notes: ${handoff.notes}`);
    }

    if (handoff.generalInstructions) {
      contextParts.push(handoff.generalInstructions);
    }

    generalInstructions.value = contextParts.join("\n\n");

    const followUpInput = document.getElementById("followUpDate");
    if (followUpInput && handoff.followUpDate) {
      followUpInput.value = handoff.followUpDate;
    }

    document.getElementById("formTitle").textContent = "Create Prescription";
    prescriptionMessage.textContent =
      "Consultation details loaded. Review the patient and diagnosis, then add medicines.";

    prescriptionMessage.style.color = "#15803d";

    // Remove the one-time payload only after it has been successfully applied.
    sessionStorage.removeItem(handoffKey);
  }

  // =====================================
  // 17. CLOSE FORM
  // =====================================

  function closeForm() {
    formSection.style.display = "none";

    prescriptionForm.reset();
    medicineList.replaceChildren();

    prescriptionMessage.textContent = "";
  }

  // =====================================
  // 18. VALIDATE FORM
  // =====================================

  function validateForm() {
    if (!patientSelect.value) {
      return "Please select a patient.";
    }

    if (!prescriptionDate.value) {
      return "Please select prescription date.";
    }

    if (!diagnosis.value.trim()) {
      return "Please enter diagnosis.";
    }

    const medicines = getMedicinesFromForm();

    if (medicines.length === 0) {
      return "Please add at least one medicine.";
    }

    for (const medicine of medicines) {
      if (
        !medicine.medicineName ||
        !medicine.dosage ||
        !medicine.frequency ||
        !medicine.duration ||
        !medicine.quantity
      ) {
        return "Please complete all medicine details.";
      }

      if (
        !Number.isInteger(Number(medicine.quantity)) ||
        Number(medicine.quantity) < 1
      ) {
        return "Medicine quantity must be a positive whole number.";
      }
    }

    return "";
  }

  // =====================================
  // 19. SAVE PRESCRIPTION
  // =====================================

  prescriptionForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const validationMessage = validateForm();

    if (validationMessage) {
      prescriptionMessage.textContent = validationMessage;
      prescriptionMessage.style.color = "#dc2626";

      return;
    }

    const patient = assignedPatients.find(
      (item) => String(item.id) === String(patientSelect.value),
    );

    if (!patient) {
      prescriptionMessage.textContent = "Selected patient could not be found.";

      prescriptionMessage.style.color = "#dc2626";

      return;
    }

    const prescriptions = getPrescriptions();
    const existingId = prescriptionIdInput.value;

    const existingRecord = existingId
      ? prescriptions.find(
        (item) =>
          item.id === existingId && String(item.doctorId) === doctorId,
      )
      : null;

    if (existingId && !existingRecord) {
      prescriptionMessage.textContent =
        "Prescription could not be found for editing.";

      prescriptionMessage.style.color = "#dc2626";

      return;
    }

    const prescription = {
      id: existingRecord ? existingRecord.id : generatePrescriptionID(),

      patientId: patient.id,
      patientName: patient.name,
      patientEmail: patient.email || "",
      patientPhone: patient.phone || "",

      doctorId,
      doctorEmail,
      doctorName: doctorNameValue,

      prescriptionDate: prescriptionDate.value,
      diagnosis: diagnosis.value.trim(),

      medicines: getMedicinesFromForm(),

      generalInstructions: generalInstructions.value.trim(),

      followUpDate: document.getElementById("followUpDate").value,

      createdAt: existingRecord
        ? existingRecord.createdAt
        : new Date().toISOString(),

      updatedAt: new Date().toISOString(),
    };

    try {
      if (existingRecord) {
        const index = prescriptions.findIndex((item) => item.id === existingId);

        prescriptions[index] = prescription;
      } else {
        prescriptions.push(prescription);
      }

      saveStorageData("semasacarePrescriptions", prescriptions);

      alert(
        existingRecord
          ? "Prescription updated successfully!"
          : "Prescription saved successfully!",
      );

      closeForm();
      displayPrescriptions();
    } catch (error) {
      console.error("Unable to save prescription:", error);

      prescriptionMessage.textContent =
        "Unable to save prescription. Check browser storage.";

      prescriptionMessage.style.color = "#dc2626";
    }
  });

  // =====================================
  // 20. GET DOCTOR PRESCRIPTIONS
  // =====================================

  function getDoctorPrescriptions() {
    return getPrescriptions().filter((prescription) => {
      const savedDoctorId = String(prescription.doctorId ?? "");

      const savedDoctorEmail = String(prescription.doctorEmail || "")
        .trim()
        .toLowerCase();

      return (
        (doctorId && savedDoctorId === doctorId) ||
        (doctorEmail && savedDoctorEmail === doctorEmail)
      );
    });
  }

  // =====================================
  // 21. DISPLAY PRESCRIPTIONS
  // =====================================

  function displayPrescriptions(searchTerm = "") {
    const prescriptions = getDoctorPrescriptions();
    const searchText = String(searchTerm || "")
      .trim()
      .toLowerCase();

    const range = getPrescriptionDateRange(
      prescriptionDateRange?.value || "today",
    );

    const fromDate = range.from;
    const toDate = range.to;
    const sortOrder = prescriptionSortOrder?.value || "newest";

    const filtered = prescriptions
      .filter((prescription) => {
        const medicineText = Array.isArray(prescription.medicines)
          ? prescription.medicines
            .map(
              (medicine) =>
                `${medicine.medicineName || ""} ${medicine.dosage || ""}`,
            )
            .join(" ")
            .toLowerCase()
          : "";

        // Search patient, prescription ID, diagnosis and medicine.
        const matchesSearch =
          String(prescription.id || "")
            .toLowerCase()
            .includes(searchText) ||
          String(prescription.patientName || "")
            .toLowerCase()
            .includes(searchText) ||
          String(prescription.patientId || "")
            .toLowerCase()
            .includes(searchText) ||
          String(prescription.diagnosis || "")
            .toLowerCase()
            .includes(searchText) ||
          medicineText.includes(searchText);

        const date = String(prescription.prescriptionDate || "").slice(0, 10);
        const matchesFromDate = !fromDate || (date && date >= fromDate);
        const matchesToDate = !toDate || (date && date <= toDate);

        return matchesSearch && matchesFromDate && matchesToDate;
      })
      .sort((a, b) => {
        const dateA = String(a.prescriptionDate || "");
        const dateB = String(b.prescriptionDate || "");
        return sortOrder === "oldest"
          ? dateA.localeCompare(dateB)
          : dateB.localeCompare(dateA);
      });

    // Statistics remain based on all prescriptions, as before.
    totalPrescriptions.textContent = prescriptions.length;

    const uniquePatients = new Set(
      prescriptions.map((item) => String(item.patientId)),
    );

    patientsPrescribed.textContent = uniquePatients.size;

    prescriptionCount.textContent = `Showing ${filtered.length} of ${prescriptions.length} prescription(s)`;

    tableBody.replaceChildren();

    if (filtered.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 6;
      cell.className = "empty-message";

      cell.textContent =
        prescriptions.length === 0
          ? "No prescriptions created yet."
          : "No prescriptions found for the selected filters.";

      row.appendChild(cell);
      tableBody.appendChild(row);

      return;
    }

    filtered.forEach((prescription) => {
      const row = document.createElement("tr");

      const values = [
        prescription.id,
        `${prescription.patientName || "Unknown"} (${prescription.patientId || "N/A"})`,
        formatDate(prescription.prescriptionDate),
        prescription.diagnosis,
        Array.isArray(prescription.medicines)
          ? prescription.medicines.length
          : 0,
      ];

      values.forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value || "N/A";
        row.appendChild(cell);
      });

      const actionCell = document.createElement("td");

      const viewButton = document.createElement("button");
      viewButton.type = "button";
      viewButton.className = "prescription-view-btn";
      viewButton.textContent = "View";

      viewButton.addEventListener("click", () => {
        showPrescriptionDetails(prescription);
      });

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "prescription-edit-btn";
      editButton.textContent = "Edit";

      editButton.addEventListener("click", () => {
        editPrescription(prescription);
      });

      actionCell.append(viewButton, editButton);
      row.appendChild(actionCell);

      tableBody.appendChild(row);
    });
  }

  // =====================================
  // 22. CREATE DETAIL ELEMENT
  // =====================================

  function createDetailItem(label, value) {
    const item = document.createElement("div");
    item.className = "prescription-detail-item";

    const title = document.createElement("span");
    title.textContent = label;

    const content = document.createElement("strong");
    content.textContent = value || "N/A";

    item.append(title, content);

    return item;
  }

  // =====================================
  // 23. SHOW PRESCRIPTION DETAILS
  // =====================================

  function showPrescriptionDetails(prescription) {
    selectedPrescriptionId = prescription.id;

    prescriptionDetailsContent.replaceChildren();

    const grid = document.createElement("div");
    grid.className = "prescription-detail-grid";

    const details = [
      ["Prescription ID", prescription.id],
      ["Patient ID", prescription.patientId],
      ["Patient Name", prescription.patientName],
      ["Patient Email", prescription.patientEmail],
      ["Patient Phone", prescription.patientPhone],
      ["Doctor", prescription.doctorName],
      ["Prescription Date", formatDate(prescription.prescriptionDate)],
      ["Diagnosis", prescription.diagnosis],
      ["Follow-up Date", formatDate(prescription.followUpDate)],
    ];

    details.forEach(([label, value]) => {
      grid.appendChild(createDetailItem(label, value));
    });

    prescriptionDetailsContent.appendChild(grid);

    // Medicine table
    const medicineSection = document.createElement("div");
    medicineSection.className = "prescription-detail-medicines";

    const medicineHeading = document.createElement("h4");
    medicineHeading.textContent = "Prescribed Medicines";

    medicineSection.appendChild(medicineHeading);

    const tableWrapper = document.createElement("div");
    tableWrapper.className = "table-responsive";

    const table = document.createElement("table");
    table.className = "dashboard-table";

    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");

    ["Medicine", "Dosage", "Frequency", "Duration", "Quantity"].forEach(
      (heading) => {
        const th = document.createElement("th");
        th.textContent = heading;

        headerRow.appendChild(th);
      },
    );

    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    (prescription.medicines || []).forEach((medicine) => {
      const row = document.createElement("tr");

      [
        medicine.medicineName,
        medicine.dosage,
        medicine.frequency,
        medicine.duration,
        medicine.quantity,
      ].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value || "N/A";

        row.appendChild(cell);
      });

      tbody.appendChild(row);
    });

    table.appendChild(tbody);
    tableWrapper.appendChild(table);
    medicineSection.appendChild(tableWrapper);

    prescriptionDetailsContent.appendChild(medicineSection);

    // Instructions
    const instructions = document.createElement("div");
    instructions.className = "prescription-instructions";

    const instructionHeading = document.createElement("h4");
    instructionHeading.textContent = "General Instructions";

    const instructionText = document.createElement("p");

    instructionText.textContent =
      prescription.generalInstructions || "No additional instructions.";

    instructions.append(instructionHeading, instructionText);

    prescriptionDetailsContent.appendChild(instructions);

    prescriptionDetails.style.display = "block";

    prescriptionDetails.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  // =====================================
  // 24. EDIT PRESCRIPTION
  // =====================================

  function editPrescription(prescription) {
    const ownedPrescription = getDoctorPrescriptions().find(
      (item) => item.id === prescription.id,
    );

    if (!ownedPrescription) {
      alert("Prescription not found.");
      return;
    }

    openForm();

    prescriptionIdInput.value = ownedPrescription.id;

    patientSelect.value = String(ownedPrescription.patientId);

    prescriptionDate.value =
      ownedPrescription.prescriptionDate || getLocalDate();

    diagnosis.value = ownedPrescription.diagnosis || "";

    generalInstructions.value = ownedPrescription.generalInstructions || "";

    document.getElementById("followUpDate").value =
      ownedPrescription.followUpDate || "";

    medicineList.replaceChildren();

    if (
      Array.isArray(ownedPrescription.medicines) &&
      ownedPrescription.medicines.length
    ) {
      ownedPrescription.medicines.forEach((medicine) => {
        addMedicineRow(medicine);
      });
    } else {
      addMedicineRow();
    }

    document.getElementById("formTitle").textContent = "Edit Prescription";

    formSection.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  // =====================================
  // 25. SEARCH
  // =====================================

  // =====================================
  // SEARCH AND DATE FILTER EVENTS
  // =====================================

  // Search prescriptions
  searchInput.addEventListener("input", () => {
    displayPrescriptions(searchInput.value);
  });

  // Show or hide the custom date inputs.
  prescriptionDateRange.addEventListener("change", () => {
    const isCustom = prescriptionDateRange.value === "custom";
    prescriptionCustomRange.classList.toggle("active", isCustom);

    if (!isCustom) {
      displayPrescriptions(searchInput.value);
    }
  });

  // Apply custom date range.
  filterPrescriptionsBtn.addEventListener("click", () => {
    const fromDate = prescriptionDateFrom.value;
    const toDate = prescriptionDateTo.value;

    if (!fromDate || !toDate) {
      alert("Please select both From Date and To Date.");
      return;
    }

    if (fromDate > toDate) {
      alert("From Date cannot be later than To Date.");
      return;
    }

    displayPrescriptions(searchInput.value);
  });

  // Sorting
  prescriptionSortOrder.addEventListener("change", () => {
    displayPrescriptions(searchInput.value);
  });

  // Reset filters to Today + Newest First.
  clearPrescriptionFiltersBtn.addEventListener("click", () => {
    searchInput.value = "";
    prescriptionDateRange.value = "today";
    prescriptionSortOrder.value = "newest";
    prescriptionDateFrom.value = "";
    prescriptionDateTo.value = "";
    prescriptionCustomRange.classList.remove("active");

    displayPrescriptions("");
  });

  // =====================================
  // 26. BUTTON EVENTS
  // =====================================

  newPrescriptionBtn.addEventListener("click", openForm);

  addMedicineBtn.addEventListener("click", () => {
    addMedicineRow();
  });

  cancelPrescriptionBtn.addEventListener("click", closeForm);

  closeDetailsBtn.addEventListener("click", () => {
    prescriptionDetails.style.display = "none";
    selectedPrescriptionId = null;
  });

  // =====================================
  // 27. PRINT PRESCRIPTION
  // =====================================

  printPrescriptionBtn.addEventListener("click", () => {
    const prescription = getDoctorPrescriptions().find(
      (item) => item.id === selectedPrescriptionId,
    );

    if (!prescription) {
      alert("Please select a prescription first.");
      return;
    }

    window.print();
  });

  // =====================================
  // 28. SIDEBAR
  // =====================================

  document.getElementById("menuToggle")?.addEventListener("click", () => {
    document.getElementById("sidebar")?.classList.toggle("active");
  });

  // =====================================
  // 29. LOGOUT
  // =====================================

  document.getElementById("logoutBtn")?.addEventListener("click", () => {
    localStorage.removeItem("semasacareSession");

    window.location.replace("../login.html");
  });

  // =====================================
  // 30. STORAGE REFRESH
  // =====================================

  window.addEventListener("storage", (event) => {
    if (
      event.key === "semasacareAppointments" ||
      event.key === "semasacarePatients" ||
      event.key === "semasacarePrescriptions" ||
      event.key === "semasacareMedicines"
    ) {
      populatePatients();
      displayPrescriptions(searchInput.value);
    }
  });

  // =====================================
  // 31. INITIALIZE
  // =====================================

  populatePatients();
  applyConsultationHandoff();

  prescriptionDate.value = getLocalDate();
  prescriptionDate.max = getLocalDate();

  // Prescription history defaults to today's records, newest first.
  prescriptionDateRange.value = "today";
  prescriptionSortOrder.value = "newest";
  prescriptionCustomRange.classList.remove("active");
  displayPrescriptions();
});
