/**
 * Zoho Books Style Payments Received Module
 */
let zpMetaCache = null;
let zpCustomersCache = [];
let zpCurrentMode = 'invoice_payment';
let zpUnpaidInvoices = [];

function getAuthHeaders() {
    const token = localStorage.getItem('token');
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };
}

async function loadZohoPaymentsReceived() {
    const tbody = document.getElementById('zohoPaymentsBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:2rem;">Loading payments...</td></tr>';

    try {
        const res = await fetch(`${API_URL}/billing/payments-received`, { headers: getAuthHeaders() });
        const data = await res.json();
        if (!data.success) throw new Error(data.message || 'Failed to load payments');

        if (!data.payments || data.payments.length === 0) {
            tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:2.5rem; color:#64748b;">No payments recorded yet. Click <b>+ New Payment</b> or <b>Sync Zoho</b>.</td></tr>';
            return;
        }

        tbody.innerHTML = data.payments.map(p => {
            const dateStr = p.payment_date ? new Date(p.payment_date).toLocaleDateString('en-IN') : '-';
            const typeLabel = p.payment_type === 'customer_advance' ? 'Advance' : 'Invoice';
            const statusClass = p.status === 'paid' ? 'status-paid' : 'status-draft';
            const syncBadge = p.sync_status === 'failed'
                ? `<span class="status-badge status-failed" title="${p.sync_error || 'Sync failed'}">Sync Failed</span>`
                : (p.zoho_payment_id ? '<i class="fa-solid fa-cloud-check" style="color:#16a34a;" title="Synced with Zoho Books"></i>' : '');

            return `
                <tr>
                    <td>${dateStr}</td>
                    <td style="font-weight:700;">${p.payment_number || '-'}</td>
                    <td><span style="font-size:0.75rem; background:#e0f2fe; color:#0369a1; padding:2px 8px; border-radius:4px; font-weight:600;">${typeLabel}</span></td>
                    <td style="font-weight:600;">${p.customer_name || '-'}</td>
                    <td>${p.payment_mode || '-'}</td>
                    <td>${p.reference_number || '-'}</td>
                    <td style="font-weight:700;">₹ ${parseFloat(p.amount || 0).toFixed(2)}</td>
                    <td style="color:${parseFloat(p.amount_in_excess) > 0 ? '#b91c1c' : '#64748b'};">₹ ${parseFloat(p.amount_in_excess || 0).toFixed(2)}</td>
                    <td><span class="status-badge ${statusClass}">${p.status}</span> ${syncBadge}</td>
                    <td>
                        <button class="btn-billing secondary" style="padding:0.3rem 0.6rem; font-size:0.75rem;" onclick="editZohoPayment(${p.id})"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn-billing secondary" style="padding:0.3rem 0.6rem; font-size:0.75rem; color:#dc2626;" onclick="deleteZohoPayment(${p.id})"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:2rem; color:#dc2626;">${err.message}</td></tr>`;
    }
}

async function ensureMetaAndCustomersLoaded() {
    if (!zpMetaCache) {
        const res = await fetch(`${API_URL}/billing/payments-received/meta`, { headers: getAuthHeaders() });
        const data = await res.json();
        if (data.success) {
            zpMetaCache = data;
            const modeSel = document.getElementById('zpPaymentMode');
            modeSel.innerHTML = (data.paymentModes || []).map(m => `<option value="${m}">${m}</option>`).join('');

            const depSel = document.getElementById('zpDepositTo');
            depSel.innerHTML = (data.depositAccounts || []).map(a => `<option value="${a.account_id}">${a.account_name}</option>`).join('');

            const tdsSel = document.getElementById('zpTdsAccount');
            tdsSel.innerHTML = (data.tdsAccounts || []).map(a => `<option value="${a.account_id}">${a.account_name}</option>`).join('') || '<option value="">TDS Payable</option>';
        }
    }

    if (zpCustomersCache.length === 0) {
        const res = await fetch(`${API_URL}/billing/customers?per_page=200`, { headers: getAuthHeaders() });
        const data = await res.json();
        zpCustomersCache = data.customers || data.contacts || [];
    }
    renderCustomerDropdownList(zpCustomersCache);
}

let zpCustomerSearchTimer = null;

function toggleCustomerDropdown() {
    const dd = document.getElementById('zpCustomerDropdown');
    const trig = document.getElementById('zpCustomerTrigger');
    const isOpen = dd.classList.contains('open');
    dd.classList.toggle('open', !isOpen);
    trig.classList.toggle('open', !isOpen);
    if (!isOpen) {
        const searchInput = document.getElementById('zpCustomerSearch');
        searchInput.value = '';
        renderCustomerDropdownList(zpCustomersCache);
        setTimeout(() => searchInput.focus(), 50);
    }
}

function renderCustomerDropdownList(list) {
    const container = document.getElementById('zpCustomerList');
    const selectedId = document.getElementById('zpCustomer').value;
    if (!list || list.length === 0) {
        container.innerHTML = '<div style="padding:1rem; text-align:center; color:#64748b; font-size:0.82rem;">No matching customers found.</div>';
        return;
    }
    container.innerHTML = list.map(c => {
        const id = String(c.contact_id || c.id || '');
        const name = c.contact_name || c.customer_name || c.name || 'Unnamed';
        const sub = c.company_name || c.phone || c.mobile || '';
        const initial = name.charAt(0).toUpperCase();
        const isSel = selectedId === id;
        return `
            <div class="zoho-cust-item ${isSel ? 'selected' : ''}" onclick="selectZohoCustomer('${escapeHtml(id)}', '${escapeHtml(name)}')">
                <div class="zoho-cust-avatar">${escapeHtml(initial)}</div>
                <div style="flex:1; min-width:0;">
                    <div style="font-size:0.85rem; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(name)}</div>
                    ${sub ? `<div class="zoho-cust-sub"><i class="fa-regular fa-building"></i> ${escapeHtml(sub)}</div>` : ''}
                </div>
                ${isSel ? '<i class="fa-solid fa-check" style="color:var(--zoho-blue); font-size:0.85rem;"></i>' : ''}
            </div>
        `;
    }).join('');
}

function filterCustomerDropdown(query) {
    const term = (query || '').toLowerCase().trim();
    const localMatches = zpCustomersCache.filter(c => {
        const name = (c.contact_name || c.customer_name || c.name || '').toLowerCase();
        const sub = (c.company_name || c.phone || c.mobile || '').toLowerCase();
        return name.includes(term) || sub.includes(term);
    });
    renderCustomerDropdownList(localMatches);

    // Debounced live search against Zoho + CRM backend for newly created customers
    clearTimeout(zpCustomerSearchTimer);
    if (term.length >= 2) {
        zpCustomerSearchTimer = setTimeout(async () => {
            try {
                const res = await fetch(`${API_URL}/billing/sales-orders/customers/search?q=${encodeURIComponent(term)}`, { headers: getAuthHeaders() });
                const data = await res.json();
                const remote = data.customers || [];
                if (remote.length > 0) {
                    const existingIds = new Set(zpCustomersCache.map(x => String(x.contact_id || x.id)));
                    remote.forEach(r => {
                        const rid = String(r.contact_id || r.id || '');
                        if (rid && !existingIds.has(rid)) zpCustomersCache.push(r);
                    });
                    renderCustomerDropdownList(remote);
                }
            } catch (e) { /* silent fallback to local */ }
        }, 250);
    }
}

function selectZohoCustomer(id, name) {
    document.getElementById('zpCustomer').value = id;
    const lbl = document.getElementById('zpCustomerLabel');
    lbl.innerText = name;
    lbl.style.color = '#0f172a';
    document.getElementById('zpCustomerDropdown').classList.remove('open');
    document.getElementById('zpCustomerTrigger').classList.remove('open');
    onZohoCustomerChange();
}

document.addEventListener('click', (e) => {
    const picker = document.getElementById('zpCustomerPicker');
    if (picker && !picker.contains(e.target)) {
        document.getElementById('zpCustomerDropdown')?.classList.remove('open');
        document.getElementById('zpCustomerTrigger')?.classList.remove('open');
    }
});

async function openNewPaymentDrawer() {
    document.getElementById('zohoPaymentOverlay').classList.add('open');
    document.getElementById('zohoPaymentForm').reset();
    document.getElementById('zpEditId').value = '';
    document.getElementById('zpCustomer').value = '';
    const lbl = document.getElementById('zpCustomerLabel');
    if (lbl) { lbl.innerText = 'Select Customer...'; lbl.style.color = '#64748b'; }
    document.getElementById('zpDate').value = new Date().toISOString().split('T')[0];
    document.getElementById('zpCustomerPill').style.display = 'none';
    toggleTdsFields(false);
    setPaymentFormMode('invoice_payment');

    await ensureMetaAndCustomersLoaded();
    if (zpMetaCache?.nextPaymentNumber) {
        document.getElementById('zpPaymentNumber').value = zpMetaCache.nextPaymentNumber;
    }
    zpUnpaidInvoices = [];
    renderUnpaidInvoicesTable();
    recalculatePaymentSummary();
}

function closePaymentDrawer() {
    document.getElementById('zohoPaymentOverlay').classList.remove('open');
}

function setPaymentFormMode(mode) {
    zpCurrentMode = mode;
    document.getElementById('modeTabInvoice').classList.toggle('active', mode === 'invoice_payment');
    document.getElementById('modeTabAdvance').classList.toggle('active', mode === 'customer_advance');
    document.getElementById('zpUnpaidInvoicesSection').style.display = mode === 'invoice_payment' ? 'block' : 'none';
    document.getElementById('zpPlaceOfSupplyRow').style.display = mode === 'customer_advance' ? 'grid' : 'none';
    recalculatePaymentSummary();
}

function toggleTdsFields(show) {
    document.getElementById('zpTdsFields').style.display = show ? 'block' : 'none';
}

async function refreshNextPaymentNumber() {
    zpMetaCache = null;
    await ensureMetaAndCustomersLoaded();
    if (zpMetaCache?.nextPaymentNumber) {
        document.getElementById('zpPaymentNumber').value = zpMetaCache.nextPaymentNumber;
    }
}

async function onZohoCustomerChange() {
    const customerId = document.getElementById('zpCustomer').value;
    const customerName = document.getElementById('zpCustomerLabel')?.innerText || '';
    const pill = document.getElementById('zpCustomerPill');

    if (customerId) {
        pill.style.display = 'flex';
        document.getElementById('zpCustomerPillName').innerText = customerName;
        await loadCustomerUnpaidInvoices();
    } else {
        pill.style.display = 'none';
        zpUnpaidInvoices = [];
        renderUnpaidInvoicesTable();
    }
}

async function loadCustomerUnpaidInvoices() {
    const customerId = document.getElementById('zpCustomer').value;
    if (!customerId) return;

    const dateFrom = document.getElementById('zpInvDateFrom').value;
    const dateTo = document.getElementById('zpInvDateTo').value;
    const tbody = document.getElementById('zpUnpaidInvoicesBody');
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:1.25rem;">Loading unpaid invoices...</td></tr>';

    try {
        const params = new URLSearchParams();
        if (dateFrom) params.append('dateFrom', dateFrom);
        if (dateTo) params.append('dateTo', dateTo);
        const res = await fetch(`${API_URL}/billing/payments-received/unpaid-invoices/${customerId}?${params.toString()}`, { headers: getAuthHeaders() });
        const data = await res.json();
        zpUnpaidInvoices = (data.invoices || []).map(inv => ({ ...inv, amount_applied: 0 }));
        renderUnpaidInvoicesTable();
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#dc2626; padding:1rem;">${err.message}</td></tr>`;
    }
}

function renderUnpaidInvoicesTable() {
    const tbody = document.getElementById('zpUnpaidInvoicesBody');
    if (!zpUnpaidInvoices || zpUnpaidInvoices.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#64748b; padding:1.5rem;">There are no unpaid invoices associated with this customer.</td></tr>';
        recalculatePaymentSummary();
        return;
    }

    tbody.innerHTML = zpUnpaidInvoices.map((inv, idx) => `
        <tr>
            <td>${inv.date || '-'}</td>
            <td style="font-weight:600;">${inv.invoice_number}</td>
            <td>₹ ${parseFloat(inv.total).toFixed(2)}</td>
            <td style="font-weight:600;">₹ ${parseFloat(inv.balance).toFixed(2)}</td>
            <td>${document.getElementById('zpDate').value || '-'}</td>
            <td style="text-align:right;">
                <div style="display:inline-flex; align-items:center; gap:0.4rem;">
                    <input type="number" step="0.01" min="0" max="${inv.balance}" class="zoho-input" style="width:110px; text-align:right;"
                        value="${inv.amount_applied || ''}" placeholder="0.00"
                        oninput="updateInvoiceApplied(${idx}, this.value)">
                    <button type="button" onclick="payInvoiceInFull(${idx})" style="background:none; border:none; color:var(--zoho-blue); font-size:0.75rem; cursor:pointer; font-weight:600;">Pay Full</button>
                </div>
            </td>
        </tr>
    `).join('');
    recalculatePaymentSummary();
}

function updateInvoiceApplied(idx, val) {
    zpUnpaidInvoices[idx].amount_applied = parseFloat(val) || 0;
    recalculatePaymentSummary();
}

function payInvoiceInFull(idx) {
    zpUnpaidInvoices[idx].amount_applied = parseFloat(zpUnpaidInvoices[idx].balance) || 0;
    renderUnpaidInvoicesTable();
}

function clearAppliedAmounts() {
    zpUnpaidInvoices.forEach(inv => { inv.amount_applied = 0; });
    renderUnpaidInvoicesTable();
}

function recalculatePaymentSummary() {
    const amountReceived = parseFloat(document.getElementById('zpAmount').value) || 0;
    const amountUsed = zpCurrentMode === 'invoice_payment'
        ? zpUnpaidInvoices.reduce((sum, inv) => sum + (parseFloat(inv.amount_applied) || 0), 0)
        : 0;
    const amountExcess = Math.max(0, amountReceived - amountUsed);

    document.getElementById('zpInvoicesTotal').innerText = amountUsed.toFixed(2);
    document.getElementById('sumAmountReceived').innerText = amountReceived.toFixed(2);
    document.getElementById('sumAmountUsed').innerText = amountUsed.toFixed(2);
    document.getElementById('sumAmountRefunded').innerText = '0.00';
    document.getElementById('sumAmountExcess').innerText = amountExcess.toFixed(2);
}

async function submitZohoPayment(status) {
    const customer_id = document.getElementById('zpCustomer').value;
    const customer_name = document.getElementById('zpCustomerLabel')?.innerText || '';
    const amount = parseFloat(document.getElementById('zpAmount').value) || 0;

    if (!customer_id) return alert('Please select a Customer Name');
    if (amount <= 0) return alert('Amount Received must be greater than 0');

    const depositSel = document.getElementById('zpDepositTo');
    const tdsYes = document.querySelector('input[name="zpTds"]:checked')?.value === '1';

    const payload = {
        customer_id,
        customer_name,
        payment_type: zpCurrentMode,
        status,
        amount,
        bank_charges: parseFloat(document.getElementById('zpBankCharges').value) || 0,
        payment_date: document.getElementById('zpDate').value,
        payment_number: document.getElementById('zpPaymentNumber').value,
        payment_mode: document.getElementById('zpPaymentMode').value,
        deposit_to_account_id: depositSel.value,
        deposit_to_account_name: depositSel.options[depositSel.selectedIndex]?.text || '',
        reference_number: document.getElementById('zpReference').value,
        advance_received: parseFloat(document.getElementById('zpAdvanceReceived').value) || 0,
        tds_deducted: tdsYes,
        tds_tax_account_id: tdsYes ? document.getElementById('zpTdsAccount').value : null,
        tds_amount: tdsYes ? (parseFloat(document.getElementById('zpTdsAmount').value) || 0) : 0,
        place_of_supply: document.getElementById('zpPlaceOfSupply').value,
        invoices: zpCurrentMode === 'invoice_payment' ? zpUnpaidInvoices.filter(i => i.amount_applied > 0) : [],
        notes: document.getElementById('zpNotes').value
    };

    const editId = document.getElementById('zpEditId').value;
    const url = editId ? `${API_URL}/billing/payments-received/${editId}` : `${API_URL}/billing/payments-received`;
    const method = editId ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, { method, headers: getAuthHeaders(), body: JSON.stringify(payload) });
        const data = await res.json();
        if (!data.success) throw new Error(data.message || 'Failed to save payment');

        if (data.sync_status === 'failed') {
            alert(`Saved locally, but Zoho sync failed: ${data.sync_error}`);
        }
        closePaymentDrawer();
        loadZohoPaymentsReceived();
    } catch (err) {
        alert('Error: ' + err.message);
    }
}

async function editZohoPayment(id) {
    await ensureMetaAndCustomersLoaded();
    const res = await fetch(`${API_URL}/billing/payments-received/${id}`, { headers: getAuthHeaders() });
    const data = await res.json();
    if (!data.success) return alert('Failed to load payment');

    const p = data.payment;
    document.getElementById('zohoPaymentOverlay').classList.add('open');
    document.getElementById('zpEditId').value = p.id;
    setPaymentFormMode(p.payment_type || 'invoice_payment');
    document.getElementById('zpCustomer').value = p.customer_id;
    document.getElementById('zpAmount').value = p.amount;
    document.getElementById('zpBankCharges').value = p.bank_charges || 0;
    document.getElementById('zpDate').value = p.payment_date ? p.payment_date.split('T')[0] : '';
    document.getElementById('zpPaymentNumber').value = p.payment_number || '';
    document.getElementById('zpPaymentMode').value = p.payment_mode || 'SBI Bank';
    document.getElementById('zpDepositTo').value = p.deposit_to_account_id || '';
    document.getElementById('zpReference').value = p.reference_number || '';
    document.getElementById('zpAdvanceReceived').value = p.advance_received || 0;
    document.getElementById('zpNotes').value = p.notes || '';
    recalculatePaymentSummary();
}

async function deleteZohoPayment(id) {
    if (!confirm('Delete this payment record? This will also delete it from Zoho Books if synced.')) return;
    const res = await fetch(`${API_URL}/billing/payments-received/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
    const data = await res.json();
    if (data.success) loadZohoPaymentsReceived();
    else alert(data.message || 'Delete failed');
}

async function syncPaymentsFromZoho() {
    try {
        const res = await fetch(`${API_URL}/billing/payments-received/sync`, { method: 'POST', headers: getAuthHeaders() });
        const data = await res.json();
        if (data.success) {
            alert(`Synced ${data.syncedCount} payments from Zoho Books.`);
            loadZohoPaymentsReceived();
        } else {
            alert('Sync failed: ' + data.message);
        }
    } catch (err) {
        alert('Sync error: ' + err.message);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    loadZohoPaymentsReceived();
});
