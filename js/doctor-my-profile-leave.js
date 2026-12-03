document.addEventListener("DOMContentLoaded", () => {
    const user = SemasaAuth.getCurrentUser();
    if (!user || user.role !== "doctor") { location.href = "../login.html"; return; }
    const id = String(user.id ?? "");
    const $ = (key) => document.getElementById(key);
    const form = $("leaveForm"), dateInput = $("leaveDate"), reasonInput = $("leaveReason");
    const tbody = $("leaveTableBody"), message = $("leaveMessage");

    function readArray(key) {
        try { const x = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(x) ? x : []; }
        catch (e) { console.error("Read error:", key, e); return []; }
    }
    function readObject(key) {
        try { const x = JSON.parse(localStorage.getItem(key) || "{}"); return x && typeof x === "object" && !Array.isArray(x) ? x : {}; }
        catch (e) { console.error("Read error:", key, e); return {}; }
    }
    const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const pretty = (s) => { if (!s) return "—"; const [y, m, d] = s.split("-"); return `${d}-${m}-${y}`; };
    const profile = () => readArray("semasacareDoctorProfiles").find(x => String(x.userId ?? x.doctorId ?? x.id ?? "") === id) || {};
    const schedules = () => readObject("semasacareDoctorSchedules");
    const schedule = () => schedules()[id] || {};
    function setText(key, value) { $(key).textContent = value || "—"; }

    function renderProfile() {
        const p = profile(), name = user.name || user.fullName || "Doctor";
        setText("doctorName", name); setText("headerName", name); setText("detailName", name);
        setText("detailEmail", user.email); setText("detailPhone", user.phone || p.phone);
        setText("detailDepartment", p.department); setText("detailSpecialization", p.specialization);
        setText("detailQualification", p.qualification);
        setText("detailExperience", p.experience ? `${p.experience} years` : "");
        setText("detailRegistration", p.registrationNumber);
    }
    function getLeaves() {
        const a = Array.isArray(schedule().leaveDates) ? schedule().leaveDates : [];
        return a.map(x => typeof x === "string" ? { date: x, reason: "" } : x)
            .filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || "")))
            .sort((a, b) => a.date.localeCompare(b.date));
    }
    function saveLeaves(items) {
        const all = schedules(), current = all[id] || {};
        all[id] = { ...current, leaveDates: items };
        localStorage.setItem("semasacareDoctorSchedules", JSON.stringify(all));
    }
    function showMessage(text, kind) { message.textContent = text; message.className = `leave-message ${kind}`; }
    function renderLeaves() {
        const items = getLeaves();
        $("leaveCount").textContent = `${items.length} leave date${items.length === 1 ? "" : "s"}`;
        tbody.replaceChildren();
        if (!items.length) {
            const tr = document.createElement("tr"), td = document.createElement("td");
            td.colSpan = 4; td.className = "empty-message"; td.textContent = "No leave dates added.";
            tr.appendChild(td); tbody.appendChild(tr); return;
        }
        items.forEach(item => {
            const tr = document.createElement("tr"), date = document.createElement("td");
            date.textContent = pretty(item.date);
            const day = document.createElement("td"); day.textContent = new Date(`${item.date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long" });
            const reason = document.createElement("td"); reason.textContent = item.reason || "—";
            const action = document.createElement("td"), btn = document.createElement("button");
            btn.type = "button"; btn.className = "leave-remove-btn"; btn.innerHTML = '<i class="fas fa-trash"></i> Remove';
            btn.addEventListener("click", () => {
                if (!confirm(`Remove leave date ${pretty(item.date)}?`)) return;
                saveLeaves(getLeaves().filter(x => x.date !== item.date)); showMessage("Leave date removed.", "success"); renderLeaves();
            });
            action.appendChild(btn); tr.append(date, day, reason, action); tbody.appendChild(tr);
        });
    }
    form.addEventListener("submit", e => {
        e.preventDefault(); const date = dateInput.value, reason = reasonInput.value.trim();
        if (!date) return showMessage("Please select a leave date.", "error");
        if (date < today()) return showMessage("You cannot add a leave date in the past.", "error");
        const current = getLeaves();
        if (current.some(x => x.date === date)) return showMessage("This leave date already exists.", "error");
        saveLeaves([...current, { date, reason }]); form.reset(); dateInput.min = today();
        showMessage("Leave date added successfully.", "success"); renderLeaves();
    });
    $("menuToggle")?.addEventListener("click", () => $("sidebar")?.classList.toggle("active"));
    $("logoutBtn")?.addEventListener("click", () => { localStorage.removeItem("semasacareSession"); location.replace("../login.html"); });
    window.addEventListener("storage", e => {
        if (["semasacareDoctorSchedules", "semasacareDoctorProfiles", "semasacareUsers"].includes(e.key)) { renderProfile(); renderLeaves(); }
    });
    dateInput.min = today(); renderProfile(); renderLeaves();
});
