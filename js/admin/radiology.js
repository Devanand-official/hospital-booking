/* =========================================================
   SEMASACARE - ADMIN RADIOLOGY MONITORING
   Read-only monitoring of existing Radiology module records.
   ========================================================= */
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const KEYS = {
    requests: "semasacareRadiologyRequests",
    schedules: "semasacareRadiologySchedules",
    images: "semasacareRadiologyImages",
    results: "semasacareRadiologyResults",
    reports: "semasacareRadiologyReports",
    invoices: "semasacareInvoices",
  };

  // Authentication and role protection
  if (
    !window.SemasaAuth ||
    typeof window.SemasaAuth.getCurrentUser !== "function"
  ) {
    window.location.replace("../login.html");
    return;
  }
  const currentUser = window.SemasaAuth.getCurrentUser();
  if (!currentUser || String(currentUser.role).toLowerCase() !== "admin") {
    window.location.replace("../login.html");
    return;
  }

  const $ = (id) => document.getElementById(id);
  const userName = currentUser.name || currentUser.fullName || "Administrator";

  if ($("adminName")) {
    $("adminName").textContent = userName;
  }

  if ($("headerAdminName")) {
    $("headerAdminName").textContent = userName;
  }

  const read = (key) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error(`Unable to read ${key}`, error);
      return [];
    }
  };
  const data = () => ({
    requests: read(KEYS.requests),
    schedules: read(KEYS.schedules),
    images: read(KEYS.images),
    results: read(KEYS.results),
    reports: read(KEYS.reports),
    invoices: read(KEYS.invoices),
  });

  const esc = (value) =>
    String(value ?? "—").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  const pick = (record, keys, fallback = "—") => {
    for (const key of keys) {
      const value = record && record[key];
      if (value !== undefined && value !== null && value !== "") return value;
    }
    return fallback;
  };
  const idOf = (record) =>
    String(
      pick(record, ["requestId", "radiologyRequestId", "id", "orderId"], "—"),
    );
  const scheduleIdOf = (record) =>
    String(pick(record, ["scheduleId", "id"], "—"));
  const patientName = (record) => {
    const nested =
      record?.patient && typeof record.patient === "object"
        ? record.patient
        : {};
    return pick(
      record,
      ["patientName", "patientFullName"],
      pick(nested, ["name", "fullName", "patientName"]),
    );
  };
  const doctorName = (record) => {
    const value = pick(
      record,
      ["doctorName", "requestedBy", "orderedBy", "doctor"],
      "Not specified",
    );
    return typeof value === "object" && value
      ? pick(value, ["name", "fullName"], "Not specified")
      : value;
  };
  const examName = (record) => {
    const direct = pick(
      record,
      [
        "examination",
        "examinationType",
        "examinationName",
        "scanName",
        "testName",
        "imagingType",
        "procedureName",
        "studyName",
      ],
      "",
    );
    if (direct)
      return typeof direct === "object"
        ? pick(
            direct,
            ["name", "label", "examinationName"],
            "Imaging Examination",
          )
        : direct;
    const list =
      record?.examinations || record?.imagingStudies || record?.tests;
    if (Array.isArray(list) && list.length)
      return list
        .map((x) =>
          typeof x === "string"
            ? x
            : pick(
                x,
                ["name", "label", "examinationName"],
                "Imaging Examination",
              ),
        )
        .join(", ");
    return "Imaging Examination";
  };
  const dateValue = (record) =>
    pick(
      record,
      [
        "requestDate",
        "requestedAt",
        "scheduleDate",
        "imagingDate",
        "reportDate",
        "releasedAt",
        "updatedAt",
        "createdAt",
        "date",
      ],
      "",
    );
  const formatDate = (value) => {
    if (!value) return "—";
    const raw = String(value);
    let date;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, d] = raw.split("-").map(Number);
      date = new Date(y, m - 1, d);
    } else date = new Date(raw);
    return Number.isNaN(date.getTime())
      ? esc(value)
      : date.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
  };
  const formatDateTime = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? esc(value)
      : date.toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
  };
  const norm = (value) =>
    String(value || "Pending")
      .trim()
      .toLowerCase()
      .replace(/[_-]+/g, " ");
  const requestStatus = (record) => {
    const s = norm(
      pick(
        record,
        ["status", "requestStatus", "workflowStatus", "imagingStatus"],
        "Pending",
      ),
    );
    if (/cancel|reject/.test(s)) return "cancelled";
    if (/complete|finalized|released|verified/.test(s)) return "completed";
    if (/progress|scanning|imaging|performing/.test(s)) return "progress";
    if (/schedule|booked|confirmed|accepted/.test(s)) return "scheduled";
    return "pending";
  };
  const scheduleStatus = (record) => {
    const s = norm(record.status || "Scheduled");
    if (/cancel/.test(s)) return "cancelled";
    if (/complete|finalized/.test(s)) return "completed";
    if (/progress|scanning|imaging/.test(s)) return "progress";
    return "scheduled";
  };
  const badge = (status, prefix = "") => {
    const value = norm(status);
    const safe = [
      "pending",
      "scheduled",
      "progress",
      "completed",
      "cancelled",
      "draft",
      "released",
    ].includes(value)
      ? value
      : "pending";
    return `<span class="status-badge ${prefix}${safe}">${esc(status || "Pending")}</span>`;
  };
  const priorityBadge = (record) => {
    const priority = String(record.priority || record.urgency || "Routine");
    const safe = [
      "urgent",
      "critical",
      "high",
      "normal",
      "routine",
      "low",
    ].includes(norm(priority))
      ? norm(priority)
      : "routine";
    return `<span class="priority-badge ${safe}">${esc(priority)}</span>`;
  };

  const paymentStatus = (record, invoices) => {
    if (["urgent", "critical", "emergency"].includes(norm(record.priority))) {
      return "Urgent – payment bypass";
    }

    const requestId = String(
      record.requestId ||
        record.radiologyRequestId ||
        record.request?.requestId ||
        record.request?.id ||
        "",
    );

    // Get individual examination names.
    const rawNames =
      Array.isArray(record.examinations) && record.examinations.length
        ? record.examinations.map((x) =>
            typeof x === "string"
              ? x
              : pick(
                  x,
                  [
                    "examinationName",
                    "examination",
                    "serviceName",
                    "testName",
                    "name",
                  ],
                  "",
                ),
          )
        : [
            pick(
              record,
              ["examination", "examinationType", "scanName", "testName"],
              "",
            ),
          ];

    // Split combined names such as "X-Ray, MRI Scan".
    const names = rawNames
      .flatMap((name) => String(name || "").split(","))
      .map((name) => name.trim())
      .filter(Boolean);

    if (!requestId || !names.length) return "Unpaid";

    const clean = (value) =>
      String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();

    // Find invoice items belonging to this Radiology request.
    const items = invoices
      .filter(
        (inv) => !["cancelled", "void", "deleted"].includes(norm(inv.status)),
      )
      .flatMap((inv) => (Array.isArray(inv.items) ? inv.items : []))
      .filter(
        (item) =>
          clean(item.sourceType) === "radiology" &&
          String(item.sourceRequestId || item.requestId || "") === requestId,
      );

    let partial = false;
    let allPaid = true;

    for (const name of names) {
      const matching = items.filter(
        (item) =>
          clean(
            item.sourceItemName ||
              item.itemName ||
              item.description ||
              item.name,
          ) === clean(name),
      );

      if (!matching.length) {
        allPaid = false;
        continue;
      }

      const total = matching.reduce((sum, item) => {
        const quantity = Number(item.quantity ?? 1);
        const rate = Number(item.unitPrice ?? item.rate ?? 0);
        const explicit = Number(item.total ?? item.lineTotal ?? item.amount);

        return (
          sum +
          (Number.isFinite(explicit) && explicit > 0
            ? explicit
            : quantity * rate)
        );
      }, 0);

      const paid = matching.reduce(
        (sum, item) => sum + Math.max(0, Number(item.paidAmount || 0)),
        0,
      );

      if (paid > 0) partial = true;

      if (!(total > 0) || paid + 0.009 < total) {
        allPaid = false;
      }
    }

    return allPaid ? "Paid" : partial ? "Partially Paid" : "Unpaid";
  };

  const paymentBadge = (status) => {
    const cls =
      status === "Paid"
        ? "paid"
        : status === "Partially Paid"
          ? "partial"
          : status.startsWith("Urgent")
            ? "exempt"
            : "unpaid";
    return `<span class="payment-badge ${cls}">${esc(status)}</span>`;
  };
  const setText = (id, value) => {
    if ($(id)) $(id).textContent = value;
  };
  const searchMatch = (record, term, fields) =>
    !term ||
    fields
      .map((k) => record?.[k] ?? "")
      .join(" ")
      .toLowerCase()
      .includes(term);
  const emptyRow = (colspan, message) =>
    `<tr><td colspan="${colspan}" class="empty-cell">${esc(message)}</td></tr>`;

  function renderStats(d) {
    setText("totalRequests", d.requests.length);
    setText(
      "pendingRequests",
      d.requests.filter((x) => requestStatus(x) === "pending").length,
    );
    setText(
      "scheduledProcedures",
      d.schedules.filter(
        (x) => !["cancelled", "completed"].includes(scheduleStatus(x)),
      ).length,
    );
    setText(
      "imagingInProgress",
      d.images.filter((x) => norm(x.status) === "in progress").length,
    );
    setText(
      "releasedReports",
      d.reports.filter((x) => norm(x.status) === "released").length,
    );
  }

  function renderRequests(d) {
    const term = $("requestSearch").value.trim().toLowerCase(),
      filter = $("requestStatusFilter").value;
    const rows = d.requests
      .filter((r) => {
        const status = requestStatus(r);
        const haystack = [idOf(r), patientName(r), examName(r), doctorName(r)]
          .join(" ")
          .toLowerCase();
        return (
          (!term || haystack.includes(term)) &&
          (filter === "all" || status === filter)
        );
      })
      .sort(
        (a, b) => new Date(dateValue(b) || 0) - new Date(dateValue(a) || 0),
      );
    setText("requestCount", `${rows.length} records`);
    $("requestsTableBody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `
      <tr><td class="primary-cell">${esc(idOf(r))}</td><td>${esc(patientName(r))}<small>${esc(r.patientId || "")}</small></td>
      <td>${esc(examName(r))}</td><td>${esc(doctorName(r))}</td><td>${formatDate(dateValue(r))}</td>
      <td>${priorityBadge(r)}</td><td>${badge(statusLabel(requestStatus(r)))}</td>
      <td><button class="view-btn" type="button" data-kind="request" data-id="${esc(idOf(r))}"><i class="fas fa-eye"></i> View</button></td></tr>`,
          )
          .join("")
      : emptyRow(8, "No radiology requests found.");
  }
  function statusLabel(s) {
    return (
      {
        pending: "Pending",
        scheduled: "Accepted / Scheduled",
        progress: "In Progress",
        completed: "Completed",
        cancelled: "Cancelled",
      }[s] || s
    );
  }

  function renderSchedules(d) {
    const term = $("scheduleSearch").value.trim().toLowerCase(),
      filter = $("scheduleStatusFilter").value;
    const rows = d.schedules
      .filter((s) => {
        const status = scheduleStatus(s);
        const haystack = [
          s.scheduleId,
          s.id,
          s.requestId,
          s.patientName,
          s.patientId,
          s.examination,
          s.room,
          s.technician,
        ]
          .join(" ")
          .toLowerCase();
        return (
          (!term || haystack.includes(term)) &&
          (filter === "all" || status === filter)
        );
      })
      .sort((a, b) =>
        `${a.scheduleDate || ""} ${a.scheduleTime || ""}`.localeCompare(
          `${b.scheduleDate || ""} ${b.scheduleTime || ""}`,
        ),
      );
    setText("scheduleCount", `${rows.length} records`);
    $("schedulesTableBody").innerHTML = rows.length
      ? rows
          .map((s) => {
            const pay = paymentStatus(s, d.invoices);
            return `<tr><td class="primary-cell">${esc(scheduleIdOf(s))}</td><td>${esc(s.requestId || "—")}</td><td>${esc(patientName(s))}<small>${esc(s.patientId || "")}</small></td><td>${esc(examName(s))}</td><td>${formatDate(s.scheduleDate)}<small>${esc(s.scheduleTime || "Time not set")}</small></td><td>${esc(s.room || "—")}</td><td>${esc(s.procedureTechnician || s.technician || "—")}</td><td>${badge(statusLabel(scheduleStatus(s)))}</td><td>${paymentBadge(pay)}</td><td><button class="view-btn" type="button" data-kind="schedule" data-id="${esc(scheduleIdOf(s))}"><i class="fas fa-eye"></i> View</button></td></tr>`;
          })
          .join("")
      : emptyRow(10, "No scheduled procedures found.");
  }

  function renderImages(d) {
    const term = $("imageSearch").value.trim().toLowerCase();
    const rows = [...d.images]
      .sort(
        (a, b) =>
          new Date(b.completedAt || b.startedAt || b.updatedAt || 0) -
          new Date(a.completedAt || a.startedAt || a.updatedAt || 0),
      )
      .filter((x) =>
        [
          x.scheduleId,
          x.id,
          x.patientName,
          x.patientId,
          x.examination,
          x.technician,
          x.procedureTechnician,
        ]
          .join(" ")
          .toLowerCase()
          .includes(term),
      );
    setText("imageCount", `${rows.length} records`);
    $("imagesTableBody").innerHTML = rows.length
      ? rows
          .map(
            (x) => `
      <tr><td class="primary-cell">${esc(x.scheduleId || x.id || "—")}</td><td>${esc(patientName(x))}<small>${esc(x.patientId || "")}</small></td>
      <td>${esc(examName(x))}</td><td>${esc(x.technician || x.procedureTechnician || "—")}</td>
      <td>${formatDateTime(x.startedAt || x.createdAt)}</td><td>${formatDateTime(x.completedAt)}</td><td>${badge(x.status || "Unknown")}</td>
      <td><button class="view-btn" type="button" data-kind="image" data-id="${esc(x.scheduleId || x.id)}"><i class="fas fa-eye"></i> View</button></td></tr>`,
          )
          .join("")
      : emptyRow(8, "No imaging records found.");
  }

  function renderResults(d) {
    const term = $("resultSearch").value.trim().toLowerCase(),
      filter = $("resultStatusFilter").value;
    const rows = [...d.results]
      .filter((r) => {
        const status = norm(r.status);
        const haystack = [
          r.resultId,
          r.scheduleId,
          r.patientName,
          r.patientId,
          r.examination,
          r.doctorName,
          r.recordedBy,
        ]
          .join(" ")
          .toLowerCase();
        return (
          (!term || haystack.includes(term)) &&
          (filter === "all" || status === filter)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || 0) -
          new Date(a.updatedAt || a.createdAt || 0),
      );
    setText("resultCount", `${rows.length} records`);
    $("resultsTableBody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `
      <tr><td class="primary-cell">${esc(r.resultId || r.id || "—")}</td><td>${esc(patientName(r))}<small>${esc(r.patientId || "")}</small></td>
      <td>${esc(examName(r))}</td><td>${esc(doctorName(r))}</td><td>${esc(r.recordedBy || "—")}</td>
      <td>${formatDateTime(r.updatedAt || r.createdAt)}</td><td>${badge(r.status || "Unknown")}</td>
      <td><button class="view-btn" type="button" data-kind="result" data-id="${esc(r.resultId || r.id)}"><i class="fas fa-eye"></i> View</button></td></tr>`,
          )
          .join("")
      : emptyRow(8, "No radiology results found.");
  }

  function renderReports(d) {
    const term = $("reportSearch").value.trim().toLowerCase(),
      filter = $("reportStatusFilter").value;
    const rows = [...d.reports]
      .filter((r) => {
        const status = norm(r.status);
        const haystack = [
          r.reportId,
          r.patientName,
          r.patientId,
          r.examination,
          r.reviewerName,
          r.preparedBy,
          r.resultId,
        ]
          .join(" ")
          .toLowerCase();
        return (
          (!term || haystack.includes(term)) &&
          (filter === "all" || status === filter)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || 0) -
          new Date(a.updatedAt || a.createdAt || 0),
      );
    setText("reportCount", `${rows.length} records`);
    $("reportsTableBody").innerHTML = rows.length
      ? rows
          .map(
            (r) => `
      <tr><td class="primary-cell">${esc(r.reportId || r.id || "—")}</td><td>${esc(patientName(r))}<small>${esc(r.patientId || "")}</small></td>
      <td>${esc(examName(r))}</td><td>${esc(r.reviewerName || "—")}</td><td>${esc(r.preparedBy || "—")}</td>
      <td>${formatDateTime(r.releasedAt || r.updatedAt || r.createdAt)}</td><td>${badge(r.status || "Unknown")}</td>
      <td><button class="view-btn" type="button" data-kind="report" data-id="${esc(r.reportId || r.id)}"><i class="fas fa-eye"></i> View</button></td></tr>`,
          )
          .join("")
      : emptyRow(8, "No radiology reports found.");
  }

  function renderStaffActivity(d) {
    const activity = new Map();
    const add = (name, field) => {
      const staff = String(name || "").trim();
      if (!staff || staff === "—" || staff === "Not specified") return;
      if (!activity.has(staff))
        activity.set(staff, {
          name: staff,
          schedules: 0,
          images: 0,
          results: 0,
          reports: 0,
        });
      activity.get(staff)[field]++;
    };
    d.schedules.forEach((x) => add(x.scheduledBy, "schedules"));
    d.images.forEach((x) =>
      add(
        x.technician || x.procedureTechnician || x.completedBy || x.startedBy,
        "images",
      ),
    );
    d.results.forEach((x) => add(x.recordedBy || x.enteredBy, "results"));
    d.reports.forEach((x) => add(x.preparedBy, "reports"));
    const rows = [...activity.values()].sort(
      (a, b) =>
        b.images +
        b.results +
        b.reports +
        b.schedules -
        (a.images + a.results + a.reports + a.schedules),
    );
    $("staffActivityBody").innerHTML = rows.length
      ? rows
          .map(
            (x) =>
              `<tr><td class="primary-cell">${esc(x.name)}</td><td>${x.schedules}</td><td>${x.images}</td><td>${x.results}</td><td>${x.reports}</td></tr>`,
          )
          .join("")
      : emptyRow(5, "No staff activity has been recorded yet.");
  }

  function detailFields(kind, record) {
    const common = [
      ["Patient", patientName(record)],
      ["Patient ID", record.patientId],
      ["Examination", examName(record)],
      ["Doctor", doctorName(record)],
    ];
    const map = {
      request: [
        ["Request ID", idOf(record)],
        ...common,
        ["Priority", record.priority],
        ["Status", record.status],
        ["Request Date", dateValue(record)],
        ["Clinical Notes", record.clinicalNotes || record.notes],
      ],
      schedule: [
        ["Schedule ID", scheduleIdOf(record)],
        ["Request ID", record.requestId],
        ...common,
        ["Date", record.scheduleDate],
        ["Time", record.scheduleTime],
        ["Room", record.room],
        ["Technician", record.procedureTechnician || record.technician],
        ["Status", record.status],
        ["Scheduled By", record.scheduledBy],
        ["Payment Status", paymentStatus(record, read(KEYS.invoices))],
        ["Notes", record.notes],
      ],
      image: [
        ["Schedule ID", record.scheduleId],
        ...common,
        ["Technician", record.technician || record.procedureTechnician],
        ["Status", record.status],
        ["Started At", formatDateTime(record.startedAt || record.createdAt)],
        ["Started By", record.startedBy],
        ["Completed At", formatDateTime(record.completedAt)],
        ["Completed By", record.completedBy],
        ["Procedure Notes", record.procedureNotes],
      ],
      result: [
        ["Result ID", record.resultId || record.id],
        ["Schedule ID", record.scheduleId],
        ...common,
        ["Findings", record.findings],
        ["Impression", record.impression],
        ["Recommendations", record.recommendations],
        ["Notes", record.notes],
        ["Recorded By", record.recordedBy || record.enteredBy],
        ["Status", record.status],
        ["Created At", formatDateTime(record.createdAt)],
        ["Updated At", formatDateTime(record.updatedAt)],
      ],
      report: [
        ["Report ID", record.reportId || record.id],
        ["Result ID", record.resultId],
        ...common,
        ["Title", record.title],
        ["Findings", record.findings],
        ["Impression", record.impression],
        ["Recommendations", record.recommendations],
        ["Report Summary", record.content],
        ["Reviewer", record.reviewerName],
        ["Prepared By", record.preparedBy],
        ["Status", record.status],
        ["Released At", formatDateTime(record.releasedAt)],
        ["Created At", formatDateTime(record.createdAt)],
        ["Updated At", formatDateTime(record.updatedAt)],
      ],
    };
    return (map[kind] || []).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    );
  }

  function openDetails(kind, id) {
    const d = data();
    const listKey = {
      request: "requests",
      schedule: "schedules",
      image: "images",
      result: "results",
      report: "reports",
    }[kind];
    const records = d[listKey] || [];
    const record = records.find((x) => {
      const candidates =
        kind === "request"
          ? [x.requestId, x.radiologyRequestId, x.id, x.orderId]
          : kind === "schedule"
            ? [x.scheduleId, x.id]
            : kind === "image"
              ? [x.scheduleId, x.id]
              : kind === "result"
                ? [x.resultId, x.id]
                : [x.reportId, x.id];
      return candidates.some((v) => String(v ?? "") === String(id));
    });
    if (!record) return;
    $("modalTitle").textContent = {
      request: "Radiology Request",
      schedule: "Scheduled Procedure",
      image: "Imaging Record",
      result: "Radiology Result",
      report: "Radiology Report",
    }[kind];
    $("modalSubtitle").textContent = `Record reference: ${id}`;
    $("modalBody").innerHTML = detailFields(kind, record)
      .map(
        ([label, value]) =>
          `<div class="detail-item"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`,
      )
      .join("");
    $("detailsModal").classList.add("show");
    $("detailsModal").setAttribute("aria-hidden", "false");
  }
  function closeDetails() {
    $("detailsModal").classList.remove("show");
    $("detailsModal").setAttribute("aria-hidden", "true");
  }

  function loadPage() {
    const d = data();
    renderStats(d);
    renderRequests(d);
    renderSchedules(d);
    renderImages(d);
    renderResults(d);
    renderReports(d);
    renderStaffActivity(d);
    setText(
      "lastUpdated",
      `Last updated: ${new Date().toLocaleString("en-IN")}`,
    );
  }

  [
    "requestSearch",
    "scheduleSearch",
    "imageSearch",
    "resultSearch",
    "reportSearch",
  ].forEach((id) => $(id).addEventListener("input", loadPage));
  [
    "requestStatusFilter",
    "scheduleStatusFilter",
    "resultStatusFilter",
    "reportStatusFilter",
  ].forEach((id) => $(id).addEventListener("change", loadPage));
  $("refreshBtn").addEventListener("click", loadPage);
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-kind][data-id]");
    if (button) openDetails(button.dataset.kind, button.dataset.id);
  });
  $("closeModalBtn").addEventListener("click", closeDetails);
  $("modalDoneBtn").addEventListener("click", closeDetails);
  $("detailsModal").addEventListener("click", (event) => {
    if (event.target === $("detailsModal")) closeDetails();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDetails();
  });

  $("menuToggle").addEventListener("click", () =>
    $("sidebar").classList.toggle("active"),
  );
  $("sidebar")
    .querySelectorAll(".nav-link")
    .forEach((link) =>
      link.addEventListener("click", () =>
        $("sidebar").classList.remove("active"),
      ),
    );
  $("logoutBtn").addEventListener("click", () => {
    if (window.confirm("Are you sure you want to logout?")) {
      if (window.SemasaAuth && typeof window.SemasaAuth.logout === "function")
        window.SemasaAuth.logout();
      else {
        localStorage.removeItem("semasacareSession");
        window.location.replace("../login.html");
      }
    }
  });

  const watchedKeys = Object.values(KEYS);
  window.addEventListener("storage", (event) => {
    if (!event.key || watchedKeys.includes(event.key)) loadPage();
  });
  [
    "semasacare:radiologyRequestsUpdated",
    "semasacare:radiologySchedulesUpdated",
    "semasacare:radiologyImagesUpdated",
    "semasacare:radiologyResultsUpdated",
    "semasacare:radiologyReportsUpdated",
    "radiologyRequestsUpdated",
    "radiologySchedulesUpdated",
    "radiologyImagesUpdated",
    "radiologyResultsUpdated",
    "radiologyReportsUpdated",
  ].forEach((name) => window.addEventListener(name, loadPage));

  loadPage();
});
