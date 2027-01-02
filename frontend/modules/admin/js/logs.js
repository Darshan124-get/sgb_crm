let allSystemLogs = [];
let filteredSystemLogs = [];

document.addEventListener('DOMContentLoaded', () => {
    if (!window.requireAuth(['admin'])) return;

    const user = window.getCurrentUser();
    const el = document.getElementById('profileName');
    if (el) el.textContent = user.name || 'Administrator';

    document.getElementById('btnRefreshLogs')?.addEventListener('click', fetchLogs);
    document.getElementById('fltLogModule')?.addEventListener('change', applyLogFilters);
    document.getElementById('fltLogAction')?.addEventListener('change', applyLogFilters);
    document.getElementById('fltLogUser')?.addEventListener('change', applyLogFilters);
    document.getElementById('logsTopSearch')?.addEventListener('input', applyLogFilters);
    document.getElementById('btnClearLogFilters')?.addEventListener('click', () => {
        const mod = document.getElementById('fltLogModule');
        const act = document.getElementById('fltLogAction');
        const usr = document.getElementById('fltLogUser');
        const q = document.getElementById('logsTopSearch');
        if (mod) mod.value = '';
        if (act) act.value = '';
        if (usr) usr.value = '';
        if (q) q.value = '';
        applyLogFilters();
    });
    document.getElementById('btnExportLogsCsv')?.addEventListener('click', exportLogsCsv);

    fetchLogs();
});

async function fetchLogs() {
    const tbody = document.getElementById('logsTableBody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" class="loading-state"><i class="fa-solid fa-circle-notch fa-spin"></i> Loading system logs...</td></tr>';

    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${window.API_URL}/logs`, {
            headers: { 'Authorization': `Bearer ${token}` },
            cache: 'no-store'
        });

        if (!response.ok) throw new Error('Failed to fetch logs');

        const logs = await response.json();
        allSystemLogs = Array.isArray(logs) ? logs : [];
        populateLogFilterDropdowns(allSystemLogs);
        updateLogStats(allSystemLogs);
        applyLogFilters();
    } catch (error) {
        console.error('Error:', error);
        tbody.innerHTML = `<tr><td colspan="5" class="error-state" style="padding: 2rem; text-align: center; color: #ef4444;">
            <i class="fa-solid fa-triangle-exclamation"></i> Error loading logs: ${error.message}
        </td></tr>`;
    }
}

function populateLogFilterDropdowns(logs) {
    const modSel = document.getElementById('fltLogModule');
    const actSel = document.getElementById('fltLogAction');
    const usrSel = document.getElementById('fltLogUser');

    const prevMod = modSel?.value || '';
    const prevAct = actSel?.value || '';
    const prevUsr = usrSel?.value || '';

    const modules = [...new Set(logs.map(l => l.module || 'System'))].sort();
    const actions = [...new Set(logs.map(l => l.action || 'Activity'))].sort();
    const users = [...new Set(logs.map(l => l.user_name || 'System'))].sort();

    if (modSel) {
        modSel.innerHTML = '<option value="">All Modules</option>' + modules.map(m => `<option value="${m}">${m}</option>`).join('');
        modSel.value = modules.includes(prevMod) ? prevMod : '';
    }
    if (actSel) {
        actSel.innerHTML = '<option value="">All Actions</option>' + actions.map(a => `<option value="${a}">${a}</option>`).join('');
        actSel.value = actions.includes(prevAct) ? prevAct : '';
    }
    if (usrSel) {
        usrSel.innerHTML = '<option value="">All Users</option>' + users.map(u => `<option value="${u}">${u}</option>`).join('');
        usrSel.value = users.includes(prevUsr) ? prevUsr : '';
    }
}

function updateLogStats(logs) {
    const setVal = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setVal('statTotalLogs', logs.length);
    setVal('statLeadsLogs', logs.filter(l => (l.module || '').toLowerCase().includes('lead')).length);
    setVal('statInventoryLogs', logs.filter(l => {
        const m = (l.module || '').toLowerCase();
        return m.includes('inventory') || m.includes('raw');
    }).length);
    setVal('statBillingDealerLogs', logs.filter(l => {
        const m = (l.module || '').toLowerCase();
        return m.includes('billing') || m.includes('dealer') || m.includes('order');
    }).length);
    setVal('statOtherLogs', logs.filter(l => {
        const m = (l.module || '').toLowerCase();
        return m.includes('auth') || m.includes('chatbot') || m.includes('telephony') || m.includes('support') || m.includes('system');
    }).length);
}

function applyLogFilters() {
    const mod = document.getElementById('fltLogModule')?.value || '';
    const act = document.getElementById('fltLogAction')?.value || '';
    const usr = document.getElementById('fltLogUser')?.value || '';
    const q = (document.getElementById('logsTopSearch')?.value || '').trim().toLowerCase();

    filteredSystemLogs = allSystemLogs.filter(l => {
        if (mod && (l.module || 'System') !== mod) return false;
        if (act && (l.action || 'Activity') !== act) return false;
        if (usr && (l.user_name || 'System') !== usr) return false;
        if (q) {
            const hay = `${l.user_name || ''} ${l.module || ''} ${l.action || ''} ${l.details || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });
    renderLogs(filteredSystemLogs);
}

function escapeLogHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function getModuleMeta(module) {
    const m = String(module || 'System').toLowerCase();
    if (m.includes('lead')) return { cls: 'log-mod-leads', icon: 'fa-users' };
    if (m.includes('raw')) return { cls: 'log-mod-rawmaterial', icon: 'fa-cubes' };
    if (m.includes('inventory') || m.includes('product')) return { cls: 'log-mod-inventory', icon: 'fa-boxes-stacked' };
    if (m.includes('billing') || m.includes('payment') || m.includes('invoice')) return { cls: 'log-mod-billing', icon: 'fa-file-invoice-dollar' };
    if (m.includes('dealer')) return { cls: 'log-mod-dealer', icon: 'fa-store' };
    if (m.includes('chatbot') || m.includes('whatsapp')) return { cls: 'log-mod-chatbot', icon: 'fa-robot' };
    if (m.includes('telephony') || m.includes('call')) return { cls: 'log-mod-telephony', icon: 'fa-phone' };
    if (m.includes('support') || m.includes('job')) return { cls: 'log-mod-support', icon: 'fa-headset' };
    if (m.includes('campaign') || m.includes('meta')) return { cls: 'log-mod-campaigns', icon: 'fa-bullhorn' };
    if (m.includes('auth') || m.includes('login') || m.includes('user')) return { cls: 'log-mod-auth', icon: 'fa-shield-halved' };
    return { cls: 'log-mod-system', icon: 'fa-gear' };
}

function getActionMeta(action) {
    const a = String(action || '').toLowerCase();
    if (a.includes('delete') || a.includes('remove') || a.includes('out') || a.includes('error') || a.includes('fail') || a.includes('reject') || a.includes('cancel')) {
        return { cls: 'log-act-delete', icon: 'fa-circle-minus' };
    }
    if (a.includes('create') || a.includes('add') || a.includes('in') || a.includes('approve') || a.includes('verify') || a.includes('success')) {
        return { cls: 'log-act-create', icon: 'fa-circle-plus' };
    }
    if (a.includes('transfer') || a.includes('assign')) {
        return { cls: 'log-act-transfer', icon: 'fa-right-left' };
    }
    if (a.includes('login') || a.includes('logout') || a.includes('auth') || a.includes('password') || a.includes('role')) {
        return { cls: 'log-act-auth', icon: 'fa-key' };
    }
    if (a.includes('call') || a.includes('follow')) {
        return { cls: 'log-act-call', icon: 'fa-phone-volume' };
    }
    if (a.includes('update') || a.includes('edit') || a.includes('status') || a.includes('sync')) {
        return { cls: 'log-act-update', icon: 'fa-pen-to-square' };
    }
    return { cls: 'log-act-note', icon: 'fa-note-sticky' };
}

function renderLogs(logs) {
    const tbody = document.getElementById('logsTableBody');
    if (!tbody) return;

    if (!logs || logs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-state" style="padding: 2rem; text-align: center; color: #64748b;">No matching logs found.</td></tr>';
        return;
    }

    tbody.innerHTML = logs.map(log => {
        const modMeta = getModuleMeta(log.module);
        const actMeta = getActionMeta(log.action);
        const uname = log.user_name || 'System';
        const initials = uname.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0].toUpperCase()).join('') || 'S';
        const dtStr = new Date(log.created_at).toLocaleString('en-IN', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
        });
        return `
        <tr>
            <td style="color: #64748b; white-space: nowrap; font-variant-numeric: tabular-nums;">${dtStr}</td>
            <td>
                <div class="log-user-chip">
                    <span class="log-user-avatar">${escapeLogHtml(initials)}</span>
                    <span style="font-weight: 600; color: #1e293b;">${escapeLogHtml(uname)}</span>
                </div>
            </td>
            <td>
                <span class="log-badge ${modMeta.cls}">
                    <i class="fa-solid ${modMeta.icon}"></i> ${escapeLogHtml(log.module || 'System')}
                </span>
            </td>
            <td>
                <span class="log-badge ${actMeta.cls}">
                    <i class="fa-solid ${actMeta.icon}"></i> ${escapeLogHtml(log.action || 'Activity')}
                </span>
            </td>
            <td style="color: #334155; line-height: 1.35; word-break: break-word;" title="${escapeLogHtml(log.details || '')}">
                ${escapeLogHtml(log.details || '-')}
            </td>
        </tr>`;
    }).join('');
}

function exportLogsCsv() {
    if (!filteredSystemLogs.length) return;
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Timestamp', 'User', 'Module', 'Action', 'Details']];
    for (const l of filteredSystemLogs) {
        rows.push([new Date(l.created_at).toLocaleString('en-IN'), l.user_name || 'System', l.module || 'System', l.action || '', l.details || '']);
    }
    const csv = rows.map(r => r.map(esc).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `system_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
}
