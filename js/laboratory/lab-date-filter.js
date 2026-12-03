/* SemasaCare Laboratory date range filter shared by all laboratory pages. */
(function () {
  "use strict";
  const pad = n => String(n).padStart(2, "0");
  const localKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => localKey(new Date());
  function parseKey(value) {
    if (!value) return "";
    if (value instanceof Date && !Number.isNaN(value.getTime())) return localKey(value);
    const raw = String(value).trim();
    if (!raw) return "";
    const iso = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (iso) return iso[1];
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? "" : localKey(d);
  }
  function bounds() {
    const mode = document.getElementById("labDateRange")?.value || "today";
    const now = new Date();
    const t = today();
    if (mode === "all") return { start: "", end: "" };
    if (mode === "today") return { start: t, end: t };
    if (mode === "last7") { const d = new Date(now); d.setDate(d.getDate() - 6); return { start: localKey(d), end: t }; }
    if (mode === "thisMonth") return { start: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`, end: t };
    if (mode === "lastMonth") {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      return { start: localKey(first), end: localKey(last) };
    }
    if (mode === "custom") return {
      start: document.getElementById("labDateFrom")?.value || "",
      end: document.getElementById("labDateTo")?.value || ""
    };
    return { start: t, end: t };
  }
  function matches(value) {
    const { start, end } = bounds();
    if (!start && !end) return true;
    const key = parseKey(value);
    if (!key) return false;
    if (start && key < start) return false;
    if (end && key > end) return false;
    return true;
  }
  function filter(records, getter) { return (records || []).filter(record => matches(getter(record))); }
  function init() {
    const host = document.getElementById("labDateFilter");
    if (!host) return;
    const select = host.querySelector("#labDateRange");
    const custom = host.querySelector(".lab-date-custom");
    const from = host.querySelector("#labDateFrom");
    const to = host.querySelector("#labDateTo");
    const apply = host.querySelector("#labDateApply");
    const reset = host.querySelector("#labDateReset");
    function update() {
      if (custom) custom.hidden = select.value !== "custom";
      document.dispatchEvent(new CustomEvent("lab:date-range-change"));
    }
    select.addEventListener("change", update);
    apply?.addEventListener("click", () => {
      if (!from.value || !to.value) { alert("Please select both From Date and To Date."); return; }
      if (from.value > to.value) { alert("From Date cannot be after To Date."); return; }
      update();
    });
    reset?.addEventListener("click", () => {
      select.value = "today"; from.value = ""; to.value = ""; update();
    });
    if (from) from.max = today();
    if (to) to.max = today();
    update();
  }
  window.LabDateFilter = { filter, matches, bounds, today, parseKey };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
