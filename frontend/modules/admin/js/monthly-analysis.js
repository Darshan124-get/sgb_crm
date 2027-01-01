// monthly-analysis.js — Dynamic Single-Page Monthly Analysis & Settings

let _maData = null;
let _maDraftGlobal = null;
let _maDraftMonth = null;
let _maCurrentSettingsTab = 'detected';

document.addEventListener('DOMContentLoaded', () => {
    if (!window.requireAuth(['admin', 'super-admin'])) return;
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const el = document.getElementById('profileName');
    if (el) el.textContent = user.name || 'Administrator';

    initMaSelectors();
    document.getElementById('maQuickSearch')?.addEventListener('input', () => {
        if (_maData) renderAllTables(_maData);
    });
    loadMonthlyAnalysis();
});

function initMaSelectors() {
    const mSel = document.getElementById('maMonthSelect');
    const ySel = document.getElementById('maYearSelect');
    const now = new Date();
    const curM = now.getMonth() + 1;
    const curY = now.getFullYear();

    const months = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];
    if (mSel) {
        mSel.innerHTML = months.map((name, idx) =>
            `<option value="${idx + 1}" ${idx + 1 === curM ? 'selected' : ''}>${name}</option>`
        ).join('');
    }
    if (ySel) {
        let opts = '';
        for (let y = curY + 1; y >= curY - 3; y--) {
            opts += `<option value="${y}" ${y === curY ? 'selected' : ''}>${y}</option>`;
        }
        ySel.innerHTML = opts;
    }
}

