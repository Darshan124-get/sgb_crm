// ============================================================
// profile.js — Logged-in User Profile Management (Fully Dynamic)
// ============================================================

document.addEventListener('DOMContentLoaded', async () => {
    const currentUser = window.getCurrentUser();
    if (!currentUser) {
        window.location.href = `${window.ROOT_PATH}index.html`;
        return;
    }

    // Set page control tower title
    const userName = currentUser.name || currentUser.username || 'User';
    const controlTowerTitle = document.getElementById('pageControlTowerTitle');
    if (controlTowerTitle) {
        controlTowerTitle.textContent = `${userName}'s Control Tower`;
    }

    // Breadcrumb home link
    const btnBreadcrumbHome = document.getElementById('btnBreadcrumbHome');
    if (btnBreadcrumbHome) {
        btnBreadcrumbHome.addEventListener('click', () => {
            const role = (currentUser.role || '').toLowerCase();
            if (role === 'admin' || role === 'super-admin') {
                window.location.href = `${window.ROOT_PATH}modules/admin/dashboard.html`;
            } else if (role.includes('support')) {
                window.location.href = `${window.ROOT_PATH}modules/customer_support/dashboard.html`;
            } else if (role.includes('dealer')) {
                window.location.href = `${window.ROOT_PATH}modules/dealer/dashboard.html`;
            } else if (role.includes('telecaller') || role.includes('sales')) {
                window.location.href = `${window.ROOT_PATH}modules/sales/dashboard.html`;
            } else if (role.includes('billing')) {
                window.location.href = `${window.ROOT_PATH}modules/billing/dashboard.html`;
            } else if (role.includes('shipping')) {
                window.location.href = `${window.ROOT_PATH}modules/shipping/dashboard.html`;
            } else if (role.includes('pack')) {
                window.location.href = `${window.ROOT_PATH}modules/packing/dashboard.html`;
            } else {
                window.location.href = `${window.ROOT_PATH}index.html`;
            }
        });
    }

    // Tab switching handlers
    const switchProfileTab = (targetTab) => {
        const tabBtns = document.querySelectorAll('.profile-tab-item');
        tabBtns.forEach(b => b.classList.toggle('active', b.getAttribute('data-tab') === targetTab));

        const overviewEl = document.getElementById('profileTabOverview');
        if (overviewEl) overviewEl.style.display = targetTab === 'overview' ? 'grid' : 'none';

        const map = {
            'activity': 'profileTabActivity',
            'permissions': 'profileTabPermissions',
            'devices': 'profileTabDevices',
            'login-history': 'profileTabLoginHistory',
            'preferences': 'profileTabPreferences',
            'achievements': 'profileTabAchievements'
        };
        Object.entries(map).forEach(([key, id]) => {
            const el = document.getElementById(id);
            if (el) el.style.display = key === targetTab ? 'block' : 'none';
        });
        if (targetTab === 'achievements' && typeof window.loadMyAchievements === 'function') {
            window.loadMyAchievements();
        }
    };

    const tabBtns = document.querySelectorAll('.profile-tab-item');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            switchProfileTab(e.currentTarget.getAttribute('data-tab'));
        });
    });

    document.getElementById('btnViewAllActivity')?.addEventListener('click', () => switchProfileTab('activity'));
    document.getElementById('btnViewAllLoginHistory')?.addEventListener('click', () => switchProfileTab('login-history'));

    // Load Profile Data
    await loadUserProfileData(currentUser);
});

