document.addEventListener('DOMContentLoaded', () => {
    if (!window.requireAuth(['admin'])) return;
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const el = document.getElementById('profileName');
    if (el) el.textContent = user.name || 'Administrator';
});

// ==============================================================
// TELECALLER ASSIGN MESSAGES MODAL
// ==============================================================
let assignMsgStaffData = [];
let selectedAssignMsgUserId = null;

function getAssignMsgApiBase() {
    return (window.API_URL || window.CONFIG?.API_URL || 'http://127.0.0.1:5000/api').replace(/\/$/, '');
}

window.openAssignMessagesModal = async function () {
    const modal = document.getElementById('assignMessagesModal');
    if (!modal) return;
    modal.style.display = 'flex';
    const listEl = document.getElementById('assignMsgStaffList');
    if (listEl) listEl.innerHTML = '<div style="padding:1.5rem;text-align:center;color:#94a3b8;font-size:0.85rem;"><i class="fas fa-spinner fa-spin"></i> Loading telecallers...</div>';

    try {
        const token = localStorage.getItem('token') || '';
        const res = await fetch(`${getAssignMsgApiBase()}/leads/assign-messages`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.staff)) {
            assignMsgStaffData = data.staff;
            renderAssignMsgStaffList();
            if (assignMsgStaffData.length > 0) {
                const firstId = selectedAssignMsgUserId && assignMsgStaffData.some(s => s.user_id === selectedAssignMsgUserId)
                    ? selectedAssignMsgUserId
                    : assignMsgStaffData[0].user_id;
                selectAssignMsgStaff(firstId);
            }
        } else {
            if (listEl) listEl.innerHTML = '<div style="padding:1.5rem;text-align:center;color:#ef4444;font-size:0.85rem;">Failed to load telecallers.</div>';
        }
    } catch (err) {
        console.error('openAssignMessagesModal error:', err);
        if (listEl) listEl.innerHTML = '<div style="padding:1.5rem;text-align:center;color:#ef4444;font-size:0.85rem;">Error loading telecallers.</div>';
    }
};

window.closeAssignMessagesModal = function () {
    const modal = document.getElementById('assignMessagesModal');
    if (modal) modal.style.display = 'none';
};

function renderAssignMsgStaffList() {
    const listEl = document.getElementById('assignMsgStaffList');
    if (!listEl) return;
    if (!assignMsgStaffData.length) {
        listEl.innerHTML = '<div style="padding:1.5rem;text-align:center;color:#94a3b8;font-size:0.85rem;">No active telecallers found.</div>';
        return;
    }

    listEl.innerHTML = assignMsgStaffData.map(s => {
        const isSelected = s.user_id === selectedAssignMsgUserId;
        const isEnabled = !!s.lead_assign_message_enabled && !!(s.lead_assign_message || '').trim();
        return `
            <div onclick="selectAssignMsgStaff(${s.user_id})" style="padding:0.75rem 0.85rem;border-radius:8px;cursor:pointer;margin-bottom:0.35rem;border:1px solid ${isSelected ? '#10b981' : 'transparent'};background:${isSelected ? '#ecfdf5' : '#ffffff'};transition:all 0.15s;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
                    <span style="font-weight:700;font-size:0.86rem;color:#0f172a;">${s.name}</span>
                    <span style="font-size:0.68rem;font-weight:700;padding:2px 6px;border-radius:999px;background:${isEnabled ? '#dcfce7' : '#f1f5f9'};color:${isEnabled ? '#166534' : '#64748b'};">
                        ${isEnabled ? 'ON' : 'OFF'}
                    </span>
                </div>
                <div style="font-size:0.74rem;color:#64748b;margin-top:2px;">${s.phone || 'No phone'} &bull; ${(s.role || '').replace(/_/g, ' ')}</div>
            </div>
        `;
    }).join('');
}