function fmtCurrency(v) {
    const n = parseFloat(v || 0);
    return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escHtml(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

window.loadMonthlyAnalysis = async function () {
    const month = document.getElementById('maMonthSelect')?.value || (new Date().getMonth() + 1);
    const year = document.getElementById('maYearSelect')?.value || new Date().getFullYear();
    const token = localStorage.getItem('token') || '';

    try {
        const res = await fetch(`${window.API_URL}/reports/monthly-analysis?month=${month}&year=${year}`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load monthly analysis');

        _maData = data;
        window._maDataRef = data;
        updateAutoDetectIndicator(data.unmapped || { count: 0 });
        renderAllTables(data);
    } catch (err) {
        console.error('[MonthlyAnalysis] load error:', err);
        ['bodyTelecallersSold', 'bodyMetaAds', 'bodyCallsRatio', 'bodyOtherSales', 'bodyCac', 'bodyB2b', 'bodyTrialError']
            .forEach(id => {
                const el = document.getElementById(id);
                if (el) el.innerHTML = `<tr><td colspan="12" style="text-align:center;color:#ef4444;padding:1rem;">${escHtml(err.message)}</td></tr>`;
            });
    }
};

window.syncMetaAdsSpend = async function () {
    const btn = document.getElementById('maSyncMetaBtn');
    const month = document.getElementById('maMonthSelect')?.value || (new Date().getMonth() + 1);
    const year = document.getElementById('maYearSelect')?.value || new Date().getFullYear();
    const token = localStorage.getItem('token') || '';
    const origHtml = btn ? btn.innerHTML : '';

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Syncing...';
    }
    try {
        const res = await fetch(`${window.API_URL}/reports/monthly-analysis/sync-meta`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ month: Number(month), year: Number(year) })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'Meta sync failed');
        await window.loadMonthlyAnalysis();
        if (typeof window.showAlert === 'function') {
            window.showAlert('Meta Ads Synced', `Synced ${data.syncedCount} campaigns (Total Spend: ${fmtCurrency(data.totalSpend)})`, 'success');
        }
    } catch (err) {
        console.error('[MonthlyAnalysis] Meta sync error:', err);
        if (typeof window.showAlert === 'function') {
            window.showAlert('Meta Sync Failed', err.message, 'error');
        }
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
};

function updateAutoDetectIndicator(unmapped) {
    const hand = document.getElementById('maHandPointer');
    const handTxt = document.getElementById('maHandPointerText');
    const badge = document.getElementById('maSettingsBadge');
    const count = Number(unmapped?.count || 0);

    if (count > 0) {
        const parts = [];
        if ((unmapped.products || []).length) parts.push(`${unmapped.products.length} new product(s)`);
        if ((unmapped.campaigns || []).length) parts.push(`${unmapped.campaigns.length} campaign(s)`);
        if (handTxt) handTxt.textContent = `New detected (${parts.join(', ')})!`;
        if (hand) hand.style.display = 'inline-flex';
        if (badge) { badge.textContent = count; badge.style.display = 'inline-flex'; }
    } else {
        if (hand) hand.style.display = 'none';
        if (badge) badge.style.display = 'none';
    }
}

function renderAllTables(data) {
    const q = (document.getElementById('maQuickSearch')?.value || '').trim().toLowerCase();

    // 1 & 2 Combined: Telecallers + Sold Products
    const spMap = new Map((data.soldProducts || []).map(sp => [sp.user_id || sp.name, sp]));
    const combinedRows = (data.telecallers || [])
        .map(tc => {
            const sp = spMap.get(tc.user_id || tc.name) || {};
            return {
                ...tc,
                trolley: sp.trolley || 0,
                dumper: sp.dumper || 0,
                blade_protector: sp.blade_protector || 0,
                accessories_machine: sp.accessories_machine || 0,
                revenue: sp.revenue || 0
            };
        })
        .filter(r => !q || r.name.toLowerCase().includes(q));

    const tcsBody = document.getElementById('bodyTelecallersSold');
    const tcsFoot = document.getElementById('footTelecallersSold');
    if (tcsBody) {
        tcsBody.innerHTML = combinedRows.length ? combinedRows.map(r => `
            <tr>
                <td><strong>${escHtml(r.name)}</strong></td>
                <td class="num">${r.total_leads}</td>
                <td class="num">${r.call_connect}</td>
                <td class="num"><strong>${r.p_sold}</strong></td>
                <td class="num">${r.lead_cr}</td>
                <td class="num">${r.calls_cr}</td>
                <td class="num">${r.direct_calls}</td>
                <td class="num ma-col-split">${r.trolley}</td>
                <td class="num">${r.dumper}</td>
                <td class="num">${r.blade_protector}</td>
                <td class="num">${r.accessories_machine}</td>
                <td class="num"><strong>${fmtCurrency(r.revenue)}</strong></td>
            </tr>
        `).join('') : `<tr><td colspan="12" style="text-align:center;color:#94a3b8;padding:1rem;">No telecaller / sales data</td></tr>`;
    }
    if (tcsFoot) {
        const sumLeads = combinedRows.reduce((s, r) => s + r.total_leads, 0);
        const sumSold = combinedRows.reduce((s, r) => s + r.p_sold, 0);
        const sumDirect = combinedRows.reduce((s, r) => s + r.direct_calls, 0);
        const avgLeadCR = combinedRows.length ? (combinedRows.reduce((s, r) => s + r.lead_cr, 0) / combinedRows.length).toFixed(1) : '0';
        const avgCallsCR = combinedRows.length ? (combinedRows.reduce((s, r) => s + r.calls_cr, 0) / combinedRows.length).toFixed(2) : '0';
        const tT = combinedRows.reduce((s, r) => s + r.trolley, 0);
        const tD = combinedRows.reduce((s, r) => s + r.dumper, 0);
        const tB = combinedRows.reduce((s, r) => s + r.blade_protector, 0);
        const tA = combinedRows.reduce((s, r) => s + r.accessories_machine, 0);
        const tR = combinedRows.reduce((s, r) => s + r.revenue, 0);
        tcsFoot.innerHTML = `<tr><td>AV / Total</td><td class="num">${sumLeads}</td><td class="num"></td><td class="num">${sumSold}</td><td class="num">${avgLeadCR}</td><td class="num">${avgCallsCR}</td><td class="num">${sumDirect}</td><td class="num ma-col-split">${tT}</td><td class="num">${tD}</td><td class="num">${tB}</td><td class="num">${tA}</td><td class="num">${fmtCurrency(tR)}</td></tr>`;
    }

    // 3. Meta Ads
    const metaActiveOnly = Boolean(document.getElementById('maMetaActiveOnlyToggle')?.checked);
    const maRows = (data.metaAds || []).filter(r => {
        if (q && !r.ad_name.toLowerCase().includes(q)) return false;
        if (metaActiveOnly && String(r.status || '').toUpperCase() !== 'ACTIVE') return false;
        return true;
    });
    const maBody = document.getElementById('bodyMetaAds');
    const maFoot = document.getElementById('footMetaAds');
    const fmtMetaDt = (iso) => {
        if (!iso) return '—';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '—';
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit', timeZone: 'Asia/Kolkata' });
    };
    if (maBody) {
        maBody.innerHTML = maRows.length ? maRows.map(r => {
            const isActive = String(r.status || '').toUpperCase() === 'ACTIVE';
            const rowBg = isActive ? 'background:#ecfdf5;' : 'background:#fef2f2;';
            const dotColor = isActive ? '#10b981' : '#ef4444';
            const statusTitle = isActive ? 'Active campaign' : `Off (${r.status || 'PAUSED'})`;
            const createdTxt = fmtMetaDt(r.created_time);
            const stoppedTxt = isActive
                ? '<span style="color:#059669;font-weight:700;">Active</span>'
                : (r.stopped_time ? `<span style="color:#b91c1c;">${fmtMetaDt(r.stopped_time)}</span>` : '<span style="color:#b91c1c;">Off</span>');
            return `
                <tr style="${rowBg}" title="${escHtml(statusTitle)}">
                    <td title="${escHtml(statusTitle + ' • ' + (r.product_name || r.cac_group))}">
                        <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${dotColor};margin-right:5px;vertical-align:middle;"></span><strong>${escHtml(r.ad_name)}</strong>
                    </td>
                    <td class="num">${r.leads}</td>
                    <td class="num">${fmtCurrency(r.amount_spent)}</td>
                    <td style="white-space:nowrap;color:#475569;">${createdTxt}</td>
                    <td style="white-space:nowrap;">${stoppedTxt}</td>
                </tr>
            `;
        }).join('') : `<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:1rem;">No Meta Ads for selected month</td></tr>`;
    }
    if (maFoot) {
        const totL = maRows.reduce((s, r) => s + r.leads, 0);
        const totS = maRows.reduce((s, r) => s + r.amount_spent, 0);
        maFoot.innerHTML = `<tr><td>Total</td><td class="num">${totL}</td><td class="num">${fmtCurrency(totS)}</td><td></td><td></td></tr>`;
    }

    // 4. Calls Connected Ratio
    const crRows = (data.callsConnectedRatio || []).filter(r => !q || r.name.toLowerCase().includes(q));
    const crBody = document.getElementById('bodyCallsRatio');
    const crFoot = document.getElementById('footCallsRatio');
    if (crBody) {
        crBody.innerHTML = crRows.length ? crRows.map(r => `
            <tr>
                <td><strong>${escHtml(r.name)}</strong></td>
                <td class="num">${r.made}</td>
                <td class="num">${r.connected}</td>
                <td class="num"><strong>${r.ratio}</strong></td>
            </tr>
        `).join('') : `<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:1rem;">No call logs</td></tr>`;
    }
    if (crFoot) {
        const avgConn = crRows.length ? (crRows.reduce((s, r) => s + r.connected, 0) / crRows.length).toFixed(2) : '0';
        const avgRatio = crRows.length ? (crRows.reduce((s, r) => s + r.ratio, 0) / crRows.length).toFixed(2) : '0';
        crFoot.innerHTML = `<tr><td>AV</td><td class="num"></td><td class="num">${avgConn}</td><td class="num">${avgRatio}</td></tr>`;
    }

    // 5. Other Sales
    const osRows = (data.otherSales || []).filter(r => !q || r.name.toLowerCase().includes(q));
    const osBody = document.getElementById('bodyOtherSales');
    if (osBody) {
        osBody.innerHTML = osRows.length ? osRows.map(r => `
            <tr>
                <td><strong>${escHtml(r.name)}</strong></td>
                <td class="num">${r.trolley}</td>
                <td class="num">${r.dumper}</td>
                <td class="num">${r.bladeProtector}</td>
                <td class="num">${r.accessories}</td>
                <td class="num">${r.machine}</td>
                <td class="num"><strong>${r.total}</strong></td>
            </tr>
        `).join('') : `<tr><td colspan="7" style="text-align:center;color:#94a3b8;padding:1rem;">No other sales configured (configure in Settings)</td></tr>`;
    }

    // 6. CAC
    const cacBody = document.getElementById('bodyCac');
    if (cacBody) {
        cacBody.innerHTML = (data.cacTable || []).map(r => `
            <tr>
                <td><strong>${escHtml(r.label)}</strong></td>
                <td class="num">${r.unit}</td>
                <td class="num">${fmtCurrency(r.amount)}</td>
                <td class="num"><strong>${fmtCurrency(r.cac)}</strong></td>
            </tr>
        `).join('');
    }

    // 7. B2B
    const b2bBody = document.getElementById('bodyB2b');
    const b2bFoot = document.getElementById('footB2b');
    const b2bRows = data.b2bTable || [];
    if (b2bBody) {
        b2bBody.innerHTML = b2bRows.map(r => `
            <tr>
                <td><strong>${escHtml(r.label)}</strong></td>
                <td class="num">${r.count}</td>
            </tr>
        `).join('');
    }
    if (b2bFoot) {
        const totB2b = b2bRows.reduce((s, r) => s + r.count, 0);
        b2bFoot.innerHTML = `<tr><td>Total</td><td class="num">${totB2b}</td></tr>`;
    }

    // 8. Trial & Error
    const trBody = document.getElementById('bodyTrialError');
    const trFoot = document.getElementById('footTrialError');
    const trRows = data.trialRows || [];
    if (trBody) {
        trBody.innerHTML = trRows.length ? trRows.map(r => {
            const cls = r.result === 'Good' ? 'ma-pill-good' : r.result === 'Average' ? 'ma-pill-avg' : 'ma-pill-bad';
            return `
                <tr>
                    <td><strong>${escHtml(r.name)}</strong></td>
                    <td class="num">${r.leads}</td>
                    <td class="num">${r.cpl}</td>
                    <td class="num">${fmtCurrency(r.total_spent)}</td>
                    <td class="num">${r.bookings}</td>
                    <td><span class="${cls}">${escHtml(r.result)}</span></td>
                </tr>
            `;
        }).join('') : `<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:1rem;">No trial rows yet — click Edit or Settings</td></tr>`;
    }
    if (trFoot) {
        const tLeads = trRows.reduce((s, r) => s + r.leads, 0);
        const tSpent = trRows.reduce((s, r) => s + r.total_spent, 0);
        const tBook = trRows.reduce((s, r) => s + r.bookings, 0);
        trFoot.innerHTML = `<tr><td>Total</td><td class="num">${tLeads}</td><td class="num"></td><td class="num">${fmtCurrency(tSpent)}</td><td class="num">${tBook}</td><td></td></tr>`;
    }

    // 9. ROAS Table (Draggable columns ONLY on #tblRoas)
    renderRoasTable(data, q);
}

const ROAS_COLUMNS_DEF = {
    product_name: { key: 'product_name', label: 'Product Name', align: '' },
    campaign_id:  { key: 'campaign_id',  label: 'Campaign ID',  align: '' },
    amount_spent: { key: 'amount_spent', label: 'Amount Spent', align: 'num' },
    product_sold: { key: 'product_sold', label: 'Product Sold', align: 'num' },
    revenue:      { key: 'revenue',      label: 'Revenue',      align: 'num' },
    state:        { key: 'state',        label: 'State',        align: '' },
    roas:         { key: 'roas',         label: 'ROAS (%)',     align: 'num' }
};
const ROAS_DEFAULT_ORDER = ['product_name', 'campaign_id', 'amount_spent', 'product_sold', 'revenue', 'state', 'roas'];

function getRoasColOrder() {
    try {
        const saved = JSON.parse(localStorage.getItem('ma_roas_col_order') || 'null');
        if (Array.isArray(saved) && saved.length === ROAS_DEFAULT_ORDER.length && saved.every(k => ROAS_COLUMNS_DEF[k])) {
            return saved;
        }
    } catch (e) {}
    return [...ROAS_DEFAULT_ORDER];
}

window.resetRoasColumns = function () {
    localStorage.removeItem('ma_roas_col_order');
    if (_maData) renderAllTables(_maData);
};

function renderRoasTable(data, q = '') {
    const headEl = document.getElementById('headRoas');
    const bodyEl = document.getElementById('bodyRoas');
    const footEl = document.getElementById('footRoas');
    if (!headEl || !bodyEl || !footEl) return;

    const colOrder = getRoasColOrder();
    const rows = (data.roasTable || []).filter(r => {
        if (!q) return true;
        return String(r.product_name || '').toLowerCase().includes(q)
            || String(r.campaign_id || '').toLowerCase().includes(q)
            || String(r.state || '').toLowerCase().includes(q);
    });

    headEl.innerHTML = `<tr>${colOrder.map(key => {
        const col = ROAS_COLUMNS_DEF[key];
        return `<th class="roas-th-drag ${col.align}" draggable="true" data-col-key="${key}" title="Drag to reorder column">
            <span style="display:inline-flex;align-items:center;gap:0.3rem;">
                <i class="fas fa-grip-vertical" style="font-size:0.65rem;opacity:0.45;"></i>
                ${escHtml(col.label)}
            </span>
        </th>`;
    }).join('')}</tr>`;

    // Drag & drop handlers (strictly scoped to #headRoas only)
    let dragSrcKey = null;
    headEl.querySelectorAll('th.roas-th-drag').forEach(th => {
        th.addEventListener('dragstart', (e) => {
            dragSrcKey = th.dataset.colKey;
            th.classList.add('dragging');
            if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', dragSrcKey);
            }
        });
        th.addEventListener('dragover', (e) => {
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
            if (th.dataset.colKey !== dragSrcKey) th.classList.add('drag-over');
        });
        th.addEventListener('dragleave', () => {
            th.classList.remove('drag-over');
        });
        th.addEventListener('drop', (e) => {
            e.preventDefault();
            th.classList.remove('drag-over');
            const targetKey = th.dataset.colKey;
            if (!dragSrcKey || !targetKey || dragSrcKey === targetKey) return;
            const nextOrder = [...colOrder];
            const fromIdx = nextOrder.indexOf(dragSrcKey);
            const toIdx = nextOrder.indexOf(targetKey);
            if (fromIdx === -1 || toIdx === -1) return;
            const [moved] = nextOrder.splice(fromIdx, 1);
            nextOrder.splice(toIdx, 0, moved);
            localStorage.setItem('ma_roas_col_order', JSON.stringify(nextOrder));
            renderRoasTable(data, q);
        });
        th.addEventListener('dragend', () => {
            headEl.querySelectorAll('th.roas-th-drag').forEach(el => el.classList.remove('dragging', 'drag-over'));
            dragSrcKey = null;
        });
    });

    const updateRoasFooterAndRow = (rowObj, trEl) => {
        const val = rowObj.amount_spent > 0 ? Number(((rowObj.revenue / rowObj.amount_spent) * 100).toFixed(2)) : 0;
        rowObj.roas = val;
        if (trEl) {
            const roasCell = trEl.querySelector('.roas-val-cell');
            if (roasCell) {
                const cls = val >= 200 ? 'ma-pill-good' : val >= 100 ? 'ma-pill-avg' : 'ma-pill-bad';
                roasCell.innerHTML = `<span class="${cls}">${val.toFixed(2)}%</span>`;
            }
        }
        const totSpent = rows.reduce((s, r) => s + Number(r.amount_spent || 0), 0);
        const totSold = rows.reduce((s, r) => s + Number(r.product_sold || 0), 0);
        const totRev = rows.reduce((s, r) => s + Number(r.revenue || 0), 0);
        const totRoas = totSpent > 0 ? ((totRev / totSpent) * 100).toFixed(2) : '0.00';
        footEl.innerHTML = `<tr>${colOrder.map((key, idx) => {
            if (key === 'amount_spent') return `<td class="num">${fmtCurrency(totSpent)}</td>`;
            if (key === 'product_sold') return `<td class="num">${totSold.toLocaleString('en-IN')}</td>`;
            if (key === 'revenue') return `<td class="num">${fmtCurrency(totRev)}</td>`;
            if (key === 'roas') return `<td class="num">${totRoas}%</td>`;
            if (idx === 0) return `<td>Total (${rows.length})</td>`;
            return `<td></td>`;
        }).join('')}</tr>`;
    };

    const persistRoasRow = async (rowObj) => {
        if (!_maData) return;
        try {
            await fetch(`${window.API_URL}/reports/monthly-analysis/roas-entry`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({
                    month: _maData.month,
                    year: _maData.year,
                    row_id: rowObj.id,
                    product_sold: rowObj.product_sold,
                    revenue: rowObj.revenue
                })
            });
        } catch (e) {
            console.warn('[ROAS] save failed:', e);
        }
    };

    const renderCell = (r, key, isActive, dotColor, statusTitle) => {
        switch (key) {
            case 'product_name':
                return `<td><span style="font-weight:700;color:#1e293b;">${escHtml(r.product_name || '-')}</span></td>`;
            case 'campaign_id':
                return `<td title="${escHtml(statusTitle)}"><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${dotColor};margin-right:6px;vertical-align:middle;"></span><strong>${escHtml(r.campaign_id || '-')}</strong></td>`;
            case 'amount_spent':
                return `<td class="num">${fmtCurrency(r.amount_spent)}</td>`;
            case 'product_sold':
                return `<td class="num"><input type="number" min="0" step="1" class="roas-manual-input" data-row-id="${escHtml(String(r.id))}" data-field="product_sold" value="${Number(r.product_sold || 0)}" style="width:74px;text-align:right;padding:0.18rem 0.35rem;border:1px solid #cbd5e1;border-radius:6px;font-size:0.76rem;font-weight:700;background:#fff;"></td>`;
            case 'revenue':
                return `<td class="num"><input type="number" min="0" step="0.01" class="roas-manual-input" data-row-id="${escHtml(String(r.id))}" data-field="revenue" value="${Number(r.revenue || 0)}" style="width:96px;text-align:right;padding:0.18rem 0.35rem;border:1px solid #cbd5e1;border-radius:6px;font-size:0.76rem;font-weight:700;color:#047857;background:#fff;"></td>`;
            case 'state':
                return `<td><span style="display:inline-block;padding:0.12rem 0.45rem;border-radius:6px;background:rgba(255,255,255,0.75);border:1px solid #e2e8f0;color:#334155;font-size:0.7rem;font-weight:600;">${escHtml(r.state || '-')}</span></td>`;
            case 'roas': {
                const val = Number(r.roas || 0);
                const cls = val >= 200 ? 'ma-pill-good' : val >= 100 ? 'ma-pill-avg' : 'ma-pill-bad';
                return `<td class="num roas-val-cell"><span class="${cls}">${val.toFixed(2)}%</span></td>`;
            }
            default:
                return '<td>-</td>';
        }
    };

    bodyEl.innerHTML = rows.length
        ? rows.map(r => {
            const isActive = String(r.status || '').toUpperCase() === 'ACTIVE';
            const rowBg = isActive ? 'background:#ecfdf5;' : 'background:#fef2f2;';
            const dotColor = isActive ? '#10b981' : '#ef4444';
            const statusTitle = isActive ? 'Active campaign' : `Off (${r.status || 'PAUSED'})`;
            return `<tr data-row-id="${escHtml(String(r.id))}" style="${rowBg}" title="${escHtml(statusTitle)}">${colOrder.map(k => renderCell(r, k, isActive, dotColor, statusTitle)).join('')}</tr>`;
        }).join('')
        : `<tr><td colspan="${colOrder.length}" style="text-align:center;color:#94a3b8;padding:1rem;">No ROAS records found</td></tr>`;

    bodyEl.querySelectorAll('.roas-manual-input').forEach(inp => {
        inp.addEventListener('input', () => {
            const rowId = inp.dataset.rowId;
            const field = inp.dataset.field;
            const rowObj = rows.find(x => String(x.id) === String(rowId));
            if (!rowObj) return;
            rowObj[field] = Math.max(0, Number(inp.value) || 0);
            updateRoasFooterAndRow(rowObj, inp.closest('tr'));
        });
        inp.addEventListener('change', () => {
            const rowId = inp.dataset.rowId;
            const field = inp.dataset.field;
            const rowObj = rows.find(x => String(x.id) === String(rowId));
            if (!rowObj) return;
            rowObj[field] = Math.max(0, Number(inp.value) || 0);
            updateRoasFooterAndRow(rowObj, inp.closest('tr'));
            persistRoasRow(rowObj);
        });
    });

    updateRoasFooterAndRow(rows[0] || { amount_spent: 0, revenue: 0 }, null);
}

