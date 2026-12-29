let bankAccountsCache = [];
let currentBankAccount = null;
let currentTxFilter = 'Status.Uncategorized';
let currentTransactionsCache = [];
let selectedTx = null;
let possibleMatchesCache = [];
let selectedMatchIds = new Set();
let currentTxDrawerTab = 'match';

function getAuthHeaders() {
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('token')}`
    };
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatINR(val) {
    const num = parseFloat(val) || 0;
    return '₹ ' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function loadBankAccounts() {
    const tbody = document.getElementById('bankAccountsBody');
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:2.5rem;">Loading Zoho bank accounts...</td></tr>';

    try {
        const res = await fetch(`${API_URL}/billing/banking/accounts`, { headers: getAuthHeaders() });
        const data = await res.json();
        if (!data.success) throw new Error(data.message || 'Failed to load bank accounts');

        bankAccountsCache = data.accounts || [];
        let cashTotal = 0;
        let bankTotal = 0;
        let uncatTotal = 0;

        bankAccountsCache.forEach(acc => {
            const bal = parseFloat(acc.balance || 0);
            if (acc.account_type === 'cash') cashTotal += bal;
            else bankTotal += bal;
            uncatTotal += parseInt(acc.uncategorized_transactions || 0, 10);
        });

        document.getElementById('sumCashInHand').innerText = formatINR(cashTotal);
        document.getElementById('sumBankBalance').innerText = formatINR(bankTotal);
        document.getElementById('sumUncategorized').innerText = uncatTotal;

        if (bankAccountsCache.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:2.5rem; color:#64748b;">No active bank accounts found in Zoho Books.</td></tr>';
            return;
        }

        tbody.innerHTML = bankAccountsCache.map(acc => {
            const uncat = parseInt(acc.uncategorized_transactions || 0, 10);
            const accNum = acc.account_number ? `xxxx${String(acc.account_number).slice(-4)}` : '';
            const updated = acc.last_sync_date ? ` | Updated on: ${acc.last_sync_date}` : '';
            return `
                <tr style="cursor:pointer;" onclick="openBankTransactions('${escapeHtml(acc.account_id)}')">
                    <td>
                        <div style="font-weight:700; color:#2563eb;">${escapeHtml(acc.account_name)}</div>
                        <div style="font-size:0.75rem; color:#64748b;">${escapeHtml(accNum)}${escapeHtml(updated)}</div>
                    </td>
                    <td>${uncat > 0 ? `<span style="color:#dc2626; font-weight:600;">${uncat} transactions</span>` : '-'}</td>
                    <td style="text-align:right; font-weight:600;">${formatINR(acc.bcy_balance ?? acc.bank_balance ?? 0)}</td>
                    <td style="text-align:right; font-weight:700;">${formatINR(acc.balance ?? 0)}</td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:2.5rem; color:#dc2626;">${escapeHtml(err.message)}</td></tr>`;
    }
}

function openBankTransactions(accountId) {
    currentBankAccount = bankAccountsCache.find(a => String(a.account_id) === String(accountId));
    if (!currentBankAccount) return;

    document.getElementById('accountsOverviewView').style.display = 'none';
    document.getElementById('bankTransactionsView').style.display = 'block';

    document.getElementById('txBankName').innerText = currentBankAccount.account_name;
    document.getElementById('txBankAccNum').innerText = `Account Number: ${currentBankAccount.account_number || '-'}`;
    document.getElementById('txZohoBal').innerText = formatINR(currentBankAccount.balance ?? 0);
    document.getElementById('txBankBal').innerText = formatINR(currentBankAccount.bcy_balance ?? currentBankAccount.bank_balance ?? 0);
    document.getElementById('txLastFeed').innerText = currentBankAccount.last_sync_date || '-';

    refreshCurrentBankTransactions();
}

function backToBankOverview() {
    document.getElementById('bankTransactionsView').style.display = 'none';
    document.getElementById('accountsOverviewView').style.display = 'block';
}

function switchTxFilter(filter) {
    currentTxFilter = filter;
    document.getElementById('txTabUncat').classList.toggle('active', filter === 'Status.Uncategorized');
    document.getElementById('txTabAll').classList.toggle('active', filter === 'Status.All');
    refreshCurrentBankTransactions();
}

