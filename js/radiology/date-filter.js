/* SemasaCare Radiology date filter - filters rendered records by the date column. */
document.addEventListener("DOMContentLoaded", () => {
    const period = document.getElementById("radPeriod");
    if (!period) return;
    const custom = document.getElementById("radCustomRange");
    const from = document.getElementById("radFrom");
    const to = document.getElementById("radTo");
    const applyBtn = document.getElementById("radApply");
    const resetBtn = document.getElementById("radReset");
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const parse = value => {
        if (!value) return null;
        const s = String(value).trim();
        let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
        if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
        m = s.match(/(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/);
        if (m) { const d = new Date(`${m[2]} ${m[1]}, ${m[3]}`); return Number.isNaN(+d) ? null : key(d); }
        m = s.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/);
        if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
        const d = new Date(s); return Number.isNaN(+d) ? null : key(d);
    };
    const getRange = () => {
        const end = new Date(today); let start = new Date(today);
        switch (period.value) {
            case "last7": start.setDate(start.getDate() - 6); break;
            case "thisMonth": start = new Date(today.getFullYear(), today.getMonth(), 1); break;
            case "lastMonth": return [key(new Date(today.getFullYear(), today.getMonth() - 1, 1)), key(new Date(today.getFullYear(), today.getMonth(), 0))];
            case "custom": return [from?.value || null, to?.value || null];
            case "all": return [null, null];
            default: break;
        }
        return [key(start), key(end)];
    };
    const dateIndex = table => [...table.querySelectorAll('thead th')].findIndex(th => /date|created|updated|requested|completed|result|schedule|performed/i.test(th.textContent));
    let applying = false;
    const apply = () => {
        if (applying) return; applying = true;
        const [start, end] = getRange();
        document.querySelectorAll('table').forEach(table => {
            const idx = dateIndex(table); if (idx < 0) return;
            table.querySelectorAll('tbody tr').forEach(row => {
                const cells = row.querySelectorAll('td');
                if (!cells.length || !cells[idx]) return;
                const cell = cells[idx];
                const date = parse(cell.dataset.date || cell.getAttribute('data-date') || cell.textContent);
                // Keep loading/empty-state rows visible; hide dated records outside the range.
                const isEmpty = row.querySelector('.empty-message,.empty-state') || /no .* found|no .* available|loading/i.test(row.textContent);
                const visible = isEmpty || !date || ((!start || date >= start) && (!end || date <= end));
                row.style.setProperty('display', visible ? '' : 'none', 'important');
            });
        });
        document.dispatchEvent(new CustomEvent('radiologyDateFilterChanged', { detail: { start, end, period: period.value } }));
        applying = false;
    };
    const toggle = () => { if (custom) custom.hidden = period.value !== 'custom'; };
    period.addEventListener('change', () => { toggle(); if (period.value !== 'custom') apply(); });
    applyBtn?.addEventListener('click', apply);
    resetBtn?.addEventListener('click', () => { period.value = 'today'; if (from) from.value = ''; if (to) to.value = ''; toggle(); apply(); });
    let scheduled = false;
    const observer = new MutationObserver(() => { if (scheduled) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; apply(); }); });
    document.querySelectorAll('table tbody').forEach(body => observer.observe(body, { childList: true, subtree: true }));
    toggle(); setTimeout(apply, 80); setTimeout(apply, 400);
});