// ── Settings Modal ───────────────────────────────────────────────────────────
window.openMaSettingsModal = function (tab = null) {
    if (!_maData) return;
    _maDraftGlobal = JSON.parse(JSON.stringify(_maData.settings.globalCfg || {}));
    _maDraftMonth = JSON.parse(JSON.stringify(_maData.settings.monthData || {}));
    _maDraftGlobal.productMappings = _maDraftGlobal.productMappings || {};
    _maDraftGlobal.campaignGroups = _maDraftGlobal.campaignGroups || {};
    _maDraftGlobal.otherSalesUserIds = _maDraftGlobal.otherSalesUserIds || [];
    _maDraftMonth.campaignSpend = _maDraftMonth.campaignSpend || {};
    _maDraftMonth.trialRows = _maDraftMonth.trialRows || [];

    const detCount = _maData.unmapped?.count || 0;
    const detBadge = document.getElementById('maTabDetectedCount');
    if (detBadge) detBadge.textContent = detCount > 0 ? `(${detCount})` : '';

    const defaultTab = tab || (detCount > 0 ? 'detected' : 'products');
    switchMaSettingsTab(defaultTab);
    document.getElementById('maSettingsModal')?.classList.add('open');
};

window.closeMaSettingsModal = function () {
    document.getElementById('maSettingsModal')?.classList.remove('open');
};