window.selectAssignMsgStaff = function (userId) {
    selectedAssignMsgUserId = userId;
    renderAssignMsgStaffList();
    const staff = assignMsgStaffData.find(s => s.user_id === userId);
    const pane = document.getElementById('assignMsgEditorPane');
    if (!staff || !pane) return;

    const defaultTemplate = `Hello {customer_name},\n\nYour inquiry has been assigned to {telecaller_name}.\nYou can contact them directly at {telecaller_phone}.`;
    const currentMsg = staff.lead_assign_message || defaultTemplate;
    const isEnabled = !!staff.lead_assign_message_enabled;

    pane.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:0.75rem;">
            <div>
                <h4 style="margin:0;font-size:1rem;font-weight:800;color:#0f172a;">${staff.name}</h4>
                <span style="font-size:0.78rem;color:#64748b;">Phone: <strong>${staff.phone || 'Not set'}</strong></span>
            </div>
            <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer;font-size:0.84rem;font-weight:700;color:#0f172a;background:#f8fafc;padding:0.4rem 0.75rem;border-radius:8px;border:1px solid #cbd5e1;">
                <input type="checkbox" id="assignMsgEnabledToggle" ${isEnabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#10b981;cursor:pointer;">
                Auto-send Enabled
            </label>
        </div>

        <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;">
                <label style="font-size:0.8rem;font-weight:700;color:#334155;">Message Format</label>
                <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                    <button type="button" onclick="insertAssignMsgPlaceholder('{telecaller_name}')" style="font-size:0.72rem;padding:2px 7px;border-radius:5px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;cursor:pointer;font-weight:600;">+ {telecaller_name}</button>
                    <button type="button" onclick="insertAssignMsgPlaceholder('{telecaller_phone}')" style="font-size:0.72rem;padding:2px 7px;border-radius:5px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;cursor:pointer;font-weight:600;">+ {telecaller_phone}</button>
                    <button type="button" onclick="insertAssignMsgPlaceholder('{customer_name}')" style="font-size:0.72rem;padding:2px 7px;border-radius:5px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;cursor:pointer;font-weight:600;">+ {customer_name}</button>
                </div>
            </div>
            <textarea id="assignMsgTextarea" rows="5" oninput="updateAssignMsgPreview()" style="width:100%;padding:0.75rem;border-radius:8px;border:1px solid #cbd5e1;font-family:inherit;font-size:0.86rem;line-height:1.45;resize:vertical;outline:none;">${currentMsg}</textarea>
        </div>

        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:0.75rem 1rem;">
            <div style="font-size:0.72rem;font-weight:700;color:#166534;text-transform:uppercase;margin-bottom:0.35rem;">Live WhatsApp Preview</div>
            <div id="assignMsgLivePreview" style="font-size:0.84rem;color:#0f172a;white-space:pre-wrap;line-height:1.45;"></div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:0.65rem;margin-top:auto;padding-top:0.5rem;">
            <button type="button" onclick="closeAssignMessagesModal()" style="padding:0.55rem 1rem;border-radius:8px;border:1px solid #cbd5e1;background:#ffffff;color:#475569;font-weight:600;font-size:0.85rem;cursor:pointer;">Close</button>
            <button type="button" id="btnSaveAssignMsg" onclick="saveAssignMessageConfig()" style="padding:0.55rem 1.25rem;border-radius:8px;border:none;background:#10b981;color:#ffffff;font-weight:700;font-size:0.85rem;cursor:pointer;">Save Message</button>
        </div>
    `;
    updateAssignMsgPreview();
};

window.insertAssignMsgPlaceholder = function (placeholder) {
    const ta = document.getElementById('assignMsgTextarea');
    if (!ta) return;
    const start = ta.selectionStart || 0;
    const end = ta.selectionEnd || 0;
    ta.value = ta.value.slice(0, start) + placeholder + ta.value.slice(end);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + placeholder.length;
    updateAssignMsgPreview();
};

window.updateAssignMsgPreview = function () {
    const ta = document.getElementById('assignMsgTextarea');
    const preview = document.getElementById('assignMsgLivePreview');
    const staff = assignMsgStaffData.find(s => s.user_id === selectedAssignMsgUserId);
    if (!ta || !preview || !staff) return;

    preview.textContent = ta.value
        .replace(/\{telecaller_name\}/gi, staff.name || 'Telecaller')
        .replace(/\{telecaller_phone\}/gi, staff.phone || '9876543210')
        .replace(/\{customer_name\}/gi, 'Ramesh');
};

window.saveAssignMessageConfig = async function () {
    if (!selectedAssignMsgUserId) return;
    const ta = document.getElementById('assignMsgTextarea');
    const toggle = document.getElementById('assignMsgEnabledToggle');
    const btn = document.getElementById('btnSaveAssignMsg');
    if (!ta || !toggle) return;

    const msg = ta.value.trim();
    const enabled = toggle.checked ? 1 : 0;

    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Saving...';
    }

    try {
        const token = localStorage.getItem('token') || '';
        const res = await fetch(`${getAssignMsgApiBase()}/leads/assign-messages/${selectedAssignMsgUserId}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                lead_assign_message: msg,
                lead_assign_message_enabled: enabled
            })
        });
        const data = await res.json();
        if (data.success) {
            const staff = assignMsgStaffData.find(s => s.user_id === selectedAssignMsgUserId);
            if (staff) {
                staff.lead_assign_message = msg;
                staff.lead_assign_message_enabled = enabled;
            }
            renderAssignMsgStaffList();
            if (typeof window.showAlert === 'function') {
                window.showAlert('Saved', 'Telecaller assign message updated.', 'success');
            }
        } else {
            alert(data.message || 'Failed to save message');
        }
    } catch (err) {
        console.error('saveAssignMessageConfig error:', err);
        alert('Failed to save message');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Save Message';
        }
    }
};