async function refreshCurrentBankTransactions() {
    if (!currentBankAccount) return;
    const tbody = document.getElementById('bankTransactionsBody');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:2.5rem;">Fetching latest bank transactions...</td></tr>';

    try {
        const res = await fetch(
            `${API_URL}/billing/banking/accounts/${currentBankAccount.account_id}/transactions?filter_by=${encodeURIComponent(currentTxFilter)}`,
            { headers: getAuthHeaders() }
        );
        const data = await res.json();
        if (!data.success) throw new Error(data.message || 'Failed to load transactions');

        const txs = data.transactions || [];
        currentTransactionsCache = txs;
        if (txs.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:2.5rem; color:#64748b;">No transactions found for this filter.</td></tr>';
            return;
        }

        tbody.innerHTML = txs.map((tx, idx) => {
            const isCredit = tx.debit_or_credit === 'credit';
            return `
                <tr style="cursor:pointer;" onclick="openTxSidePanel(${idx})">
                    <td style="white-space:nowrap;">${escapeHtml(tx.date)}</td>
                    <td style="max-width:460px;">${escapeHtml(tx.description || tx.payee || '-')}</td>
                    <td style="text-align:right; font-weight:700; color:#16a34a;">${isCredit ? formatINR(tx.amount) : '-'}</td>
                    <td style="text-align:right; font-weight:700; color:#dc2626;">${!isCredit ? formatINR(tx.amount) : '-'}</td>
                    <td><span style="font-size:0.75rem; background:#f1f5f9; padding:2px 8px; border-radius:4px;">${escapeHtml(tx.status || 'uncategorized')}</span></td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:2.5rem; color:#dc2626;">${escapeHtml(err.message)}</td></tr>`;
    }
}

function filterBankView(query) {
    const term = (query || '').toLowerCase().trim();
    const isTx = document.getElementById('bankTransactionsView').style.display !== 'none';
    const selector = isTx ? '#bankTransactionsBody tr' : '#bankAccountsBody tr';
    document.querySelectorAll(selector).forEach(row => {
        row.style.display = row.innerText.toLowerCase().includes(term) ? '' : 'none';
    });
}

document.addEventListener('DOMContentLoaded', () => {
    loadBankAccounts();
});

async function openTxSidePanel(idx) {
    selectedTx = currentTransactionsCache[idx];
    if (!selectedTx || !currentBankAccount) return;

    selectedMatchIds.clear();
    document.getElementById('txSideOverlay').classList.add('open');
    document.getElementById('txSelectedSummary').innerHTML = `
        <div style="font-weight:700; color:#0f172a; margin-bottom:2px;">${escapeHtml(selectedTx.date)} — ${formatINR(selectedTx.amount)} (${escapeHtml(selectedTx.debit_or_credit || 'credit').toUpperCase()})</div>
        <div style="color:#475569;">${escapeHtml(selectedTx.description || selectedTx.payee || '-')}</div>
    `;

    document.getElementById('catTxType').value = '';
    document.getElementById('catSelectedLabel').innerText = 'Select Category';
    renderCategoryDynamicFields('');

    switchTxDrawerTab('match');
    await loadPossibleMatches();
}

function closeTxSidePanel() {
    document.getElementById('txSideOverlay').classList.remove('open');
}

function switchTxDrawerTab(tab) {
    currentTxDrawerTab = tab;
    const isMatch = tab === 'match';
    document.getElementById('txModeMatch').classList.toggle('active', isMatch);
    document.getElementById('txModeCat').classList.toggle('active', !isMatch);
    document.getElementById('txMatchTabBody').style.display = isMatch ? 'block' : 'none';
    document.getElementById('txCategorizeTabBody').style.display = isMatch ? 'none' : 'block';
    document.getElementById('btnTxPrimaryAction').innerText = isMatch ? 'Match' : 'Save & Categorize';
}

async function loadPossibleMatches() {
    const container = document.getElementById('txMatchesList');
    container.innerHTML = '<div style="text-align:center; padding:2rem; color:#64748b;">Loading possible matches...</div>';
    try {
        const res = await fetch(
            `${API_URL}/billing/banking/transactions/${selectedTx.transaction_id}/matches?account_id=${currentBankAccount.account_id}`,
            { headers: getAuthHeaders() }
        );
        const data = await res.json();
        possibleMatchesCache = data.matches || [];
        renderPossibleMatches();
    } catch (err) {
        container.innerHTML = `<div style="text-align:center; padding:2rem; color:#dc2626;">${escapeHtml(err.message)}</div>`;
    }
}

function renderPossibleMatches() {
    const container = document.getElementById('txMatchesList');
    if (!possibleMatchesCache || possibleMatchesCache.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding:2rem; color:#64748b;">No possible matches found. Use <b>Categorize Manually</b>.</div>';
        return;
    }

    container.innerHTML = possibleMatchesCache.map(m => {
        const id = String(m.transaction_id || m.invoice_id || m.payment_id);
        const isSel = selectedMatchIds.has(id);
        const typeLabel = m.transaction_type_formatted || m.transaction_type || 'Invoice';
        const refText = [m.customer_name || m.contact_name, m.reference_number ? `Ref # ${m.reference_number}` : '', m.transaction_number ? `Invoice#: ${m.transaction_number}` : ''].filter(Boolean).join(' | ');
        return `
            <div class="tx-match-card">
                <div>
                    <div style="font-weight:700; color:#0f172a; font-size:0.9rem;">${escapeHtml(typeLabel)} for ${formatINR(m.amount || m.total)}</div>
                    <div style="font-size:0.78rem; color:#64748b; margin-top:2px;">Dated ${escapeHtml(m.date || '-')}</div>
                    <div style="font-size:0.78rem; color:#475569; margin-top:2px;">${escapeHtml(refText)}</div>
                </div>
                <button type="button" class="tx-select-btn ${isSel ? 'selected' : ''}" onclick="toggleMatchSelection('${escapeHtml(id)}')">
                    <i class="fa-solid fa-check"></i> ${isSel ? 'Selected' : 'Select'}
                </button>
            </div>
        `;
    }).join('');
}

function toggleMatchSelection(id) {
    if (selectedMatchIds.has(id)) selectedMatchIds.delete(id);
    else selectedMatchIds.add(id);
    renderPossibleMatches();
}

function selectAllMatches() {
    possibleMatchesCache.forEach(m => selectedMatchIds.add(String(m.transaction_id || m.invoice_id || m.payment_id)));
    renderPossibleMatches();
}

const ZOHO_CATEGORIES = [
    { value: 'customer_advance', label: 'Customer Advance' },
    { value: 'customer_payment', label: 'Customer Payment' },
    { value: 'transfer_fund', label: 'Transfer From Another Account' },
    { value: 'interest_income', label: 'Interest Income' },
    { value: 'other_income', label: 'Other Income' },
    { value: 'expense_refund', label: 'Expense Refund' },
    { value: 'deposit_from_other_accounts', label: 'Deposit From Other Accounts' }
];

function toggleCatDropdown() {
    const dd = document.getElementById('catDropdown');
    const isOpen = dd.style.display === 'block';
    dd.style.display = isOpen ? 'none' : 'block';
    if (!isOpen) {
        document.getElementById('catSearchInput').value = '';
        renderCatOptions(ZOHO_CATEGORIES);
        setTimeout(() => document.getElementById('catSearchInput').focus(), 40);
    }
}

function renderCatOptions(list) {
    const current = document.getElementById('catTxType').value;
    document.getElementById('catOptionsList').innerHTML = list.map(c => {
        const isSel = c.value === current;
        return `
            <div onclick="selectCatOption('${c.value}', '${c.label}')" style="display:flex; justify-content:space-between; align-items:center; padding:0.5rem 0.65rem; border-radius:6px; cursor:pointer; font-size:0.85rem; ${isSel ? 'background:var(--zoho-blue); color:#fff; font-weight:600;' : 'color:#1e293b;'}">
                <span>${c.label}</span>
                ${isSel ? '<i class="fa-solid fa-check" style="font-size:0.8rem;"></i>' : ''}
            </div>
        `;
    }).join('');
}

function filterCatOptions(q) {
    const term = (q || '').toLowerCase().trim();
    renderCatOptions(ZOHO_CATEGORIES.filter(c => c.label.toLowerCase().includes(term)));
}

function selectCatOption(val, label) {
    document.getElementById('catTxType').value = val;
    document.getElementById('catSelectedLabel').innerText = label;
    document.getElementById('catDropdown').style.display = 'none';
    renderCategoryDynamicFields(val);
}

let catCustomersCache = [];
let catCustomerSearchTimer = null;

function buildCatCustomerPickerHtml(onSelectFnName) {
    return `
        <div style="position:relative;" id="catCustPicker">
            <input type="hidden" id="catCustomer" data-onselect="${onSelectFnName}">
            <div onclick="toggleCatCustomerDropdown()" id="catCustTrigger" style="display:flex; align-items:center; justify-content:space-between; padding:0.5rem 0.75rem; border:1px solid #cbd5e1; border-radius:6px; background:#fff; font-size:0.85rem; cursor:pointer;">
                <span id="catCustLabel" style="color:#64748b;">Select Customer</span>
                <i class="fa-solid fa-chevron-down" style="font-size:0.75rem; color:#64748b;"></i>
            </div>
            <div id="catCustDropdown" style="display:none; position:absolute; top:100%; left:0; right:0; background:#fff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(0,0,0,0.12); z-index:3500; margin-top:4px; overflow:hidden;">
                <div style="padding:0.5rem; border-bottom:1px solid #e2e8f0; position:relative;">
                    <i class="fa-solid fa-magnifying-glass" style="position:absolute; left:1.1rem; top:50%; transform:translateY(-50%); color:#94a3b8; font-size:0.78rem;"></i>
                    <input type="text" id="catCustSearch" placeholder="Search" oninput="filterCatCustomerDropdown(this.value)" style="width:100%; padding:0.4rem 0.6rem 0.4rem 1.85rem; border:1px solid var(--zoho-blue); border-radius:6px; font-size:0.82rem; outline:none;">
                </div>
                <div id="catCustList" style="max-height:220px; overflow-y:auto; padding:0.35rem;"></div>
                <div style="border-top:1px solid #e2e8f0; padding:0.5rem 0.75rem; background:#f8fafc;">
                    <a href="customers.html" target="_blank" style="color:var(--zoho-blue); font-size:0.82rem; font-weight:600; text-decoration:none; display:flex; align-items:center; gap:0.4rem;">
                        <i class="fa-solid fa-circle-plus"></i> New Customer
                    </a>
                </div>
            </div>
        </div>
    `;
}

async function ensureCatCustomersLoaded() {
    if (catCustomersCache.length === 0) {
        try {
            const res = await fetch(`${API_URL}/billing/customers?per_page=200`, { headers: getAuthHeaders() });
            const data = await res.json();
            catCustomersCache = data.customers || data.contacts || [];
        } catch (e) { /* silent */ }
    }
    renderCatCustomerList(catCustomersCache);
}

function toggleCatCustomerDropdown() {
    const dd = document.getElementById('catCustDropdown');
    if (!dd) return;
    const isOpen = dd.style.display === 'block';
    dd.style.display = isOpen ? 'none' : 'block';
    if (!isOpen) {
        const inp = document.getElementById('catCustSearch');
        inp.value = '';
        renderCatCustomerList(catCustomersCache);
        setTimeout(() => inp.focus(), 40);
    }
}

function renderCatCustomerList(list) {
    const container = document.getElementById('catCustList');
    if (!container) return;
    const selectedId = document.getElementById('catCustomer')?.value || '';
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
            <div onclick="selectCatCustomer('${escapeHtml(id)}', '${escapeHtml(name)}')" style="display:flex; align-items:center; gap:0.65rem; padding:0.5rem 0.6rem; border-radius:6px; cursor:pointer; ${isSel ? 'background:var(--zoho-blue); color:#fff;' : 'color:#1e293b;'}">
                <div style="width:30px; height:30px; border-radius:50%; background:${isSel ? 'rgba(255,255,255,0.2)' : '#e2e8f0'}; color:${isSel ? '#fff' : '#475569'}; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:0.82rem; flex-shrink:0;">${escapeHtml(initial)}</div>
                <div style="flex:1; min-width:0;">
                    <div style="font-size:0.84rem; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(name)}</div>
                    ${sub ? `<div style="font-size:0.72rem; opacity:0.8;">${escapeHtml(sub)}</div>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function filterCatCustomerDropdown(query) {
    const term = (query || '').toLowerCase().trim();
    const localMatches = catCustomersCache.filter(c => {
        const name = (c.contact_name || c.customer_name || c.name || '').toLowerCase();
        const sub = (c.company_name || c.phone || c.mobile || '').toLowerCase();
        return name.includes(term) || sub.includes(term);
    });
    renderCatCustomerList(localMatches);

    clearTimeout(catCustomerSearchTimer);
    if (term.length >= 2) {
        catCustomerSearchTimer = setTimeout(async () => {
            try {
                const res = await fetch(`${API_URL}/billing/sales-orders/customers/search?q=${encodeURIComponent(term)}`, { headers: getAuthHeaders() });
                const data = await res.json();
                const remote = data.customers || [];
                if (remote.length > 0) {
                    const existingIds = new Set(catCustomersCache.map(x => String(x.contact_id || x.id)));
                    remote.forEach(r => {
                        const rid = String(r.contact_id || r.id || '');
                        if (rid && !existingIds.has(rid)) catCustomersCache.push(r);
                    });
                    renderCatCustomerList(remote);
                }
            } catch (e) { /* silent */ }
        }, 250);
    }
}

function selectCatCustomer(id, name) {
    const hidden = document.getElementById('catCustomer');
    hidden.value = id;
    const lbl = document.getElementById('catCustLabel');
    lbl.innerText = name;
    lbl.style.color = '#0f172a';
    document.getElementById('catCustDropdown').style.display = 'none';
    const fnName = hidden.getAttribute('data-onselect');
    if (fnName && typeof window[fnName] === 'function') {
        window[fnName](id);
    }
}

function onCatPaymentCustomerChange(customerId) {
    const wrapper = document.getElementById('catPaymentDependentFields');
    if (!wrapper) return;
    const enabled = Boolean(customerId);
    wrapper.style.opacity = enabled ? '1' : '0.55';
    wrapper.style.pointerEvents = enabled ? 'auto' : 'none';
    wrapper.querySelectorAll('input, select, textarea, button').forEach(el => {
        el.disabled = !enabled;
    });
    const invBox = document.getElementById('catUnpaidInvoicesBox');
    if (invBox) {
        invBox.innerHTML = enabled ? 'Loading unpaid invoices...' : 'Select a customer to view unpaid invoices.';
        if (enabled) {
            fetch(`${API_URL}/billing/payments-received/unpaid-invoices/${customerId}`, { headers: getAuthHeaders() })
                .then(r => r.json())
                .then(d => {
                    const invs = d.invoices || [];
                    invBox.innerHTML = invs.length === 0
                        ? 'There are no unpaid invoices associated with this customer.'
                        : invs.map(i => `<div style="display:flex; justify-content:space-between; padding:0.25rem 0;"><span>${escapeHtml(i.invoice_number)} (${escapeHtml(i.date)})</span><b>₹${parseFloat(i.balance).toFixed(2)}</b></div>`).join('');
                })
                .catch(() => { invBox.innerHTML = 'There are no unpaid invoices associated with this customer.'; });
        }
    }
}

function renderCategoryDynamicFields(cat) {
    const container = document.getElementById('catDynamicFields');
    if (!container || !selectedTx) return;
    const amt = parseFloat(selectedTx.amount || 0).toFixed(2);
    const desc = selectedTx.description || '';
    const ref = selectedTx.reference_number || '';
    const dateVal = selectedTx.date || new Date().toISOString().split('T')[0];

    if (cat === 'customer_advance') {
        container.innerHTML = `
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Customer*</label>
                ${buildCatCustomerPickerHtml('')}
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">GST Treatment*</label>
                <select id="catGstTreatment" class="tx-input" style="margin-top:0;">
                    <option value="consumer">Consumer</option>
                    <option value="business_gst">Registered Business - Regular</option>
                    <option value="business_none">Unregistered Business</option>
                    <option value="business_composition">Registered Business - Composition</option>
                </select>
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Place of Supply*</label>
                <select id="catPlaceOfSupply" class="tx-input" style="margin-top:0;">
                    <option value="">Select Place of Supply</option>
                    <option value="TS">[TS] - Telangana</option>
                    <option value="KA">[KA] - Karnataka</option>
                    <option value="AP">[AP] - Andhra Pradesh</option>
                    <option value="TN">[TN] - Tamil Nadu</option>
                    <option value="MH">[MH] - Maharashtra</option>
                    <option value="KL">[KL] - Kerala</option>
                    <option value="DL">[DL] - Delhi</option>
                </select>
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:start; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#334155; padding-top:0.4rem;">Description of Supply</label>
                <div>
                    <textarea id="catDescOfSupply" class="tx-input" rows="2" style="margin-top:0;"></textarea>
                    <div style="font-size:0.72rem; color:#64748b; margin-top:2px;">Will be displayed on the Payment Receipt</div>
                </div>
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Amount Received*</label>
                <div style="font-size:1rem; font-weight:700; color:#16a34a;">₹${amt}</div>
                <input type="hidden" id="catAmount" value="${amt}">
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#334155;">Tax</label>
                <select id="catTax" class="tx-input" style="margin-top:0;">
                    <option value="">Select a Tax</option>
                    <option value="GST5">GST5 [5%]</option>
                    <option value="GST12">GST12 [12%]</option>
                    <option value="GST18">GST18 [18%]</option>
                    <option value="GST28">GST28 [28%]</option>
                </select>
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#334155;">Bank Charges (if any)</label>
                <input type="number" step="0.01" id="catBankCharges" class="tx-input" style="margin-top:0;" placeholder="0.00">
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:start; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500; padding-top:0.4rem;">Exchange Rate*</label>
                <div>
                    <div style="display:flex; align-items:center; border:1px solid #cbd5e1; border-radius:6px; overflow:hidden;">
                        <span style="background:#f8fafc; padding:0.45rem 0.6rem; font-size:0.78rem; border-right:1px solid #cbd5e1;">1 INR =</span>
                        <input type="number" step="0.01" id="catExchangeRate" value="1" style="border:none; outline:none; padding:0.45rem 0.6rem; width:100%; font-size:0.82rem;">
                        <span style="background:#f8fafc; padding:0.45rem 0.6rem; font-size:0.78rem; border-left:1px solid #cbd5e1;">INR</span>
                    </div>
                    <div style="font-size:0.72rem; color:#64748b; margin-top:2px;">This will be set as the exchange rate for this date.</div>
                </div>
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Date*</label>
                <input type="date" id="catDate" class="tx-input" style="margin-top:0;" value="${escapeHtml(dateVal)}">
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#334155;">Reference#</label>
                <input type="text" id="catReference" class="tx-input" style="margin-top:0;" value="${escapeHtml(ref)}">
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Advance Received*</label>
                <div style="display:flex; align-items:center; border:1px solid #cbd5e1; border-radius:6px; overflow:hidden;">
                    <span style="background:#f8fafc; padding:0.45rem 0.6rem; font-size:0.78rem; font-weight:600; border-right:1px solid #cbd5e1;">INR</span>
                    <input type="number" step="0.01" id="catAdvanceReceived" value="${amt}" style="border:none; outline:none; padding:0.45rem 0.6rem; width:100%; font-size:0.82rem;">
                </div>
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#334155;">Received Via</label>
                <select id="catPaymentMode" class="tx-input" style="margin-top:0;">
                    <option value="SBI Bank">SBI Bank</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI / QR">UPI / QR</option>
                    <option value="Cheque">Cheque</option>
                </select>
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:start; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#334155; padding-top:0.4rem;">Description</label>
                <textarea id="catDescription" class="tx-input" rows="3" style="margin-top:0;">${escapeHtml(desc)}</textarea>
            </div>
            <div style="margin-top:0.75rem;">
                <label style="font-size:0.82rem; color:#334155; display:block; margin-bottom:0.35rem;">Attachments</label>
                <input type="file" id="catAttachments" multiple class="tx-input" style="margin-top:0;">
                <div style="font-size:0.72rem; color:#64748b; margin-top:2px;">You can upload a maximum of 5 files, 10MB each</div>
            </div>
        `;
        ensureCatCustomersLoaded();
    } else if (cat === 'customer_payment') {
        container.innerHTML = `
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Customer*</label>
                ${buildCatCustomerPickerHtml('onCatPaymentCustomerChange')}
            </div>
            <div id="catPaymentDependentFields" style="opacity:0.55; pointer-events:none;">
                <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                    <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Amount Received*</label>
                    <div style="font-size:1rem; font-weight:700; color:#16a34a;">₹${amt}</div>
                    <input type="hidden" id="catAmount" value="${amt}">
                </div>
                <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                    <label style="font-size:0.82rem; color:#334155;">Bank Charges (if any)</label>
                    <input type="number" step="0.01" id="catBankCharges" class="tx-input" style="margin-top:0;" value="0" disabled>
                </div>
                <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                    <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Date*</label>
                    <input type="date" id="catDate" class="tx-input" style="margin-top:0;" value="${escapeHtml(dateVal)}" disabled>
                </div>
                <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                    <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Payment #*</label>
                    <div style="display:flex; gap:0.35rem; align-items:center;">
                        <input type="text" id="catPaymentNumber" class="tx-input" style="margin-top:0;" value="5846" disabled>
                        <button type="button" class="btn-billing" style="padding:0.42rem 0.6rem;" disabled><i class="fa-solid fa-gear"></i></button>
                    </div>
                </div>
                <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                    <label style="font-size:0.82rem; color:#334155;">Reference#</label>
                    <input type="text" id="catReference" class="tx-input" style="margin-top:0;" value="${escapeHtml(ref)}" disabled>
                </div>
                <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                    <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Advance Received*</label>
                    <div style="display:flex; align-items:center; border:1px solid #cbd5e1; border-radius:6px; overflow:hidden;">
                        <span style="background:#f8fafc; padding:0.45rem 0.6rem; font-size:0.78rem; font-weight:600; border-right:1px solid #cbd5e1;">INR</span>
                        <input type="number" step="0.01" id="catAdvanceReceived" value="0.00" style="border:none; outline:none; padding:0.45rem 0.6rem; width:100%; font-size:0.82rem;" disabled>
                    </div>
                </div>
                <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                    <label style="font-size:0.82rem; color:#334155;">Received Via</label>
                    <select id="catPaymentMode" class="tx-input" style="margin-top:0;" disabled>
                        <option value="SBI Bank">SBI Bank</option>
                        <option value="Cash">Cash</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="UPI / QR">UPI / QR</option>
                        <option value="Cheque">Cheque</option>
                    </select>
                </div>
                <div style="display:grid; grid-template-columns:130px 1fr; align-items:start; gap:0.6rem; margin-bottom:0.8rem;">
                    <label style="font-size:0.82rem; color:#334155; padding-top:0.4rem;">Description</label>
                    <textarea id="catDescription" class="tx-input" rows="3" style="margin-top:0;" disabled>${escapeHtml(desc)}</textarea>
                </div>
                <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                    <label style="font-size:0.82rem; color:#334155;">TDS Deducted?</label>
                    <div style="display:flex; gap:1rem; font-size:0.82rem;">
                        <label><input type="radio" name="catTds" value="0" checked disabled> No</label>
                        <label><input type="radio" name="catTds" value="1" disabled> Yes, Income TDS</label>
                    </div>
                </div>
                <div id="catUnpaidInvoicesBox" style="font-size:0.82rem; color:#64748b; padding:0.75rem 0; border-top:1px solid #f1f5f9; border-bottom:1px solid #f1f5f9; margin-bottom:0.8rem;">
                    Select a customer to view unpaid invoices.
                </div>
                <label style="display:flex; align-items:center; gap:0.5rem; font-size:0.82rem; color:#334155; margin-bottom:0.9rem;">
                    <input type="checkbox" id="catThankYou" disabled> Send a "Thank you" note for this payment
                </label>
                <div>
                    <label style="font-size:0.82rem; color:#334155; display:block; margin-bottom:0.35rem;">Attachments</label>
                    <input type="file" id="catAttachments" multiple class="tx-input" style="margin-top:0;" disabled>
                    <div style="font-size:0.72rem; color:#64748b; margin-top:2px;">You can upload a maximum of 5 files, 10MB each</div>
                </div>
            </div>
        `;
        ensureCatCustomersLoaded();
    } else if (cat === 'transfer_fund') {
        const currentAccId = String(currentBankAccount?.account_id || '');
        const accOptions = (bankAccountsCache || []).map(a => {
            const num = a.account_number ? `[${String(a.account_number).slice(-4)}] ` : '';
            return `<option value="${escapeHtml(a.account_id)}" ${String(a.account_id) === currentAccId ? 'selected' : ''}>${escapeHtml(num + a.account_name)}</option>`;
        }).join('');
        const fromOptions = '<option value="">Select an account</option>' + (bankAccountsCache || []).map(a => {
            const num = a.account_number ? `[${String(a.account_number).slice(-4)}] ` : '';
            return `<option value="${escapeHtml(a.account_id)}">${escapeHtml(num + a.account_name)}</option>`;
        }).join('');

        container.innerHTML = `
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">To Account*</label>
                <select id="catToAccount" class="tx-input" style="margin-top:0;">${accOptions}</select>
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">From Account*</label>
                <select id="catFromAccount" class="tx-input" style="margin-top:0;">${fromOptions}</select>
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Date*</label>
                <input type="date" id="catDate" class="tx-input" style="margin-top:0;" value="${escapeHtml(dateVal)}">
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#e5484d; font-weight:500;">Amount*</label>
                <div style="font-size:1rem; font-weight:700; color:#16a34a;">₹${amt}</div>
                <input type="hidden" id="catAmount" value="${amt}">
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:center; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#334155;">Reference#</label>
                <input type="text" id="catReference" class="tx-input" style="margin-top:0;" value="${escapeHtml(ref)}">
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; align-items:start; gap:0.6rem; margin-bottom:0.8rem;">
                <label style="font-size:0.82rem; color:#334155; padding-top:0.4rem;">Description</label>
                <textarea id="catDescription" class="tx-input" rows="3" style="margin-top:0;">${escapeHtml(desc)}</textarea>
            </div>
            <div style="margin-top:0.75rem;">
                <label style="font-size:0.82rem; color:#334155; display:block; margin-bottom:0.35rem;">Attachments</label>
                <input type="file" id="catAttachments" multiple class="tx-input" style="margin-top:0;">
                <div style="font-size:0.72rem; color:#64748b; margin-top:2px;">You can upload a maximum of 5 files, 10MB each</div>
            </div>
        `;
    } else if (cat === 'deposit_from_other_accounts') {
        container.innerHTML = `
            <div style="text-align:center; padding:3rem 1.5rem;">
                <div style="width:64px; height:64px; border-radius:50%; background:#eff6ff; color:var(--zoho-blue); display:inline-flex; align-items:center; justify-content:center; font-size:1.75rem; margin-bottom:1rem;">
                    <i class="fa-solid fa-plus"></i>
                </div>
                <div style="font-size:0.88rem; color:#334155; margin-bottom:1.25rem;">You can Deposit transactions from other banks to this bank.</div>
                <button type="button" class="btn-billing primary" onclick="submitTxDrawerAction()">Record Deposit</button>
            </div>
        `;
    } else if (!cat) {
        container.innerHTML = '<div style="text-align:center; padding:2.5rem 1rem; color:#64748b; font-size:0.85rem;">Select a category above to continue.</div>';
    } else {
        container.innerHTML = `
            <div style="margin-bottom:0.9rem;">
                <label style="font-size:0.82rem; font-weight:600; color:#334155;">Amount (INR)</label>
                <input type="number" step="0.01" id="catAmount" class="tx-input" value="${amt}" readonly>
            </div>
            <div style="margin-bottom:0.9rem;">
                <label style="font-size:0.82rem; font-weight:600; color:#334155;">Reference #</label>
                <input type="text" id="catReference" class="tx-input" value="${escapeHtml(ref)}" placeholder="UTR / Reference #">
            </div>
            <div style="margin-bottom:0.9rem;">
                <label style="font-size:0.82rem; font-weight:600; color:#334155;">Description</label>
                <textarea id="catDescription" class="tx-input" rows="3">${escapeHtml(desc)}</textarea>
            </div>
        `;
    }
}

document.addEventListener('click', (e) => {
    const picker = document.getElementById('catCategoryPicker');
    if (picker && !picker.contains(e.target)) {
        const dd = document.getElementById('catDropdown');
        if (dd) dd.style.display = 'none';
    }
});

async function submitTxDrawerAction() {
    if (!selectedTx || !currentBankAccount) return;

    if (currentTxDrawerTab === 'match') {
        if (selectedMatchIds.size === 0) return alert('Please select at least one matching transaction.');
        const transactions_to_be_matched = possibleMatchesCache
            .filter(m => selectedMatchIds.has(String(m.transaction_id || m.invoice_id || m.payment_id)))
            .map(m => ({
                transaction_id: m.transaction_id || m.invoice_id || m.payment_id,
                transaction_type: m.transaction_type || 'invoice'
            }));

        const res = await fetch(`${API_URL}/billing/banking/transactions/${selectedTx.transaction_id}/match`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ account_id: currentBankAccount.account_id, transactions_to_be_matched })
        });
        const data = await res.json();
        if (!data.success) return alert('Match failed: ' + data.message);
        closeTxSidePanel();
        refreshCurrentBankTransactions();
    } else {
        const payload = {
            account_id: currentBankAccount.account_id,
            transaction_type: document.getElementById('catTxType').value,
            amount: parseFloat(document.getElementById('catAmount').value) || 0,
            reference_number: document.getElementById('catReference').value,
            description: document.getElementById('catDescription').value
        };
        const res = await fetch(`${API_URL}/billing/banking/transactions/${selectedTx.transaction_id}/categorize`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!data.success) return alert('Categorize failed: ' + data.message);
        closeTxSidePanel();
        refreshCurrentBankTransactions();
    }
}
