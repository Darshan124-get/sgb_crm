document.addEventListener('DOMContentLoaded', () => {
    if (!window.requireAuth()) return;

    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const prof = document.getElementById('profileName');
    if (prof) prof.textContent = user.name || 'Administrator';

    let activeTab = 'telecallers'; // telecallers | sales_managers | dealer_salesmen | b2c_vs_b2b
    let activePeriod = 'monthly';  // daily | weekly | monthly | last_month | custom
    let customStartDate = '';
    let customEndDate = '';
    let lbFlatpickr = null;
    let activeMetric = 'revenue';  // revenue | orders
    let lbData = null;
    let revChart = null;
    let chBarChart = null;
    let chDonutChart = null;
    const avatarImageCache = new Map();
    const crownImageCache = new Map();

    function getCrownOverlay(rank, onLoadCb) {
        if (crownImageCache.has(rank)) return crownImageCache.get(rank);
        const files = {
            1: '../../assets/crowns/crown-gold.png?v=20261231_1',
            2: '../../assets/crowns/crown-silver.png?v=20261231_1',
            3: '../../assets/crowns/crown-bronze.png?v=20261231_1'
        };
        const src = files[rank];
        if (!src) return null;
        const img = new Image();
        img.onload = () => { if (onLoadCb) onLoadCb(); };
        img.src = src;
        crownImageCache.set(rank, img);
        return img;
    }

    function drawCrownOnAvatar(c, x, cy, r, rank, onLoadCb) {
        const crownImg = getCrownOverlay(rank, onLoadCb);
        if (!crownImg || !crownImg.complete || crownImg.naturalWidth <= 0) return;
        const cw = 52;
        const ch = cw * (crownImg.naturalHeight / crownImg.naturalWidth);
        c.save();
        c.translate(x, cy - r - ch * 0.34);
        c.shadowColor = rank === 1 ? 'rgba(245, 158, 11, 0.38)' : rank === 2 ? 'rgba(100, 116, 139, 0.32)' : 'rgba(194, 65, 12, 0.35)';
        c.shadowBlur = 10;
        c.shadowOffsetY = 3;
        c.drawImage(crownImg, -cw / 2, -ch / 2, cw, ch);
        c.restore();
    }

    const palette = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#ea580c', '#14b8a6'];

    function fmtINR(v) {
        return '₹' + Math.round(Number(v) || 0).toLocaleString('en-IN');
    }

    function esc(s) {
        return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }

    function resolveAvatarSrc(url) {
        if (!url) return null;
        if (url.startsWith('http')) return url;
        const base = window.BASE_URL || (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '');
        return `${base}${url}`;
    }

    function avatarHtml(u, cls = 'lb-avatar', idx = 0) {
        const src = resolveAvatarSrc(u.avatar_url);
        const bg = palette[idx % palette.length];
        if (src) {
            return `<div class="${cls}" style="background:${bg};"><img src="${esc(src)}" alt="${esc(u.name)}"></div>`;
        }
        return `<div class="${cls}" style="background:${bg};">${esc((u.name || 'U').charAt(0).toUpperCase())}</div>`;
    }

    function preloadAvatar(url, onLoadCb) {
        const src = resolveAvatarSrc(url);
        if (!src) return null;
        if (avatarImageCache.has(src)) return avatarImageCache.get(src);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        if (onLoadCb) img.onload = () => onLoadCb();
        img.src = src;
        avatarImageCache.set(src, img);
        return img;
    }

    // Bind Revenue / Orders Metric Toggle Buttons
    document.querySelectorAll('.lb-metric-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            activeMetric = btn.dataset.metric === 'orders' ? 'orders' : 'revenue';
            document.querySelectorAll('.lb-metric-btn').forEach(b => {
                const isAct = b.dataset.metric === activeMetric;
                b.classList.toggle('active', isAct);
                b.style.background = isAct ? 'linear-gradient(135deg,#7c3aed,#6366f1)' : 'transparent';
                b.style.color = isAct ? '#fff' : '#475569';
            });
            renderCurrentView();
        });
    });

    // Bind Tabs
    document.querySelectorAll('.lb-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.lb-tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeTab = btn.dataset.lb;
            renderCurrentView();
        });
    });

    // Bind Period Sub-Buttons (Daily | Weekly | Monthly | Last Month)
    document.querySelectorAll('.lb-period-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.lb-period-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activePeriod = btn.dataset.period;
            customStartDate = '';
            customEndDate = '';
            if (lbFlatpickr) lbFlatpickr.clear(false);
            fetchLeaderboard();
        });
    });

    // Bind Custom Flatpickr Range Picker (Day / Week / Month / Custom)
    const lbRangeEl = document.getElementById('lbCustomDateRange');
    if (lbRangeEl && typeof flatpickr !== 'undefined') {
        const fmtDt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        lbFlatpickr = flatpickr(lbRangeEl, {
            mode: 'range',
            dateFormat: 'Y-m-d',
            maxDate: 'today',
            onChange: (selectedDates) => {
                if (selectedDates.length === 2) {
                    customStartDate = fmtDt(selectedDates[0]);
                    customEndDate = fmtDt(selectedDates[1]);
                    activePeriod = 'custom';
                    document.querySelectorAll('.lb-period-btn').forEach(b => b.classList.remove('active'));
                    fetchLeaderboard();
                }
            },
            onClose: (selectedDates) => {
                if (selectedDates.length === 1) {
                    const one = fmtDt(selectedDates[0]);
                    customStartDate = one;
                    customEndDate = one;
                    activePeriod = 'custom';
                    document.querySelectorAll('.lb-period-btn').forEach(b => b.classList.remove('active'));
                    fetchLeaderboard();
                }
            }
        });
    }

    document.getElementById('lbSearchInput')?.addEventListener('input', () => renderCurrentView());
    document.getElementById('btnLbRefresh')?.addEventListener('click', () => fetchLeaderboard());

    async function fetchLeaderboard() {
        try {
            let url = `${window.API_URL}/reports/leaderboard?period=${activePeriod}&_ts=${Date.now()}`;
            if (activePeriod === 'custom' && customStartDate && customEndDate) {
                url += `&start_date=${encodeURIComponent(customStartDate)}&end_date=${encodeURIComponent(customEndDate)}`;
            }
            const res = await fetch(url, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                cache: 'no-store'
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load leaderboard');
            lbData = data;

            const badge = document.getElementById('lbDateBadge');
            if (badge) {
                badge.textContent = data.start_date === data.end_date
                    ? `${activePeriod.toUpperCase()} · ${data.start_date}`
                    : `${activePeriod.toUpperCase()} · ${data.start_date} to ${data.end_date}`;
            }
            const upd = document.getElementById('lbLastUpdated');
            if (upd) upd.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            renderCurrentView();
        } catch (err) {
            console.error('[Leaderboard] fetch error:', err);
        }
    }

    function renderCurrentView() {
        if (!lbData) return;
        const staffView = document.getElementById('lbStaffView');
        const channelView = document.getElementById('lbChannelView');
        const pillsEl = document.getElementById('lbSummaryPills');

        if (activeTab === 'b2c_vs_b2b') {
            staffView.style.display = 'none';
            channelView.style.display = 'block';
            renderB2cVsB2b(pillsEl);
            return;
        }

        staffView.style.display = 'block';
        channelView.style.display = 'none';

        const q = (document.getElementById('lbSearchInput')?.value || '').trim().toLowerCase();
        const rawList = lbData[activeTab] || [];
        const list = q ? rawList.filter(u => (u.name || '').toLowerCase().includes(q)) : rawList;

        const totalRev = list.reduce((s, u) => s + (u.revenue || 0), 0);
        const totalOrders = list.reduce((s, u) => s + (u.orders_count || 0), 0);

        if (pillsEl) {
            pillsEl.innerHTML = `
                <span style="background:#eff6ff; color:#1d4ed8; padding:0.3rem 0.75rem; border-radius:999px;">Staff: ${list.length}</span>
                <span style="background:#ecfdf5; color:#047857; padding:0.3rem 0.75rem; border-radius:999px;">Orders: ${totalOrders.toLocaleString('en-IN')}</span>
                <span style="background:#fef3c7; color:#92400e; padding:0.3rem 0.75rem; border-radius:999px;">Total Revenue: ${fmtINR(totalRev)}</span>
            `;
        }

        const titleMap = {
            telecallers: 'Revenue Leaderboard',
            sales_managers: 'Sales Managers Leaderboard',
            dealer_salesmen: 'Dealer Salesmen Leaderboard'
        };
        const subMap = {
            telecallers: 'Telecaller-wise revenue & order performance',
            sales_managers: 'Sales Manager-wise revenue & order performance',
            dealer_salesmen: 'Dealer Salesman-wise B2B revenue & order performance'
        };
        const chartTitleEl = document.getElementById('lbChartTitle');
        const chartSubEl = document.getElementById('lbChartSubtitle');
        if (chartTitleEl) chartTitleEl.textContent = titleMap[activeTab] || 'Revenue Leaderboard';
        if (chartSubEl) chartSubEl.textContent = subMap[activeTab] || '';

        renderStaffChart(list);
        renderStaffTable(list, totalRev);
    }

    function drawRoundedRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    function renderStaffChart(list) {
        const canvas = document.getElementById('lbRevenueChart');
        if (!canvas || typeof Chart === 'undefined') return;

        const sorted = [...list].sort((a, b) => activeMetric === 'orders'
            ? (b.orders_count - a.orders_count || b.revenue - a.revenue)
            : (b.revenue - a.revenue || b.orders_count - a.orders_count)
        );
        const topList = sorted.slice(0, 12);
        topList.forEach(u => preloadAvatar(u.avatar_url, () => { if (revChart) revChart.draw(); }));

        if (revChart) revChart.destroy();
        const ctx = canvas.getContext('2d');

        const avatarPillPlugin = {
            id: 'lbBarAvatarAndPill',
            afterDatasetsDraw(chart) {
                const { ctx: c } = chart;
                const meta = chart.getDatasetMeta(0);
                meta.data.forEach((bar, i) => {
                    const u = topList[i];
                    if (!u) return;
                    const x = bar.x;
                    const barTop = bar.y;
                    const barBottom = bar.base;
                    const barHeight = barBottom - barTop;

                    // 1. Value Pill right above the bar
                    const pillText = activeMetric === 'orders' ? `${u.orders_count} orders` : fmtINR(u.revenue);
                    c.save();
                    c.font = '700 11px Inter, sans-serif';
                    const tw = c.measureText(pillText).width;
                    const pw = Math.max(58, tw + 16);
                    const ph = 22;
                    const px = x - pw / 2;
                    const py = Math.max(76, barTop - ph - 6);

                    c.shadowColor = 'rgba(15, 23, 42, 0.10)';
                    c.shadowBlur = 6;
                    c.shadowOffsetY = 2;
                    c.fillStyle = '#ffffff';
                    drawRoundedRect(c, px, py, pw, ph, 7);
                    c.fill();
                    c.shadowBlur = 0;
                    c.shadowOffsetY = 0;
                    c.lineWidth = 1;
                    c.strokeStyle = '#e2e8f0';
                    c.stroke();

                    c.fillStyle = '#0f172a';
                    c.textAlign = 'center';
                    c.textBaseline = 'middle';
                    c.fillText(pillText, x, py + ph / 2);

                    const maxCrownRank = activeTab === 'telecallers' ? 3 : 1;
                    const rank = i + 1;
                    const hasCrown = rank <= maxCrownRank && Number(activeMetric === 'orders' ? u.orders_count : u.revenue) > 0;

                    // 2. Larger Profile DP Circle sitting above the Value Pill
                    const r = 24;
                    const cy = Math.max(r + 44, py - r - 4);
                    const img = resolveAvatarSrc(u.avatar_url) ? preloadAvatar(u.avatar_url) : null;

                    c.beginPath();
                    c.arc(x, cy, r, 0, Math.PI * 2);
                    c.closePath();
                    c.fillStyle = palette[i % palette.length];
                    c.fill();
                    c.lineWidth = hasCrown ? 3.2 : 3;
                    c.strokeStyle = hasCrown ? (rank === 1 ? '#f59e0b' : rank === 2 ? '#94a3b8' : '#ea580c') : '#ffffff';
                    c.stroke();

                    c.save();
                    if (img && img.complete && img.naturalWidth > 0) {
                        c.beginPath();
                        c.arc(x, cy, r - 1.5, 0, Math.PI * 2);
                        c.clip();
                        c.drawImage(img, x - r, cy - r, r * 2, r * 2);
                    } else {
                        c.fillStyle = '#ffffff';
                        c.font = '800 16px Inter, sans-serif';
                        c.textAlign = 'center';
                        c.textBaseline = 'middle';
                        c.fillText((u.name || 'U').charAt(0).toUpperCase(), x, cy);
                    }
                    c.restore();

                    if (hasCrown) {
                        drawCrownOnAvatar(c, x, cy, r, rank, () => { if (revChart) revChart.draw(); });
                    }
                    c.restore();

                    // 3. Secondary metric inside bottom of bar
                    if (barHeight >= 24) {
                        c.save();
                        const innerText = activeMetric === 'orders' ? fmtINR(u.revenue) : `🛒 ${u.orders_count}`;
                        c.fillStyle = '#ffffff';
                        c.font = '700 11px Inter, sans-serif';
                        c.textAlign = 'center';
                        c.textBaseline = 'bottom';
                        c.fillText(innerText, x, barBottom - 7);
                        c.restore();
                    }
                });
            }
        };

        revChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: topList.map(u => u.name),
                datasets: [{
                    label: activeMetric === 'orders' ? 'Orders' : 'Revenue (₹)',
                    data: topList.map(u => activeMetric === 'orders' ? u.orders_count : u.revenue),
                    backgroundColor: topList.map((_, i) => palette[i % palette.length]),
                    borderRadius: { topLeft: 10, topRight: 10, bottomLeft: 4, bottomRight: 4 },
                    maxBarThickness: 58
                }]
            },
            plugins: [avatarPillPlugin],
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { top: 118 } },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (c) => `${topList[c.dataIndex]?.name}: ${fmtINR(topList[c.dataIndex]?.revenue)} (${topList[c.dataIndex]?.orders_count || 0} orders)`
                        }
                    }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { font: { size: 11, weight: '700' }, color: '#1e293b' } },
                    y: {
                        beginAtZero: true,
                        grid: { color: '#f1f5f9' },
                        ticks: {
                            callback: v => activeMetric === 'orders' ? Number(v).toLocaleString('en-IN') : '₹' + Number(v).toLocaleString('en-IN'),
                            font: { size: 10 }
                        }
                    }
                }
            }
        });
    }

    function renderStaffTable(list, totalRev) {
        const body = document.getElementById('lbTableBody');
        if (!body) return;
        if (!list.length) {
            body.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:1.5rem; color:#94a3b8;">No staff found.</td></tr>';
            return;
        }
        body.innerHTML = list.map((u, idx) => {
            const share = totalRev > 0 ? ((u.revenue / totalRev) * 100).toFixed(1) + '%' : '0.0%';
            return `
                <tr>
                    <td style="font-weight:800; color:${idx < 3 ? '#d97706' : '#64748b'};">#${idx + 1}</td>
                    <td>
                        <div style="display:flex; align-items:center; gap:0.6rem;">
                            ${avatarHtml(u, 'lb-avatar-sm', idx)}
                            <span style="font-weight:700; color:#0f172a;">${esc(u.name)}</span>
                        </div>
                    </td>
                    <td style="font-size:0.76rem; color:#64748b; text-transform:capitalize;">${esc((u.role_name || '').replace(/_/g, ' '))}</td>
                    <td>${u.calls_count} calls / ${u.leads_count} leads</td>
                    <td style="font-weight:700;">${u.orders_count}</td>
                    <td style="font-weight:800; color:#059669;">${fmtINR(u.revenue)}</td>
                    <td style="font-weight:600; color:#2563eb;">${share}</td>
                </tr>
            `;
        }).join('');
    }

    function renderB2cVsB2b(pillsEl) {
        const ch = lbData.b2c_vs_b2b || {};
        const b2c = ch.b2c || { revenue: 0, orders_count: 0, units_sold: 0 };
        const b2b = ch.b2b || { revenue: 0, orders_count: 0, units_sold: 0 };
        const grand = b2c.revenue + b2b.revenue;

        if (pillsEl) {
            pillsEl.innerHTML = `
                <span style="background:#eff6ff; color:#1d4ed8; padding:0.3rem 0.75rem; border-radius:999px;">B2C: ${fmtINR(b2c.revenue)}</span>
                <span style="background:#fff7ed; color:#c2410c; padding:0.3rem 0.75rem; border-radius:999px;">B2B: ${fmtINR(b2b.revenue)}</span>
                <span style="background:#ecfdf5; color:#047857; padding:0.3rem 0.75rem; border-radius:999px;">Combined: ${fmtINR(grand)}</span>
            `;
        }

        document.getElementById('b2cTotalRev').textContent = fmtINR(b2c.revenue);
        document.getElementById('b2cMetaText').textContent = `${b2c.orders_count.toLocaleString('en-IN')} orders • ${b2c.units_sold.toLocaleString('en-IN')} units`;
        document.getElementById('b2bTotalRev').textContent = fmtINR(b2b.revenue);
        document.getElementById('b2bMetaText').textContent = `${b2b.orders_count.toLocaleString('en-IN')} orders • ${b2b.units_sold.toLocaleString('en-IN')} units`;

        const barEl = document.getElementById('lbChannelBarChart');
        if (barEl && typeof Chart !== 'undefined') {
            if (chBarChart) chBarChart.destroy();
            const chBars = [
                { label: 'B2C (Direct Retail)', short: 'B2C', rev: b2c.revenue, ord: b2c.orders_count, color: '#2563eb' },
                { label: 'B2B (Dealer Network)', short: 'B2B', rev: b2b.revenue, ord: b2b.orders_count, color: '#ea580c' }
            ];
            const chPlugin = {
                id: 'lbChannelAvatarPill',
                afterDatasetsDraw(chart) {
                    const { ctx: c } = chart;
                    const meta = chart.getDatasetMeta(0);
                    meta.data.forEach((bar, i) => {
                        const item = chBars[i];
                        const x = bar.x;
                        const barTop = bar.y;
                        const barBottom = bar.base;
                        const pillText = activeMetric === 'orders' ? `${item.ord} orders` : fmtINR(item.rev);
                        c.save();
                        c.font = '700 11px Inter, sans-serif';
                        const pw = Math.max(70, c.measureText(pillText).width + 18);
                        const ph = 22;
                        const px = x - pw / 2;
                        const py = Math.max(76, barTop - ph - 6);
                        c.fillStyle = '#ffffff';
                        drawRoundedRect(c, px, py, pw, ph, 7);
                        c.fill();
                        c.lineWidth = 1;
                        c.strokeStyle = '#e2e8f0';
                        c.stroke();
                        c.fillStyle = '#0f172a';
                        c.textAlign = 'center';
                        c.textBaseline = 'middle';
                        c.fillText(pillText, x, py + ph / 2);

                        const winnerIdx = activeMetric === 'orders'
                            ? (chBars[0].ord >= chBars[1].ord ? 0 : 1)
                            : (chBars[0].rev >= chBars[1].rev ? 0 : 1);
                        const winnerVal = activeMetric === 'orders' ? Number(chBars[winnerIdx].ord || 0) : Number(chBars[winnerIdx].rev || 0);
                        const hasCrown = winnerVal > 0 && i === winnerIdx;

                        const r = 24;
                        const cy = Math.max(r + 44, py - r - 4);
                        c.beginPath();
                        c.arc(x, cy, r, 0, Math.PI * 2);
                        c.fillStyle = item.color;
                        c.fill();
                        c.lineWidth = hasCrown ? 3.2 : 3;
                        c.strokeStyle = hasCrown ? '#f59e0b' : '#ffffff';
                        c.stroke();
                        c.fillStyle = '#ffffff';
                        c.font = '800 13px Inter, sans-serif';
                        c.fillText(item.short, x, cy);

                        if (hasCrown) {
                            drawCrownOnAvatar(c, x, cy, r, 1, () => { if (chBarChart) chBarChart.draw(); });
                        }

                        if (barBottom - barTop >= 24) {
                            const innerText = activeMetric === 'orders' ? fmtINR(item.rev) : `🛒 ${item.ord}`;
                            c.fillStyle = '#ffffff';
                            c.font = '700 11px Inter, sans-serif';
                            c.textBaseline = 'bottom';
                            c.fillText(innerText, x, barBottom - 7);
                        }
                        c.restore();
                    });
                }
            };
            chBarChart = new Chart(barEl.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: chBars.map(c => c.label),
                    datasets: [{
                        label: activeMetric === 'orders' ? 'Orders' : 'Revenue (₹)',
                        data: chBars.map(c => activeMetric === 'orders' ? c.ord : c.rev),
                        backgroundColor: chBars.map(c => c.color),
                        borderRadius: { topLeft: 10, topRight: 10, bottomLeft: 4, bottomRight: 4 },
                        maxBarThickness: 78
                    }]
                },
                plugins: [chPlugin],
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    layout: { padding: { top: 118 } },
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { grid: { display: false }, ticks: { font: { size: 11, weight: '700' } } },
                        y: {
                            beginAtZero: true,
                            grid: { color: '#f1f5f9' },
                            ticks: { callback: v => activeMetric === 'orders' ? Number(v).toLocaleString('en-IN') : '₹' + Number(v).toLocaleString('en-IN') }
                        }
                    }
                }
            });
        }

        const donutEl = document.getElementById('lbChannelDonutChart');
        if (donutEl && typeof Chart !== 'undefined') {
            if (chDonutChart) chDonutChart.destroy();
            chDonutChart = new Chart(donutEl.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: ['B2C Revenue', 'B2B Revenue'],
                    datasets: [{
                        data: [b2c.revenue, b2b.revenue],
                        backgroundColor: ['#2563eb', '#ea580c'],
                        borderWidth: 2,
                        borderColor: '#ffffff'
                    }]
                },
                options: { responsive: true, maintainAspectRatio: false, cutout: '65%' }
            });
        }

        const renderTopChannel = (elId, items, revField, ordField) => {
            const el = document.getElementById(elId);
            if (!el) return;
            if (!items || !items.length) {
                el.innerHTML = '<div style="padding:1rem; text-align:center; color:#94a3b8;">No orders in this period.</div>';
                return;
            }
            el.innerHTML = items.map((u, i) => `
                <div style="display:flex; align-items:center; justify-content:space-between; padding:0.55rem 0.75rem; border:1px solid #f1f5f9; border-radius:10px;">
                    <div style="display:flex; align-items:center; gap:0.65rem;">
                        <span style="font-weight:800; color:#64748b; width:20px;">#${i + 1}</span>
                        ${avatarHtml(u, 'lb-avatar-sm', i)}
                        <div>
                            <div style="font-weight:700; font-size:0.84rem; color:#0f172a;">${esc(u.name)}</div>
                            <div style="font-size:0.72rem; color:#64748b;">${u[ordField] || 0} orders</div>
                        </div>
                    </div>
                    <div style="font-weight:800; color:#059669; font-size:0.9rem;">${fmtINR(u[revField])}</div>
                </div>
            `).join('');
        };

        renderTopChannel('b2cTopList', ch.b2c_top, 'b2c_revenue', 'b2c_orders');
        renderTopChannel('b2bTopList', ch.b2b_top, 'b2b_revenue', 'b2b_orders');
    }

    fetchLeaderboard();
    setInterval(() => {
        if (document.visibilityState === 'visible') fetchLeaderboard();
    }, 15000);
});
