/**
 * support-common.js
 * Common Utilities & Auth Handler for Customer Support Module
 */

(function () {
    // 1. Auth Guard
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '../../index.html';
        return;
    }

    // 2. Authenticated Fetch Helper
    window.supportFetch = async function (endpoint, options = {}) {
        const url = endpoint.startsWith('http') ? endpoint : `${window.API_URL}/customer-support${endpoint}`;
        const headers = options.headers || {};
        
        // Don't set Content-Type if FormData (browser sets boundary automatically)
        if (!(options.body instanceof FormData) && !headers['Content-Type']) {
            headers['Content-Type'] = 'application/json';
        }
        headers['Authorization'] = `Bearer ${localStorage.getItem('token')}`;

        try {
            const res = await fetch(url, { ...options, headers });
            if (res.status === 401) {
                localStorage.removeItem('token');
                window.location.href = '../../index.html';
                return null;
            }
            return await res.json();
        } catch (err) {
            console.error('Fetch error:', err);
            window.showToast('Network error. Check connection.', 'error');
            throw err;
        }
    };

    // 3. Modern Toast System
    window.showToast = function (message, type = 'info') {
        const existing = document.getElementById('support-toast-el');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.id = 'support-toast-el';
        toast.className = `support-toast toast-${type}`;
        
        const icon = type === 'success' ? 'fa-circle-check' : (type === 'error' ? 'fa-circle-exclamation' : 'fa-bell');
        toast.innerHTML = `<i class="fas ${icon}"></i> <span>${message}</span>`;
        document.body.appendChild(toast);

        setTimeout(() => {
            if (toast.parentElement) toast.remove();
        }, 4000);
    };

    // 4. Phone Calling Helper
    window.callCustomer = function (phone, customerName = 'Customer', caseId = null) {
        if (!phone) {
            window.showToast('No phone number provided', 'error');
            return;
        }

        // Clean phone digits
        const cleanPhone = phone.replace(/[^0-9]/g, '');
        
        // Trigger device dialer
        window.location.href = `tel:${cleanPhone}`;

        // Prompt executive to log the call result
        setTimeout(() => {
            if (caseId) {
                if (confirm(`Did you finish your call with ${customerName} (${phone})? Click OK to record the call outcome.`)) {
                    window.location.href = `call_completion.html?case_id=${caseId}`;
                }
            }
        }, 1500);
    };

    // 5. Date Formatter
    window.formatDate = function (dateStr) {
        if (!dateStr) return '-';
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return dateStr;
            return d.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric'
            });
        } catch (e) {
            return dateStr;
        }
    };

    window.formatDateTime = function (dateStr) {
        if (!dateStr) return '-';
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return dateStr;
            return d.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        } catch (e) {
            return dateStr;
        }
    };

    // 6. Badge Status Formatter
    window.renderStatusBadge = function (status) {
        const s = (status || '').toLowerCase();
        let label = s.replace(/_/g, ' ');
        let cls = 'badge-upcoming';

        if (s === 'delivered') { cls = 'badge-delivered'; label = 'Delivered'; }
        else if (s === 'pending_contact') { cls = 'badge-pending'; label = 'Pending Call'; }
        else if (s === 'contacted' || s === 'guidance_in_progress') { cls = 'badge-contacted'; label = 'In Progress'; }
        else if (s === 'completed') { cls = 'badge-completed'; label = 'Completed'; }
        else if (s === 'due') { cls = 'badge-due'; label = 'Due Now'; }
        else if (s === 'overdue') { cls = 'badge-overdue'; label = 'Overdue'; }
        else if (s === 'upcoming') { cls = 'badge-upcoming'; label = 'Upcoming'; }

        return `<span class="badge ${cls}">${label}</span>`;
    };

    // 8. Manual Support Case Creation Modal
    let selectedManualOrderId = null;

    window.openManualCaseModal = function () {
        let modal = document.getElementById('manualCaseModal');
        if (!modal) {
            injectManualCaseModal();
            modal = document.getElementById('manualCaseModal');
        } else {
            bindManualCaseModalEvents(modal);
        }

        if (!modal) {
            console.error('Customer Support: manualCaseModal could not be initialized');
            return;
        }

        // Reset inputs
        selectedManualOrderId = null;
        const form = document.getElementById('manualCaseForm');
        if (form) form.reset();

        const ordersBlock = document.getElementById('mcOrdersFoundBlock');
        if (ordersBlock) ordersBlock.style.display = 'none';

        const orderBadge = document.getElementById('mcSelectedOrderBadge');
        if (orderBadge) orderBadge.style.display = 'none';

        const dateInput = document.getElementById('mcDeliveryDate');
        if (dateInput) {
            try { dateInput.valueAsDate = new Date(); } catch (e) {}
        }

        // Show modal with full visibility override
        modal.classList.add('active');
        modal.style.display = 'flex';
        modal.style.opacity = '1';
        modal.style.pointerEvents = 'auto';
        modal.style.visibility = 'visible';

        setTimeout(() => {
            const phoneInput = document.getElementById('mcPhone');
            if (phoneInput) phoneInput.focus();
        }, 50);
    };

    window.closeManualCaseModal = function () {
        const modal = document.getElementById('manualCaseModal');
        if (modal) {
            modal.classList.remove('active');
            modal.style.display = 'none';
            modal.style.opacity = '0';
            modal.style.pointerEvents = 'none';
            modal.style.visibility = 'hidden';
        }
    };

    function injectManualCaseModal() {
        const modalHtml = `
        <div id="manualCaseModal" class="modal-overlay" style="display:none; position:fixed; inset:0; width:100vw; height:100vh; background:rgba(15,23,42,0.65); backdrop-filter:blur(4px); -webkit-backdrop-filter:blur(4px); z-index:999999; align-items:center; justify-content:center; padding:1.5rem;">
            <div class="modal-box" style="background:white; border-radius:14px; max-width:620px; width:100%; max-height:90vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
                <div class="modal-header" style="padding:1.25rem 1.5rem; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; background:#f8fafc;">
                    <div>
                        <h3 style="font-size:1.15rem; font-weight:800; color:#0f172a; margin:0; display:flex; align-items:center; gap:0.5rem;">
                            <i class="fas fa-user-plus" style="color:var(--support-primary);"></i> New Support Case / Customer Call
                        </h3>
                        <p style="font-size:0.8rem; color:#64748b; margin:0.25rem 0 0 0;">Enter customer phone to auto-lookup order or enter details manually.</p>
                    </div>
                    <button type="button" onclick="window.closeManualCaseModal()" style="border:none; background:transparent; font-size:1.2rem; color:#94a3b8; cursor:pointer;">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body" style="padding:1.5rem; overflow-y:auto; flex:1;">
                    <form id="manualCaseForm">
                        <!-- Phone Lookup Bar -->
                        <div style="margin-bottom:1.25rem;">
                            <label style="display:block; font-size:0.85rem; font-weight:700; color:#1e293b; margin-bottom:0.4rem;">
                                Customer Mobile Number <span style="color:#ef4444;">*</span>
                            </label>
                            <div style="display:flex; gap:0.5rem;">
                                <input type="tel" id="mcPhone" required placeholder="e.g. 9876543210" style="flex:1; padding:0.65rem 0.85rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.9rem;">
                                <button type="button" id="btnLookupMc" class="btn btn-outline" style="white-space:nowrap;">
                                    <i class="fas fa-search"></i> Lookup
                                </button>
                            </div>
                        </div>

                        <!-- Existing Orders Found Block (Appears if matched) -->
                        <div id="mcOrdersFoundBlock" style="display:none; margin-bottom:1.25rem; background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:0.75rem 1rem;">
                            <div style="font-size:0.8rem; font-weight:700; color:#0369a1; margin-bottom:0.5rem; display:flex; justify-content:space-between; align-items:center;">
                                <span><i class="fas fa-receipt"></i> Orders Found for this Customer</span>
                                <span id="mcOrdersCount" class="badge" style="background:#e0f2fe; color:#0369a1;"></span>
                            </div>
                            <div id="mcOrdersList" style="display:flex; flex-direction:column; gap:0.5rem; max-height:160px; overflow-y:auto;"></div>
                        </div>

                        <!-- Selected Order Alert Badge -->
                        <div id="mcSelectedOrderBadge" style="display:none; margin-bottom:1.25rem; background:#ecfdf5; border:1px solid #a7f3d0; border-radius:8px; padding:0.6rem 0.85rem; font-size:0.85rem; color:#065f46; justify-content:space-between; align-items:center;">
                            <span><i class="fas fa-check-circle" style="color:#10b981;"></i> Linked to <strong>Order #<span id="mcSelectedOrderId"></span></strong></span>
                            <button type="button" id="btnUnlinkOrder" style="background:transparent; border:none; color:#ef4444; font-size:0.75rem; font-weight:700; cursor:pointer;">Unlink</button>
                        </div>

                        <!-- Customer Details -->
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:1rem; margin-bottom:1rem;">
                            <div>
                                <label style="display:block; font-size:0.85rem; font-weight:700; color:#1e293b; margin-bottom:0.4rem;">
                                    Customer Name <span style="color:#ef4444;">*</span>
                                </label>
                                <input type="text" id="mcName" required placeholder="Customer Full Name" style="width:100%; padding:0.65rem 0.85rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.875rem;">
                            </div>
                            <div>
                                <label style="display:block; font-size:0.85rem; font-weight:700; color:#1e293b; margin-bottom:0.4rem;">
                                    Manual Order # (Optional)
                                </label>
                                <input type="text" id="mcManualOrderNum" placeholder="e.g. ORD-1092 / Offline" style="width:100%; padding:0.65rem 0.85rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.875rem;">
                            </div>
                        </div>

                        <!-- Product Summary -->
                        <div style="margin-bottom:1rem;">
                            <label style="display:block; font-size:0.85rem; font-weight:700; color:#1e293b; margin-bottom:0.4rem;">
                                Product / Equipment Summary
                            </label>
                            <input type="text" id="mcProductSummary" placeholder="e.g. Biofloc Aeration Blower 2HP, Ring Diffusers" style="width:100%; padding:0.65rem 0.85rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.875rem;">
                        </div>

                        <!-- Delivery Date -->
                        <div style="margin-bottom:1rem;">
                            <label style="display:block; font-size:0.85rem; font-weight:700; color:#1e293b; margin-bottom:0.4rem;">
                                Delivery Date
                            </label>
                            <input type="date" id="mcDeliveryDate" style="width:100%; padding:0.65rem 0.85rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.875rem;">
                        </div>

                        <!-- Initial Notes -->
                        <div style="margin-bottom:0.5rem;">
                            <label style="display:block; font-size:0.85rem; font-weight:700; color:#1e293b; margin-bottom:0.4rem;">
                                Initial Notes / Remarks (Optional)
                            </label>
                            <textarea id="mcNotes" rows="2" placeholder="e.g. Customer called requesting installation assistance..." style="width:100%; padding:0.65rem 0.85rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.875rem; font-family:inherit;"></textarea>
                        </div>
                    </form>
                </div>
                <div class="modal-footer" style="padding:1rem 1.5rem; border-top:1px solid #e2e8f0; background:#f8fafc; display:flex; justify-content:space-between; align-items:center;">
                    <button type="button" class="btn btn-outline" onclick="window.closeManualCaseModal()">Cancel</button>
                    <div style="display:flex; gap:0.5rem;">
                        <button type="button" class="btn btn-outline" id="btnMcSaveOnly">
                            <i class="fas fa-check"></i> Create Case Only
                        </button>
                        <button type="button" class="btn btn-call" id="btnMcSaveAndCall">
                            <i class="fas fa-phone"></i> Create &amp; Call Customer
                        </button>
                    </div>
                </div>
            </div>
        </div>`;

        const wrapper = document.createElement('div');
        wrapper.innerHTML = modalHtml;
        const modalEl = wrapper.firstElementChild;
        document.body.appendChild(modalEl);
        bindManualCaseModalEvents(modalEl);
    }

    function bindManualCaseModalEvents(modalEl) {
        if (!modalEl || modalEl.dataset.eventsBound === 'true') return;
        modalEl.dataset.eventsBound = 'true';

        // Click on backdrop closes modal
        modalEl.addEventListener('click', (e) => {
            if (e.target === modalEl) window.closeManualCaseModal();
        });

        // Bind Events
        const phoneInput = document.getElementById('mcPhone');
        const btnLookup = document.getElementById('btnLookupMc');
        if (btnLookup && phoneInput) {
            btnLookup.addEventListener('click', () => performCustomerLookup(phoneInput.value));
        }
        if (phoneInput) {
            phoneInput.addEventListener('blur', () => {
                if (phoneInput.value.trim().length >= 10) performCustomerLookup(phoneInput.value);
            });
            phoneInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    performCustomerLookup(phoneInput.value);
                }
            });
        }

        const btnUnlink = document.getElementById('btnUnlinkOrder');
        if (btnUnlink) {
            btnUnlink.addEventListener('click', () => {
                selectedManualOrderId = null;
                const badge = document.getElementById('mcSelectedOrderBadge');
                if (badge) badge.style.display = 'none';
            });
        }

        const btnSaveOnly = document.getElementById('btnMcSaveOnly');
        if (btnSaveOnly) btnSaveOnly.addEventListener('click', () => submitManualCase(false));

        const btnSaveAndCall = document.getElementById('btnMcSaveAndCall');
        if (btnSaveAndCall) btnSaveAndCall.addEventListener('click', () => submitManualCase(true));
    }

    async function performCustomerLookup(phone) {
        if (!phone || phone.trim().length < 6) return;

        try {
            const data = await window.supportFetch(`/lookup-customer?phone=${encodeURIComponent(phone.trim())}`);
            if (!data || !data.success) return;

            const nameInput = document.getElementById('mcName');
            const ordersBlock = document.getElementById('mcOrdersFoundBlock');
            const ordersList = document.getElementById('mcOrdersList');
            const ordersCount = document.getElementById('mcOrdersCount');

            // Pre-fill name if empty
            if (data.lead && data.lead.name && !nameInput.value.trim()) {
                nameInput.value = data.lead.name;
            }
            if (data.orders && data.orders.length > 0 && !nameInput.value.trim()) {
                nameInput.value = data.orders[0].customer_name;
            }

            // Render orders list
            if (data.orders && data.orders.length > 0) {
                ordersCount.textContent = `${data.orders.length} order(s)`;
                ordersList.innerHTML = data.orders.map(o => {
                    const hasCase = !!o.existing_case_id;
                    return `
                        <div style="background:white; border:1px solid #cbd5e1; border-radius:6px; padding:0.5rem 0.75rem; display:flex; justify-content:space-between; align-items:center; font-size:0.8rem;">
                            <div>
                                <strong style="color:#0f172a;">Order #${o.order_id}</strong>
                                <span style="color:#64748b;"> • ₹${o.total_amount || 0} • Status: ${o.order_status}</span>
                                <div style="color:#475569; font-size:0.75rem;">${o.items_summary || 'Standard Equipment'}</div>
                            </div>
                            <div>
                                ${hasCase ? `
                                    <span class="badge" style="background:#fef3c7; color:#92400e; font-size:0.7rem;">
                                        Case #${o.existing_case_number}
                                    </span>
                                ` : `
                                    <button type="button" class="btn btn-outline btn-sm" onclick="selectLookupOrder(${o.order_id}, '${escapeQuotes(o.items_summary || '')}', '${escapeQuotes(o.customer_name)}')">
                                        Select
                                    </button>
                                `}
                            </div>
                        </div>
                    `;
                }).join('');
                ordersBlock.style.display = 'block';
            } else {
                ordersBlock.style.display = 'none';
            }

        } catch (e) {
            console.warn('Customer lookup warn:', e);
        }
    }

    window.selectLookupOrder = function (orderId, productSummary, customerName) {
        selectedManualOrderId = orderId;
        document.getElementById('mcSelectedOrderId').textContent = orderId;
        document.getElementById('mcSelectedOrderBadge').style.display = 'flex';

        if (customerName) document.getElementById('mcName').value = customerName;
        if (productSummary) document.getElementById('mcProductSummary').value = productSummary;
        document.getElementById('mcManualOrderNum').value = `#${orderId}`;
    };

    function escapeQuotes(str) {
        return (str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
    }

    async function submitManualCase(andOpenCall) {
        const phone = document.getElementById('mcPhone').value.trim();
        const name = document.getElementById('mcName').value.trim();
        const manualOrderNum = document.getElementById('mcManualOrderNum').value.trim();
        const productSummary = document.getElementById('mcProductSummary').value.trim();
        const deliveryDate = document.getElementById('mcDeliveryDate').value;
        const notes = document.getElementById('mcNotes').value.trim();

        if (!phone) {
            window.showToast('Customer phone number is required', 'error');
            document.getElementById('mcPhone').focus();
            return;
        }
        if (!name) {
            window.showToast('Customer name is required', 'error');
            document.getElementById('mcName').focus();
            return;
        }

        const btnSave = andOpenCall ? document.getElementById('btnMcSaveAndCall') : document.getElementById('btnMcSaveOnly');
        const originalHtml = btnSave.innerHTML;
        btnSave.disabled = true;
        btnSave.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

        try {
            const res = await window.supportFetch('/cases', {
                method: 'POST',
                body: JSON.stringify({
                    customer_phone: phone,
                    customer_name: name,
                    order_id: selectedManualOrderId,
                    manual_order_number: manualOrderNum,
                    product_summary: productSummary,
                    delivery_date: deliveryDate,
                    notes: notes
                })
            });

            if (!res || !res.success) {
                throw new Error(res ? res.message : 'Failed to create case');
            }

            window.showToast(`Support Case #${res.case_number} created successfully!`, 'success');
            window.closeManualCaseModal();

            if (andOpenCall) {
                // Open call completion workflow right away!
                setTimeout(() => {
                    window.location.href = `call_completion.html?case_id=${res.case_id}`;
                }, 800);
            } else {
                // Refresh dashboard or orders delivered table if on that page
                if (typeof window.loadDashboardData === 'function') window.loadDashboardData();
                if (typeof window.loadCases === 'function') window.loadCases();
                if (typeof window.loadDeliveredOrders === 'function') window.loadDeliveredOrders();
            }

        } catch (err) {
            window.showToast(err.message || 'Error creating manual case', 'error');
        } finally {
            btnSave.disabled = false;
            btnSave.innerHTML = originalHtml;
        }
    }

    // ── Helper: Escape HTML ──
    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // ── 8B. Universal Edit Customer Details & Notes Modal ──
    let editCustomerSuccessCallback = null;
    let cachedStaffList = null;

    window.openEditCustomerModal = async function (caseId, onSuccessCallback) {
        if (!caseId) {
            window.showToast('Invalid case ID', 'error');
            return;
        }

        editCustomerSuccessCallback = onSuccessCallback || null;

        let modal = document.getElementById('editCustomerModal');
        if (!modal) {
            injectEditCustomerModal();
            modal = document.getElementById('editCustomerModal');
        }

        // Show modal with loading state
        modal.classList.add('active');
        modal.style.display = 'flex';
        modal.style.opacity = '1';
        modal.style.pointerEvents = 'auto';
        modal.style.visibility = 'visible';

        const form = document.getElementById('editCustomerForm');
        if (form) form.style.opacity = '0.5';

        try {
            // Load case details
            const data = await window.supportFetch(`/cases/${caseId}`);
            if (!data || !data.success || !data.case) {
                window.showToast('Failed to load customer details', 'error');
                window.closeEditCustomerModal();
                return;
            }

            const c = data.case;

            // Load staff roster if not cached
            if (!cachedStaffList) {
                try {
                    const settingsData = await window.supportFetch('/settings');
                    if (settingsData && settingsData.success && Array.isArray(settingsData.staff)) {
                        cachedStaffList = settingsData.staff;
                    }
                } catch (e) {
                    console.warn('Could not fetch staff list for modal', e);
                }
            }

            // Populate staff dropdown
            const assignedSelect = document.getElementById('ecAssigned');
            if (assignedSelect) {
                let opts = '<option value="">Unassigned</option>';
                if (cachedStaffList && cachedStaffList.length > 0) {
                    cachedStaffList.forEach(u => {
                        const sel = (c.assigned_to == u.user_id) ? 'selected' : '';
                        opts += `<option value="${u.user_id}" ${sel}>${escapeHtml(u.name)} (${escapeHtml(u.role_name || 'Executive')})</option>`;
                    });
                } else if (c.assigned_name) {
                    opts += `<option value="${c.assigned_to}" selected>${escapeHtml(c.assigned_name)}</option>`;
                }
                assignedSelect.innerHTML = opts;
                if (c.assigned_to) assignedSelect.value = c.assigned_to;
            }

            // Populate inputs
            document.getElementById('ecCaseId').value = c.case_id;
            document.getElementById('ecCaseNum').textContent = c.case_number || `#${c.case_id}`;
            document.getElementById('ecCustCurrentName').textContent = c.customer_name || 'Customer';

            document.getElementById('ecName').value = c.customer_name || '';
            document.getElementById('ecPhone').value = c.customer_phone || '';
            document.getElementById('ecAddress').value = c.address || '';
            document.getElementById('ecCity').value = c.city || '';
            document.getElementById('ecDistrict').value = c.district || '';
            document.getElementById('ecState').value = c.state || '';
            document.getElementById('ecPincode').value = c.pincode || '';
            document.getElementById('ecProduct').value = c.product_summary || '';

            const statusSelect = document.getElementById('ecStatus');
            if (statusSelect) statusSelect.value = c.status || 'delivered';

            // Populate historical notes
            const notesContainer = document.getElementById('ecNotesHistory');
            const notes = data.notes || [];
            if (notesContainer) {
                if (notes.length === 0) {
                    notesContainer.innerHTML = '<div style="color:#94a3b8; font-style:italic;">No historical notes recorded for this case yet.</div>';
                } else {
                    notesContainer.innerHTML = notes.map(n => `
                        <div style="padding:0.4rem 0.6rem; background:white; border:1px solid #e2e8f0; border-radius:6px; margin-bottom:0.4rem;">
                            <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.75rem; color:#64748b; margin-bottom:0.2rem;">
                                <strong style="color:#0f172a;"><i class="fas fa-user-circle"></i> ${escapeHtml(n.author_name || 'Executive')}</strong>
                                <span>${window.formatDateTime(n.created_at)}</span>
                            </div>
                            <div style="color:#334155; font-size:0.8rem; line-height:1.35; white-space:pre-wrap;">${escapeHtml(n.note)}</div>
                        </div>
                    `).join('');
                }
            }

            // Reset new note textarea
            const newNoteInput = document.getElementById('ecNewNote');
            if (newNoteInput) newNoteInput.value = '';

            if (form) form.style.opacity = '1';

        } catch (err) {
            console.error('Error opening edit customer modal:', err);
            window.showToast('Error loading customer case', 'error');
            window.closeEditCustomerModal();
        }
    };

    window.closeEditCustomerModal = function () {
        const modal = document.getElementById('editCustomerModal');
        if (modal) {
            modal.classList.remove('active');
            modal.style.display = 'none';
            modal.style.opacity = '0';
            modal.style.pointerEvents = 'none';
            modal.style.visibility = 'hidden';
        }
    };

    function injectEditCustomerModal() {
        const modalHtml = `
        <div id="editCustomerModal" class="modal-overlay" style="display:none; position:fixed; inset:0; width:100vw; height:100vh; background:rgba(15,23,42,0.65); backdrop-filter:blur(4px); -webkit-backdrop-filter:blur(4px); z-index:999999; align-items:center; justify-content:center; padding:1.5rem;">
            <div class="modal-box" style="background:white; border-radius:14px; max-width:760px; width:100%; max-height:92vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
                <!-- Header -->
                <div class="modal-header" style="padding:1.15rem 1.5rem; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; background:#f8fafc;">
                    <div>
                        <h3 style="font-size:1.15rem; font-weight:800; color:#0f172a; margin:0; display:flex; align-items:center; gap:0.5rem;">
                            <i class="fas fa-user-edit" style="color:var(--support-primary, #2563eb);"></i> Edit Customer Details & Notes
                        </h3>
                        <p style="font-size:0.8rem; color:#64748b; margin:0.25rem 0 0 0;">
                            Case <strong id="ecCaseNum" style="color:#0f172a;">-</strong> • <span id="ecCustCurrentName" style="color:#0284c7; font-weight:600;">-</span>
                        </p>
                    </div>
                    <button type="button" onclick="window.closeEditCustomerModal()" style="border:none; background:transparent; font-size:1.2rem; color:#94a3b8; cursor:pointer;" title="Close">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <!-- Form Body -->
                <div class="modal-body" style="padding:1.5rem; overflow-y:auto; flex:1;">
                    <form id="editCustomerForm">
                        <input type="hidden" id="ecCaseId">

                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:1.25rem;">
                            <!-- Left Column: Customer & Delivery Info -->
                            <div style="display:flex; flex-direction:column; gap:0.9rem;">
                                <div style="font-size:0.8rem; font-weight:800; color:#0369a1; text-transform:uppercase; letter-spacing:0.5px; border-bottom:1px solid #e0f2fe; padding-bottom:0.35rem; display:flex; align-items:center; gap:0.4rem;">
                                    <i class="fas fa-id-card"></i> Customer Information
                                </div>

                                <div>
                                    <label style="display:block; font-size:0.8rem; font-weight:700; color:#334155; margin-bottom:0.3rem;">
                                        Customer Full Name <span style="color:#ef4444;">*</span>
                                    </label>
                                    <input type="text" id="ecName" required class="form-control" placeholder="Customer Name" style="width:100%; padding:0.6rem 0.8rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.875rem;">
                                </div>

                                <div>
                                    <label style="display:block; font-size:0.8rem; font-weight:700; color:#334155; margin-bottom:0.3rem;">
                                        Mobile / Phone Number <span style="color:#ef4444;">*</span>
                                    </label>
                                    <input type="tel" id="ecPhone" required class="form-control" placeholder="10-digit Mobile Number" style="width:100%; padding:0.6rem 0.8rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.875rem;">
                                </div>

                                <div>
                                    <label style="display:block; font-size:0.8rem; font-weight:700; color:#334155; margin-bottom:0.3rem;">
                                        Delivery Address
                                    </label>
                                    <textarea id="ecAddress" rows="2" class="form-control" placeholder="Street, landmark, village..." style="width:100%; padding:0.6rem 0.8rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; resize:vertical; font-family:inherit;"></textarea>
                                </div>

                                <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem;">
                                    <div>
                                        <label style="display:block; font-size:0.75rem; font-weight:700; color:#334155; margin-bottom:0.25rem;">City / Taluk</label>
                                        <input type="text" id="ecCity" class="form-control" placeholder="City" style="width:100%; padding:0.55rem 0.75rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.825rem;">
                                    </div>
                                    <div>
                                        <label style="display:block; font-size:0.75rem; font-weight:700; color:#334155; margin-bottom:0.25rem;">District</label>
                                        <input type="text" id="ecDistrict" class="form-control" placeholder="District" style="width:100%; padding:0.55rem 0.75rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.825rem;">
                                    </div>
                                </div>

                                <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem;">
                                    <div>
                                        <label style="display:block; font-size:0.75rem; font-weight:700; color:#334155; margin-bottom:0.25rem;">State</label>
                                        <input type="text" id="ecState" class="form-control" placeholder="State" style="width:100%; padding:0.55rem 0.75rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.825rem;">
                                    </div>
                                    <div>
                                        <label style="display:block; font-size:0.75rem; font-weight:700; color:#334155; margin-bottom:0.25rem;">PIN Code</label>
                                        <input type="text" id="ecPincode" class="form-control" placeholder="PIN Code" style="width:100%; padding:0.55rem 0.75rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.825rem;">
                                    </div>
                                </div>

                                <div>
                                    <label style="display:block; font-size:0.8rem; font-weight:700; color:#334155; margin-bottom:0.3rem;">
                                        Product Summary
                                    </label>
                                    <input type="text" id="ecProduct" class="form-control" placeholder="Delivered Machine or Accessories" style="width:100%; padding:0.6rem 0.8rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;">
                                </div>
                            </div>

                            <!-- Right Column: Status, Staff & Notes -->
                            <div style="display:flex; flex-direction:column; gap:0.9rem;">
                                <div style="font-size:0.8rem; font-weight:800; color:#b45309; text-transform:uppercase; letter-spacing:0.5px; border-bottom:1px solid #fef3c7; padding-bottom:0.35rem; display:flex; align-items:center; gap:0.4rem;">
                                    <i class="fas fa-tasks"></i> Case Assignment & Notes
                                </div>

                                <div>
                                    <label style="display:block; font-size:0.8rem; font-weight:700; color:#334155; margin-bottom:0.3rem;">
                                        Assigned Support Executive
                                    </label>
                                    <select id="ecAssigned" class="form-control" style="width:100%; padding:0.6rem 0.8rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; background:white;">
                                        <option value="">Unassigned</option>
                                    </select>
                                </div>

                                <div>
                                    <label style="display:block; font-size:0.8rem; font-weight:700; color:#334155; margin-bottom:0.3rem;">
                                        Support Status
                                    </label>
                                    <select id="ecStatus" class="form-control" style="width:100%; padding:0.6rem 0.8rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; background:white;">
                                        <option value="delivered">DELIVERED (Awaiting initial call)</option>
                                        <option value="pending_contact">PENDING CONTACT (Call attempted)</option>
                                        <option value="contacted">CONTACTED (Follow-up scheduled)</option>
                                        <option value="guidance_in_progress">GUIDANCE IN PROGRESS</option>
                                        <option value="completed">COMPLETED (Installation finished)</option>
                                        <option value="cancelled">CANCELLED</option>
                                    </select>
                                </div>

                                <div>
                                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.3rem;">
                                        <label style="font-size:0.8rem; font-weight:700; color:#334155;">
                                            <i class="fas fa-history" style="color:#64748b;"></i> Past Notes & Remarks
                                        </label>
                                    </div>
                                    <div id="ecNotesHistory" style="max-height:140px; overflow-y:auto; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:0.6rem; font-size:0.8rem;">
                                        <span style="color:#94a3b8;">Loading notes...</span>
                                    </div>
                                </div>

                                <div>
                                    <label style="display:block; font-size:0.8rem; font-weight:700; color:#334155; margin-bottom:0.3rem;">
                                        <i class="fas fa-sticky-note" style="color:#f59e0b;"></i> Add Note / Remarks
                                    </label>
                                    <textarea id="ecNewNote" rows="3" class="form-control" placeholder="Enter customer remarks, installation details, follow-up notes, or special instructions..." style="width:100%; padding:0.6rem 0.8rem; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; resize:vertical; font-family:inherit;"></textarea>
                                </div>
                            </div>
                        </div>

                        <!-- Footer Actions -->
                        <div style="display:flex; justify-content:flex-end; gap:0.75rem; margin-top:1.5rem; padding-top:1rem; border-top:1px solid #e2e8f0;">
                            <button type="button" onclick="window.closeEditCustomerModal()" class="btn btn-outline" style="padding:0.6rem 1.25rem;">
                                Cancel
                            </button>
                            <button type="submit" id="btnSaveEditCustomer" class="btn btn-primary" style="padding:0.6rem 1.5rem; display:inline-flex; align-items:center; gap:0.4rem; font-weight:700;">
                                <i class="fas fa-check"></i> Save Changes
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);

        const modalEl = document.getElementById('editCustomerModal');
        modalEl.addEventListener('click', (e) => {
            if (e.target === modalEl) window.closeEditCustomerModal();
        });

        document.getElementById('editCustomerForm').addEventListener('submit', handleSaveEditCustomer);
    }

    async function handleSaveEditCustomer(e) {
        e.preventDefault();
        const caseId = document.getElementById('ecCaseId').value;
        const btnSave = document.getElementById('btnSaveEditCustomer');
        const originalHtml = btnSave.innerHTML;

        const payload = {
            customer_name: document.getElementById('ecName').value.trim(),
            customer_phone: document.getElementById('ecPhone').value.trim(),
            address: document.getElementById('ecAddress').value.trim(),
            city: document.getElementById('ecCity').value.trim(),
            district: document.getElementById('ecDistrict').value.trim(),
            state: document.getElementById('ecState').value.trim(),
            pincode: document.getElementById('ecPincode').value.trim(),
            product_summary: document.getElementById('ecProduct').value.trim(),
            assigned_to: document.getElementById('ecAssigned').value || null,
            status: document.getElementById('ecStatus').value || 'delivered',
            notes: document.getElementById('ecNewNote').value.trim()
        };

        btnSave.disabled = true;
        btnSave.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

        try {
            const res = await window.supportFetch(`/cases/${caseId}`, {
                method: 'PUT',
                body: JSON.stringify(payload)
            });

            if (!res || !res.success) {
                throw new Error((res && res.message) || 'Failed to update customer details');
            }

            window.showToast('Customer details & notes updated successfully!', 'success');
            window.closeEditCustomerModal();

            if (typeof editCustomerSuccessCallback === 'function') {
                editCustomerSuccessCallback(res.case);
            }

            // Trigger global refresh functions if present
            if (typeof window.loadDashboardData === 'function') window.loadDashboardData();
            if (typeof window.loadCases === 'function') window.loadCases();
            if (typeof window.loadDeliveredOrders === 'function') window.loadDeliveredOrders();
            if (typeof window.loadInProgress === 'function') window.loadInProgress();
            if (typeof window.loadFollowups === 'function') window.loadFollowups();
            if (typeof window.loadCompletedCases === 'function') window.loadCompletedCases();
            if (typeof window.loadCaseDetails === 'function') window.loadCaseDetails();

        } catch (err) {
            console.error('Error saving customer edits:', err);
            window.showToast(err.message || 'Failed to save customer edits', 'error');
        } finally {
            btnSave.disabled = false;
            btnSave.innerHTML = originalHtml;
        }
    }

    // 9. Notifications & Event Wire-Up
    window.initSupportNotifications = async function () {
        try {
            const notifBadge = document.getElementById('notifCountBadge') || document.getElementById('notifBadge');
            if (!notifBadge) return;
            const data = await window.supportFetch('/notifications');
            if (data && data.success && Array.isArray(data.notifications)) {
                const unread = data.notifications.filter(n => !n.is_read).length;
                notifBadge.textContent = unread;
                notifBadge.style.display = unread > 0 ? 'inline-flex' : 'none';
            }
        } catch (e) {
            // Silently handle
        }
    };


    // 10. Mobile Responsive Drawer & Navigation
    function initSupportMobileNav() {
        if (document.getElementById('supportMobileTopbar')) return;

        const supportMain = document.querySelector('.support-main');
        if (!supportMain) return;

        // Build native-feeling sticky mobile topbar
        const topbar = document.createElement('div');
        topbar.id = 'supportMobileTopbar';
        topbar.className = 'support-mobile-topbar';

        const currentPath = window.location.pathname.toLowerCase();
        const isJobCards = currentPath.includes('job_card');
        const isDashboard = currentPath.includes('dashboard');

        topbar.innerHTML = `
            <div class="support-mobile-left">
                <button type="button" class="support-mobile-hamburger" id="supportMobileHamburger" aria-label="Open CRM Menu">
                    <i class="fas fa-bars"></i>
                </button>
                <div class="support-mobile-brand">
                    <img src="../../assets/logo.png" alt="SGB Agro" class="support-mobile-logo" onerror="this.style.display='none'">
                    <div>
                        <span class="support-mobile-brand-name">SGB CRM</span>
                        <span class="support-mobile-brand-badge">SUPPORT</span>
                    </div>
                </div>
            </div>
            <div class="support-mobile-right">
                ${!isDashboard ? `
                    <a href="dashboard.html" class="support-mobile-quick-btn" title="Dashboard">
                        <i class="fas fa-home"></i>
                    </a>
                ` : ''}
                ${!isJobCards ? `
                    <a href="job_cards.html" class="support-mobile-quick-btn" title="Job Cards">
                        <i class="fas fa-tools"></i>
                    </a>
                ` : ''}
                <button type="button" class="support-mobile-quick-btn" id="supportMobileNewCaseBtn" title="New Case / Call" onclick="if(typeof window.openManualCaseModal==='function') window.openManualCaseModal();">
                    <i class="fas fa-plus"></i>
                </button>
            </div>
        `;

        supportMain.prepend(topbar);

        // Backdrop
        let backdrop = document.getElementById('supportMobileBackdrop');
        if (!backdrop) {
            backdrop = document.createElement('div');
            backdrop.id = 'supportMobileBackdrop';
            backdrop.className = 'support-mobile-backdrop';
            document.body.appendChild(backdrop);
        }

        const sidebarContainer = document.getElementById('sidebar-container');
        const hamburgerBtn = document.getElementById('supportMobileHamburger');

        const toggleDrawer = (open) => {
            if (!sidebarContainer) return;
            const isOpen = typeof open === 'boolean' ? open : !sidebarContainer.classList.contains('mobile-open');
            if (isOpen) {
                sidebarContainer.classList.add('mobile-open');
                sidebarContainer.classList.add('mobile-active');
                backdrop.classList.add('active');
                const sb = document.querySelector('.sidebar');
                if (sb) sb.classList.add('mobile-active');
                document.body.style.overflow = 'hidden';
            } else {
                sidebarContainer.classList.remove('mobile-open');
                sidebarContainer.classList.remove('mobile-active');
                backdrop.classList.remove('active');
                const sb = document.querySelector('.sidebar');
                if (sb) sb.classList.remove('mobile-active');
                document.body.style.overflow = '';
            }
        };

        if (hamburgerBtn) {
            hamburgerBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleDrawer();
            });
        }

        backdrop.addEventListener('click', () => toggleDrawer(false));

        // Inject close button inside sidebar once injected
        const ensureSidebarCloseBtn = () => {
            const logo = document.querySelector('#sidebar-container .sidebar-logo');
            if (logo && !logo.querySelector('.sidebar-close-btn')) {
                const closeBtn = document.createElement('button');
                closeBtn.type = 'button';
                closeBtn.className = 'sidebar-close-btn';
                closeBtn.setAttribute('aria-label', 'Close menu');
                closeBtn.innerHTML = '<i class="fas fa-times"></i>';
                closeBtn.onclick = (e) => {
                    e.stopPropagation();
                    toggleDrawer(false);
                };
                logo.appendChild(closeBtn);
            }
        };

        ensureSidebarCloseBtn();
        if (sidebarContainer) {
            const observer = new MutationObserver(() => ensureSidebarCloseBtn());
            observer.observe(sidebarContainer, { childList: true, subtree: true });
        }

        // Close drawer when any sidebar link is clicked on mobile
        document.addEventListener('click', (e) => {
            const navLink = e.target.closest('#sidebar-container .nav-link, #sidebar-container a');
            if (navLink && window.innerWidth <= 768) {
                toggleDrawer(false);
            }
        });

        // Close on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && sidebarContainer && sidebarContainer.classList.contains('mobile-open')) {
                toggleDrawer(false);
            }
        });

        // Close on window resize if larger than tablet
        window.addEventListener('resize', () => {
            if (window.innerWidth > 768 && sidebarContainer && sidebarContainer.classList.contains('mobile-open')) {
                toggleDrawer(false);
            }
        });

        // Hook global toggleMobileSidebar if components.js invokes it
        const origToggle = window.toggleMobileSidebar;
        window.toggleMobileSidebar = () => {
            if (typeof origToggle === 'function') {
                try { origToggle(); } catch (err) {}
            }
            toggleDrawer();
        };
    }

    // 11. Support Header & Topbar User Profile Safeguard
    window.ensureSupportUserProfile = function () {
        const profileSec = document.querySelector('.topbar .profile-section') || document.querySelector('.profile-section');
        if (!profileSec) return;

        const user = (typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : null) || {};
        const userName = user.name || user.username || 'support';
        const initial = userName.charAt(0).toUpperCase();

        const nameEl = profileSec.querySelector('#profileName, .profile-name');
        if (nameEl && (!nameEl.textContent || nameEl.textContent === 'admin' || nameEl.textContent === 'support')) {
            nameEl.textContent = userName;
        }
        const avatarEl = profileSec.querySelector('.avatar');
        if (avatarEl && !avatarEl.querySelector('img') && !avatarEl.querySelector('span')) {
            if (user.avatar_url) {
                avatarEl.innerHTML = `<img src="${user.avatar_url}" alt="${userName}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
            } else {
                avatarEl.innerHTML = `<span style="font-weight:700;font-size:0.9rem;">${initial}</span>`;
            }
        }

        if (!profileSec.dataset.profileBound) {
            profileSec.dataset.profileBound = 'true';
            profileSec.style.cursor = 'pointer';
            profileSec.addEventListener('click', (e) => {
                if (e.target.closest('.notif-bell') || e.target.closest('.notif-envelope') || e.target.closest('#topbarDialerBtn')) {
                    return;
                }
                window.location.href = `${window.ROOT_PATH || '../../'}modules/admin/profile.html`;
            });
        }
    };

    // 12. Topbar Search Helper for Customer Support
    function initSupportTopbarSearch() {
        const topSearch = document.getElementById('topNavSearch') || document.getElementById('topNavSupportSearch');
        if (!topSearch || topSearch.dataset.boundSearch) return;
        topSearch.dataset.boundSearch = 'true';

        topSearch.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const term = topSearch.value.trim();
                const currentSearchInput = document.getElementById('searchInput');
                if (currentSearchInput) {
                    currentSearchInput.value = term;
                    currentSearchInput.dispatchEvent(new Event('input', { bubbles: true }));
                    if (typeof window.filterOrders === 'function') window.filterOrders();
                    if (typeof window.loadCases === 'function') window.loadCases();
                } else {
                    window.location.href = `dashboard.html?search=${encodeURIComponent(term)}`;
                }
            }
        });
    }

    // Support Notification Click Delegation
    document.addEventListener('click', (e) => {
        const bell = e.target.closest('.notif-bell');
        if (bell && typeof window.openNotificationsModal === 'function') {
            e.stopPropagation();
            window.openNotificationsModal();
        }
    });

    // 13. Initializer Wire-Up
    const initAll = () => {
        initSupportMobileNav();
        initSupportTopbarSearch();

        if (typeof window.ensureSupportUserProfile === 'function') {
            window.ensureSupportUserProfile();
        }

        if (typeof window.initSupportNotifications === 'function') {
            window.initSupportNotifications();
        }

        // Auto-wire any buttons intended to trigger the manual case modal
        document.querySelectorAll('#btnOpenManualCase, #btnOpenManualCaseModal, [data-action="open-manual-case"]').forEach(btn => {
            if (btn.dataset.manualCaseBound) return;
            btn.dataset.manualCaseBound = 'true';
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                if (typeof window.openManualCaseModal === 'function') {
                    window.openManualCaseModal();
                }
            });
        });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAll);
    } else {
        initAll();
    }

    /**
     * Detects whether a File object or stored media URL/filename represents a video.
     */
    window.isSupportVideoFile = function (fileOrUrl, fallbackName = '') {
        if (fileOrUrl && typeof fileOrUrl === 'object' && typeof fileOrUrl.type === 'string') {
            if (fileOrUrl.type.toLowerCase().startsWith('video/')) return true;
        }
        const target = typeof fileOrUrl === 'string'
            ? fileOrUrl
            : ((fileOrUrl && fileOrUrl.name) || fallbackName || '');
        const clean = String(target || fallbackName || '').split('?')[0].split('#')[0].toLowerCase();
        return /\.(mp4|mov|webm|avi|mkv|m4v|3gp)$/.test(clean);
    };

    window.SUPPORT_MEDIA_MAX_MB = 550;
    window.SUPPORT_MEDIA_MAX_BYTES = 550 * 1024 * 1024;

    window.isSupportMediaFile = function (file) {
        if (!file) return false;
        const mime = (file.type || '').toLowerCase();
        if (mime.startsWith('image/') || mime.startsWith('video/')) return true;
        const name = (file.name || '').toLowerCase();
        return /\.(jpg|jpeg|png|webp|gif|bmp|heic|mp4|mov|webm|avi|mkv|m4v|3gp)$/.test(name);
    };

    window.validateSupportMediaFile = function (file) {
        if (!window.isSupportMediaFile(file)) {
            return { ok: false, reason: `Skipped "${file.name}": Only images and videos are allowed.` };
        }
        if (file.size > window.SUPPORT_MEDIA_MAX_BYTES) {
            return { ok: false, reason: `Skipped "${file.name}": File is too large to process.` };
        }
        return { ok: true };
    };

    /**
     * Seamless client-side image compression: reduces large high-resolution photos
     * to a crisp, optimized web image (max 2048px, JPEG 0.82) before upload.
     */
    window.compressSupportImageIfNeeded = async function (file) {
        if (!file || !file.type || !file.type.startsWith('image/')) {
            return file;
        }
        // If image is already smaller than 1.5MB and not a raw/heic format, keep as-is
        if (file.size <= 1.5 * 1024 * 1024 && !file.type.includes('heic')) {
            return file;
        }

        return new Promise((resolve) => {
            const img = new Image();
            const objectUrl = URL.createObjectURL(file);
            img.onload = () => {
                URL.revokeObjectURL(objectUrl);
                const maxDim = 2048;
                let { width, height } = img;
                if (!width || !height) return resolve(file);

                if (width > maxDim || height > maxDim) {
                    if (width > height) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                    } else {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                    }
                }

                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);

                    canvas.toBlob((blob) => {
                        if (blob && blob.size < file.size) {
                            const newName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
                            const compressedFile = new File([blob], newName, {
                                type: 'image/jpeg',
                                lastModified: Date.now()
                            });
                            resolve(compressedFile);
                        } else {
                            resolve(file);
                        }
                    }, 'image/jpeg', 0.82);
                } catch (drawErr) {
                    console.warn('Canvas compress warn:', drawErr);
                    resolve(file);
                }
            };
            img.onerror = () => {
                URL.revokeObjectURL(objectUrl);
                resolve(file);
            };
            img.src = objectUrl;
        });
    };

})();