async function loadUserProfileData(currentUser) {
    try {
        const userId = currentUser.user_id || currentUser.id;
        let user = currentUser;
        try {
            const authToken = localStorage.getItem('token');
            const apiBase = window.API_URL || window.API_BASE_URL || '';
            const fetchJson = async (url) => {
                const r = await fetch(url, { headers: { 'Authorization': `Bearer ${authToken}` } });
                return r.ok ? r.json() : null;
            };
            let res = await fetchJson(`${apiBase}/users/profile/me`);
            if (!res || (!res.email && userId)) {
                res = await fetchJson(`${apiBase}/users/${userId}`);
            }
            if (res && (res.user_id || res.id)) {
                user = Object.assign({}, currentUser, res);
            }
        } catch (fetchErr) {
            console.warn('Fallback to local currentUser object:', fetchErr);
        }

        const userName = user.name || user.username || 'User';
        const userRoleRaw = user.role_name || user.role || 'Staff';
        const userRole = userRoleRaw.replace(/_/g, ' ').toUpperCase();
        const userDept = user.department_name || (user.department_id ? `Dept #${user.department_id}` : 'General');
        const userStatus = (user.status || 'active').toLowerCase();
        const isActive = userStatus === 'active';

        // 1. Control Tower Title & Topbar
        const controlTowerTitle = document.getElementById('pageControlTowerTitle');
        if (controlTowerTitle) {
            controlTowerTitle.textContent = `${userName}'s Control Tower`;
        }

        // 2. Header Banner & Avatar DP
        document.getElementById('breadcrumbUserName').textContent = userName;
        renderProfileAvatar(user.avatar_url, userName);
        if (user.avatar_url) {
            const stored = JSON.parse(localStorage.getItem('user') || '{}');
            if (stored.avatar_url !== user.avatar_url) {
                stored.avatar_url = user.avatar_url;
                localStorage.setItem('user', JSON.stringify(stored));
            }
        }
        document.getElementById('myProfileName').textContent = userName;
        
        const statusBadgeEl = document.getElementById('myProfileStatusBadge');
        if (statusBadgeEl) {
            statusBadgeEl.className = `status-badge ${isActive ? 'active' : 'inactive'}`;
            statusBadgeEl.textContent = isActive ? 'Active' : 'Inactive';
        }
        
        document.getElementById('myProfileRoleTitle').textContent = userRole;

        const isUserAdmin = userName.toLowerCase().includes('admin') || userRole.includes('ADMIN');
        const userEmail = user.email || '';
        const userPhone = user.phone || '';
        const userEmpId = user.employee_id || 'SGB100';
        const userAddress = user.address || 'SGB Industries Office, Koppa Rural, KOPPA 577126';

        document.getElementById('myProfileEmail').innerHTML = `<i class="far fa-envelope" style="margin-right:0.3rem;"></i>${userEmail || '-'}`;
        document.getElementById('myProfilePhone').textContent = userPhone || '-';
        document.getElementById('myProfileEmpId').textContent = userEmpId;
        
        const joinDate = user.created_at ? new Date(user.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
        const joinedDateEl = document.getElementById('myProfileJoinedDate');
        if (joinedDateEl) joinedDateEl.textContent = joinDate;

        document.getElementById('myProfileDept').textContent = userDept;
        document.getElementById('myProfileReporting').textContent = user.reporting_to || 'Admin';
        document.getElementById('myProfileLocation').textContent = userAddress;
        document.getElementById('myProfileLastLogin').textContent = user.last_login ? new Date(user.last_login).toLocaleString() : 'Recent';
        
        const statusTextEl = document.getElementById('myProfileStatusText');
        if (statusTextEl) {
            statusTextEl.innerHTML = `<span style="color:${isActive ? '#10b981' : '#cbd5e1'};">● ${isActive ? 'Active' : 'Inactive'}</span>`;
        }
        
        const isFullAccess = (user.role === 'admin' || user.role === 'super-admin' || isUserAdmin);
        const accessLevelEl = document.getElementById('myProfileAccessLevel');
        if (accessLevelEl) {
            accessLevelEl.innerHTML = `<span class="badge-pill-outline" style="background:${isFullAccess ? '#f0fdf4' : '#eff6ff'};color:${isFullAccess ? '#15803d' : '#2563eb'};border:1px solid ${isFullAccess ? '#bbf7d0' : '#bfdbfe'};padding:0.15rem 0.5rem;">${isFullAccess ? 'Full Access' : 'Standard Access'}</span>`;
        }

        // 3. User Information Card
        document.getElementById('infoMyFullName').textContent = userName;
        document.getElementById('infoMyEmail').textContent = userEmail || '-';
        document.getElementById('infoMyPhone').textContent = userPhone || '-';
        document.getElementById('infoMyEmpId').textContent = userEmpId;
        document.getElementById('infoMyDept').textContent = userDept;
        document.getElementById('infoMyRole').textContent = userRole;
        document.getElementById('infoMyJoining').textContent = joinDate;
        
        const infoStatusEl = document.getElementById('infoMyStatus');
        if (infoStatusEl) {
            infoStatusEl.className = `status-badge ${isActive ? 'active' : 'inactive'}`;
            infoStatusEl.textContent = isActive ? 'Active' : 'Inactive';
        }
        
        document.getElementById('infoMyAddress').textContent = userAddress;
        document.getElementById('infoMyBio').textContent = user.bio || `Staff member assigned to ${userDept} as ${userRole}.`;

        // 4. Roles & Permissions Card
        document.getElementById('permMyPrimaryRole').textContent = userRole;
        document.getElementById('permMyAccessLevel').textContent = isFullAccess ? 'Full Access' : 'Standard Access';

        // Render Dynamic Module Access List from user.permissions
        let userPerms = [];
        try {
            userPerms = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : (user.permissions || []);
        } catch(e) { userPerms = []; }

        const availableModules = [
            { key: 'dashboard', label: 'Dashboard' },
            { key: 'leads', label: 'Lead Management' },
            { key: 'whatsapp', label: 'WhatsApp Communication' },
            { key: 'orders', label: 'Orders' },
            { key: 'inventory', label: 'Products & Inventory' },
            { key: 'packing', label: 'Packing' },
            { key: 'billing', label: 'Billing' },
            { key: 'shipping', label: 'Shipping' },
            { key: 'campaigns', label: 'Campaigns' },
            { key: 'users', label: 'Users & Roles' },
            { key: 'reports', label: 'Reports & Analytics' },
            { key: 'logs', label: 'System Logs' },
            { key: 'settings', label: 'Settings' }
        ];

        const moduleGrid = document.getElementById('myProfileModuleAccessGrid');
        let grantedModuleCount = 0;
        if (moduleGrid) {
            moduleGrid.innerHTML = availableModules.map(m => {
                const hasPerm = isFullAccess || userPerms.some(p => p.toLowerCase().includes(m.key) || p.toLowerCase().includes(m.label.toLowerCase()));
                if (hasPerm) grantedModuleCount++;
                return `
                    <div class="permission-check-item" style="opacity: ${hasPerm ? '1' : '0.5'};">
                        <i class="fas ${hasPerm ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${hasPerm ? '#10b981' : '#94a3b8'};"></i> ${m.label}
                    </div>
                `;
            }).join('');
        }

        // Account & Security (Live DB)
        const secUpdatedEl = document.getElementById('secLastPasswordChange');
        if (secUpdatedEl) secUpdatedEl.textContent = user.updated_at ? new Date(user.updated_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
        const loginHist = Array.isArray(user.login_history) ? user.login_history : [];
        const secSessEl = document.getElementById('secActiveSessions');
        if (secSessEl) secSessEl.textContent = `${loginHist.length} Recent`;
        const secStatusEl = document.getElementById('secAccountStatus');
        if (secStatusEl) {
            secStatusEl.textContent = isActive ? 'Active' : 'Inactive';
            secStatusEl.style.color = isActive ? '#15803d' : '#dc2626';
        }

        // Quick Stats & Assigned Overview (Live DB)
        const sysOv = user.system_overview || {};
        const accessPct = availableModules.length > 0 ? Math.round((grantedModuleCount / availableModules.length) * 100) : 100;
        const stat1 = document.getElementById('statUsersManaged');
        const stat1Lbl = document.getElementById('statUsersManagedLbl');
        const stat2 = document.getElementById('statTotalPermissions');
        const stat3 = document.getElementById('statSystemAccess');
        const stat4 = document.getElementById('statUptimeAccess');
        if (isFullAccess) {
            if (stat1) stat1.textContent = sysOv.users_count ?? 0;
            if (stat1Lbl) stat1Lbl.textContent = 'Total Users';
        } else {
            if (stat1) stat1.textContent = Number(user.leads_assigned || 0);
            if (stat1Lbl) stat1Lbl.textContent = 'Leads Assigned';
        }
        if (stat2) stat2.textContent = isFullAccess ? availableModules.length : grantedModuleCount;
        if (stat3) stat3.textContent = `${accessPct}%`;
        if (stat4) stat4.textContent = Number(user.orders_created || 0);

        const ov1 = document.getElementById('overviewTeamsManaged');
        const ov2 = document.getElementById('overviewUsersManaged');
        const ov3 = document.getElementById('overviewRolesCreated');
        const ov4 = document.getElementById('overviewLastActivity');
        const ov1Lbl = document.getElementById('overviewRow1Lbl');
        const ov2Lbl = document.getElementById('overviewRow2Lbl');
        const ov3Lbl = document.getElementById('overviewRow3Lbl');
        if (isFullAccess) {
            if (ov1Lbl) ov1Lbl.textContent = 'Departments';
            if (ov1) ov1.textContent = sysOv.departments_count ?? 0;
            if (ov2Lbl) ov2Lbl.textContent = 'Users Managed';
            if (ov2) ov2.textContent = sysOv.users_count ?? 0;
            if (ov3Lbl) ov3Lbl.textContent = 'Roles Defined';
            if (ov3) ov3.textContent = sysOv.roles_count ?? 0;
        } else {
            if (ov1Lbl) ov1Lbl.textContent = 'Department';
            if (ov1) ov1.textContent = userDept;
            if (ov2Lbl) ov2Lbl.textContent = 'Leads Assigned';
            if (ov2) ov2.textContent = Number(user.leads_assigned || 0);
            if (ov3Lbl) ov3Lbl.textContent = 'Leads Converted';
            if (ov3) ov3.textContent = Number(user.leads_converted || 0);
        }
        const latestActTime = user.recent_activity?.[0]?.created_at || user.last_login;
        if (ov4) ov4.textContent = latestActTime ? new Date(latestActTime).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'No activity yet';

        // Render Login History (Live DB)
        const loginListEl = document.getElementById('myProfileLoginHistoryList');
        if (loginListEl) {
            if (loginHist.length === 0) {
                loginListEl.innerHTML = '<div style="padding:1rem; text-align:center; color:#94a3b8; font-size:0.84rem;">No login history recorded yet.</div>';
            } else {
                loginListEl.innerHTML = loginHist.slice(0, 5).map((lh, idx) => `
                    <div class="login-history-item">
                        <div class="login-device-info">
                            <div class="login-device-icon"><i class="fas fa-desktop"></i></div>
                            <div>
                                <div style="font-weight:600;color:#1e293b;">${lh.action || 'User Login'}</div>
                                <div style="font-size:0.76rem;color:#64748b;">IP: ${lh.ip_address || 'Unknown'} &bull; ${lh.module || 'Auth'}</div>
                            </div>
                        </div>
                        ${idx === 0
                            ? '<span class="badge-pill-outline" style="background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;font-size:0.72rem;">Latest</span>'
                            : `<span style="font-size:0.76rem;color:#64748b;">${new Date(lh.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>`
                        }
                    </div>
                `).join('');
            }
        }

        // Render Recent Activities (Live DB)
        const timelineEl = document.getElementById('myProfileActivityTimeline');
        if (timelineEl) {
            if (user.recent_activity && Array.isArray(user.recent_activity) && user.recent_activity.length > 0) {
                timelineEl.innerHTML = user.recent_activity.slice(0, 5).map(act => `
                    <div class="timeline-event-item">
                        <div class="timeline-event-dot" style="border-color:#3b82f6;color:#3b82f6;"><i class="fas fa-clock-rotate-left"></i></div>
                        <div>
                            <div class="timeline-event-title">${act.title || act.action || 'Activity Recorded'}</div>
                            <div class="timeline-event-sub">${act.description || act.details || '-'}</div>
                        </div>
                        <div class="timeline-event-time">${act.created_at ? new Date(act.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : 'Recent'}</div>
                    </div>
                `).join('');
            } else {
                timelineEl.innerHTML = '<div style="padding:1rem; text-align:center; color:#94a3b8; font-size:0.84rem;">No recent activity recorded yet.</div>';
            }
        }

        // DP Upload Handler
        const dpInput = document.getElementById('profileAvatarInput');
        if (dpInput && !dpInput.dataset.bound) {
            dpInput.dataset.bound = '1';
            dpInput.addEventListener('change', (ev) => {
                const file = ev.target.files?.[0];
                if (!file) return;
                openAvatarConfirmModal(file, dpInput, userName);
            });
        }

        // Render Sub-Pages (Activity & History, Roles & Permissions, Devices, Login History, Preferences)
        renderProfileSubPages({
            user,
            userRole,
            userDept,
            isFullAccess,
            availableModules,
            userPerms,
            grantedModuleCount,
            loginHist
        });

        // 5. Action Buttons
        document.getElementById('btnEditMyProfile')?.addEventListener('click', () => {
            openEditMyProfileModal(user);
        });
        document.getElementById('btnResetMyPassword')?.addEventListener('click', () => {
            window.openPasswordResetOtpModal();
        });
        document.getElementById('btnChangePasswordAction')?.addEventListener('click', () => {
            window.openPasswordResetOtpModal();
        });
    } catch (err) {
        console.error('Failed to load profile data:', err);
    }
}

function renderProfileAvatar(avatarUrl, userName) {
    const avatarCircle = document.getElementById('myProfileAvatar');
    if (!avatarCircle) return;
    const base = window.BASE_URL || (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '');
    if (avatarUrl) {
        const src = avatarUrl.startsWith('http') ? avatarUrl : `${base}${avatarUrl}`;
        avatarCircle.innerHTML = `<img src="${src}" alt="${userName}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;">`;
        const topAvatar = document.querySelector('.profile-section .avatar');
        if (topAvatar) {
            topAvatar.innerHTML = `<img src="${src}" alt="${userName}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;">`;
        }
    } else {
        avatarCircle.textContent = (userName || 'U').charAt(0).toUpperCase();
    }
}

function openAvatarConfirmModal(file, dpInput, userName) {
    const previewUrl = URL.createObjectURL(file);
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const existing = document.getElementById('avatarConfirmModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'avatarConfirmModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.55);backdrop-filter:blur(3px);z-index:100050;display:flex;align-items:center;justify-content:center;padding:1rem;';
    modal.innerHTML = `
        <div style="background:#fff;border-radius:16px;max-width:400px;width:100%;padding:1.5rem;box-shadow:0 20px 45px rgba(15,23,42,0.25);text-align:center;position:relative;">
            <button type="button" id="avatarModalCloseBtn" aria-label="Close" style="position:absolute;top:12px;right:12px;width:30px;height:30px;border-radius:50%;border:1px solid #e2e8f0;background:#f8fafc;color:#475569;font-size:1rem;font-weight:700;cursor:pointer;">&times;</button>
            <h3 style="margin:0 0 0.35rem;font-size:1.15rem;font-weight:800;color:#0f172a;">Update Profile Picture</h3>
            <p style="margin:0 0 1rem;font-size:0.83rem;color:#64748b;">Preview your new profile photo before saving.</p>
            <div style="width:136px;height:136px;border-radius:50%;margin:0 auto 0.75rem;overflow:hidden;border:3px solid #2563eb;box-shadow:0 8px 20px rgba(37,99,235,0.18);">
                <img src="${previewUrl}" alt="Preview" style="width:100%;height:100%;object-fit:cover;display:block;">
            </div>
            <div style="font-size:0.78rem;color:#64748b;margin-bottom:1.15rem;word-break:break-all;">${file.name} (${sizeKb} KB)</div>
            <div id="avatarUploadErr" style="color:#dc2626;font-size:0.8rem;margin-bottom:0.75rem;display:none;"></div>
            <div style="display:flex;gap:0.75rem;justify-content:center;">
                <button type="button" id="avatarCancelBtn" style="padding:0.55rem 1.25rem;border-radius:9px;border:1px solid #cbd5e1;background:#fff;color:#475569;font-weight:700;cursor:pointer;">Cancel</button>
                <button type="button" id="avatarSaveBtn" style="padding:0.55rem 1.4rem;border-radius:9px;border:none;background:#2563eb;color:#fff;font-weight:800;cursor:pointer;">Save Profile</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    const cleanup = () => {
        URL.revokeObjectURL(previewUrl);
        if (dpInput) dpInput.value = '';
        modal.remove();
    };

    modal.querySelector('#avatarCancelBtn').addEventListener('click', cleanup);
    modal.querySelector('#avatarModalCloseBtn').addEventListener('click', cleanup);

    modal.querySelector('#avatarSaveBtn').addEventListener('click', async () => {
        const saveBtn = modal.querySelector('#avatarSaveBtn');
        const errEl = modal.querySelector('#avatarUploadErr');
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
        errEl.style.display = 'none';

        const fd = new FormData();
        fd.append('avatar', file);
        try {
            const res = await fetch(`${window.API_URL}/users/profile/avatar`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                body: fd
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || 'Upload failed');

            renderProfileAvatar(data.avatar_url, userName);
            const stored = JSON.parse(localStorage.getItem('user') || '{}');
            stored.avatar_url = data.avatar_url;
            localStorage.setItem('user', JSON.stringify(stored));
            cleanup();
            window.showAlert?.('Success', 'Profile DP saved!', 'success');
        } catch (err) {
            errEl.textContent = err.message;
            errEl.style.display = 'block';
            saveBtn.disabled = false;
            saveBtn.textContent = 'Save Profile';
        }
    });
}

function openEditMyProfileModal(user) {
    const content = `
        <form id="editMyProfileForm" style="display:flex;flex-direction:column;gap:1rem;padding:0.5rem;">
            <div>
                <label for="editMyName" class="premium-label">Full Name</label>
                <input type="text" id="editMyName" class="form-control-premium" required value="${(user.name || '').replace(/"/g, '&quot;')}">
            </div>
            <div>
                <label for="editMyPhone" class="premium-label">Phone</label>
                <input type="text" id="editMyPhone" class="form-control-premium" value="${(user.phone || '').replace(/"/g, '&quot;')}">
            </div>
            <div>
                <label for="editMyAddress" class="premium-label">Address</label>
                <textarea id="editMyAddress" class="form-control-premium" rows="2">${user.address || ''}</textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:0.75rem;margin-top:0.5rem;">
                <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                <button type="submit" class="btn" style="background:#2563eb;color:#fff;padding:0.5rem 1.25rem;">Save Profile</button>
            </div>
        </form>
    `;
    window.showModal({ title: 'Edit My Profile', content, hideFooter: true });
    document.getElementById('editMyProfileForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('editMyName').value.trim();
        const phone = document.getElementById('editMyPhone').value.trim();
        const address = document.getElementById('editMyAddress').value.trim();
        const res = await fetch(`${window.API_URL}/users/profile/me`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({ name, phone, address })
        });
        const data = await res.json();
        if (!res.ok || !data.success) return alert(data.message || 'Failed to update profile');
        window.hideModal();
        window.location.reload();
    });
}

function renderProfileSubPages(ctx) {
    const { user, userRole, userDept, isFullAccess, availableModules, userPerms, grantedModuleCount, loginHist } = ctx;
    const activities = Array.isArray(user.recent_activity) ? user.recent_activity : [];

    // 1. Activity & History Sub-Page
    const renderFullActivities = () => {
        const typeFilter = document.getElementById('actFilterType')?.value || 'all';
        const q = (document.getElementById('actSearchInput')?.value || '').trim().toLowerCase();
        const container = document.getElementById('fullActivityList');
        if (!container) return;

        const filtered = activities.filter(a => {
            if (typeFilter !== 'all' && (a.type || 'system') !== typeFilter) return false;
            if (q && !`${a.title || ''} ${a.description || ''}`.toLowerCase().includes(q)) return false;
            return true;
        });

        if (!filtered.length) {
            container.innerHTML = '<div style="padding:1.5rem; text-align:center; color:#94a3b8; font-size:0.86rem;">No matching activity records found.</div>';
            return;
        }
        container.innerHTML = filtered.map(a => {
            const t = a.type || 'system';
            const badgeBg = t === 'order' ? '#ecfdf5' : (t === 'lead' ? '#fef3c7' : '#eff6ff');
            const badgeCol = t === 'order' ? '#047857' : (t === 'lead' ? '#b45309' : '#1d4ed8');
            const dt = a.created_at ? new Date(a.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recent';
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:1rem; padding:0.75rem 1rem; border:1px solid #f1f5f9; border-radius:10px; background:#fff;">
                    <div>
                        <div style="display:flex; align-items:center; gap:0.5rem;">
                            <span style="font-size:0.68rem; font-weight:700; text-transform:uppercase; padding:2px 8px; border-radius:999px; background:${badgeBg}; color:${badgeCol};">${t}</span>
                            <span style="font-weight:700; color:#0f172a; font-size:0.86rem;">${a.title || 'Activity'}</span>
                        </div>
                        <div style="font-size:0.78rem; color:#64748b; margin-top:0.25rem;">${a.description || '-'}</div>
                    </div>
                    <div style="font-size:0.75rem; color:#64748b; white-space:nowrap;">${dt}</div>
                </div>
            `;
        }).join('');
    };
    document.getElementById('actFilterType')?.addEventListener('change', renderFullActivities);
    document.getElementById('actSearchInput')?.addEventListener('input', renderFullActivities);
    renderFullActivities();

    // 2. Roles & Permissions Sub-Page
    const setTxt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setTxt('tabPermRoleName', userRole);
    setTxt('tabPermDeptName', userDept);
    setTxt('tabPermAccessTier', isFullAccess ? 'Full Access' : 'Standard Access');
    setTxt('tabPermModuleCount', `${isFullAccess ? availableModules.length : grantedModuleCount} / ${availableModules.length}`);

    const matrixEl = document.getElementById('fullPermissionsMatrix');
    if (matrixEl) {
        matrixEl.innerHTML = availableModules.map(m => {
            const hasPerm = isFullAccess || userPerms.some(p => p.toLowerCase().includes(m.key) || p.toLowerCase().includes(m.label.toLowerCase()));
            return `
                <div style="display:flex; align-items:center; justify-content:space-between; padding:0.75rem 0.9rem; border-radius:10px; border:1px solid ${hasPerm ? '#bbf7d0' : '#e2e8f0'}; background:${hasPerm ? '#f0fdf4' : '#f8fafc'};">
                    <span style="font-weight:700; font-size:0.84rem; color:${hasPerm ? '#14532d' : '#64748b'};">${m.label}</span>
                    <i class="fas ${hasPerm ? 'fa-circle-check' : 'fa-circle-xmark'}" style="color:${hasPerm ? '#16a34a' : '#94a3b8'};"></i>
                </div>
            `;
        }).join('');
    }
    const tagsEl = document.getElementById('rawPermissionTags');
    if (tagsEl) {
        if (isFullAccess) {
            tagsEl.innerHTML = '<span style="background:#dcfce7; color:#166534; padding:4px 10px; border-radius:999px; font-size:0.75rem; font-weight:700;">ALL MODULES (ADMIN)</span>';
        } else if (userPerms.length) {
            tagsEl.innerHTML = userPerms.map(p => `<span style="background:#eff6ff; color:#1d4ed8; padding:4px 10px; border-radius:999px; font-size:0.75rem; font-weight:600;">${p}</span>`).join('');
        } else {
            tagsEl.innerHTML = '<span style="color:#94a3b8; font-size:0.8rem;">Role-default permissions applied</span>';
        }
    }

    // 3. Devices Sub-Page
    const curDevEl = document.getElementById('currentDeviceCard');
    if (curDevEl) {
        const ua = navigator.userAgent;
        const browser = ua.includes('Edg') ? 'Microsoft Edge' : ua.includes('Chrome') ? 'Google Chrome' : ua.includes('Firefox') ? 'Mozilla Firefox' : 'Web Browser';
        const os = ua.includes('Windows') ? 'Windows' : ua.includes('Mac') ? 'macOS' : ua.includes('Android') ? 'Android' : 'OS';
        curDevEl.innerHTML = `
            <div style="background:#f8fafc; padding:0.9rem; border-radius:10px; border:1px solid #e2e8f0;">
                <div style="font-size:0.72rem; color:#64748b; font-weight:700; text-transform:uppercase;">Browser</div>
                <div style="font-size:0.95rem; font-weight:700; color:#0f172a; margin-top:4px;">${browser}</div>
            </div>
            <div style="background:#f8fafc; padding:0.9rem; border-radius:10px; border:1px solid #e2e8f0;">
                <div style="font-size:0.72rem; color:#64748b; font-weight:700; text-transform:uppercase;">Operating System</div>
                <div style="font-size:0.95rem; font-weight:700; color:#0f172a; margin-top:4px;">${os}</div>
            </div>
            <div style="background:#f8fafc; padding:0.9rem; border-radius:10px; border:1px solid #e2e8f0;">
                <div style="font-size:0.72rem; color:#64748b; font-weight:700; text-transform:uppercase;">Viewport</div>
                <div style="font-size:0.95rem; font-weight:700; color:#0f172a; margin-top:4px;">${window.screen.width} × ${window.screen.height}</div>
            </div>
            <div style="background:#f8fafc; padding:0.9rem; border-radius:10px; border:1px solid #e2e8f0;">
                <div style="font-size:0.72rem; color:#64748b; font-weight:700; text-transform:uppercase;">Latest IP</div>
                <div style="font-size:0.95rem; font-weight:700; color:#2563eb; margin-top:4px;">${loginHist[0]?.ip_address || 'Current Session'}</div>
            </div>
        `;
    }
    const knownDevEl = document.getElementById('knownDevicesList');
    if (knownDevEl) {
        const ipMap = new Map();
        loginHist.forEach(l => {
            const ip = l.ip_address || 'Unknown IP';
            if (!ipMap.has(ip)) ipMap.set(ip, l);
        });
        const uniqueIps = [...ipMap.values()];
        if (!uniqueIps.length) {
            knownDevEl.innerHTML = '<div style="padding:1rem; text-align:center; color:#94a3b8; font-size:0.84rem;">No prior login IP sessions recorded.</div>';
        } else {
            knownDevEl.innerHTML = uniqueIps.map((l, idx) => `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:0.75rem 1rem; border:1px solid #e2e8f0; border-radius:10px;">
                    <div>
                        <div style="font-weight:700; color:#0f172a; font-size:0.86rem;"><i class="fas fa-network-wired" style="color:#3b82f6; margin-right:6px;"></i>IP: ${l.ip_address || 'Unknown'}</div>
                        <div style="font-size:0.76rem; color:#64748b;">${l.details || l.action || 'Session'}</div>
                    </div>
                    <div style="font-size:0.76rem; color:${idx === 0 ? '#15803d' : '#64748b'}; font-weight:${idx === 0 ? '700' : '500'};">
                        ${idx === 0 ? 'Latest Session' : new Date(l.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </div>
                </div>
            `).join('');
        }
    }

    // 4. Full Login History Table Sub-Page
    const renderFullLoginTable = () => {
        const q = (document.getElementById('loginHistorySearch')?.value || '').trim().toLowerCase();
        const body = document.getElementById('fullLoginHistoryBody');
        if (!body) return;
        const rows = loginHist.filter(l => !q || `${l.ip_address || ''} ${l.action || ''} ${l.details || ''}`.toLowerCase().includes(q));
        if (!rows.length) {
            body.innerHTML = '<tr><td colspan="6" style="padding:1.25rem; text-align:center; color:#94a3b8;">No login history entries found.</td></tr>';
            return;
        }
        body.innerHTML = rows.map((l, idx) => `
            <tr style="border-bottom:1px solid #f1f5f9;">
                <td style="padding:0.7rem 0.85rem;">${idx + 1}</td>
                <td style="padding:0.7rem 0.85rem; white-space:nowrap;">${new Date(l.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                <td style="padding:0.7rem 0.85rem; font-weight:600;">${l.action || 'User Login'}</td>
                <td style="padding:0.7rem 0.85rem; font-family:monospace; color:#2563eb;">${l.ip_address || '—'}</td>
                <td style="padding:0.7rem 0.85rem; color:#64748b;">${l.details || '—'}</td>
                <td style="padding:0.7rem 0.85rem;"><span style="background:#dcfce7; color:#166534; padding:2px 8px; border-radius:999px; font-size:0.72rem; font-weight:700;">Success</span></td>
            </tr>
        `).join('');
    };
    document.getElementById('loginHistorySearch')?.addEventListener('input', renderFullLoginTable);
    renderFullLoginTable();

    // 5. Preferences Sub-Page
    const savedPrefs = JSON.parse(localStorage.getItem('user_preferences') || '{}');
    const langSel = document.getElementById('prefLanguage');
    const compactChk = document.getElementById('prefCompactSidebar');
    const soundChk = document.getElementById('prefSoundAlerts');
    if (langSel) langSel.value = savedPrefs.language || user.language || 'English';
    if (compactChk) compactChk.checked = localStorage.getItem('sidebarCollapsed') === 'true';
    if (soundChk) soundChk.checked = savedPrefs.soundAlerts !== false;

    const prefForm = document.getElementById('profilePreferencesForm');
    if (prefForm && !prefForm.dataset.bound) {
        prefForm.dataset.bound = '1';
        prefForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const prefs = {
                language: langSel?.value || 'English',
                compactSidebar: Boolean(compactChk?.checked),
                soundAlerts: Boolean(soundChk?.checked)
            };
            localStorage.setItem('user_preferences', JSON.stringify(prefs));
            localStorage.setItem('sidebarCollapsed', prefs.compactSidebar ? 'true' : 'false');
            document.body.classList.toggle('sidebar-collapsed', prefs.compactSidebar);
            window.showAlert?.('Preferences Saved', 'Your workspace preferences have been updated.', 'success');
        });
    }

    // 6. My Achievements Sub-Page (Yearly Monthly Crowns + Monthly Weekly Achievers)
    let achState = {
        mode: 'yearly',
        year: new Date().getFullYear(),
        month: new Date().getMonth() + 1
    };

    const achYearSel = document.getElementById('achYearSelect');
    const achMonthSel = document.getElementById('achMonthSelect');
    if (achYearSel) {
        const curY = new Date().getFullYear();
        achYearSel.innerHTML = [curY, curY - 1, curY - 2].map(y => `<option value="${y}">${y}</option>`).join('');
        achYearSel.value = String(achState.year);
        achYearSel.addEventListener('change', () => {
            achState.year = Number(achYearSel.value);
            window.loadMyAchievements();
        });
    }
    if (achMonthSel) {
        achMonthSel.value = String(achState.month);
        achMonthSel.addEventListener('change', () => {
            achState.month = Number(achMonthSel.value);
            window.loadMyAchievements();
        });
    }

    window.setAchievementMode = function (mode) {
        achState.mode = mode === 'monthly' ? 'monthly' : 'yearly';
        document.getElementById('achBtnYearly')?.classList.toggle('active', achState.mode === 'yearly');
        document.getElementById('achBtnMonthly')?.classList.toggle('active', achState.mode === 'monthly');
        if (achMonthSel) achMonthSel.style.display = achState.mode === 'monthly' ? 'inline-block' : 'none';
        window.loadMyAchievements();
    };

    window.loadMyAchievements = async function () {
        const arena = document.getElementById('achOrbitArena');
        const listEl = document.getElementById('achBreakdownList');
        if (!arena) return;
        arena.innerHTML = '<div style="color:#cbd5e1;font-size:0.9rem;"><i class="fas fa-spinner fa-spin"></i> Loading your achievements...</div>';
        try {
            const params = new URLSearchParams({
                mode: achState.mode,
                year: achState.year,
                month: achState.month
            });
            const authToken = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/reports/my-achievements?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${authToken}` },
                cache: 'no-store'
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load');

            const sum = data.summary || {};
            document.getElementById('achGoldCount').textContent = sum.gold || 0;
            document.getElementById('achSilverCount').textContent = sum.silver || 0;
            document.getElementById('achBronzeCount').textContent = sum.bronze || 0;
            document.getElementById('achTotalRev').textContent = `₹${Math.round(sum.total_revenue || 0).toLocaleString('en-IN')}`;

            const curUser = JSON.parse(localStorage.getItem('user') || '{}');
            const uName = curUser.name || 'User';
            const uRole = (curUser.role || 'Staff').replace(/_/g, ' ');
            const uAvatar = curUser.avatar_url || '';
            const initial = uName.charAt(0).toUpperCase();
            const dpInner = uAvatar
                ? `<img src="${uAvatar}" alt="${uName}" style="width:100%;height:100%;object-fit:cover;">`
                : initial;

            const crownFile = (r) => r === 1
                ? '../../assets/crowns/crown-gold.png'
                : r === 2
                    ? '../../assets/crowns/crown-silver.png'
                    : '../../assets/crowns/crown-bronze.png';

            const items = data.items || [];
            const radius = achState.mode === 'yearly' ? 212 : 185;
            const n = items.length || 1;
            const nodesHtml = items.map((it, idx) => {
                const angle = (-Math.PI / 2) + (2 * Math.PI * idx) / n;
                const xPct = 50 + (radius / 5.6) * Math.cos(angle);
                const yPct = 50 + (radius / 5.6) * Math.sin(angle);
                const wonCls = it.crown_rank ? `won-${it.crown_rank}` : '';
                const crownHtml = it.crown_rank
                    ? `<img src="${crownFile(it.crown_rank)}" alt="Crown #${it.crown_rank}" class="ach-orbit-crown">`
                    : `<div style="height:22px;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:0.7rem;">${it.is_future ? 'Upcoming' : (it.rank ? `Rank #${it.rank}` : '—')}</div>`;
                const revTxt = it.is_future ? '—' : `₹${Math.round(it.revenue || 0).toLocaleString('en-IN')}`;
                const rankTag = it.crown_rank
                    ? `<div style="font-size:0.62rem;font-weight:800;color:${it.crown_rank === 1 ? '#fde68a' : it.crown_rank === 2 ? '#e2e8f0' : '#fed7aa'};">#${it.crown_rank} ${it.category_label || ''}</div>`
                    : '';
                return `
                    <div class="ach-orbit-node ${wonCls}" style="left:${xPct.toFixed(2)}%;top:${yPct.toFixed(2)}%;" title="${it.label} • ${revTxt}">
                        <div style="font-size:0.72rem;font-weight:800;color:#fff;margin-bottom:2px;">${it.short_label}</div>
                        ${crownHtml}
                        ${rankTag}
                        <div style="font-size:0.72rem;font-weight:700;color:#93c5fd;margin-top:2px;">${revTxt}</div>
                    </div>
                `;
            }).join('');

            arena.innerHTML = `
                <div class="ach-orbit-ring"></div>
                <div class="ach-center-dp">
                    <div class="ach-center-avatar">${dpInner}</div>
                    <div style="font-size:0.95rem;font-weight:800;color:#fff;">${uName}</div>
                    <div style="font-size:0.7rem;color:#94a3b8;text-transform:uppercase;letter-spacing:0.04em;">${uRole}</div>
                    <div style="margin-top:0.45rem;background:rgba(251,191,36,0.18);border:1px solid rgba(251,191,36,0.45);color:#fde68a;padding:0.2rem 0.65rem;border-radius:999px;font-size:0.72rem;font-weight:800;">
                        👑 ${sum.total_crowns || 0} Crown${(sum.total_crowns || 0) === 1 ? '' : 's'}
                    </div>
                </div>
                ${nodesHtml}
            `;

            const titleEl = document.getElementById('achBreakdownTitle');
            if (titleEl) {
                titleEl.textContent = achState.mode === 'yearly'
                    ? `${achState.year} Monthly Achievement Breakdown`
                    : `${achMonthSel?.options[achMonthSel.selectedIndex]?.text || ''} ${achState.year} Weekly Achievers Breakdown`;
            }

            if (listEl) {
                listEl.innerHTML = `
                    <table style="width:100%;border-collapse:collapse;font-size:0.82rem;text-align:left;">
                        <thead>
                            <tr style="border-bottom:2px solid #e2e8f0;color:#64748b;font-size:0.72rem;text-transform:uppercase;">
                                <th style="padding:0.55rem 0.6rem;">Period</th>
                                <th style="padding:0.55rem 0.6rem;">Category</th>
                                <th style="padding:0.55rem 0.6rem;">Crown / Rank</th>
                                <th style="padding:0.55rem 0.6rem;text-align:right;">Orders</th>
                                <th style="padding:0.55rem 0.6rem;text-align:right;">Revenue</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${items.map(it => {
                                const crownCell = it.crown_rank
                                    ? `<span style="display:inline-flex;align-items:center;gap:5px;font-weight:800;color:${it.crown_rank === 1 ? '#b45309' : it.crown_rank === 2 ? '#475569' : '#c2410c'};"><img src="${crownFile(it.crown_rank)}" style="width:18px;height:auto;"> #${it.crown_rank} ${it.crown_rank === 1 ? 'Gold' : it.crown_rank === 2 ? 'Silver' : 'Bronze'}</span>`
                                    : (it.is_future ? '<span style="color:#94a3b8;">Upcoming</span>' : (it.rank ? `<span style="color:#64748b;">Rank #${it.rank}</span>` : '<span style="color:#94a3b8;">—</span>'));
                                return `
                                    <tr style="border-bottom:1px solid #f1f5f9;">
                                        <td style="padding:0.55rem 0.6rem;font-weight:600;color:#0f172a;">${it.label}</td>
                                        <td style="padding:0.55rem 0.6rem;color:#475569;">${it.category_label || '—'}</td>
                                        <td style="padding:0.55rem 0.6rem;">${crownCell}</td>
                                        <td style="padding:0.55rem 0.6rem;text-align:right;font-weight:600;">${it.orders_count || 0}</td>
                                        <td style="padding:0.55rem 0.6rem;text-align:right;font-weight:700;color:#0f172a;">₹${Math.round(it.revenue || 0).toLocaleString('en-IN')}</td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                `;
            }
        } catch (err) {
            console.error('loadMyAchievements error:', err);
            arena.innerHTML = `<div style="color:#fca5a5;font-size:0.88rem;">Failed to load achievements: ${err.message}</div>`;
        }
    };
}