window.switchMaSettingsTab = function (tab) {
    _maCurrentSettingsTab = tab;
    document.querySelectorAll('.ma-modal-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    renderMaSettingsBody();
};

function renderMaSettingsBody() {
    const body = document.getElementById('maSettingsBody');
    if (!body || !_maData) return;

    const bucketOpts = ['Trolley', 'Dumper', 'Blade Protector', 'Accessories & Machine', 'Accessories', 'Machine'];
    const cacOpts = ['Trolley', 'Dumper', 'Blade Protector', 'Accessories & Machine'];

    if (_maCurrentSettingsTab === 'detected') {
        const unProds = _maData.unmapped?.products || [];
        const unCamps = _maData.unmapped?.campaigns || [];
        if (!unProds.length && !unCamps.length) {
            body.innerHTML = `<div style="text-align:center;padding:2.5rem;color:#64748b;"><i class="fas fa-circle-check" style="font-size:2rem;color:#10b981;margin-bottom:0.5rem;display:block;"></i>All products and campaigns for this month are mapped!</div>`;
            return;
        }
        let html = '';
        if (unProds.length) {
            html += `<h4 style="margin:0 0 0.5rem;color:#b45309;"><i class="fas fa-box"></i> New Unmapped Products (${unProds.length})</h4>`;
            html += unProds.map(p => `
                <div class="ma-map-row">
                    <strong>${escHtml(p)}</strong>
                    <select class="ma-select" onchange="_maDraftGlobal.productMappings['${escHtml(p)}']=this.value">
                        <option value="">-- Choose Category --</option>
                        ${bucketOpts.map(o => `<option value="${o}" ${_maDraftGlobal.productMappings[p] === o ? 'selected' : ''}>${o}</option>`).join('')}
                    </select>
                </div>
            `).join('');
        }
        if (unCamps.length) {
            html += `<h4 style="margin:1rem 0 0.5rem;color:#2563eb;"><i class="fab fa-meta"></i> New Unmapped Campaigns (${unCamps.length})</h4>`;
            html += unCamps.map(c => `
                <div class="ma-map-row">
                    <div><strong>${escHtml(c.campaign_id)}</strong><div style="font-size:0.74rem;color:#64748b;">${escHtml(c.product_name || '')}</div></div>
                    <select class="ma-select" onchange="_maDraftGlobal.campaignGroups['${c.id}']=this.value">
                        <option value="">-- Choose CAC Group --</option>
                        ${cacOpts.map(o => `<option value="${o}" ${_maDraftGlobal.campaignGroups[c.id] === o ? 'selected' : ''}>${o}</option>`).join('')}
                    </select>
                </div>
            `).join('');
        }
        body.innerHTML = html;
        return;
    }

    if (_maCurrentSettingsTab === 'products') {
        const prods = _maData.catalog?.allProducts || [];
        body.innerHTML = prods.length ? prods.map(p => `
            <div class="ma-map-row">
                <span><strong>${escHtml(p)}</strong></span>
                <select class="ma-select" onchange="_maDraftGlobal.productMappings['${escHtml(p)}']=this.value">
                    <option value="">Auto-detect</option>
                    ${bucketOpts.map(o => `<option value="${o}" ${_maDraftGlobal.productMappings[p] === o ? 'selected' : ''}>${o}</option>`).join('')}
                </select>
            </div>
        `).join('') : `<p style="color:#64748b;">No products sold in this month yet.</p>`;
        return;
    }

    if (_maCurrentSettingsTab === 'meta') {
        const camps = (_maData.metaAds || []).length
            ? _maData.metaAds.map(m => ({ id: m.id, campaign_id: m.ad_name, product_name: m.product_name, status: m.status, ad_spend: m.amount_spent }))
            : (_maData.catalog?.allCampaigns || []);
        body.innerHTML = camps.map(c => {
            const spendVal = _maDraftMonth.campaignSpend[c.id] !== undefined ? _maDraftMonth.campaignSpend[c.id] : (c.ad_spend || 0);
            const grpVal = _maDraftGlobal.campaignGroups[c.id] || '';
            return `
                <div class="ma-map-row" style="grid-template-columns:1.3fr 0.8fr 1fr;">
                    <div><strong>${escHtml(c.campaign_id)}</strong><div style="font-size:0.74rem;color:#64748b;">${escHtml(c.product_name || c.status)}</div></div>
                    <input type="number" step="0.01" class="ma-select" value="${spendVal}" placeholder="Amount Spent"
                           onchange="_maDraftMonth.campaignSpend['${c.id}']=parseFloat(this.value)||0">
                    <select class="ma-select" onchange="_maDraftGlobal.campaignGroups['${c.id}']=this.value">
                        <option value="">Auto CAC Group</option>
                        ${cacOpts.map(o => `<option value="${o}" ${grpVal === o ? 'selected' : ''}>${o}</option>`).join('')}
                    </select>
                </div>
            `;
        }).join('');
        return;
    }

    if (_maCurrentSettingsTab === 'staff') {
        const users = _maData.catalog?.allUsers || [];
        const roles = _maData.catalog?.allRoles || Array.from(new Set(users.map(u => u.role_name).filter(Boolean))).sort();
        const activeRole = window._maStaffRoleFilter || 'all';
        const staffSearch = (window._maStaffSearch || '').trim().toLowerCase();
        const set = new Set((_maDraftGlobal.otherSalesUserIds || []).map(Number));

        const filteredUsers = users.filter(u => {
            if (activeRole !== 'all' && u.role_name !== activeRole) return false;
            if (staffSearch && !String(u.name || '').toLowerCase().includes(staffSearch) && !String(u.role_name || '').toLowerCase().includes(staffSearch)) return false;
            return true;
        });

        body.innerHTML = `
            <p style="font-size:0.75rem;color:#64748b;margin:0 0 0.5rem;">Checked staff appear in <strong>Other Sales</strong> instead of <strong>Telecallers</strong> (${set.size} selected):</p>
            <div style="display:flex;flex-wrap:wrap;gap:0.35rem;margin-bottom:0.6rem;">
                <button type="button" class="ma-btn ${activeRole === 'all' ? 'ma-btn-primary' : ''}" style="padding:0.25rem 0.6rem;font-size:0.68rem;" onclick="window._maStaffRoleFilter='all';renderMaSettingsBody();">All Roles (${users.length})</button>
                ${roles.map(r => {
                    const cnt = users.filter(u => u.role_name === r).length;
                    const isAct = activeRole === r;
                    return `<button type="button" class="ma-btn ${isAct ? 'ma-btn-primary' : ''}" style="padding:0.25rem 0.6rem;font-size:0.68rem;" onclick="window._maStaffRoleFilter='${escHtml(r)}';renderMaSettingsBody();">${escHtml(r)} (${cnt})</button>`;
                }).join('')}
            </div>
            <div style="display:flex;align-items:center;gap:0.45rem;margin-bottom:0.6rem;flex-wrap:wrap;">
                <input type="text" id="maStaffSearchInput" class="ma-select" style="flex:1;min-width:180px;" value="${escHtml(window._maStaffSearch || '')}" placeholder="Search staff name or role..." oninput="window._maStaffSearch=this.value;filterStaffListOnly();">
                <button type="button" class="ma-btn" style="font-size:0.7rem;" onclick="bulkToggleStaffShown(true)"><i class="fas fa-check-double"></i> Select Shown (<span id="maStaffShownCount">${filteredUsers.length}</span>)</button>
                <button type="button" class="ma-btn" style="font-size:0.7rem;color:#ef4444;border-color:#fca5a5;" onclick="bulkToggleStaffShown(false)">Clear Shown</button>
            </div>
            <div id="maStaffListContainer">
        ` + (filteredUsers.length ? filteredUsers.map(u => `
            <label class="ma-map-row" style="cursor:pointer;">
                <span><strong>${escHtml(u.name)}</strong> <small style="color:#64748b;">(${escHtml(u.role_name || 'no role')})</small></span>
                <input type="checkbox" ${set.has(Number(u.user_id)) ? 'checked' : ''} onchange="toggleOtherSalesUser(${u.user_id}, this.checked)" style="width:16px;height:16px;accent-color:#10b981;justify-self:end;">
            </label>
        `).join('') : '<p style="color:#94a3b8;text-align:center;padding:1rem;">No users match the selected role/search.</p>') + '</div>';
        return;
    }

    if (_maCurrentSettingsTab === 'trial') {
        const rows = _maDraftMonth.trialRows || [];
        const unmappedIds = new Set((_maData.unmapped?.campaigns || []).map(c => String(c.id)));
        const metaChoices = (_maData.metaAds || []).slice().sort((a, b) => {
            const au = unmappedIds.has(String(a.id)) ? 0 : 1;
            const bu = unmappedIds.has(String(b.id)) ? 0 : 1;
            return au - bu;
        });

        body.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.55rem;">
                <div style="position:relative;flex:1;min-width:220px;">
                    <i class="fas fa-search" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:#94a3b8;font-size:0.74rem;pointer-events:none;"></i>
                    <input type="text" id="maTrialSearchInput" class="ma-select" style="width:100%;padding-left:28px;box-sizing:border-box;" placeholder="Search unmapped / Meta campaigns to add..." oninput="filterTrialCampaignChoices(this.value)" onfocus="filterTrialCampaignChoices(this.value)">
                    <div id="maTrialSearchDropdown" style="display:none;position:absolute;top:100%;left:0;right:0;max-height:200px;overflow-y:auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 10px 25px rgba(15,23,42,0.14);z-index:50;margin-top:4px;"></div>
                </div>
                <button type="button" class="ma-btn ma-btn-primary" onclick="_maDraftMonth.trialRows.push({name:'',leads:0,total_spent:0,bookings:0,result:'Average'});renderMaSettingsBody();">
                    <i class="fas fa-plus"></i> Add Custom Row
                </button>
            </div>
        ` + (rows.length ? rows.map((tr, idx) => `
            <div class="ma-map-row" style="grid-template-columns:1.3fr 0.7fr 0.9fr 0.7fr 0.8fr auto;gap:0.45rem;">
                <input type="text" class="ma-select" value="${escHtml(tr.name)}" placeholder="Trial Name" onchange="_maDraftMonth.trialRows[${idx}].name=this.value">
                <input type="number" class="ma-select" value="${tr.leads || 0}" placeholder="Leads" onchange="_maDraftMonth.trialRows[${idx}].leads=parseInt(this.value)||0">
                <input type="number" step="0.01" class="ma-select" value="${tr.total_spent || 0}" placeholder="Spent" onchange="_maDraftMonth.trialRows[${idx}].total_spent=parseFloat(this.value)||0">
                <input type="number" class="ma-select" value="${tr.bookings || 0}" placeholder="Bookings" onchange="_maDraftMonth.trialRows[${idx}].bookings=parseInt(this.value)||0">
                <select class="ma-select" onchange="_maDraftMonth.trialRows[${idx}].result=this.value">
                    ${['Good', 'Average', 'Bad'].map(r => `<option value="${r}" ${tr.result === r ? 'selected' : ''}>${r}</option>`).join('')}
                </select>
                <button type="button" class="ma-btn" style="color:#ef4444;border-color:#fca5a5;padding:0.4rem 0.6rem;" onclick="_maDraftMonth.trialRows.splice(${idx},1);renderMaSettingsBody();">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `).join('') : `<p style="color:#64748b;">No trial rows added for this month. Search an unmapped campaign above or click Add Custom Row.</p>`);

        window._maTrialChoiceCache = metaChoices.map(m => ({ ...m, isUnmapped: unmappedIds.has(String(m.id)) }));
    }
}

window.filterTrialCampaignChoices = function (query = '') {
    const dd = document.getElementById('maTrialSearchDropdown');
    if (!dd || !Array.isArray(window._maTrialChoiceCache)) return;
    const q = String(query || '').trim().toLowerCase();
    const list = window._maTrialChoiceCache.filter(m => !q || String(m.ad_name || '').toLowerCase().includes(q));
    if (!list.length) {
        dd.innerHTML = '<div style="padding:0.65rem;color:#94a3b8;font-size:0.74rem;text-align:center;">No matching campaigns</div>';
        dd.style.display = 'block';
        return;
    }
    dd.innerHTML = list.map(m => `
        <div onclick="addTrialFromCampaign('${escHtml(m.id)}')" style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding:0.45rem 0.7rem;border-bottom:1px solid #f1f5f9;cursor:pointer;font-size:0.74rem;" onmouseover="this.style.background='#f0fdf4'" onmouseout="this.style.background='#ffffff'">
            <div style="min-width:0;">
                ${m.isUnmapped ? '<span style="background:#fef3c7;color:#b45309;font-size:0.62rem;font-weight:700;padding:1px 5px;border-radius:4px;margin-right:4px;">Unmapped</span>' : ''}
                <strong>${escHtml(m.ad_name)}</strong>
            </div>
            <span style="color:#64748b;white-space:nowrap;font-size:0.7rem;">${m.leads} leads • ${fmtCurrency(m.amount_spent)}</span>
        </div>
    `).join('');
    dd.style.display = 'block';
};

window.addTrialFromCampaign = function (campaignKey) {
    if (!campaignKey || !_maData) return;
    const match = (_maData.metaAds || []).find(m => String(m.id) === String(campaignKey));
    if (!match) return;
    const leads = Number(match.leads || 0);
    const spent = Number(match.amount_spent || 0);
    const cpl = leads > 0 ? spent / leads : 0;
    const result = cpl > 0 && cpl <= 25 ? 'Good' : cpl <= 35 ? 'Average' : 'Bad';
    _maDraftMonth.trialRows = _maDraftMonth.trialRows || [];
    _maDraftMonth.trialRows.push({
        meta_id: match.id,
        name: match.ad_name,
        leads,
        total_spent: spent,
        bookings: 0,
        result
    });
    renderMaSettingsBody();
};

window.filterStaffListOnly = function () {
    const cont = document.getElementById('maStaffListContainer');
    if (!cont || !_maData) return;
    const users = _maData.catalog?.allUsers || [];
    const activeRole = window._maStaffRoleFilter || 'all';
    const staffSearch = (window._maStaffSearch || '').trim().toLowerCase();
    const set = new Set((_maDraftGlobal.otherSalesUserIds || []).map(Number));
    const filteredUsers = users.filter(u => {
        if (activeRole !== 'all' && u.role_name !== activeRole) return false;
        if (staffSearch && !String(u.name || '').toLowerCase().includes(staffSearch) && !String(u.role_name || '').toLowerCase().includes(staffSearch)) return false;
        return true;
    });
    const cntEl = document.getElementById('maStaffShownCount');
    if (cntEl) cntEl.textContent = filteredUsers.length;
    cont.innerHTML = filteredUsers.length ? filteredUsers.map(u => `
        <label class="ma-map-row" style="cursor:pointer;">
            <span><strong>${escHtml(u.name)}</strong> <small style="color:#64748b;">(${escHtml(u.role_name || 'no role')})</small></span>
            <input type="checkbox" ${set.has(Number(u.user_id)) ? 'checked' : ''} onchange="toggleOtherSalesUser(${u.user_id}, this.checked)" style="width:16px;height:16px;accent-color:#10b981;justify-self:end;">
        </label>
    `).join('') : '<p style="color:#94a3b8;text-align:center;padding:1rem;">No users match the selected role/search.</p>';
};

window.toggleOtherSalesUser = function (userId, checked) {
    const set = new Set((_maDraftGlobal.otherSalesUserIds || []).map(Number));
    if (checked) set.add(Number(userId));
    else set.delete(Number(userId));
    _maDraftGlobal.otherSalesUserIds = Array.from(set);
};

window.bulkToggleStaffShown = function (selectAll) {
    const users = _maData?.catalog?.allUsers || [];
    const activeRole = window._maStaffRoleFilter || 'all';
    const staffSearch = (window._maStaffSearch || '').trim().toLowerCase();
    const set = new Set((_maDraftGlobal.otherSalesUserIds || []).map(Number));
    users.forEach(u => {
        if (activeRole !== 'all' && u.role_name !== activeRole) return;
        if (staffSearch && !String(u.name || '').toLowerCase().includes(staffSearch) && !String(u.role_name || '').toLowerCase().includes(staffSearch)) return;
        if (selectAll) set.add(Number(u.user_id));
        else set.delete(Number(u.user_id));
    });
    _maDraftGlobal.otherSalesUserIds = Array.from(set);
    renderMaSettingsBody();
};

window.saveMaSettings = async function () {
    const btn = document.getElementById('maSaveSettingsBtn');
    const month = document.getElementById('maMonthSelect')?.value;
    const year = document.getElementById('maYearSelect')?.value;
    if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }

    try {
        const token = localStorage.getItem('token') || '';
        const res = await fetch(`${window.API_URL}/reports/monthly-analysis/settings`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                month,
                year,
                globalCfg: _maDraftGlobal,
                monthData: _maDraftMonth
            })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'Save failed');
        closeMaSettingsModal();
        loadMonthlyAnalysis();
    } catch (err) {
        alert(err.message || 'Failed to save settings');
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Save & Recalculate'; }
    }
};

window.exportMonthlyAnalysisCsv = function () {
    if (!_maData) return;
    const lines = ['Section,Name,Col1,Col2,Col3,Col4,Col5,Col6'];
    (_maData.telecallers || []).forEach(r => lines.push(`Telecallers,"${r.name}",${r.total_leads},${r.call_connect},${r.p_sold},${r.lead_cr},${r.calls_cr},${r.direct_calls}`));
    (_maData.soldProducts || []).forEach(r => lines.push(`Sold Products,"${r.name}",${r.trolley},${r.dumper},${r.blade_protector},${r.accessories_machine},${r.revenue},`));
    (_maData.metaAds || []).forEach(r => lines.push(`Meta Ads,"${r.ad_name}",${r.leads},${r.amount_spent},,,,`));
    (_maData.cacTable || []).forEach(r => lines.push(`CAC,"${r.label}",${r.unit},${r.amount},${r.cac},,,`));
    (_maData.b2bTable || []).forEach(r => lines.push(`B2B,"${r.label}",${r.count},,,,,`));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `monthly-analysis-${_maData.year}-${_maData.month}.csv`;
    a.click();
};
