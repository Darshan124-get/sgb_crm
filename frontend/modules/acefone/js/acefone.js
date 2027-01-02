// Acefone Telephony Module Logic & Interactivity
function initAcefoneModule() {
    // 🔐 Admin Only Access Check 🔐
    const user = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : {};
    const role = (user.role || '').toLowerCase();
    if (role !== 'admin' && role !== 'super-admin') {
        console.warn("Access denied: Acefone Telephony management is restricted to Admin only.");
        const homeUrl = typeof window.getHomeUrl === 'function' ? window.getHomeUrl(user) : 'modules/sales/dashboard.html';
        window.location.href = `${window.ROOT_PATH || '../../'}${homeUrl}`;
        return;
    }

    console.log("📡 Acefone Telephony module initializing...");

    // Initialize Charts
    initCallSummaryChart();
    initCallDistributionChart();
    initDidAssignmentChart();
    initDidLocationChart();
    initLogsStatusDistributionChart();
    initLogsTrendChart();
    initTopTelecallersChart();
    initRecordingStorageChart();
    initRecordingDurationTrendChart();
    initTopTelecallersRecordingChart();

    // Performance Tab Charts
    initPerfStatusDistChart();
    initPerfCallTrendChart();
    initPerfCallTypeDistChart();
    initPerfCallTimeAnalysisChart();
    initPerfAvgCallDurationChart();
    initPerfBestCallingDaysChart();

    // Tab Navigation Logic
    setupTabs();

    // Quick Action & Modal Handlers
    setupModals();

    // Token Visibility Toggle
    setupTokenToggle();

    // Load Real Telephony Data from Backend API
    loadTelephonyData();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAcefoneModule);
} else {
    initAcefoneModule();
}

// 1. Chart: Today's Call Summary Line/Area Chart (Live)
function initCallSummaryChart() {
    const ctx = document.getElementById('callSummaryChart');
    if (!ctx) return;

    const hours = ['9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM'];

    const chartCtx = ctx.getContext('2d');
    const greenGradient = chartCtx.createLinearGradient(0, 0, 0, 200);
    greenGradient.addColorStop(0, 'rgba(16, 185, 129, 0.35)');
    greenGradient.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

    window._ovSummaryChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: hours,
            datasets: [
                {
                    label: 'Connected Calls',
                    data: new Array(hours.length).fill(0),
                    borderColor: '#10b981',
                    borderWidth: 2.5,
                    backgroundColor: greenGradient,
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#10b981',
                    pointRadius: 3,
                    pointHoverRadius: 6
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: '#0f172a',
                    titleFont: { family: 'Inter', size: 12, weight: 'bold' },
                    bodyFont: { family: 'Inter', size: 12 },
                    padding: 10,
                    cornerRadius: 8
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#64748b', font: { family: 'Inter', size: 11 } }
                },
                y: {
                    min: 0,
                    suggestedMax: 10,
                    ticks: { precision: 0, color: '#64748b', font: { family: 'Inter', size: 11 } },
                    grid: { color: '#f1f5f9' }
                }
            }
        }
    });
}

// 2. Chart: Call Status Distribution Donut Chart (Live)
function initCallDistributionChart() {
    const ctx = document.getElementById('callDistributionChart');
    if (!ctx) return;

    window._ovDistChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Connected', 'Missed', 'Busy', 'Failed'],
            datasets: [{
                data: [0, 0, 0, 0],
                backgroundColor: [
                    '#10b981',
                    '#ef4444',
                    '#f59e0b',
                    '#2563eb'
                ],
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#0f172a',
                    cornerRadius: 8,
                    callbacks: {
                        label: function (context) {
                            const dataArr = context.dataset.data || [];
                            const total = dataArr.reduce((a, b) => a + b, 0) || 1;
                            const val = context.raw || 0;
                            const pct = Math.round((val / total) * 100);
                            return ` ${context.label}: ${val} (${pct}%)`;
                        }
                    }
                }
            }
        }
    });
}

// Tab Switching
function setupTabs() {
    const tabBtns = document.querySelectorAll('.acefone-tab-btn');
    const tabPanels = document.querySelectorAll('.acefone-tab-panel');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');

            tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            tabPanels.forEach(panel => {
                if (panel.id === `tab-panel-${targetTab}`) {
                    panel.style.display = (panel.getAttribute('data-display') === 'flex' || targetTab === 'performance') ? 'flex' : 'block';
                    if (targetTab === 'logs' && window.loadCdrCallLogs) {
                        window.loadCdrCallLogs();
                    }
                    if (targetTab === 'recordings' && window.loadRecordings) {
                        window.loadRecordings(1);
                    }
                    if (targetTab === 'live-status' && window.loadLiveAgentStatus) {
                        window.loadLiveAgentStatus();
                        window.startLiveStatusAutoRefresh();
                    }
                    if (targetTab === 'performance' && window.loadPerformanceData) {
                        window.loadPerformanceData();
                    }
                } else {
                    panel.style.display = 'none';
                }
            });

            // Pause auto-refresh if switched away from live-status
            if (targetTab !== 'live-status' && window.stopLiveStatusAutoRefresh) {
                window.stopLiveStatusAutoRefresh();
            }
        });
    });
}

// Modal Handlers & Quick Actions
function setupModals() {
    window.openAcefoneModal = function (modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.style.display = 'flex';
        }
    };

    window.closeAcefoneModal = function (modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.style.display = 'none';
        }
    };

    // Close on overlay click
    document.querySelectorAll('.acefone-modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                overlay.style.display = 'none';
            }
        });
    });
}

// API Token Visibility Toggle
function setupTokenToggle() {
    const tokenDisplay = document.getElementById('apiTokenVal');
    const toggleBtn = document.getElementById('toggleApiToken');

    if (tokenDisplay && toggleBtn) {
        let isVisible = false;
        const realToken = "ace_live_8f93a19b2c4e710d8a";
        const maskedToken = "********************";

        toggleBtn.addEventListener('click', () => {
            isVisible = !isVisible;
            if (isVisible) {
                tokenDisplay.textContent = realToken;
                toggleBtn.classList.remove('fa-eye');
                toggleBtn.classList.add('fa-eye-slash');
            } else {
                tokenDisplay.textContent = maskedToken;
                toggleBtn.classList.remove('fa-eye-slash');
                toggleBtn.classList.add('fa-eye');
            }
        });
    }

    const configTokenInput = document.getElementById('apiConfigTokenInput');
    const configTokenBtn = document.getElementById('btnToggleConfigToken');
    if (configTokenInput && configTokenBtn) {
        configTokenBtn.addEventListener('click', () => {
            const currentType = configTokenInput.getAttribute('type');
            if (currentType === 'password') {
                configTokenInput.setAttribute('type', 'text');
                configTokenBtn.classList.remove('fa-eye');
                configTokenBtn.classList.add('fa-eye-slash');
            } else {
                configTokenInput.setAttribute('type', 'password');
                configTokenBtn.classList.remove('fa-eye-slash');
                configTokenBtn.classList.add('fa-eye');
            }
        });
    }
}

// Audio Player simulation
window.playRecordingSimulation = function (callId) {
    alert(`Playing call recording for Call ${callId}... (Audio simulation)`);
};

// 3. Chart: DID Assignment Donut Chart
function initDidAssignmentChart() {
    const ctx = document.getElementById('didAssignmentChart');
    if (!ctx) return;

    new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Assigned', 'Unassigned', 'Inactive'],
            datasets: [{
                data: [8, 0, 0],
                backgroundColor: [
                    '#10b981', // Assigned Green
                    '#cbd5e1', // Unassigned Grey
                    '#ef4444'  // Inactive Red
                ],
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#0f172a',
                    cornerRadius: 8
                }
            }
        }
    });
}

// 4. Chart: DID by Location Bar Chart
function initDidLocationChart() {
    const ctx = document.getElementById('didLocationChart');
    if (!ctx) return;

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Bangalore', 'Chennai', 'Hyderabad', 'Mumbai', 'Kolkata', 'Delhi'],
            datasets: [{
                data: [3, 1, 1, 1, 1, 1],
                backgroundColor: [
                    '#10b981', // Bangalore Green
                    '#3b82f6', // Chennai Blue
                    '#f59e0b', // Hyderabad Orange
                    '#8b5cf6', // Mumbai Purple
                    '#ef4444', // Kolkata Red
                    '#06b6d4'  // Delhi Cyan
                ],
                borderRadius: 4,
                barThickness: 24
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#0f172a',
                    cornerRadius: 8
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#64748b', font: { family: 'Inter', size: 10 } }
                },
                y: {
                    min: 0,
                    max: 3,
                    ticks: { stepSize: 1, color: '#64748b', font: { family: 'Inter', size: 10 } },
                    grid: { color: '#f1f5f9' }
                }
            }
        }
    });
}

let _cdrLogsStatusChart = null;
let _cdrLogsTrendChart = null;
let _cdrTopTelecallersChart = null;

// 5. Chart: Call Logs Status Distribution Donut Chart (Real-Time Dynamic)
function initLogsStatusDistributionChart(stats = null) {
    const ctx = document.getElementById('logsStatusDistributionChart');
    if (!ctx) return;

    const s = stats || {};
    const total = Number(s.total_calls || 0);
    const conn = Number(s.connected_calls || 0);
    const miss = Number(s.missed_calls || 0);
    const noAns = Number(s.no_answer_calls || 0);
    const busy = Number(s.busy_calls || 0);
    const fail = Number(s.failed_calls || 0);
    const pct = (n) => total > 0 ? Math.round((n / total) * 100) : 0;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('cdrDonutTotal', total.toLocaleString('en-IN'));
    setTxt('cdrDonutConnCount', conn.toLocaleString('en-IN'));
    setTxt('cdrDonutConnPct', `(${pct(conn)}%)`);
    setTxt('cdrDonutMissCount', miss.toLocaleString('en-IN'));
    setTxt('cdrDonutMissPct', `(${pct(miss)}%)`);
    setTxt('cdrDonutNoAnsCount', noAns.toLocaleString('en-IN'));
    setTxt('cdrDonutNoAnsPct', `(${pct(noAns)}%)`);
    setTxt('cdrDonutBusyCount', busy.toLocaleString('en-IN'));
    setTxt('cdrDonutBusyPct', `(${pct(busy)}%)`);
    setTxt('cdrDonutFailCount', fail.toLocaleString('en-IN'));
    setTxt('cdrDonutFailPct', `(${pct(fail)}%)`);

    const chartData = total > 0 ? [conn, miss, noAns, busy, fail] : [0, 0, 0, 0, 0];
    if (_cdrLogsStatusChart) {
        _cdrLogsStatusChart.data.datasets[0].data = chartData;
        _cdrLogsStatusChart.update();
        return;
    }

    _cdrLogsStatusChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Connected', 'Missed', 'No Answer', 'Busy', 'Failed'],
            datasets: [{
                data: chartData,
                backgroundColor: ['#10b981', '#ef4444', '#f97316', '#ec4899', '#2563eb'],
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#0f172a', cornerRadius: 8 }
            }
        }
    });
}

// 6. Chart: Call Trend (Real-Time Dynamic)
function initLogsTrendChart(trend = []) {
    const ctx = document.getElementById('logsTrendChart');
    if (!ctx) return;

    const labels = trend.map(t => {
        if (!t.date) return '';
        const d = new Date(t.date);
        return isNaN(d.getTime()) ? String(t.date) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    });
    const dTotal = trend.map(t => Number(t.total || 0));
    const dConn = trend.map(t => Number(t.connected || 0));
    const dMiss = trend.map(t => Number(t.missed || 0));

    if (_cdrLogsTrendChart) {
        _cdrLogsTrendChart.data.labels = labels;
        _cdrLogsTrendChart.data.datasets[0].data = dTotal;
        _cdrLogsTrendChart.data.datasets[1].data = dConn;
        _cdrLogsTrendChart.data.datasets[2].data = dMiss;
        _cdrLogsTrendChart.update();
        return;
    }

    _cdrLogsTrendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [
                { label: 'Total Calls', data: dTotal, borderColor: '#2563eb', backgroundColor: '#2563eb', borderWidth: 2, tension: 0.3, pointRadius: 3 },
                { label: 'Connected', data: dConn, borderColor: '#10b981', backgroundColor: '#10b981', borderWidth: 2, tension: 0.3, pointRadius: 3 },
                { label: 'Missed', data: dMiss, borderColor: '#ef4444', backgroundColor: '#ef4444', borderWidth: 2, tension: 0.3, pointRadius: 3 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#0f172a', cornerRadius: 8 }
            },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#64748b', font: { family: 'Inter', size: 9 } } },
                y: { min: 0, beginAtZero: true, ticks: { precision: 0, color: '#64748b', font: { family: 'Inter', size: 9 } }, grid: { color: '#f1f5f9' } }
            }
        }
    });
}

// 7. Chart: Top Telecallers by Calls (Real-Time Dynamic)
function initTopTelecallersChart(topList = []) {
    const ctx = document.getElementById('topTelecallersChart');
    if (!ctx) return;

    const labels = topList.map(t => t.name || 'Agent');
    const values = topList.map(t => Number(t.total || 0));
    const colors = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];

    if (_cdrTopTelecallersChart) {
        _cdrTopTelecallersChart.data.labels = labels;
        _cdrTopTelecallersChart.data.datasets[0].data = values;
        _cdrTopTelecallersChart.data.datasets[0].backgroundColor = labels.map((_, i) => colors[i % colors.length]);
        _cdrTopTelecallersChart.update();
        return;
    }

    _cdrTopTelecallersChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: labels.map((_, i) => colors[i % colors.length]),
                borderRadius: 4,
                barThickness: 10
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#0f172a', cornerRadius: 8 }
            },
            scales: {
                x: { min: 0, beginAtZero: true, ticks: { precision: 0, color: '#64748b', font: { family: 'Inter', size: 9 } }, grid: { color: '#f1f5f9' } },
                y: {
                    grid: { display: false },
                    ticks: { color: '#334155', font: { family: 'Inter', size: 10, weight: 'bold' } }
                }
            }
        }
    });
}

let _recStorageChart = null;
let _recDurationTrendChart = null;
let _recTopTelecallersChart = null;

// 8. Chart: Recording Storage Donut Chart (Real-Time Dynamic)
function initRecordingStorageChart(stor = null) {
    const ctx = document.getElementById('recordingStorageChart');
    if (!ctx) return;

    const s = stor || {};
    const total = Number(s.total || 0);
    const r2 = Number(s.stored_r2 || 0);
    const pend = Number(s.pending || 0);
    const fail = Number(s.failed || 0);
    const pct = (n) => total > 0 ? Math.round((n / total) * 100) : 0;

    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setT('recStorageTotal', total.toLocaleString('en-IN'));
    setT('recStorR2Cnt', r2.toLocaleString('en-IN'));
    setT('recStorR2Pct', `(${pct(r2)}%)`);
    setT('recStorPendCnt', pend.toLocaleString('en-IN'));
    setT('recStorPendPct', `(${pct(pend)}%)`);
    setT('recStorFailCnt', fail.toLocaleString('en-IN'));
    setT('recStorFailPct', `(${pct(fail)}%)`);

    const chartData = [r2, pend, fail];
    if (_recStorageChart) {
        _recStorageChart.data.datasets[0].data = chartData;
        _recStorageChart.update();
        return;
    }

    _recStorageChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Stored in R2', 'Pending Sync', 'Failed'],
            datasets: [{
                data: chartData,
                backgroundColor: ['#10b981', '#f59e0b', '#ef4444'],
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#0f172a', cornerRadius: 8 }
            }
        }
    });
}

// 9. Chart: Recording Duration Trend Bar Chart (Real-Time Dynamic)
function initRecordingDurationTrendChart(trend = []) {
    const ctx = document.getElementById('recordingDurationTrendChart');
    if (!ctx) return;

    const labels = trend.map(t => {
        if (!t.date) return '';
        const d = new Date(t.date);
        return isNaN(d.getTime()) ? String(t.date) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    });
    const hoursData = trend.map(t => Number(t.hours || 0));

    if (_recDurationTrendChart) {
        _recDurationTrendChart.data.labels = labels;
        _recDurationTrendChart.data.datasets[0].data = hoursData;
        _recDurationTrendChart.update();
        return;
    }

    _recDurationTrendChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Total Duration (Hours)',
                data: hoursData,
                backgroundColor: '#2563eb',
                borderRadius: 3,
                barThickness: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#0f172a',
                    cornerRadius: 8,
                    callbacks: { label: (ctx) => ` Duration: ${ctx.raw} hrs` }
                }
            },
            scales: {
                x: { grid: { display: false }, ticks: { color: '#64748b', font: { family: 'Inter', size: 9 } } },
                y: { min: 0, beginAtZero: true, ticks: { color: '#64748b', font: { family: 'Inter', size: 9 }, callback: (v) => `${v}h` }, grid: { color: '#f1f5f9' } }
            }
        }
    });
}

// 10. Chart: Top Telecallers by Recording Time Horizontal Bar Chart (Real-Time Dynamic)
function initTopTelecallersRecordingChart(topList = []) {
    const ctx = document.getElementById('topTelecallersRecordingChart');
    if (!ctx) return;

    const labels = topList.map(t => t.name || 'Agent');
    const values = topList.map(t => Number(t.hours || 0));
    const colors = ['#2563eb', '#0284c7', '#8b5cf6', '#f59e0b', '#ec4899', '#10b981'];

    if (_recTopTelecallersChart) {
        _recTopTelecallersChart.data.labels = labels;
        _recTopTelecallersChart.data.datasets[0].data = values;
        _recTopTelecallersChart.data.datasets[0].backgroundColor = labels.map((_, i) => colors[i % colors.length]);
        _recTopTelecallersChart.update();
        return;
    }

    _recTopTelecallersChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: labels.map((_, i) => colors[i % colors.length]),
                borderRadius: 4,
                barThickness: 10
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#0f172a',
                    cornerRadius: 8,
                    callbacks: { label: (ctx) => ` ${ctx.raw} hrs` }
                }
            },
            scales: {
                x: { min: 0, beginAtZero: true, ticks: { color: '#64748b', font: { family: 'Inter', size: 9 }, callback: (v) => `${v}h` }, grid: { color: '#f1f5f9' } },
                y: {
                    grid: { display: false },
                    ticks: { color: '#334155', font: { family: 'Inter', size: 10, weight: 'bold' } }
                }
            }
        }
    });
}

window._perfCharts = window._perfCharts || {};

// 11. Performance Tab: Call Status Distribution Doughnut Chart
function initPerfStatusDistChart() {
    const ctx = document.getElementById('perfStatusDistChart');
    if (!ctx) return;

    window._perfCharts.statusDist = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Connected', 'Missed', 'No Answer', 'Busy', 'Failed'],
            datasets: [{
                data: [0, 0, 0, 0, 0],
                backgroundColor: ['#10b981', '#ef4444', '#f59e0b', '#8b5cf6', '#334155'],
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '76%',
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#0f172a', cornerRadius: 8 }
            }
        }
    });
}

// 12. Performance Tab: Call Trend Line Chart
function initPerfCallTrendChart() {
    const ctx = document.getElementById('perfCallTrendChart');
    if (!ctx) return;

    window._perfCharts.callTrend = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Total Calls',
                    data: [],
                    borderColor: '#2563eb',
                    backgroundColor: '#2563eb',
                    borderWidth: 2,
                    tension: 0.35,
                    pointRadius: 2.5,
                    pointHoverRadius: 5
                },
                {
                    label: 'Connected',
                    data: [],
                    borderColor: '#10b981',
                    backgroundColor: '#10b981',
                    borderWidth: 2,
                    tension: 0.35,
                    pointRadius: 2.5,
                    pointHoverRadius: 5
                },
                {
                    label: 'Missed',
                    data: [],
                    borderColor: '#ef4444',
                    backgroundColor: '#ef4444',
                    borderWidth: 2,
                    tension: 0.35,
                    pointRadius: 2.5,
                    pointHoverRadius: 5
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#0f172a', cornerRadius: 8 }
            },
            scales: {
                x: {
                    grid: { color: '#f1f5f9' },
                    ticks: { color: '#64748b', font: { family: 'Inter', size: 9 }, maxTicksLimit: 10 }
                },
                y: {
                    beginAtZero: true,
                    ticks: { color: '#64748b', font: { family: 'Inter', size: 9 } },
                    grid: { color: '#f1f5f9' }
                }
            }
        }
    });
}

// 13. Performance Tab: Call Type Distribution Doughnut Chart
function initPerfCallTypeDistChart() {
    const ctx = document.getElementById('perfCallTypeDistChart');
    if (!ctx) return;

    window._perfCharts.callType = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Outbound', 'Inbound', 'Others'],
            datasets: [{
                data: [0, 0, 0],
                backgroundColor: ['#2563eb', '#06b6d4', '#8b5cf6'],
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '76%',
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#0f172a', cornerRadius: 8 }
            }
        }
    });
}

// 14. Performance Tab: Call Time Analysis Stacked Bar Chart
function initPerfCallTimeAnalysisChart() {
    const ctx = document.getElementById('perfCallTimeAnalysisChart');
    if (!ctx) return;

    window._perfCharts.timeAnalysis = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['9 AM - 12 PM', '12 PM - 3 PM', '3 PM - 6 PM', '6 PM - 9 PM'],
            datasets: [
                {
                    label: 'Connected',
                    data: [0, 0, 0, 0],
                    backgroundColor: '#10b981',
                    borderRadius: 2
                },
                {
                    label: 'Missed',
                    data: [0, 0, 0, 0],
                    backgroundColor: '#ef4444',
                    borderRadius: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#0f172a', cornerRadius: 8 }
            },
            scales: {
                x: {
                    stacked: true,
                    grid: { display: false },
                    ticks: { color: '#64748b', font: { family: 'Inter', size: 9 } }
                },
                y: {
                    stacked: true,
                    beginAtZero: true,
                    ticks: { color: '#64748b', font: { family: 'Inter', size: 9 } },
                    grid: { color: '#f1f5f9' }
                }
            }
        }
    });
}

// 15. Performance Tab: Average Call Duration Vertical Bar Chart
function initPerfAvgCallDurationChart() {
    const ctx = document.getElementById('perfAvgCallDurationChart');
    if (!ctx) return;

    window._perfCharts.avgDuration = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: [],
            datasets: [{
                data: [],
                backgroundColor: ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'],
                borderRadius: 4,
                barThickness: 28
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#0f172a',
                    cornerRadius: 8,
                    callbacks: {
                        label: (c) => ` Avg Talk Time: ${c.raw}s`
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#475569', font: { family: 'Inter', size: 9, weight: '600' } }
                },
                y: {
                    beginAtZero: true,
                    ticks: { color: '#64748b', font: { family: 'Inter', size: 9 }, callback: (v) => `${v}s` },
                    grid: { color: '#f1f5f9' }
                }
            }
        }
    });
}

// 16. Performance Tab: Best Calling Days Vertical Bar Chart
function initPerfBestCallingDaysChart() {
    const ctx = document.getElementById('perfBestCallingDaysChart');
    if (!ctx) return;

    window._perfCharts.bestDays = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            datasets: [{
                label: 'Total Calls',
                data: [0, 0, 0, 0, 0, 0, 0],
                backgroundColor: '#2563eb',
                borderRadius: 4,
                barThickness: 24
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#0f172a', cornerRadius: 8 }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#475569', font: { family: 'Inter', size: 9, weight: '600' } }
                },
                y: {
                    beginAtZero: true,
                    ticks: { color: '#64748b', font: { family: 'Inter', size: 9 } },
                    grid: { color: '#f1f5f9' }
                }
            }
        }
    });
}

// ==========================================
// REAL BACKEND TELEPHONY API INTEGRATION
// ==========================================

async function loadOverviewData() {
    try {
        const res = await safeFetchJson('/telephony/overview');
        if (!res || !res.success) return;

        const t = res.today || {};
        const y = res.yesterday || {};
        const ag = res.agents || {};
        const dids = res.dids || {};

        const fmtDurationHm = (secs) => {
            const s = Math.max(0, Math.round(Number(secs || 0)));
            const h = Math.floor(s / 3600);
            const m = Math.floor((s % 3600) / 60);
            const remS = s % 60;
            if (h > 0) return `${h}h ${m}m`;
            if (m > 0) return `${m}m ${remS}s`;
            return `${remS}s`;
        };
        const fmtTrend = (cur, prev, invertGood = false) => {
            if (!prev && !cur) return 'Today <span style="color:#64748b;">0%</span>';
            if (!prev) return `Today <span class="trend-up"><i class="fas fa-arrow-up"></i> Live</span>`;
            const pct = Math.round(((cur - prev) / prev) * 100);
            const up = pct >= 0;
            const cls = (invertGood ? !up : up) ? 'trend-up' : 'trend-down';
            const icon = up ? 'fa-arrow-up' : 'fa-arrow-down';
            return `Today <span class="${cls}"><i class="fas ${icon}"></i> ${Math.abs(pct)}%</span>`;
        };

        const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        const setHtml = (id, h) => { const el = document.getElementById(id); if (el) el.innerHTML = h; };

        setText('ovTotalCalls', (t.total_calls || 0).toLocaleString('en-IN'));
        setHtml('ovTotalCallsTrend', fmtTrend(t.total_calls || 0, y.total_calls || 0));

        setText('ovConnectedCalls', (t.connected_calls || 0).toLocaleString('en-IN'));
        setHtml('ovConnectedTrend', fmtTrend(t.connected_calls || 0, y.connected_calls || 0));

        setText('ovMissedCalls', (t.missed_calls || 0).toLocaleString('en-IN'));
        setHtml('ovMissedTrend', fmtTrend(t.missed_calls || 0, y.missed_calls || 0, true));

        setText('ovTalkTime', fmtDurationHm(t.talk_seconds || 0));
        setHtml('ovTalkTimeTrend', fmtTrend(t.talk_seconds || 0, y.talk_seconds || 0));

        setText('ovTotalAgents', (ag.total || 0).toLocaleString('en-IN'));
        setHtml('ovActiveAgentsSub', `Active <span class="sub-active-green">${ag.active || 0} Active</span>`);

        setText('ovTotalDids', (dids.total || 0).toLocaleString('en-IN'));
        setHtml('ovActiveDidsSub', `Assigned <span class="sub-active-green">${dids.active || 0} Active</span>`);

        // Lower Card 1: Today's Call Summary pills & Hourly Chart
        setText('ovSummaryConnected', `● Connected ${t.connected_calls || 0}`);
        setText('ovSummaryMissed', `● Missed ${t.missed_calls || 0}`);
        setText('ovSummaryBusy', `● Busy ${t.busy_calls || 0}`);
        setText('ovSummaryTotal', `● Total ${t.total_calls || 0}`);

        if (window._ovSummaryChart) {
            const hourly = Array.isArray(res.hourly) ? res.hourly : [];
            const hourMap = new Map(hourly.map(r => [r.hour, r]));
            const minH = hourly.length ? Math.min(9, ...hourly.map(r => r.hour)) : 9;
            const maxH = hourly.length ? Math.max(18, ...hourly.map(r => r.hour)) : 18;
            const labels = [];
            const connData = [];
            for (let h = minH; h <= maxH; h++) {
                const ampm = h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`;
                labels.push(ampm);
                connData.push(hourMap.get(h)?.connected_calls || 0);
            }
            window._ovSummaryChart.data.labels = labels;
            window._ovSummaryChart.data.datasets[0].data = connData;
            window._ovSummaryChart.update('none');
        }

        // Lower Card 2: Call Status Distribution Donut & Legend
        const total = t.total_calls || 0;
        const pctOf = (v) => total > 0 ? Math.round((v / total) * 100) : 0;
        setText('ovDonutTotal', total.toLocaleString('en-IN'));
        setHtml('ovDistConnected', `${t.connected_calls || 0} <span style="font-weight: 500; color: #64748b;">(${pctOf(t.connected_calls || 0)}%)</span>`);
        setHtml('ovDistMissed', `${t.missed_calls || 0} <span style="font-weight: 500; color: #64748b;">(${pctOf(t.missed_calls || 0)}%)</span>`);
        setHtml('ovDistBusy', `${t.busy_calls || 0} <span style="font-weight: 500; color: #64748b;">(${pctOf(t.busy_calls || 0)}%)</span>`);
        setHtml('ovDistFailed', `${t.failed_calls || 0} <span style="font-weight: 500; color: #64748b;">(${pctOf(t.failed_calls || 0)}%)</span>`);

        if (window._ovDistChart) {
            window._ovDistChart.data.datasets[0].data = [
                t.connected_calls || 0,
                t.missed_calls || 0,
                t.busy_calls || 0,
                t.failed_calls || 0
            ];
            window._ovDistChart.update('none');
        }

        // Lower Card 3: Top Agents Today
        const topBody = document.getElementById('ovTopAgentsBody');
        if (topBody) {
            const top = Array.isArray(res.top_agents) ? res.top_agents : [];
            if (!top.length) {
                topBody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:1.25rem;">No calls recorded today yet.</td></tr>';
            } else {
                topBody.innerHTML = top.map(a => `
                    <tr>
                        <td style="font-weight: 700; color: #0f172a;">${a.agent_name}</td>
                        <td>${a.total_calls}</td>
                        <td style="color: #10b981; font-weight: 700;">${a.connected_calls}</td>
                        <td style="color: #ef4444; font-weight: 700;">${a.missed_calls}</td>
                        <td>${fmtDurationHm(a.talk_seconds)}</td>
                    </tr>
                `).join('');
            }
        }
    } catch (err) {
        console.warn('loadOverviewData error:', err.message);
    }
}

async function loadTelephonyData() {
    console.log("📡 Connecting Acefone Frontend to Backend API...");
    await Promise.allSettled([
        loadOverviewData(),
        loadIntegrationDetails(),
        loadCrmUsers(),
        loadAcefoneAgents(),
        loadDids(),
        loadAgents(),
        loadCdrCallLogs(),
        loadPerformanceData(),
        window.loadLiveAgentStatus ? window.loadLiveAgentStatus() : Promise.resolve()
    ]);

    if (!window._ovAutoRefreshTimer) {
        window._ovAutoRefreshTimer = setInterval(() => {
            const ovPanel = document.getElementById('tab-panel-overview');
            if (ovPanel && ovPanel.style.display !== 'none') {
                loadOverviewData();
                loadCdrCallLogs();
            }
        }, 15000);
    }
}

// Global stores
window.rawCrmUsers = [];
window.rawAcefoneAgents = [];
window.rawDids = [];

// 1. Fetch CRM Telecallers/Users
async function loadCrmUsers() {
    try {
        const data = await safeFetchJson('/telephony/crm-users');
        if (data.success && Array.isArray(data.users)) {
            window.rawCrmUsers = data.users;
            renderCrmUsersDropdown(data.users);
        } else {
            renderCrmUsersDropdown([]);
        }
    } catch (err) {
        console.warn("Failed to load CRM users:", err.message);
        renderCrmUsersDropdown([]);
    }
}

function renderCrmUsersDropdown(users) {
    const select = document.getElementById('crmUserSelect');
    const testSelect = document.getElementById('testAgentSelect');
    const didCrmSelect = document.getElementById('didCrmUserSelect');
    const didAgentSelect = document.getElementById('didAcefoneAgentSelect');

    if (users.length === 0) {
        if (select) select.innerHTML = '<option value="">No active CRM telecallers found</option>';
        if (testSelect) testSelect.innerHTML = '<option value="">No active CRM telecallers found</option>';
        if (didCrmSelect) didCrmSelect.innerHTML = '<option value="">No active CRM telecallers found</option>';
        if (didAgentSelect) didAgentSelect.innerHTML = '<option value="">No Acefone agents available</option>';
        return;
    }
    const optionsHtml = '<option value="">Select CRM Telecaller...</option>' +
        users.map(u => `<option value="${u.user_id}">${u.name} (${u.role || 'Telecaller'}${u.phone ? ' - ' + u.phone : ''})</option>`).join('');

    const agentOptionsHtml = '<option value="">Select Acefone Agent...</option>' +
        users.map(u => `<option value="${u.name}">${u.name}</option>`).join('');

    if (select) {
        select.innerHTML = optionsHtml;
        select.onchange = function () {
            const userId = this.value;
            const userObj = (window.rawCrmUsers || []).find(u => String(u.user_id) === String(userId));
            const phoneInput = document.getElementById('agentPhoneInput');
            if (userObj && userObj.phone && phoneInput) {
                phoneInput.value = userObj.phone;
            }
        };
    }
    if (testSelect) testSelect.innerHTML = optionsHtml;
    if (didCrmSelect) didCrmSelect.innerHTML = optionsHtml;
    if (didAgentSelect) didAgentSelect.innerHTML = agentOptionsHtml;
    const cdrTelecallerSelect = document.getElementById('cdrFilterTelecaller');
    if (cdrTelecallerSelect) {
        cdrTelecallerSelect.innerHTML = '<option value="All">All Telecallers</option>' +
            users.map(u => `<option value="${u.user_id}">${u.name}</option>`).join('');
    }
    const recTelecallerSelect = document.getElementById('recFilterTelecaller');
    if (recTelecallerSelect) {
        recTelecallerSelect.innerHTML = '<option value="All">All Telecallers</option>' +
            users.map(u => `<option value="${u.user_id}">${u.name}</option>`).join('');
    }
}

// 2. Fetch Acefone Agents
async function loadAcefoneAgents() {
    try {
        const data = await safeFetchJson('/telephony/acefone-agents');
        if (data.success && Array.isArray(data.agents)) {
            window.rawAcefoneAgents = data.agents;
            window.acefoneAgentSource = data.source;
            renderAcefoneAgentsDropdown(data.agents);
        } else {
            renderAcefoneAgentsDropdown([]);
        }
        return data;
    } catch (err) {
        console.warn("Failed to load Acefone agents:", err.message);
        renderAcefoneAgentsDropdown([]);
        return { success: false, error: err.message };
    }
}

function renderAcefoneAgentsDropdown(agents) {
    const select = document.getElementById('acefoneAgentSelect');
    const didAgentSelect = document.getElementById('didAcefoneAgentSelect');
    if (agents.length === 0) {
        if (select) select.innerHTML = '<option value="">No Acefone agents available</option>';
        if (didAgentSelect) didAgentSelect.innerHTML = '<option value="">No Acefone agents available</option>';
        return;
    }
    const optionsHtml = '<option value="">Select Acefone Agent...</option>' +
        agents.map(a => `<option value="${a.agent_name}">${a.agent_name} (Ext: ${a.extension})</option>`).join('');

    if (select) select.innerHTML = optionsHtml;
    if (didAgentSelect) didAgentSelect.innerHTML = optionsHtml;
}

// Sync Agents from Acefone API
window.syncAgentsFromAcefone = async function () {
    try {
        const res = await loadAcefoneAgents();
        await loadCrmUsers();
        if (window.showAlert) {
            if (res && res.source === 'acefone_api') {
                window.showAlert("Sync Complete", `✅ Successfully fetched ${window.rawAcefoneAgents.length || 0} live agents directly from Acefone API!`, "success");
            } else {
                window.showAlert("Acefone Token Notice", `⚠️ Acefone API returned 403 (Permission Denied) on /v1/users.\n\nTo fetch live agents directly from Acefone, please edit your API token in Acefone Portal and enable 'Users / Agent Management' scope.`, "info");
            }
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Sync Failed", err.message, "error");
    }
};

// Auto-populate Extension and Agent Mobile when Acefone Agent is selected
window.onAcefoneAgentChange = function () {
    const select = document.getElementById('acefoneAgentSelect');
    const extInput = document.getElementById('extensionInput');
    const phoneInput = document.getElementById('agentPhoneInput');
    if (!select || !extInput) return;

    const selectedId = select.value;
    const agent = window.rawAcefoneAgents.find(a => String(a.acefone_agent_id) === String(selectedId));

    if (agent) {
        extInput.value = agent.extension || '';
        if (phoneInput && agent.agent_phone) phoneInput.value = agent.agent_phone;
    } else {
        extInput.value = '';
    }
};

// When a CRM Telecaller is picked from the dropdown, pre-fill form if already mapped
window.onCrmUserChange = function () {
    const crmUserSelect = document.getElementById('crmUserSelect');
    const acefoneAgentInput = document.getElementById('acefoneAgentNameInput') || document.getElementById('acefoneAgentSelect');
    const extInput = document.getElementById('extensionInput');
    const phoneInput = document.getElementById('agentPhoneInput');
    const defaultDidSelect = document.getElementById('defaultDidSelect');
    if (!crmUserSelect) return;

    const selectedUserId = crmUserSelect.value;
    if (!selectedUserId) return;

    const existingMapping = (window.rawMappedAgents || []).find(m => String(m.crm_user_id) === String(selectedUserId));

    if (existingMapping) {
        if (acefoneAgentInput) acefoneAgentInput.value = existingMapping.agent_name || existingMapping.acefone_agent_id || '';
        if (extInput) extInput.value = existingMapping.extension || '';
        if (phoneInput) phoneInput.value = existingMapping.agent_phone || '';

        // Check assigned DIDs
        const assignedIds = (existingMapping.assigned_dids || []).map(d => String(d.id));
        document.querySelectorAll('input[name="did_checkbox"]').forEach(cb => {
            cb.checked = assignedIds.includes(String(cb.value));
        });

        // Update default DID dropdown & value
        updateDefaultDidOptions();
        if (defaultDidSelect && existingMapping.default_outbound_did_id) {
            defaultDidSelect.value = existingMapping.default_outbound_did_id;
        }

        // Set calling mode radio
        const callingChannel = existingMapping.calling_channel || 'extension';
        const radio = document.querySelector(`input[name="callingChannel"][value="${callingChannel}"]`);
        if (radio) radio.checked = true;
    }
};

// 3. Fetch DIDs Inventory & Render Checkbox Group
async function loadDids() {
    try {
        const data = await safeFetchJson('/telephony/dids');
        if (data.success && Array.isArray(data.dids)) {
            window.rawDids = data.dids;
            renderDidsTable(data.dids);
            renderDidsCheckboxGroup(data.dids);
        }
    } catch (err) {
        console.warn("Failed to load DIDs:", err.message);
    }
}

function renderDidsCheckboxGroup(dids) {
    const container = document.getElementById('assignedDidsGroup');
    if (!container) return;

    if (dids.length === 0) {
        container.innerHTML = '<div style="font-size: 0.75rem; color: #64748b;">No active DIDs configured in inventory</div>';
        return;
    }

    const editingAgentId = window.editingAgentId ? parseInt(window.editingAgentId) : null;

    container.innerHTML = dids.map(d => {
        const assignedToAgentId = d.telephony_agent_id ? parseInt(d.telephony_agent_id) : null;
        const isAssignedToOther = assignedToAgentId && assignedToAgentId !== editingAgentId;
        const agentLabel = d.acefone_agent_name || d.crm_user_name || 'Another Agent';

        if (isAssignedToOther) {
            return `
                <label style="display: flex; align-items: center; justify-content: space-between; font-size: 0.76rem; font-weight: 600; color: #94a3b8; cursor: not-allowed; padding: 0.2rem 0; opacity: 0.75;" title="Already assigned to ${agentLabel}">
                    <span style="display: flex; align-items: center; gap: 0.4rem;">
                        <input type="checkbox" name="did_checkbox" value="${d.id}" data-number="${d.did_number}" disabled style="cursor: not-allowed;">
                        <span style="font-family: monospace; font-size: 0.8rem; text-decoration: line-through;">${d.did_number}</span>
                        <span style="color: #ef4444; font-weight: 700; font-size: 0.72rem;">(Assigned to ${agentLabel})</span>
                    </span>
                    <span class="badge-status" style="font-size: 0.65rem; padding: 0.15rem 0.4rem; background: #fee2e2; color: #dc2626; border-radius: 4px;">● Occupied</span>
                </label>
            `;
        }

        return `
            <label style="display: flex; align-items: center; justify-content: space-between; font-size: 0.76rem; font-weight: 600; color: #0f172a; cursor: pointer; padding: 0.2rem 0;">
                <span style="display: flex; align-items: center; gap: 0.4rem;">
                    <input type="checkbox" name="did_checkbox" value="${d.id}" data-number="${d.did_number}" onchange="updateDefaultDidOptions()" accent-color="#10b981">
                    <span style="font-family: monospace; font-size: 0.8rem;">${d.did_number}</span>
                    <span style="color: #64748b; font-weight: 500;">(${d.display_name || 'Main'})</span>
                </span>
                <span class="badge-status badge-connected" style="font-size: 0.65rem; padding: 0.15rem 0.4rem;">● Available</span>
            </label>
        `;
    }).join('');

    updateDefaultDidOptions();
}

// Dynamic Default Outbound DID Dropdown (Picks only from assigned DIDs)
window.updateDefaultDidOptions = function () {
    const select = document.getElementById('defaultDidSelect');
    if (!select) return;

    const checkboxes = document.querySelectorAll('input[name="did_checkbox"]:checked');
    if (checkboxes.length === 0) {
        select.innerHTML = '<option value="">Select DID from assigned checkboxes above...</option>';
        select.disabled = true;
        return;
    }

    select.disabled = false;
    const currentVal = select.value;

    select.innerHTML = '<option value="">Select Default Outbound DID...</option>' +
        Array.from(checkboxes).map(cb => {
            const id = cb.value;
            const num = cb.getAttribute('data-number');
            return `<option value="${id}">${num} (Outbound Default)</option>`;
        }).join('');

    if (currentVal && Array.from(checkboxes).some(cb => cb.value === currentVal)) {
        select.value = currentVal;
    } else if (checkboxes.length > 0) {
        select.value = checkboxes[0].value;
    }
};

// Form Reset Helper
window.resetAgentMappingForm = function () {
    window.editingAgentId = null;
    const form = document.getElementById('agentMappingForm');
    if (form) form.reset();
    if (window.rawDids) renderDidsCheckboxGroup(window.rawDids);
    document.querySelectorAll('input[name="did_checkbox"]').forEach(cb => cb.checked = false);
    if (window.updateDefaultDidOptions) updateDefaultDidOptions();

    const saveBtn = document.getElementById('btnSaveAgentMapping');
    if (saveBtn) {
        saveBtn.innerHTML = '<i class="fas fa-save"></i> Save Mapping';
        saveBtn.classList.remove('btn-editing');
    }
    const formTitle = document.getElementById('agentMappingFormTitle');
    if (formTitle) {
        formTitle.innerHTML = `<i class="fas fa-user-plus" style="color: #2563eb; margin-right: 0.35rem;"></i> Add / Edit Mapping`;
    }
};

// 4. Save Agent Mapping Handler
window.saveAgentMapping = async function (event) {
    if (event) event.preventDefault();

    const crmUserSelect = document.getElementById('crmUserSelect');
    const acefoneAgentInput = document.getElementById('acefoneAgentNameInput') || document.getElementById('acefoneAgentSelect');
    const extInput = document.getElementById('extensionInput');
    const phoneInput = document.getElementById('agentPhoneInput');
    const defaultDidSelect = document.getElementById('defaultDidSelect');
    const channelRadio = document.querySelector('input[name="callingChannel"]:checked');

    const crmUserId = crmUserSelect ? crmUserSelect.value : '';
    const agentNameInputVal = acefoneAgentInput ? acefoneAgentInput.value.trim() : '';
    const extension = extInput ? extInput.value.trim() : '';
    const agentPhone = phoneInput ? phoneInput.value.trim() : '';
    const defaultOutboundDidId = defaultDidSelect ? defaultDidSelect.value : '';
    const callingChannel = channelRadio ? channelRadio.value : 'extension';

    const selectedDidCheckboxes = document.querySelectorAll('input[name="did_checkbox"]:checked');
    const didIds = Array.from(selectedDidCheckboxes).map(cb => parseInt(cb.value));

    if (!crmUserId) {
        if (window.showAlert) window.showAlert('Required Field', 'Please select a CRM Telecaller.', 'error');
        else alert('Please select a CRM Telecaller.');
        return;
    }

    if (!agentNameInputVal) {
        if (window.showAlert) window.showAlert('Required Field', 'Please enter an Acefone Agent name.', 'error');
        else alert('Please enter an Acefone Agent name.');
        return;
    }

    if (!agentPhone) {
        if (window.showAlert) window.showAlert('Required Field', 'Please enter Agent Mobile Number.', 'error');
        else alert('Please enter Agent Mobile Number.');
        return;
    }

    if (didIds.length === 0) {
        if (window.showAlert) window.showAlert('Required Field', 'Please assign at least 1 DID number.', 'error');
        else alert('Please assign at least 1 DID number.');
        return;
    }

    if (!defaultOutboundDidId) {
        if (window.showAlert) window.showAlert('Required Field', 'Please select a Default Outbound DID.', 'error');
        else alert('Please select a Default Outbound DID.');
        return;
    }

    const agentName = agentNameInputVal;
    const acefoneAgentId = `ace_agent_${agentName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

    const saveBtn = document.getElementById('btnSaveAgentMapping');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    }

    try {
        const data = await safeFetchJson('/telephony/agents/map', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id: window.editingAgentId || null,
                crm_user_id: crmUserId,
                acefone_agent_id: acefoneAgentId,
                agent_name: agentName,
                agent_phone: agentPhone,
                extension: extension,
                calling_channel: callingChannel,
                default_outbound_did_id: defaultOutboundDidId,
                did_ids: didIds
            })
        });

        if (data.success) {
            if (window.showAlert) {
                window.showAlert('Mapping Saved', `✅ Telecaller ${agentName} successfully mapped with DIDs!`, 'success');
            } else {
                alert(`✅ Telecaller ${agentName} successfully mapped with DIDs!`);
            }
            resetAgentMappingForm();
            await loadAgents();
        } else {
            if (window.showAlert) {
                window.showAlert('Mapping Error', data.error || 'Failed to save mapping', 'error');
            } else {
                alert(`❌ Mapping Error: ${data.error || 'Failed'}`);
            }
        }
    } catch (err) {
        if (window.showAlert) {
            window.showAlert('Network Error', err.message, 'error');
        } else {
            alert(`❌ Network Error: ${err.message}`);
        }
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = window.editingAgentId ? '<i class="fas fa-check-circle"></i> Update Mapping' : '<i class="fas fa-save"></i> Save Mapping';
        }
    }
};

// 5. Fetch & Render Mapped Agents Table
async function loadAgents() {
    try {
        const data = await safeFetchJson('/telephony/agents');
        if (data.success && Array.isArray(data.agents)) {
            window.rawMappedAgents = data.agents;
            renderAgentsTable(data.agents);
        }
    } catch (err) {
        console.warn("Failed to load agents:", err.message);
    }
}

function acefoneAvatarInner(avatarUrl, initials) {
    if (!avatarUrl) return initials;
    const base = window.BASE_URL || (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '');
    const src = avatarUrl.startsWith('http') ? avatarUrl : `${base}${avatarUrl}`;
    return `<img src="${src}" alt="${initials}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;" onerror="this.style.display='none';this.parentNode.textContent='${initials}';">`;
}

function renderAgentsTable(agents) {
    const tableBody = document.getElementById('agentsTableBody');
    if (!tableBody) return;

    if (agents.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="9" style="text-align: center; color: #64748b; padding: 2rem;">
                    <i class="fas fa-user-slash" style="font-size: 1.5rem; color: #94a3b8; margin-bottom: 0.5rem; display: block;"></i>
                    No mapped telecaller agents found. Fill the form on the right to assign an agent.
                </td>
            </tr>
        `;
        return;
    }

    tableBody.innerHTML = agents.map((agent, index) => {
        const assignedDidsList = (agent.assigned_dids || []).map(d => d.did_number).join(', ') || agent.default_did_number || 'No DIDs';
        const avatarBgColors = ['#ec4899', '#a855f7', '#14b8a6', '#3b82f6', '#f59e0b', '#0ea5e9'];
        const avatarBg = avatarBgColors[index % avatarBgColors.length];
        const initials = agent.crm_user_name ? agent.crm_user_name.slice(0, 2).toUpperCase() : 'AG';

        return `
            <tr>
                <td style="font-weight: 700; color: #64748b;">${index + 1}</td>
                <td>
                    <div style="display: flex; align-items: center; gap: 0.5rem;">
                        <div class="mapping-avatar-circle" style="background: ${avatarBg}; color: white; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 0.72rem; overflow: hidden; flex-shrink: 0;">${acefoneAvatarInner(agent.avatar_url, initials)}</div>
                        <div>
                            <div style="font-weight: 800; color: #0f172a;">${agent.crm_user_name || 'CRM Telecaller'}</div>
                            <div style="font-size: 0.68rem; color: #64748b;">(${agent.crm_user_email || 'User ID: ' + agent.crm_user_id})</div>
                        </div>
                    </div>
                </td>
                <td style="font-weight: 600;">
                    ${agent.agent_name}
                    <div style="font-size: 0.68rem; color: #64748b;">(${agent.acefone_agent_id})</div>
                </td>
                <td style="font-family: monospace; font-weight: 700; color: #2563eb;">${agent.extension || '-'}</td>
                <td>${agent.agent_phone || '-'}</td>
                <td>
                    <div style="font-weight: 700; font-size: 0.76rem; color: #0f172a;">${agent.default_did_number ? '★ ' + agent.default_did_number : 'Default DID'}</div>
                    <div style="font-size: 0.68rem; color: #059669; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${assignedDidsList}">
                        ${assignedDidsList}
                    </div>
                </td>
                <td><span class="badge-status ${agent.is_active ? 'badge-connected' : 'badge-missed'}">● ${agent.is_active ? 'Active' : 'Inactive'}</span></td>
                <td style="font-weight: 600; color: #475569; text-transform: capitalize;">${agent.calling_channel}</td>
                <td>
                    <div style="display: flex; align-items: center; gap: 0.35rem;">
                        <button class="btn-test-call-sm" onclick="triggerTestCall('${agent.crm_user_id}')" title="Test Click-to-Call"><i class="fas fa-phone-alt"></i> Test</button>
                        <button class="btn-more-sm" onclick="editAgentMapping(${agent.id})" style="color: #2563eb; background: #eff6ff; border-color: #bfdbfe;" title="Edit Agent Mapping"><i class="fas fa-edit"></i> Edit</button>
                        <button class="btn-more-sm" onclick="deleteAgentMapping(${agent.id}, '${agent.agent_name}')" style="color: #ef4444;" title="Delete Agent Mapping"><i class="fas fa-trash-alt"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

// Edit Agent Mapping Handler
window.editAgentMapping = function (agentId) {
    const agent = (window.rawMappedAgents || []).find(a => a.id === agentId);
    if (!agent) {
        console.warn("Agent not found for ID:", agentId);
        return;
    }

    window.editingAgentId = agentId;
    if (window.rawDids) renderDidsCheckboxGroup(window.rawDids);

    // 1. Select CRM User
    const crmUserSelect = document.getElementById('crmUserSelect');
    if (crmUserSelect) {
        crmUserSelect.value = agent.crm_user_id;
    }

    // 2. Acefone Agent Name
    const acefoneAgentInput = document.getElementById('acefoneAgentNameInput') || document.getElementById('acefoneAgentSelect');
    if (acefoneAgentInput) {
        acefoneAgentInput.value = agent.agent_name || '';
    }

    // 3. Extension
    const extInput = document.getElementById('extensionInput');
    if (extInput) {
        extInput.value = agent.extension || '';
    }

    // 4. Agent Phone
    const phoneInput = document.getElementById('agentPhoneInput');
    if (phoneInput) {
        phoneInput.value = agent.agent_phone || '';
    }

    // 5. Calling Channel radio button
    const channelRadio = document.querySelector(`input[name="callingChannel"][value="${agent.calling_channel || 'both'}"]`);
    if (channelRadio) {
        channelRadio.checked = true;
    }

    // 6. Check assigned DIDs
    const assignedDids = agent.assigned_dids || [];
    const assignedIds = assignedDids.map(d => typeof d === 'object' ? d.id : d);

    document.querySelectorAll('input[name="did_checkbox"]').forEach(cb => {
        const val = parseInt(cb.value);
        cb.checked = assignedIds.includes(val);
    });

    // 7. Update Default DID dropdown options dynamically
    if (window.updateDefaultDidOptions) {
        window.updateDefaultDidOptions();
    }

    // 8. Select default outbound DID
    const defaultDidSelect = document.getElementById('defaultDidSelect');
    if (defaultDidSelect && agent.default_outbound_did_id) {
        defaultDidSelect.value = agent.default_outbound_did_id;
    }

    // 9. Update Form title & Save Button text to show editing state
    const formTitle = document.getElementById('agentMappingFormTitle');
    if (formTitle) {
        formTitle.innerHTML = `<i class="fas fa-edit" style="color: #2563eb; margin-right: 0.35rem;"></i> Edit Mapping: <strong>${agent.agent_name}</strong>`;
    }

    const saveBtn = document.getElementById('btnSaveAgentMapping');
    if (saveBtn) {
        saveBtn.innerHTML = '<i class="fas fa-check-circle"></i> Update Mapping';
        saveBtn.classList.add('btn-editing');
    }

    // Smooth scroll to mapping form
    const targetElement = document.getElementById('agentMappingForm') || document.getElementById('crmUserSelect');
    if (targetElement) {
        targetElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    if (window.showAlert) {
        window.showAlert('Edit Mode', `Loaded mapping details for "${agent.agent_name}". Modify form and click Update Mapping.`, 'info');
    }
};

// Delete Agent Mapping Handler
window.deleteAgentMapping = async function (agentId, agentName) {
    if (!confirm(`Are you sure you want to remove agent mapping for "${agentName}"?`)) return;

    try {
        const data = await safeFetchJson(`/telephony/agents/${agentId}`, { method: 'DELETE' });
        if (data.success) {
            if (window.showAlert) window.showAlert('Deleted', `Agent mapping for ${agentName} removed.`, 'info');
            else alert(`Agent mapping for ${agentName} removed.`);
            await loadAgents();
        } else {
            alert(`Error: ${data.error || 'Failed to delete'}`);
        }
    } catch (err) {
        alert(`Network error: ${err.message}`);
    }
};

// Helper for resolving API endpoint relative to window.API_URL or local backend port 5000
function getApiUrl(endpoint) {
    let base = window.API_URL;
    if (!base) {
        if (window.location && window.location.port === '5000') {
            base = '/api';
        } else {
            base = 'http://127.0.0.1:5000/api';
        }
    }
    base = base.replace(/\/$/, '');
    const path = endpoint.startsWith('/') ? endpoint : '/' + endpoint;
    return `${base}${path}`;
}

async function safeFetchJson(endpoint, options = {}) {
    const fullUrl = getApiUrl(endpoint);
    const token = localStorage.getItem('token');
    const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        ...(options.headers || {})
    };
    const reqOptions = {
        ...options,
        headers
    };
    const res = await fetch(fullUrl, reqOptions);
    const text = await res.text();
    let data;
    try {
        data = JSON.parse(text);
    } catch (e) {
        throw new Error(`Server returned status ${res.status}: ${text.slice(0, 150)}`);
    }
    return data;
}

function getWebhookBaseUrl() {
    if (window.API_URL) {
        return window.API_URL.replace(/\/api\/?$/, '');
    }
    if (window.location && window.location.port === '5000') {
        return window.location.origin;
    }
    return 'http://127.0.0.1:5000';
}

// 1. Fetch Integration Status & Settings
async function loadIntegrationDetails() {
    // Populate Webhook URL
    const webhookUrlEl = document.getElementById('webhookUrlDisplay');
    if (webhookUrlEl) {
        const webhookBase = getWebhookBaseUrl();
        webhookUrlEl.textContent = `${webhookBase}/api/integrations/acefone/webhook`;
    }

    try {
        const data = await safeFetchJson('/telephony/integration');
        if (data.success && data.integration) {
            updateIntegrationUI(data.integration);
        }
    } catch (err) {
        console.warn("Failed to load integration details:", err.message);
    }
}

// Utility: Format Date Time cleanly
function formatDateTime(isoStr) {
    if (!isoStr) return 'Never';
    try {
        const d = new Date(isoStr);
        if (isNaN(d.getTime())) return 'Never';
        return d.toLocaleString('en-US', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: true
        });
    } catch (e) {
        return 'Never';
    }
}

// Comprehensive UI state update for header, overview, and API tab
function updateIntegrationUI(int) {
    const isConfigured = int && int.credential_last_four && int.masked_token !== 'Not Configured';
    const healthStatus = int ? (int.health_status || 'unconfigured') : 'unconfigured';
    const envStr = (int && int.environment) ? (int.environment.charAt(0).toUpperCase() + int.environment.slice(1)) : 'Production';
    const maskedToken = isConfigured ? int.masked_token : 'Not Configured';
    const lastTestedStr = formatDateTime(int ? int.last_tested_at : null);
    const lastWebhookStr = int && int.last_webhook_at ? formatDateTime(int.last_webhook_at) : 'No webhooks received';

    // 1. Inputs
    const configInput = document.getElementById('apiConfigTokenInput');
    if (configInput) configInput.placeholder = isConfigured ? maskedToken : 'Enter your Acefone API token';
    const envSelect = document.getElementById('apiEnvironmentSelect');
    if (envSelect && int && int.environment) envSelect.value = int.environment;

    // 2. Token display elements
    const tokenVal = document.getElementById('apiTokenVal');
    if (tokenVal) tokenVal.textContent = maskedToken;

    // 3. Overview Card Fields
    const overviewEnvVal = document.getElementById('overviewEnvVal');
    if (overviewEnvVal) overviewEnvVal.textContent = envStr;
    const overviewLastTestedVal = document.getElementById('overviewLastTestedVal');
    if (overviewLastTestedVal) overviewLastTestedVal.textContent = lastTestedStr;
    const overviewLastWebhookVal = document.getElementById('overviewLastWebhookVal');
    if (overviewLastWebhookVal) overviewLastWebhookVal.textContent = lastWebhookStr;

    // 4. API Info Fields
    const infoEnvVal = document.getElementById('infoEnvVal');
    if (infoEnvVal) infoEnvVal.textContent = envStr;
    const infoLastTestedVal = document.getElementById('infoLastTestedVal');
    if (infoLastTestedVal) infoLastTestedVal.textContent = lastTestedStr;
    const infoLastWebhookVal = document.getElementById('infoLastWebhookVal');
    if (infoLastWebhookVal) infoLastWebhookVal.textContent = lastWebhookStr;

    // Elements for Header & Badges & Banners
    const headerBadge = document.getElementById('headerStatusBadge');
    const headerDot = document.getElementById('headerStatusDot');
    const headerText = document.getElementById('headerStatusText');

    const ovBadge = document.getElementById('overviewBadgeStatus');
    const ovDot = document.getElementById('overviewBadgeDot');
    const ovText = document.getElementById('overviewBadgeText');
    const ovStatusVal = document.getElementById('overviewStatusVal');

    const apiBanner = document.getElementById('apiBannerContainer');
    const apiBannerIcon = document.getElementById('apiBannerIcon');
    const apiBannerTitle = document.getElementById('apiBannerTitle');
    const apiBannerSub = document.getElementById('apiBannerSub');
    const apiBannerLastTested = document.getElementById('apiBannerLastTested');

    const tokenBadge = document.getElementById('tokenStatusBadge');
    const connBox = document.getElementById('connStatusBox');
    const connDot = document.getElementById('connStatusDot');
    const connTitle = document.getElementById('connStatusTitle');
    const connSub = document.getElementById('connStatusSub');
    const infoTokenStatus = document.getElementById('infoTokenStatusVal');

    if (!isConfigured) {
        // STATE: NOT CONFIGURED
        if (headerBadge) { headerBadge.style.background = '#f1f5f9'; headerBadge.style.color = '#64748b'; }
        if (headerDot) { headerDot.style.background = '#94a3b8'; }
        if (headerText) { headerText.textContent = 'Not Configured'; }

        if (ovBadge) { ovBadge.style.background = '#fef3c7'; ovBadge.style.color = '#b45309'; }
        if (ovDot) { ovDot.style.background = '#f59e0b'; }
        if (ovText) { ovText.textContent = 'Not Configured'; }
        if (ovStatusVal) { ovStatusVal.innerHTML = '<span style="color: #94a3b8;">●</span> Not Configured'; }

        if (apiBanner) { apiBanner.className = 'api-banner-warning'; apiBanner.style.background = '#fffbeb'; apiBanner.style.borderColor = '#fde68a'; }
        if (apiBannerIcon) { apiBannerIcon.innerHTML = '<i class="fas fa-exclamation-triangle" style="color: #d97706;"></i>'; }
        if (apiBannerTitle) { apiBannerTitle.textContent = 'Acefone Integration Not Configured'; }
        if (apiBannerSub) { apiBannerSub.textContent = 'Please enter your Acefone API token below and click Save Settings.'; }
        if (apiBannerLastTested) { apiBannerLastTested.textContent = 'Last tested: Never'; }

        if (tokenBadge) { tokenBadge.style.background = '#f1f5f9'; tokenBadge.style.color = '#64748b'; tokenBadge.style.borderColor = '#cbd5e1'; tokenBadge.innerHTML = '<span style="color: #94a3b8;">●</span> Not Configured'; }

        if (connBox) { connBox.style.background = '#f8fafc'; connBox.style.borderColor = '#e2e8f0'; }
        if (connDot) { connDot.style.background = '#94a3b8'; }
        if (connTitle) { connTitle.textContent = 'Not Configured'; connTitle.style.color = '#475569'; }
        if (connSub) { connSub.textContent = 'Please configure your API token'; }
        if (infoTokenStatus) { infoTokenStatus.innerHTML = '<span style="color: #94a3b8;">●</span> Not Configured'; infoTokenStatus.style.color = '#64748b'; }

    } else if (healthStatus === 'healthy' || healthStatus === 'configured') {
        // STATE: CONNECTED & HEALTHY
        if (headerBadge) { headerBadge.style.background = '#dcfce7'; headerBadge.style.color = '#15803d'; }
        if (headerDot) { headerDot.style.background = '#10b981'; }
        if (headerText) { headerText.textContent = 'Acefone Connected'; }

        if (ovBadge) { ovBadge.style.background = '#dcfce7'; ovBadge.style.color = '#15803d'; }
        if (ovDot) { ovDot.style.background = '#10b981'; }
        if (ovText) { ovText.textContent = 'Connected'; }
        if (ovStatusVal) { ovStatusVal.innerHTML = '<span style="color: #10b981;">●</span> Active'; ovStatusVal.style.color = '#10b981'; }

        if (apiBanner) { apiBanner.className = 'api-banner-success'; apiBanner.style.background = '#f0fdf4'; apiBanner.style.borderColor = '#bbf7d0'; }
        if (apiBannerIcon) { apiBannerIcon.innerHTML = '<i class="fas fa-check-circle" style="color: #10b981;"></i>'; }
        if (apiBannerTitle) { apiBannerTitle.textContent = 'Acefone is connected successfully!'; }
        if (apiBannerSub) { apiBannerSub.textContent = 'Your API token is valid and connection is working.'; }
        if (apiBannerLastTested) { apiBannerLastTested.textContent = `Last tested: ${lastTestedStr}`; }

        if (tokenBadge) { tokenBadge.style.background = '#dcfce7'; tokenBadge.style.color = '#15803d'; tokenBadge.style.borderColor = '#bbf7d0'; tokenBadge.innerHTML = '<span style="color: #10b981;">●</span> Valid'; }

        if (connBox) { connBox.style.background = '#f0fdf4'; connBox.style.borderColor = '#bbf7d0'; }
        if (connDot) { connDot.style.background = '#10b981'; }
        if (connTitle) { connTitle.textContent = 'Connected'; connTitle.style.color = '#10b981'; }
        if (connSub) { connSub.textContent = 'Acefone integration is active'; }
        if (infoTokenStatus) { infoTokenStatus.innerHTML = '<span style="color: #10b981;">●</span> Valid'; infoTokenStatus.style.color = '#10b981'; }

    } else {
        // STATE: FAILED / DEGRADED
        if (headerBadge) { headerBadge.style.background = '#fee2e2'; headerBadge.style.color = '#b91c1c'; }
        if (headerDot) { headerDot.style.background = '#ef4444'; }
        if (headerText) { headerText.textContent = 'Connection Failed'; }

        if (ovBadge) { ovBadge.style.background = '#fee2e2'; ovBadge.style.color = '#b91c1c'; }
        if (ovDot) { ovDot.style.background = '#ef4444'; }
        if (ovText) { ovText.textContent = 'Connection Failed'; }
        if (ovStatusVal) { ovStatusVal.innerHTML = '<span style="color: #ef4444;">●</span> Connection Failed'; ovStatusVal.style.color = '#ef4444'; }

        if (apiBanner) { apiBanner.className = 'api-banner-failed'; apiBanner.style.background = '#fef2f2'; apiBanner.style.borderColor = '#fecaca'; }
        if (apiBannerIcon) { apiBannerIcon.innerHTML = '<i class="fas fa-times-circle" style="color: #ef4444;"></i>'; }
        if (apiBannerTitle) { apiBannerTitle.textContent = 'Acefone Connection Failed'; }
        if (apiBannerSub) { apiBannerSub.textContent = 'API token is invalid or server connection failed. Please verify credentials.'; }
        if (apiBannerLastTested) { apiBannerLastTested.textContent = `Last tested: ${lastTestedStr}`; }

        if (tokenBadge) { tokenBadge.style.background = '#fee2e2'; tokenBadge.style.color = '#b91c1c'; tokenBadge.style.borderColor = '#fecaca'; tokenBadge.innerHTML = '<span style="color: #ef4444;">●</span> Invalid'; }

        if (connBox) { connBox.style.background = '#fef2f2'; connBox.style.borderColor = '#fecaca'; }
        if (connDot) { connDot.style.background = '#ef4444'; }
        if (connTitle) { connTitle.textContent = 'Connection Failed'; connTitle.style.color = '#ef4444'; }
        if (connSub) { connSub.textContent = 'API token is invalid or connection error'; }
        if (infoTokenStatus) { infoTokenStatus.innerHTML = '<span style="color: #ef4444;">●</span> Invalid'; infoTokenStatus.style.color = '#ef4444'; }
    }
}

// Clipboard Helpers
window.copyToClipboard = function (text) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
        if (window.showAlert) window.showAlert('Copied', `Copied to clipboard: ${text}`, 'success');
    }).catch(err => {
        if (window.showAlert) window.showAlert('Copy Error', err.message, 'error');
    });
};

window.copyWebhookUrl = function () {
    const webhookBase = getWebhookBaseUrl();
    const url = `${webhookBase}/api/integrations/acefone/webhook`;
    window.copyToClipboard(url);
};

// Save API Credentials Form Handler
window.saveApiCredentials = async function (event) {
    if (event) event.preventDefault();
    const tokenInput = document.getElementById('apiConfigTokenInput');
    const envSelect = document.getElementById('apiEnvironmentSelect');
    const tokenVal = tokenInput ? tokenInput.value.trim() : '';

    if (!tokenVal) {
        if (window.showAlert) window.showAlert("Required", "Please enter a valid API token.", "error");
        return;
    }

    const saveBtn = document.getElementById('btnSaveApiSettings');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    }

    try {
        const data = await safeFetchJson('/telephony/credentials', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                api_token: tokenVal,
                environment: envSelect ? envSelect.value : 'production'
            })
        });

        if (data.success) {
            if (window.showAlert) {
                window.showAlert("Saved Successfully", `API credentials saved successfully!\nMasked Token: ${data.masked_token}`, "success");
            }
            if (tokenInput) tokenInput.value = '';
            await loadIntegrationDetails();
            await runConnectionTest();
        } else {
            if (window.showAlert) window.showAlert("Save Error", data.error || 'Failed to save settings', "error");
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Network Error", err.message, "error");
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<i class="fas fa-save"></i> Save Settings';
        }
    }
};

// Test Acefone API Connection
window.runConnectionTest = async function () {
    console.log("⚡ Testing connection to Acefone API...");
    try {
        const data = await safeFetchJson('/telephony/test-connection', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        await loadIntegrationDetails();
        if (data.success) {
            if (window.showAlert) {
                window.showAlert("Connection Passed", "✅ Connection Test Passed! Acefone API is connected & healthy.", "success");
            }
        } else {
            if (window.showAlert) {
                window.showAlert("Connection Failed", data.message || data.error || 'Invalid API Token or Network Issue', "error");
            }
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Network Error", err.message, "error");
    }
};



// 3. Fetch DIDs Inventory
async function loadDids() {
    try {
        const data = await safeFetchJson('/telephony/dids');
        if (data.success && Array.isArray(data.dids)) {
            window.rawDids = data.dids;
            renderDidsTable(data.dids);
            renderDidsCheckboxGroup(data.dids);
        }
    } catch (err) {
        console.warn("Failed to load DIDs:", err.message);
    }
}

function updateDidKpiCards(dids) {
    const list = Array.isArray(dids) ? dids : [];
    const total = list.length;
    const active = list.filter(d => d.status === 'active' || d.status === 'ACTIVE').length;
    const assigned = list.filter(d => d.crm_user_id || (d.destination_name && d.destination_name !== '-')).length;
    const unassigned = total - assigned;

    const totalEl = document.getElementById('kpiTotalDidsCount');
    if (totalEl) totalEl.textContent = total;

    const activeEl = document.getElementById('kpiActiveDidsCount');
    if (activeEl) activeEl.textContent = active;

    const assignedEl = document.getElementById('kpiAssignedDidsCount');
    if (assignedEl) assignedEl.textContent = assigned;

    const unassignedEl = document.getElementById('kpiUnassignedDidsCount');
    if (unassignedEl) unassignedEl.textContent = unassigned < 0 ? 0 : unassigned;

    const agentsDidsEl = document.getElementById('agentsTabAvailableDidsCount');
    if (agentsDidsEl) agentsDidsEl.textContent = total;

    const agentsDidsSub = document.getElementById('agentsTabAvailableDidsSub');
    if (agentsDidsSub) {
        agentsDidsSub.innerHTML = `
            <span style="color: #10b981; font-weight: 700;">${assigned} Assigned</span>
            <span style="color: #059669; font-weight: 700; margin-left: 6px;">🍃 ${unassigned < 0 ? 0 : unassigned} Unassigned</span>
        `;
    }
}

function renderDidsTable(dids) {
    updateDidKpiCards(dids);

    const tableBody = document.getElementById('didsTableBody') || document.querySelector('#tab-panel-dids tbody');
    if (!tableBody) return;

    if (dids.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4" style="text-align: center; color: #64748b; padding: 2rem;">
                    <i class="fas fa-sim-card" style="font-size: 1.5rem; color: #94a3b8; margin-bottom: 0.5rem; display: block;"></i>
                    No DIDs found. Enter a DID Number and click "Save DID" to add your virtual number.
                </td>
            </tr>
        `;
        return;
    }

    tableBody.innerHTML = dids.map((did, index) => {
        const statusBadge = did.status === 'active'
            ? '<span class="badge-status badge-connected">● Active</span>'
            : '<span class="badge-status badge-missed">● Inactive</span>';

        return `
            <tr>
                <td style="font-weight: 700; color: #64748b;">${index + 1}</td>
                <td style="font-weight: 800; color: #0f172a; font-family: monospace; font-size: 0.85rem;">
                    ${did.did_number}
                    ${did.display_name ? `<div style="font-size: 0.68rem; color: #64748b; font-family: sans-serif; font-weight: 500;">${did.display_name}</div>` : ''}
                </td>
                <td>${statusBadge}</td>
                <td style="text-align: right; white-space: nowrap;">
                    <button class="btn-edit-sm" onclick="editDid(${did.id})" title="Edit DID"><i class="fas fa-edit"></i> Edit</button>
                    <button class="btn-delete-sm" onclick="deleteDid(${did.id}, '${did.did_number}')" title="Delete DID" style="margin-left: 4px; background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; border-radius: 4px; padding: 0.25rem 0.55rem; font-size: 0.72rem; font-weight: 600; cursor: pointer;"><i class="fas fa-trash-alt"></i> Delete</button>
                </td>
            </tr>
        `;
    }).join('');
}

// Delete DID Handler
window.deleteDid = async function (didId, numberStr) {
    if (!confirm(`Are you sure you want to delete DID number ${numberStr || ''}?`)) return;

    try {
        const data = await safeFetchJson(`/telephony/dids/${didId}`, {
            method: 'DELETE'
        });
        if (data.success) {
            if (window.showAlert) window.showAlert("Deleted", `✅ DID number ${numberStr || ''} deleted successfully!`, "success");
            await loadDids();
        } else {
            if (window.showAlert) window.showAlert("Delete Error", data.error || "Failed to delete DID", "error");
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Network Error", err.message, "error");
    }
};

// Sync DIDs directly from Acefone API (/v1/my_number)
window.syncDidsFromAcefone = async function () {
    const btn = document.getElementById('btnSyncDids');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Syncing...';
    }
    try {
        const data = await safeFetchJson('/telephony/dids/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        if (data.success && Array.isArray(data.dids)) {
            window.rawDids = data.dids;
            renderDidsTable(data.dids);
            renderDidsCheckboxGroup(data.dids);
            if (window.showAlert) {
                window.showAlert("Sync Complete", `✅ Successfully fetched ${data.dids.length} live DIDs from Acefone API!`, "success");
            }
        } else {
            if (window.showAlert) {
                window.showAlert("Manual Mode Recommended", `⚠️ Acefone API did not return DIDs automatically (${data.error || 'Permission Denied'}).\n\nYou can easily add and manage your DID numbers manually using the "Add / Edit DID" form.`, "info");
            }
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Network Error", err.message, "error");
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-sync-alt"></i> Sync from Acefone';
        }
    }
};

// Open Modal Handler for Adding New DID
window.openAddDidModal = function () {
    resetDidForm();
    const titleEl = document.getElementById('modalDidTitle');
    if (titleEl) titleEl.textContent = 'Add New DID Number';
    if (window.openAcefoneModal) window.openAcefoneModal('modalAddEditDid');
};

// Edit DID form filler
window.editDid = function (didId) {
    const did = (window.rawDids || []).find(d => String(d.id) === String(didId));
    if (!did) return;

    if (document.getElementById('didIdInput')) document.getElementById('didIdInput').value = did.id;
    if (document.getElementById('didNumberInput')) document.getElementById('didNumberInput').value = did.did_number || '';
    if (document.getElementById('didDisplayNameInput')) document.getElementById('didDisplayNameInput').value = did.display_name || '';

    const statusSelect = document.getElementById('didStatusSelect');
    if (statusSelect) statusSelect.value = did.status || 'active';

    const notesInput = document.getElementById('didNotesInput');
    if (notesInput) notesInput.value = did.notes || '';

    const titleEl = document.getElementById('modalDidTitle');
    if (titleEl) titleEl.textContent = 'Edit DID Number';

    if (window.openAcefoneModal) window.openAcefoneModal('modalAddEditDid');
};

// Save DID Form handler
window.saveDidForm = async function (event) {
    if (event) event.preventDefault();

    const id = document.getElementById('didIdInput') ? document.getElementById('didIdInput').value : '';
    const did_number = document.getElementById('didNumberInput') ? document.getElementById('didNumberInput').value.trim() : '';
    const display_name = document.getElementById('didDisplayNameInput') ? document.getElementById('didDisplayNameInput').value.trim() : '';
    const status = document.getElementById('didStatusSelect') ? document.getElementById('didStatusSelect').value : 'active';
    const notes = document.getElementById('didNotesInput') ? document.getElementById('didNotesInput').value.trim() : '';

    if (!did_number) {
        if (window.showAlert) window.showAlert("Required Field", "Please enter a valid DID Number.", "error");
        return;
    }

    try {
        const data = await safeFetchJson('/telephony/dids/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id, did_number, display_name, status, notes
            })
        });

        if (data.success) {
            if (window.showAlert) window.showAlert("Saved Successfully", "✅ DID saved successfully!", "success");
            if (window.closeAcefoneModal) window.closeAcefoneModal('modalAddEditDid');
            resetDidForm();
            await loadDids();
        } else {
            if (window.showAlert) window.showAlert("Save Error", data.error || 'Failed to save DID', "error");
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Network Error", err.message, "error");
    }
};

window.resetDidForm = function () {
    const form = document.getElementById('didForm');
    if (form) form.reset();
    if (document.getElementById('didIdInput')) document.getElementById('didIdInput').value = '';
};

window.filterDidsTable = function () {
    const searchVal = (document.getElementById('searchDidInput')?.value || '').toLowerCase();
    const statusVal = document.getElementById('filterDidStatus')?.value || '';

    const filtered = (window.rawDids || []).filter(d => {
        const numMatch = !searchVal || (d.did_number || '').toLowerCase().includes(searchVal) || (d.display_name || '').toLowerCase().includes(searchVal) || (d.crm_user_name || '').toLowerCase().includes(searchVal);
        const statusMatch = !statusVal || String(d.status).toLowerCase() === statusVal.toLowerCase();
        return numMatch && statusMatch;
    });

    renderDidsTable(filtered);
};

// 4. REAL ACEFONE CDR LOGS INTEGRATION & CLOUDFLARE R2 AUDIO
window.cdrCurrentPage = 1;
window.cdrPageLimit = 25;
window.cdrTotalPages = 1;
window.cdrCurrentCalls = [];
window.cdrSelectedCall = null;
window.cdrSearchDebounceTimer = null;

// Format duration in mm:ss or hh:mm:ss
function formatCdrDuration(totalSeconds) {
    const s = parseInt(totalSeconds, 10) || 0;
    const hours = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hours > 0) {
        return `${hours}:${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }
    return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

// Format Date & Time cleanly
function formatCdrDate(dateStr) {
    if (!dateStr) return { date: '--', time: '--', full: '--' };
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return { date: String(dateStr), time: '', full: String(dateStr) };
    const dateFormatted = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const timeFormatted = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    return {
        date: dateFormatted,
        time: timeFormatted,
        full: `${dateFormatted}, ${timeFormatted}`
    };
}

window.cdrDateFrom = '';
window.cdrDateTo = '';
window._cdrFlatpickr = null;

function initCdrDateRangePicker() {
    const el = document.getElementById('cdrDateRangePicker');
    if (!el || typeof flatpickr === 'undefined' || el._flatpickr) return;
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const toggleClear = (show) => {
        const clr = document.getElementById('cdrDateClearBtn');
        if (clr) clr.style.display = show ? 'block' : 'none';
    };
    window._cdrFlatpickr = flatpickr(el, {
        mode: 'range',
        dateFormat: 'Y-m-d',
        maxDate: 'today',
        onChange: (selectedDates) => {
            if (selectedDates.length === 2) {
                window.cdrDateFrom = fmt(selectedDates[0]);
                window.cdrDateTo = fmt(selectedDates[1]);
                document.querySelectorAll('.cdr-preset-btn').forEach(b => b.classList.remove('active'));
                toggleClear(true);
                window.loadCdrCallLogs(1);
            } else if (selectedDates.length === 0) {
                window.cdrDateFrom = '';
                window.cdrDateTo = '';
                toggleClear(false);
                window.loadCdrCallLogs(1);
            }
        },
        onClose: (selectedDates) => {
            if (selectedDates.length === 1) {
                const one = fmt(selectedDates[0]);
                if (window.cdrDateFrom !== one || window.cdrDateTo !== one) {
                    window.cdrDateFrom = one;
                    window.cdrDateTo = one;
                    document.querySelectorAll('.cdr-preset-btn').forEach(b => b.classList.remove('active'));
                    toggleClear(true);
                    window.loadCdrCallLogs(1);
                }
            }
        }
    });
}

window.setCdrDatePreset = function (preset, btnEl) {
    document.querySelectorAll('.cdr-preset-btn').forEach(b => b.classList.toggle('active', b === btnEl));
    const now = new Date();
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (preset === 'today') {
        window.cdrDateFrom = fmt(now);
        window.cdrDateTo = fmt(now);
    } else if (preset === '7d') {
        const s = new Date(now);
        s.setDate(s.getDate() - 6);
        window.cdrDateFrom = fmt(s);
        window.cdrDateTo = fmt(now);
    } else if (preset === 'month') {
        const s = new Date(now.getFullYear(), now.getMonth(), 1);
        window.cdrDateFrom = fmt(s);
        window.cdrDateTo = fmt(now);
    } else if (preset === 'prev_month') {
        const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const e = new Date(now.getFullYear(), now.getMonth(), 0);
        window.cdrDateFrom = fmt(s);
        window.cdrDateTo = fmt(e);
    } else {
        window.cdrDateFrom = '';
        window.cdrDateTo = '';
    }
    const clr = document.getElementById('cdrDateClearBtn');
    if (clr) clr.style.display = (window.cdrDateFrom && window.cdrDateTo) ? 'block' : 'none';
    if (window._cdrFlatpickr) {
        if (window.cdrDateFrom && window.cdrDateTo) {
            window._cdrFlatpickr.setDate([window.cdrDateFrom, window.cdrDateTo], false);
        } else {
            window._cdrFlatpickr.clear(false);
        }
    }
    window.loadCdrCallLogs(1);
};

// Primary CDR Fetch Function
window.loadCdrCallLogs = async function (page = window.cdrCurrentPage) {
    initCdrDateRangePicker();
    window.cdrCurrentPage = page;
    const tableBody = document.getElementById('cdrTableBody');
    if (tableBody) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="11" style="text-align: center; padding: 2rem; color: #64748b;">
                    <i class="fas fa-spinner fa-spin" style="margin-right: 0.5rem;"></i> Fetching real Acefone CDR records...
                </td>
            </tr>
        `;
    }

    try {
        const typeEl = document.getElementById('cdrFilterCallType');
        const statusEl = document.getElementById('cdrFilterCallStatus');
        const telecallerEl = document.getElementById('cdrFilterTelecaller');
        const searchEl = document.getElementById('cdrSearchInput');

        const params = new URLSearchParams({
            page: String(window.cdrCurrentPage),
            limit: String(window.cdrPageLimit)
        });

        if (typeEl && typeEl.value && typeEl.value !== 'All' && typeEl.value !== 'all') {
            params.append('direction', typeEl.value);
        }
        if (statusEl && statusEl.value && statusEl.value !== 'All' && statusEl.value !== 'all') {
            params.append('status', statusEl.value);
        }
        if (telecallerEl && telecallerEl.value && telecallerEl.value !== 'All') {
            params.append('telecaller', telecallerEl.value);
        }
        if (window.cdrDateFrom) params.append('date_from', window.cdrDateFrom);
        if (window.cdrDateTo) params.append('date_to', window.cdrDateTo);
        if (searchEl && searchEl.value.trim()) {
            params.append('search', searchEl.value.trim());
        }

        const data = await safeFetchJson(`/telephony/calls?${params.toString()}`);
        if (!data || !data.success) {
            if (tableBody) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="11" style="text-align: center; padding: 2rem; color: #ef4444;">
                            <i class="fas fa-exclamation-circle" style="margin-right: 0.5rem;"></i> ${(data && data.error) || 'Failed to load Call Logs'}
                        </td>
                    </tr>
                `;
            }
            return;
        }

        // Update KPI summary cards
        if (data.stats) {
            const kpiTotal = document.getElementById('cdrKpiTotalCalls');
            const kpiConn = document.getElementById('cdrKpiConnectedCalls');
            const kpiConnPct = document.getElementById('cdrKpiConnectedPct');
            const kpiMiss = document.getElementById('cdrKpiMissedCalls');
            const kpiMissPct = document.getElementById('cdrKpiMissedPct');
            const kpiTalk = document.getElementById('cdrKpiTotalTalkTime');
            const kpiCust = document.getElementById('cdrKpiUniqueCustomers');

            if (kpiTotal) kpiTotal.textContent = (data.stats.total_calls || 0).toLocaleString();
            if (kpiConn) kpiConn.textContent = (data.stats.connected_calls || 0).toLocaleString();
            if (kpiConnPct) kpiConnPct.innerHTML = `<i class="fas fa-arrow-up" style="margin-right: 2px;"></i> ${data.stats.connected_pct || 0}%`;
            if (kpiMiss) kpiMiss.textContent = (data.stats.missed_calls || 0).toLocaleString();
            if (kpiMissPct) kpiMissPct.innerHTML = `<i class="fas fa-arrow-down" style="margin-right: 2px;"></i> ${data.stats.missed_pct || 0}%`;
            if (kpiTalk) kpiTalk.textContent = formatCdrDuration(data.stats.total_talk_time_seconds || 0);
            if (kpiCust) kpiCust.textContent = (data.stats.unique_customers || 0).toLocaleString();
        }

        // Update Real-Time Dynamic Lower Charts
        if (data.stats) initLogsStatusDistributionChart(data.stats);
        if (data.charts) {
            initLogsTrendChart(data.charts.trend || []);
            initTopTelecallersChart(data.charts.topTelecallers || []);
        }

        window.cdrCurrentCalls = Array.isArray(data.calls) ? data.calls : [];
        window.renderCdrTable(window.cdrCurrentCalls);
        const totalRecs = data.pagination?.total ?? data.total ?? window.cdrCurrentCalls.length;
        window.renderCdrPagination(data.pagination || {
            page: window.cdrCurrentPage,
            limit: window.cdrPageLimit,
            total: totalRecs,
            totalPages: Math.max(1, Math.ceil(totalRecs / (window.cdrPageLimit || 25)))
        });

        // Select the first call if available
        if (window.cdrCurrentCalls.length > 0) {
            window.selectCdrCallDetail(window.cdrCurrentCalls[0].id, false);
        } else {
            window.resetCdrCallDetail();
        }

        // Also update overview dashboard table if present
        renderOverviewLogsPreview(window.cdrCurrentCalls.slice(0, 5));
    } catch (err) {
        console.error("Error loading CDR records:", err);
        if (tableBody) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="11" style="text-align: center; padding: 2rem; color: #ef4444;">
                        <i class="fas fa-exclamation-triangle" style="margin-right: 0.5rem;"></i> Network error loading CDR logs: ${err.message}
                    </td>
                </tr>
            `;
        }
    }
};

// Render CDR Table Rows
window.renderCdrTable = function (calls) {
    const tableBody = document.getElementById('cdrTableBody');
    if (!tableBody) return;

    if (!calls || calls.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="11" style="text-align: center; padding: 3rem 1rem; color: #64748b;">
                    <i class="fas fa-inbox" style="font-size: 2rem; color: #cbd5e1; display: block; margin-bottom: 0.5rem;"></i>
                    No call records found matching criteria. Click <strong>Sync Acefone CDR</strong> to pull latest calls.
                </td>
            </tr>
        `;
        return;
    }

    const startIndex = (window.cdrCurrentPage - 1) * window.cdrPageLimit;

    tableBody.innerHTML = calls.map((call, idx) => {
        const dt = formatCdrDate(call.started_at);
        const isSelected = window.cdrSelectedCall && window.cdrSelectedCall.id === call.id;
        const isConnectedAndTalking = (call.technical_status === 'CONNECTED' || call.technical_status === 'ANSWERED' || call.technical_status === 'COMPLETED') && parseInt(call.talk_time_seconds || 0, 10) > 0;
        const statusClass = isConnectedAndTalking
            ? 'status-pill-connected'
            : (call.technical_status === 'BUSY' ? 'status-pill-busy' : 'status-pill-missed');

        const statusLabel = isConnectedAndTalking
            ? 'Connected'
            : (call.technical_status === 'BUSY' ? 'Busy' : (call.technical_status === 'NO_ANSWER' ? 'No Answer' : 'Missed'));

        const isOutbound = (call.direction || '').toLowerCase().includes('out');
        const durationFormatted = isConnectedAndTalking ? formatCdrDuration(call.talk_time_seconds || 0) : '00:00';

        const hasAudio = Boolean(call.r2_object_key || call.acefone_recording_url || call.recording_url);

        const initials = (call.crm_user_name || 'TC').split(' ').map(s => s[0]).join('').substring(0, 2).toUpperCase();

        return `
            <tr style="background: ${isSelected ? '#eff6ff' : '#ffffff'}; cursor: pointer; transition: background 0.15s;" onclick="selectCdrCallDetail(${call.id}, false)">
                <td style="text-align: center;" onclick="event.stopPropagation();"><input type="checkbox"></td>
                <td style="font-weight: 600; color: #64748b; font-size: 0.75rem;">${startIndex + idx + 1}</td>
                <td style="white-space:nowrap;">
                    <div style="font-size: 0.78rem; font-weight: 700; color: #1e293b;">${dt.date}</div>
                    <div style="font-size: 0.68rem; color: #64748b;">${dt.time}</div>
                </td>
                <td>
                    <div style="display: flex; align-items: center; gap: 0.4rem;">
                        <div class="telecaller-avatar" style="background: #e0e7ff; color: #3730a3; font-size: 0.72rem; font-weight: 800; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0;">${acefoneAvatarInner(call.avatar_url, initials)}</div>
                        <div>
                            <span style="font-weight: 700; color: #1e293b; font-size: 0.8rem; display: block;">${call.crm_user_name || 'Telecaller'}</span>
                            <span style="font-size: 0.68rem; color: #64748b;">${call.agent_extension ? 'Ext ' + call.agent_extension : ''}</span>
                        </div>
                    </div>
                </td>
                <td style="font-weight: 700; color: #0f172a; font-size: 0.82rem;">${call.customer_phone || '--'}</td>
                <td>
                    <span style="font-size: 0.72rem; color: ${isOutbound ? '#047857' : '#2563eb'}; font-weight: 700; display: inline-flex; align-items: center; gap: 0.25rem;">
                        <span style="width: 6px; height: 6px; border-radius: 50%; background: ${isOutbound ? '#10b981' : '#3b82f6'};"></span>
                        ${isOutbound ? 'Outbound' : 'Inbound'}
                    </span>
                </td>
                <td style="font-weight: 700; color: #0f172a; font-size: 0.8rem;">${durationFormatted}</td>
                <td><span class="status-pill ${statusClass}"><span class="dot"></span> ${statusLabel}</span></td>
                <td style="text-align: center;" onclick="event.stopPropagation();">
                    ${hasAudio ? `
                        <button class="btn-play-icon" onclick="selectCdrCallDetail(${call.id}, true)" title="Play Audio Recording (Cloudflare R2)" style="background: #10b981; color: white; width: 26px; height: 26px; border-radius: 50%; border: none; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; font-size: 0.65rem;">
                            <i class="fas fa-play"></i>
                        </button>
                    ` : '<span style="color: #cbd5e1; font-size: 0.8rem;">-</span>'}
                </td>
                <td>
                    ${call.lead_id ? `
                        <span style="font-weight: 700; color: #2563eb; font-size: 0.78rem;">#${call.lead_id}</span>
                        ${call.lead_name ? `<div style="font-size: 0.68rem; color: #64748b;">${call.lead_name}</div>` : ''}
                    ` : '<span style="color: #94a3b8; font-size: 0.75rem;">Customer</span>'}
                </td>
                <td style="text-align: right;" onclick="event.stopPropagation();">
                    <div style="display: inline-flex; align-items: center; gap: 0.35rem;">
                        <button class="btn-icon-view" onclick="selectCdrCallDetail(${call.id}, false)" title="View Details" style="border: 1px solid #e2e8f0; background: white; border-radius: 4px; padding: 0.25rem 0.45rem; cursor: pointer;">
                            <i class="far fa-eye" style="color: #475569;"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
};

// Render CDR Pagination Controls
window.renderCdrPagination = function (pagination) {
    const infoEl = document.getElementById('cdrPaginationInfo');
    const controlsEl = document.getElementById('cdrPaginationControls');
    if (!infoEl || !controlsEl) return;

    const total = pagination.total || 0;
    const page = pagination.page || 1;
    const limit = pagination.limit || window.cdrPageLimit;
    const totalPages = pagination.totalPages || Math.ceil(total / limit) || 1;

    window.cdrTotalPages = totalPages;

    const start = total === 0 ? 0 : (page - 1) * limit + 1;
    const end = Math.min(page * limit, total);
    infoEl.textContent = `Showing ${start} to ${end} of ${total.toLocaleString()} calls`;

    let html = '';
    // Previous button
    html += `<button onclick="loadCdrCallLogs(${Math.max(1, page - 1)})" ${page <= 1 ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''} class="btn-outline-blue" style="padding: 0.25rem 0.5rem; background: #ffffff; color: #64748b; border-color: #cbd5e1; border-radius: 4px;"><i class="fas fa-chevron-left"></i></button>`;

    // Pages display
    const maxButtons = 5;
    let startPage = Math.max(1, page - 2);
    let endPage = Math.min(totalPages, startPage + maxButtons - 1);
    if (endPage - startPage < maxButtons - 1) {
        startPage = Math.max(1, endPage - maxButtons + 1);
    }

    if (startPage > 1) {
        html += `<button onclick="loadCdrCallLogs(1)" class="btn-outline-blue" style="padding: 0.25rem 0.65rem; font-size: 0.75rem; background: #ffffff; color: #475569; border-color: #cbd5e1; border-radius: 4px;">1</button>`;
        if (startPage > 2) html += `<span style="color: #94a3b8; padding: 0 0.2rem;">...</span>`;
    }

    for (let p = startPage; p <= endPage; p++) {
        if (p === page) {
            html += `<button class="btn-solid-green" style="padding: 0.25rem 0.65rem; font-size: 0.75rem; border-radius: 4px; background: #059669; color: white; border: none; font-weight: 700;">${p}</button>`;
        } else {
            html += `<button onclick="loadCdrCallLogs(${p})" class="btn-outline-blue" style="padding: 0.25rem 0.65rem; font-size: 0.75rem; background: #ffffff; color: #475569; border-color: #cbd5e1; border-radius: 4px; cursor: pointer;">${p}</button>`;
        }
    }

    if (endPage < totalPages) {
        if (endPage < totalPages - 1) html += `<span style="color: #94a3b8; padding: 0 0.2rem;">...</span>`;
        html += `<button onclick="loadCdrCallLogs(${totalPages})" class="btn-outline-blue" style="padding: 0.25rem 0.65rem; font-size: 0.75rem; background: #ffffff; color: #475569; border-color: #cbd5e1; border-radius: 4px;">${totalPages}</button>`;
    }

    // Next button
    html += `<button onclick="loadCdrCallLogs(${Math.min(totalPages, page + 1)})" ${page >= totalPages ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : ''} class="btn-outline-blue" style="padding: 0.25rem 0.5rem; background: #ffffff; color: #64748b; border-color: #cbd5e1; border-radius: 4px;"><i class="fas fa-chevron-right"></i></button>`;

    controlsEl.innerHTML = html;
};

// Select and Display Call Details in the Right Panel
window.selectCdrCallDetail = function (callId, autoPlay = false) {
    const call = (window.cdrCurrentCalls || []).find(c => c.id === callId);
    if (!call) return;

    window.cdrSelectedCall = call;

    const dt = formatCdrDate(call.started_at);
    const isOutbound = (call.direction || '').toLowerCase().includes('out');

    // Status pill
    const statusBadge = document.getElementById('cdrDetailStatusBadge');
    if (statusBadge) {
        const isConn = (call.technical_status === 'CONNECTED' || call.technical_status === 'ANSWERED' || call.technical_status === 'COMPLETED') && parseInt(call.talk_time_seconds || 0, 10) > 0;
        const isMiss = (call.technical_status === 'MISSED' || call.technical_status === 'CANCELLED' || !isConn);
        statusBadge.className = `status-pill ${isConn ? 'status-pill-connected' : (call.technical_status === 'BUSY' ? 'status-pill-busy' : 'status-pill-missed')}`;
        statusBadge.innerHTML = `<span class="dot"></span> ${isConn ? 'Connected' : (call.technical_status === 'BUSY' ? 'Busy' : 'Missed')}`;
    }

    const dateEl = document.getElementById('cdrDetailDate');
    if (dateEl) dateEl.textContent = dt.full;

    // Telecaller Info
    const avatarEl = document.getElementById('cdrDetailAvatar');
    const nameEl = document.getElementById('cdrDetailTelecallerName');
    const roleEl = document.getElementById('cdrDetailTelecallerRole');
    const initials = (call.crm_user_name || 'TC').split(' ').map(s => s[0]).join('').substring(0, 2).toUpperCase();

    if (avatarEl) {
        avatarEl.style.overflow = 'hidden';
        avatarEl.innerHTML = acefoneAvatarInner(call.avatar_url, initials);
    }
    if (nameEl) nameEl.innerHTML = `${call.crm_user_name || 'Telecaller'} <i class="fas fa-phone-alt" style="font-size: 0.7rem; color: #10b981; margin-left: 4px;"></i>`;
    if (roleEl) roleEl.textContent = call.agent_extension ? `Extension ${call.agent_extension}` : 'Telecaller';

    // Metadata Table
    const custEl = document.getElementById('cdrDetailCustomerNumber');
    const leadEl = document.getElementById('cdrDetailLeadContext');
    const dirEl = document.getElementById('cdrDetailDirection');
    const idEl = document.getElementById('cdrDetailCallId');
    const talkEl = document.getElementById('cdrDetailTalkTime');
    const didEl = document.getElementById('cdrDetailDid');
    const extEl = document.getElementById('cdrDetailExtension');
    const statEl = document.getElementById('cdrDetailTechnicalStatus');
    const causeEl = document.getElementById('cdrDetailHangupCause');

    if (custEl) custEl.textContent = call.customer_phone || '--';
    if (leadEl) {
        if (call.lead_id) {
            leadEl.textContent = `#${call.lead_id} (${call.lead_name || 'Lead'})`;
        } else {
            leadEl.textContent = 'Customer Call';
        }
    }
    if (dirEl) dirEl.textContent = isOutbound ? 'Outgoing (Click to Call)' : 'Incoming';
    if (idEl) idEl.textContent = call.acefone_call_id || call.call_id || '--';
    if (talkEl) talkEl.textContent = formatCdrDuration(call.talk_time_seconds || call.duration_seconds || 0);
    if (didEl) didEl.textContent = call.did_number || '--';
    if (extEl) extEl.textContent = call.agent_extension || '--';
    if (statEl) {
        statEl.textContent = call.technical_status || 'UNKNOWN';
        statEl.style.color = (call.technical_status === 'CONNECTED' || call.technical_status === 'COMPLETED') ? '#10b981' : '#ef4444';
    }
    if (causeEl) causeEl.textContent = call.hangup_reason || 'Normal';

    // Audio Player
    const player = document.getElementById('cdrDetailAudioPlayer');
    const downloadBtn = document.getElementById('cdrDetailAudioDownload');
    const noAudioEl = document.getElementById('cdrDetailNoAudio');

    const audioUrl = call.r2_object_key
        ? getApiUrl(`/media/${call.r2_object_key}`)
        : (call.acefone_recording_url || call.recording_url || null);

    if (audioUrl) {
        if (player) {
            player.src = audioUrl;
            player.style.display = 'block';
            if (autoPlay) {
                player.play().catch(e => console.log('Autoplay prevented:', e));
            }
        }
        if (downloadBtn) {
            downloadBtn.href = audioUrl;
            downloadBtn.style.display = 'inline-flex';
        }
        if (noAudioEl) noAudioEl.style.display = 'none';
    } else {
        if (player) {
            player.pause();
            player.src = '';
            player.style.display = 'none';
        }
        if (downloadBtn) downloadBtn.style.display = 'none';
        if (noAudioEl) noAudioEl.style.display = 'block';
    }

    // Refresh rows highlight
    const tbody = document.getElementById('cdrTableBody');
    if (tbody) {
        const rows = tbody.querySelectorAll('tr');
        rows.forEach((row, i) => {
            const rowCall = (window.cdrCurrentCalls || [])[i];
            if (rowCall && rowCall.id === call.id) {
                row.style.background = '#eff6ff';
            } else {
                row.style.background = '#ffffff';
            }
        });
    }
};

window.resetCdrCallDetail = function () {
    window.cdrSelectedCall = null;
    const player = document.getElementById('cdrDetailAudioPlayer');
    if (player) {
        player.pause();
        player.src = '';
        player.style.display = 'none';
    }
    const downloadBtn = document.getElementById('cdrDetailAudioDownload');
    if (downloadBtn) downloadBtn.style.display = 'none';
    const noAudioEl = document.getElementById('cdrDetailNoAudio');
    if (noAudioEl) noAudioEl.style.display = 'block';
};

// Sync CDR from Acefone API Real Endpoint
window.syncCdrFromAcefone = async function () {
    const btn = document.getElementById('btnSyncCdr');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Syncing Acefone...';
    }

    try {
        const data = await safeFetchJson('/telephony/cdr/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ limit: 50, autoOffloadAudio: true })
        });

        if (data && data.success) {
            if (window.showAlert) {
                window.showAlert(
                    "Acefone CDR Synced",
                    `✅ Synced ${data.synced_count || 0} calls from Acefone API.${data.recordings_offloaded ? ' ' + data.recordings_offloaded + ' recordings offloaded to Cloudflare R2.' : ''}`,
                    "success"
                );
            }
            await window.loadCdrCallLogs(1);
        } else {
            if (window.showAlert) {
                window.showAlert("Sync Error", (data && data.error) || "Could not sync CDR logs from Acefone", "error");
            }
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Sync Failed", err.message, "error");
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
};

// Filter and Search Handlers
window.applyCdrFilters = function () {
    window.loadCdrCallLogs(1);
};

window.debounceCdrSearch = function () {
    clearTimeout(window.cdrSearchDebounceTimer);
    window.cdrSearchDebounceTimer = setTimeout(() => {
        window.loadCdrCallLogs(1);
    }, 350);
};

window.changeCdrPageLimit = function (newLimit) {
    window.cdrPageLimit = parseInt(newLimit, 10) || 25;
    window.loadCdrCallLogs(1);
};

// Initiate Click to Call Back
window.cdrInitiateCallBack = async function () {
    if (!window.cdrSelectedCall) {
        if (window.showAlert) window.showAlert("No Call Selected", "Please select a call record from the table.", "error");
        return;
    }
    const call = window.cdrSelectedCall;
    const phone = call.customer_phone;
    if (!phone) {
        if (window.showAlert) window.showAlert("Invalid Phone", "Customer phone number is missing.", "error");
        return;
    }

    const crmUserId = call.crm_user_id || (window.rawCrmUsers && window.rawCrmUsers[0] ? window.rawCrmUsers[0].user_id : null);
    if (!crmUserId) {
        if (window.showAlert) window.showAlert("Agent Missing", "No CRM telecaller found to place this call.", "error");
        return;
    }

    if (window.showAlert) {
        window.showAlert("Initiating Call", `Calling back customer ${phone}...`, "info");
    }

    try {
        const data = await safeFetchJson('/telephony/click-to-call', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ crm_user_id: crmUserId, destination_phone: phone })
        });
        if (data && data.success) {
            if (window.showAlert) {
                window.showAlert("Call Triggered", `✅ Call placed! Ref ID: ${data.acefone_ref_id}`, "success");
            }
        } else {
            if (window.showAlert) window.showAlert("Call Failed", (data && data.error) || "Failed to trigger call", "error");
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Call Error", err.message, "error");
    }
};

// Export CSV of Current CDR Logs
window.exportCdrCsv = function () {
    const calls = window.cdrCurrentCalls;
    if (!calls || calls.length === 0) {
        if (window.showAlert) window.showAlert("No Data", "No call records to export.", "info");
        return;
    }

    const headers = ["Call ID", "Date", "Time", "Telecaller", "Customer Phone", "Direction", "Duration (s)", "Talk Time (s)", "Status", "Hangup Reason", "Recording URL"];
    const rows = calls.map(c => {
        const dt = formatCdrDate(c.started_at);
        const recUrl = c.r2_object_key ? getApiUrl('/media/' + c.r2_object_key) : (c.acefone_recording_url || '');
        return [
            c.acefone_call_id || c.call_id || c.id,
            dt.date,
            dt.time,
            `"${(c.crm_user_name || 'Telecaller').replace(/"/g, '""')}"`,
            c.customer_phone,
            c.direction,
            c.duration_seconds || 0,
            c.talk_time_seconds || 0,
            c.technical_status || '',
            `"${(c.hangup_reason || '').replace(/"/g, '""')}"`,
            `"${recUrl}"`
        ].join(',');
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `sgb_acefone_cdr_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

// Render small preview in overview dashboard tab
function renderOverviewLogsPreview(calls) {
    const tableBody = document.querySelector('#tab-panel-overview tbody');
    if (!tableBody || !calls || calls.length === 0) return;

    tableBody.innerHTML = calls.map(call => `
        <tr>
            <td>${new Date(call.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
            <td>${call.crm_user_name || 'Telecaller'}</td>
            <td>${call.customer_phone}</td>
            <td><span class="badge-status ${call.technical_status === 'CONNECTED' || call.technical_status === 'COMPLETED' ? 'badge-connected' : 'badge-missed'}">${call.technical_status}</span></td>
            <td>${Math.floor(call.duration_seconds / 60)}m ${call.duration_seconds % 60}s</td>
            <td>
                ${call.r2_object_key ? `<button class="btn-play-icon" onclick="selectCdrCallDetail(${call.id}, true)" title="Play Recording"><i class="fas fa-play"></i></button>` : '-'}
            </td>
            <td><a href="#" class="lead-id-tag">#${call.lead_id || call.id}</a></td>
        </tr>
    `).join('');
}

function fmtTalkDuration(secs) {
    const s = Math.max(0, Math.round(Number(secs || 0)));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h}h ${m}m`;
}

function renderDeltaBadge(el, pct) {
    if (!el) return;
    const n = Number(pct || 0);
    const up = n >= 0;
    el.style.background = up ? '#dcfce7' : '#fee2e2';
    el.style.color = up ? '#15803d' : '#b91c1c';
    el.innerHTML = `<i class="fas fa-arrow-${up ? 'up' : 'down'}" style="font-size: 0.6rem;"></i> ${Math.abs(n)}%`;
}

window.resetPerformanceFilters = function () {
    const setVal = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
    setVal('perfRangeSelect', '30d');
    setVal('perfTelecallerSelect', 'all');
    setVal('perfTeamSelect', 'all');
    setVal('perfCallTypeSelect', 'all');
    setVal('perfCallStatusSelect', 'all');
    window.loadPerformanceData();
};

// 5. Fetch & Render Real-Time Performance Metrics
window.loadPerformanceData = async function loadPerformanceData() {
    try {
        const range = document.getElementById('perfRangeSelect')?.value || '30d';
        const telecallerId = document.getElementById('perfTelecallerSelect')?.value || 'all';
        const team = document.getElementById('perfTeamSelect')?.value || 'all';
        const callType = document.getElementById('perfCallTypeSelect')?.value || 'all';
        const callStatus = document.getElementById('perfCallStatusSelect')?.value || 'all';

        const qs = new URLSearchParams({ range, telecallerId, team, callType, callStatus }).toString();
        const data = await safeFetchJson(`/telephony/performance?${qs}`);
        if (!data || !data.success) return;

        // Populate dynamic filter dropdowns while preserving selection
        if (data.filterOptions) {
            const tcSel = document.getElementById('perfTelecallerSelect');
            if (tcSel && Array.isArray(data.filterOptions.telecallers)) {
                const prev = tcSel.value;
                tcSel.innerHTML = '<option value="all">All Telecallers</option>' +
                    data.filterOptions.telecallers.map(u => `<option value="${u.user_id}">${String(u.name || '').replace(/</g, '&lt;')}</option>`).join('');
                if ([...tcSel.options].some(o => o.value === prev)) tcSel.value = prev;
            }
            const tmSel = document.getElementById('perfTeamSelect');
            if (tmSel && Array.isArray(data.filterOptions.teams)) {
                const prev = tmSel.value;
                tmSel.innerHTML = '<option value="all">All Groups</option>' +
                    data.filterOptions.teams.map(t => `<option value="${String(t).replace(/"/g, '&quot;')}">${String(t).replace(/</g, '&lt;')}</option>`).join('');
                if ([...tmSel.options].some(o => o.value === prev)) tmSel.value = prev;
            }
        }

        const k = data.kpis || {};
        const setText = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
        setText('perfKpiTotal', Number(k.totalCalls || 0).toLocaleString());
        renderDeltaBadge(document.getElementById('perfKpiTotalDelta'), k.callsDeltaPct);
        setText('perfKpiConnected', Number(k.connectedCalls || 0).toLocaleString());
        setText('perfKpiConnectRate', `${k.connectRate || 0}%`);
        setText('perfKpiMissed', Number(k.missedCalls || 0).toLocaleString());
        setText('perfKpiMissedRate', `${k.missedRate || 0}%`);
        setText('perfKpiTalkTime', fmtTalkDuration(k.totalTalkTimeSeconds));
        renderDeltaBadge(document.getElementById('perfKpiTalkDelta'), k.talkTimeDeltaPct);
        setText('perfKpiCustomers', Number(k.uniqueCustomers || 0).toLocaleString());
        renderDeltaBadge(document.getElementById('perfKpiCustomersDelta'), k.customersDeltaPct);

        // Status Distribution Chart & Legend
        const sd = data.statusDistribution || {};
        const totalForPct = Math.max(1, Number(k.totalCalls || 0));
        setText('perfStatusCenterTotal', Number(k.totalCalls || 0).toLocaleString());
        if (window._perfCharts?.statusDist) {
            window._perfCharts.statusDist.data.datasets[0].data = [
                sd.connected || 0, sd.missed || 0, sd.noAnswer || 0, sd.busy || 0, sd.failed || 0
            ];
            window._perfCharts.statusDist.update();
        }
        const statusLegendEl = document.getElementById('perfStatusLegend');
        if (statusLegendEl) {
            const items = [
                ['Connected', sd.connected || 0, '#10b981'],
                ['Missed', sd.missed || 0, '#ef4444'],
                ['No Answer', sd.noAnswer || 0, '#f59e0b'],
                ['Busy', sd.busy || 0, '#8b5cf6'],
                ['Failed', sd.failed || 0, '#334155']
            ];
            statusLegendEl.innerHTML = items.map(([lbl, cnt, col]) => `
                <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.73rem;">
                    <div style="display:flex;align-items:center;gap:0.4rem;">
                        <span style="width:8px;height:8px;border-radius:50%;background:${col};display:inline-block;"></span>
                        <span style="color:#475569;font-weight:500;">${lbl}</span>
                    </div>
                    <div style="font-weight:700;color:#0f172a;">${Number(cnt).toLocaleString()} <span style="color:#64748b;font-size:0.68rem;font-weight:500;">(${Math.round((cnt / totalForPct) * 100)}%)</span></div>
                </div>
            `).join('');
        }

        // Call Trend Line Chart
        if (window._perfCharts?.callTrend && Array.isArray(data.callTrend)) {
            window._perfCharts.callTrend.data.labels = data.callTrend.map(r => r.label);
            window._perfCharts.callTrend.data.datasets[0].data = data.callTrend.map(r => Number(r.total || 0));
            window._perfCharts.callTrend.data.datasets[1].data = data.callTrend.map(r => Number(r.connected || 0));
            window._perfCharts.callTrend.data.datasets[2].data = data.callTrend.map(r => Number(r.missed || 0));
            window._perfCharts.callTrend.update();
        }

        // Call Type Distribution
        const ct = data.callTypeDistribution || {};
        setText('perfTypeCenterTotal', Number(k.totalCalls || 0).toLocaleString());
        if (window._perfCharts?.callType) {
            window._perfCharts.callType.data.datasets[0].data = [ct.outbound || 0, ct.inbound || 0, ct.other || 0];
            window._perfCharts.callType.update();
        }
        const typeLegendEl = document.getElementById('perfTypeLegend');
        if (typeLegendEl) {
            const items = [
                ['Outbound (Click to Call)', ct.outbound || 0, '#2563eb'],
                ['Inbound', ct.inbound || 0, '#06b6d4'],
                ['Others', ct.other || 0, '#8b5cf6']
            ];
            typeLegendEl.innerHTML = items.map(([lbl, cnt, col]) => `
                <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.73rem;">
                    <div style="display:flex;align-items:center;gap:0.4rem;">
                        <span style="width:8px;height:8px;border-radius:50%;background:${col};display:inline-block;"></span>
                        <span style="color:#475569;font-weight:500;">${lbl}</span>
                    </div>
                    <div style="font-weight:700;color:#0f172a;">${Number(cnt).toLocaleString()} <span style="color:#64748b;font-size:0.68rem;font-weight:500;">(${Math.round((cnt / totalForPct) * 100)}%)</span></div>
                </div>
            `).join('');
        }

        // Table 1: Top Telecallers
        const tcBody = document.getElementById('perfTopTelecallersBody');
        const agents = data.performance || [];
        if (tcBody) {
            const maxCalls = Math.max(1, ...agents.map(a => Number(a.total_calls || 0)));
            const colors = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];
            tcBody.innerHTML = agents.length ? agents.map((a, idx) => {
                const tot = Number(a.total_calls || 0);
                const conn = Number(a.connected_calls || 0);
                const rate = tot > 0 ? Math.round((conn / tot) * 100) : 0;
                const barW = Math.round((tot / maxCalls) * 100);
                const col = colors[idx % colors.length];
                return `
                    <tr style="border-bottom:1px solid #f1f5f9;">
                        <td style="padding:0.55rem 0.85rem;color:#94a3b8;font-weight:500;">${idx + 1}</td>
                        <td style="padding:0.55rem 0.85rem;font-weight:700;color:#0f172a;">${String(a.agent_name || '').replace(/</g, '&lt;')}</td>
                        <td style="padding:0.55rem 0.85rem;text-align:center;">
                            <div style="display:flex;align-items:center;gap:0.5rem;justify-content:center;">
                                <div style="width:50px;height:6px;background:#e2e8f0;border-radius:4px;overflow:hidden;">
                                    <div style="width:${barW}%;height:100%;background:${col};border-radius:4px;"></div>
                                </div>
                                <span style="font-weight:700;color:#0f172a;">${tot.toLocaleString()}</span>
                            </div>
                        </td>
                        <td style="padding:0.55rem 0.85rem;text-align:center;color:#475569;">${conn.toLocaleString()}</td>
                        <td style="padding:0.55rem 0.85rem;text-align:center;color:#475569;font-weight:500;">${fmtTalkDuration(a.total_talk_time_seconds)}</td>
                        <td style="padding:0.55rem 0.85rem;text-align:right;">
                            <span style="background:${rate >= 45 ? '#ecfdf5' : '#fff7ed'};color:${rate >= 45 ? '#047857' : '#c2410c'};padding:0.15rem 0.5rem;border-radius:12px;font-weight:700;font-size:0.7rem;border:1px solid ${rate >= 45 ? '#a7f3d0' : '#fed7aa'};">${rate}%</span>
                        </td>
                    </tr>
                `;
            }).join('') : '<tr><td colspan="6" style="padding:1.5rem;text-align:center;color:#94a3b8;">No telecaller calls in this range</td></tr>';
        }

        // Table 2: Top Outcomes
        const outBody = document.getElementById('perfTopOutcomesBody');
        const outcomes = data.topOutcomes || [];
        if (outBody) {
            const maxOut = Math.max(1, ...outcomes.map(o => Number(o.count || 0)));
            const colors = ['#00ab55', '#2563eb', '#f59e0b', '#8b5cf6', '#ef4444', '#64748b'];
            outBody.innerHTML = outcomes.length ? outcomes.map((o, idx) => `
                <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:0.5rem 0.85rem;color:#94a3b8;font-weight:500;">${idx + 1}</td>
                    <td style="padding:0.5rem 0.85rem;font-weight:700;color:#0f172a;">${String(o.outcome || '').replace(/</g, '&lt;')}</td>
                    <td style="padding:0.5rem 0.85rem;text-align:center;">
                        <div style="display:flex;align-items:center;gap:0.5rem;justify-content:center;">
                            <div style="width:65px;height:6px;background:#e2e8f0;border-radius:4px;overflow:hidden;">
                                <div style="width:${Math.round((o.count / maxOut) * 100)}%;height:100%;background:${colors[idx % colors.length]};border-radius:4px;"></div>
                            </div>
                            <span style="font-weight:700;color:#0f172a;">${Number(o.count).toLocaleString()}</span>
                        </div>
                    </td>
                    <td style="padding:0.5rem 0.85rem;text-align:right;color:#475569;font-weight:600;">${o.pct}%</td>
                </tr>
            `).join('') : '<tr><td colspan="4" style="padding:1.5rem;text-align:center;color:#94a3b8;">No outcomes recorded</td></tr>';
        }

        // Table 3: Team / Group Performance
        const teamBody = document.getElementById('perfTeamPerformanceBody');
        const teams = data.teamPerformance || [];
        if (teamBody) {
            teamBody.innerHTML = teams.length ? teams.map((t, idx) => `
                <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:0.65rem 0.85rem;color:#94a3b8;font-weight:500;">${idx + 1}</td>
                    <td style="padding:0.65rem 0.85rem;font-weight:700;color:#0f172a;">${String(t.group_name || '').replace(/</g, '&lt;')}</td>
                    <td style="padding:0.65rem 0.85rem;text-align:center;font-weight:600;color:#0f172a;">${Number(t.total_calls).toLocaleString()}</td>
                    <td style="padding:0.65rem 0.85rem;text-align:center;color:#475569;">${Number(t.connected_calls).toLocaleString()}</td>
                    <td style="padding:0.65rem 0.85rem;text-align:right;">
                        <span style="background:#ecfdf5;color:#047857;padding:0.15rem 0.55rem;border-radius:12px;font-weight:700;font-size:0.7rem;border:1px solid #a7f3d0;">${t.connect_rate}%</span>
                    </td>
                </tr>
            `).join('') : '<tr><td colspan="5" style="padding:1.5rem;text-align:center;color:#94a3b8;">No team data</td></tr>';
        }

        // Chart 4: Call Time Analysis
        if (window._perfCharts?.timeAnalysis && Array.isArray(data.timeAnalysis)) {
            const slots = ['9 AM - 12 PM', '12 PM - 3 PM', '3 PM - 6 PM', '6 PM - 9 PM'];
            const slotMap = new Map(data.timeAnalysis.map(r => [r.slot, r]));
            window._perfCharts.timeAnalysis.data.labels = slots;
            window._perfCharts.timeAnalysis.data.datasets[0].data = slots.map(s => Number(slotMap.get(s)?.connected || 0));
            window._perfCharts.timeAnalysis.data.datasets[1].data = slots.map(s => Number(slotMap.get(s)?.missed || 0));
            window._perfCharts.timeAnalysis.update();
        }

        // Chart 5: Avg Call Duration by Agent
        if (window._perfCharts?.avgDuration) {
            const top6 = agents.slice(0, 6);
            window._perfCharts.avgDuration.data.labels = top6.map(a => String(a.agent_name || '').split(' ')[0]);
            window._perfCharts.avgDuration.data.datasets[0].data = top6.map(a => Number(a.avg_duration_seconds || 0));
            window._perfCharts.avgDuration.update();
        }

        // Chart 6: Best Calling Days
        if (window._perfCharts?.bestDays && Array.isArray(data.bestCallingDays)) {
            window._perfCharts.bestDays.data.labels = data.bestCallingDays.map(d => d.day);
            window._perfCharts.bestDays.data.datasets[0].data = data.bestCallingDays.map(d => Number(d.total || 0));
            window._perfCharts.bestDays.update();
        }

        // Dynamic Insights Banner
        const insEl = document.getElementById('perfInsightsList');
        if (insEl && Array.isArray(data.insights)) {
            insEl.innerHTML = data.insights.map((txt, idx) => `
                <div style="flex:1;min-width:220px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:20px;padding:0.35rem 0.85rem;display:flex;align-items:center;gap:0.5rem;font-size:0.73rem;color:#475569;">
                    <span style="background:#93c5fd;color:#ffffff;width:18px;height:18px;border-radius:50%;font-size:0.65rem;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${idx + 1}</span>
                    <span>${String(txt).replace(/</g, '&lt;')}</span>
                </div>
            `).join('');
        }
    } catch (err) {
        console.warn("Failed to load performance data:", err.message);
    }
};

// Play Real Audio Recording from Cloudflare R2 Stream
window.playRealRecording = function (objectKey) {
    const audioUrl = getApiUrl(`/media/${objectKey}`);
    const audio = new Audio(audioUrl);
    audio.play();
    if (window.showAlert) window.showAlert("Playing Recording", "Playing call recording audio stream...", "info");
};

// Trigger Test Click to Call
window.triggerTestCall = async function (crmUserId) {
    const userObj = (window.rawCrmUsers || []).find(u => String(u.user_id) === String(crmUserId));
    const userName = userObj ? userObj.name : 'Telecaller';

    if (window.showAlert) {
        window.showAlert("Initiating Call", `Triggering test Click to Call for ${userName}...`, "info");
    }

    try {
        const data = await safeFetchJson('/telephony/click-to-call', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ crm_user_id: crmUserId, destination_phone: "+919902018031" })
        });
        if (data.success) {
            if (window.showAlert) {
                window.showAlert("Call Initiated", `✅ Click to Call Success!\nRef ID: ${data.acefone_ref_id}`, "success");
            }
            if (data.call_id && window.monitorCallStatus) {
                window.monitorCallStatus(data.call_id);
            }
        } else {
            if (window.showAlert) {
                window.showAlert("Call Failed", data.error || data.message || "Click to Call failed", "error");
            }
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Network Error", err.message, "error");
    }
};

// Execute Test Call from Card Form
window.executeTestCallFromCard = async function () {
    const testSelect = document.getElementById('testAgentSelect');
    const phoneInput = document.getElementById('testCustomerPhoneInput');
    const crmUserId = testSelect ? testSelect.value : '';
    const phone = phoneInput ? phoneInput.value.trim() : '';

    if (!crmUserId) {
        if (window.showAlert) window.showAlert("Selection Required", "Please select a CRM Telecaller for the test call.", "error");
        return;
    }
    if (!phone) {
        if (window.showAlert) window.showAlert("Required Field", "Please enter a test customer phone number.", "error");
        return;
    }

    if (window.showAlert) {
        window.showAlert("Initiating Call", `Triggering test call to ${phone}...`, "info");
    }

    try {
        const data = await safeFetchJson('/telephony/click-to-call', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ crm_user_id: crmUserId, destination_phone: phone })
        });
        if (data.success) {
            if (window.showAlert) {
                window.showAlert("Call Initiated", `✅ Click to Call Success!\nRef ID: ${data.acefone_ref_id}`, "success");
            }
            if (data.call_id && window.monitorCallStatus) {
                window.monitorCallStatus(data.call_id);
            }
        } else {
            if (window.showAlert) {
                window.showAlert("Call Failed", data.error || data.message || "Failed to trigger test call", "error");
            }
        }
    } catch (err) {
        if (window.showAlert) window.showAlert("Network Error", err.message, "error");
    }
};

// ==============================================================
// 🔴 LIVE AGENT STATUS & DELAY MONITORING
// ==============================================================

window.rawLiveAgentsData = [];
window.liveStatusAutoRefreshInterval = null;
window.liveStatusAutoRefreshRemaining = 10;
window.liveStatusAutoRefreshPaused = false;
window.isHistoricalLiveDate = false;

// Date Helpers
window.getTodayLocalDateString = function () {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

window.getYesterdayLocalDateString = function () {
    const now = new Date();
    now.setDate(now.getDate() - 1);
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

// Helper: Format seconds to '1h 24m', '3m 12s', or '45s'
window.formatLiveDuration = function (totalSeconds) {
    if (totalSeconds === null || totalSeconds === undefined || isNaN(totalSeconds)) return '--';
    const sec = Math.max(0, Math.floor(totalSeconds));
    if (sec === 0) return '0s';
    const hours = Math.floor(sec / 3600);
    const minutes = Math.floor((sec % 3600) / 60);
    const seconds = sec % 60;

    const parts = [];
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);
    return parts.slice(0, 2).join(' ');
};

// Helper: Format time to 12-hour format '10:32 AM'
window.formatLiveClockTime = function (isoDateString) {
    if (!isoDateString) return '--';
    try {
        const d = new Date(isoDateString);
        if (isNaN(d.getTime())) return '--';
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    } catch (e) {
        return '--';
    }
};

// Quick Date Filter Buttons (Today / Yesterday)
window.setLiveAgentDate = function (mode) {
    const input = document.getElementById('liveAgentDateInput');
    const btnToday = document.getElementById('btnDateToday');
    const btnYest = document.getElementById('btnDateYesterday');

    if (mode === 'today') {
        const todayStr = window.getTodayLocalDateString();
        window.isHistoricalLiveDate = false;
        window.liveStatusAutoRefreshPaused = false;
        if (input) input.value = todayStr;
        if (btnToday) {
            btnToday.style.background = '#10b981';
            btnToday.style.color = '#ffffff';
            btnToday.style.borderColor = '#10b981';
        }
        if (btnYest) {
            btnYest.style.background = '#ffffff';
            btnYest.style.color = '#475569';
            btnYest.style.borderColor = '#cbd5e1';
        }
        window.loadLiveAgentStatus(todayStr).then(() => {
            window.startLiveStatusAutoRefresh();
        });
    } else if (mode === 'yesterday') {
        const yestStr = window.getYesterdayLocalDateString();
        window.isHistoricalLiveDate = true;
        if (input) input.value = yestStr;
        if (btnYest) {
            btnYest.style.background = '#2563eb';
            btnYest.style.color = '#ffffff';
            btnYest.style.borderColor = '#2563eb';
        }
        if (btnToday) {
            btnToday.style.background = '#ffffff';
            btnToday.style.color = '#475569';
            btnToday.style.borderColor = '#cbd5e1';
        }
        window.stopLiveStatusAutoRefresh();
        window.loadLiveAgentStatus(yestStr);
    }
};

// Date Picker Input Change Event
window.onLiveAgentDateChange = function (dateVal) {
    if (!dateVal) return;
    const todayStr = window.getTodayLocalDateString();
    const yestStr = window.getYesterdayLocalDateString();

    const btnToday = document.getElementById('btnDateToday');
    const btnYest = document.getElementById('btnDateYesterday');

    if (dateVal === todayStr) {
        window.isHistoricalLiveDate = false;
        window.liveStatusAutoRefreshPaused = false;
        if (btnToday) {
            btnToday.style.background = '#10b981';
            btnToday.style.color = '#ffffff';
            btnToday.style.borderColor = '#10b981';
        }
        if (btnYest) {
            btnYest.style.background = '#ffffff';
            btnYest.style.color = '#475569';
            btnYest.style.borderColor = '#cbd5e1';
        }
        window.loadLiveAgentStatus(dateVal).then(() => {
            window.startLiveStatusAutoRefresh();
        });
    } else {
        window.isHistoricalLiveDate = true;
        if (dateVal === yestStr) {
            if (btnYest) {
                btnYest.style.background = '#2563eb';
                btnYest.style.color = '#ffffff';
                btnYest.style.borderColor = '#2563eb';
            }
            if (btnToday) {
                btnToday.style.background = '#ffffff';
                btnToday.style.color = '#475569';
                btnToday.style.borderColor = '#cbd5e1';
            }
        } else {
            if (btnToday) {
                btnToday.style.background = '#ffffff';
                btnToday.style.color = '#475569';
                btnToday.style.borderColor = '#cbd5e1';
            }
            if (btnYest) {
                btnYest.style.background = '#ffffff';
                btnYest.style.color = '#475569';
                btnYest.style.borderColor = '#cbd5e1';
            }
        }
        window.stopLiveStatusAutoRefresh();
        window.loadLiveAgentStatus(dateVal);
    }
};

// Manual Refresh Button Click
window.manualRefreshLiveStatus = async function () {
    await window.loadLiveAgentStatus();
    if (!window.isHistoricalLiveDate && !window.liveStatusAutoRefreshPaused) {
        window.startLiveStatusAutoRefresh();
    }
};

// Load Live Telecaller Status from Backend
window.loadLiveAgentStatus = async function (requestedDate = null) {
    const refreshIcon = document.getElementById('liveRefreshIcon');
    if (refreshIcon) refreshIcon.classList.add('fa-spin');

    const dateInput = document.getElementById('liveAgentDateInput');
    const todayStr = window.getTodayLocalDateString();

    if (dateInput) {
        if (!dateInput.value) dateInput.value = todayStr;
        dateInput.max = todayStr;
    }

    const targetDate = requestedDate || (dateInput ? dateInput.value : todayStr) || todayStr;

    try {
        const res = await safeFetchJson(`/telephony/live-agent-status?date=${targetDate}`);
        if (res && res.success && Array.isArray(res.agents)) {
            window.rawLiveAgentsData = res.agents;
            const isToday = res.is_today !== false;
            window.isHistoricalLiveDate = !isToday;

            // 1. Update Date Badge & Auto-refresh Container
            const dateBadge = document.getElementById('liveAgentDateBadge');
            const autoRefreshBox = document.getElementById('liveAutoRefreshContainer');
            const timerEl = document.getElementById('liveStatusRefreshTimer');

            if (dateBadge) {
                if (isToday) {
                    dateBadge.innerHTML = '<span style="width:6px;height:6px;border-radius:50%;background:#10b981;animation:pulse-dot 1.8s infinite;display:inline-block;margin-right:4px;"></span> Live: Today';
                    dateBadge.style.background = '#ecfdf5';
                    dateBadge.style.color = '#065f46';
                    dateBadge.style.borderColor = '#a7f3d0';
                    if (autoRefreshBox) autoRefreshBox.style.display = 'flex';
                } else {
                    dateBadge.innerHTML = `<i class="fas fa-calendar-alt" style="margin-right:4px;"></i> Date: ${res.selected_date}`;
                    dateBadge.style.background = '#eff6ff';
                    dateBadge.style.color = '#1e40af';
                    dateBadge.style.borderColor = '#bfdbfe';
                    if (autoRefreshBox) autoRefreshBox.style.display = 'none';
                    if (timerEl) timerEl.textContent = 'Auto-refresh paused';
                }
            }

            // 2. Update KPI Summary Cards
            const summary = res.summary || {};
            const elInCall = document.getElementById('kpiInCallCount');
            const elIdle = document.getElementById('kpiIdleCount');
            const elDelayed = document.getElementById('kpiDelayedCount');
            const elHighDelay = document.getElementById('kpiHighDelayCount');
            const elTeamAvgGap = document.getElementById('kpiTeamAvgGap');
            const elOffline = document.getElementById('kpiOfflineCount');

            const cardTitles = document.querySelectorAll('#tab-panel-live-agent-status .acefone-kpi-grid .acefone-kpi-title');

            if (isToday) {
                if (cardTitles[0]) cardTitles[0].textContent = 'Currently In Call';
                if (cardTitles[1]) cardTitles[1].textContent = 'Idle / Ready (< 5m)';
                if (cardTitles[2]) cardTitles[2].textContent = 'Delayed (5 - 15m)';
                if (cardTitles[3]) cardTitles[3].textContent = 'High Delay (> 15m)';
                if (cardTitles[4]) cardTitles[4].textContent = 'Team Avg. Gap';
                if (cardTitles[5]) cardTitles[5].textContent = 'Offline / Inactive';

                const delayedCount = res.agents.filter(a => a.status === 'DELAYED').length;
                if (elInCall) elInCall.textContent = summary.in_call_count ?? 0;
                if (elIdle) elIdle.textContent = summary.idle_count ?? 0;
                if (elDelayed) elDelayed.textContent = delayedCount;
                if (elHighDelay) elHighDelay.textContent = summary.high_delay_count ?? 0;
                if (elTeamAvgGap) elTeamAvgGap.textContent = window.formatLiveDuration(summary.team_avg_gap_seconds) || '0s';
                if (elOffline) elOffline.textContent = summary.offline_count ?? 0;
            } else {
                // Historical Mode (Yesterday or past date)
                if (cardTitles[0]) cardTitles[0].textContent = 'Active Telecallers';
                if (cardTitles[1]) cardTitles[1].textContent = 'Total Dials on Date';
                if (cardTitles[2]) cardTitles[2].textContent = 'Unique Leads Called';
                if (cardTitles[3]) cardTitles[3].textContent = 'Connected Calls';
                if (cardTitles[4]) cardTitles[4].textContent = 'Team Avg. Gap';
                if (cardTitles[5]) cardTitles[5].textContent = 'Offline / 0 Calls';

                const totalConn = res.agents.reduce((acc, a) => acc + (a.connected_calls_today || 0), 0);
                if (elInCall) elInCall.textContent = summary.active_shift_count ?? res.agents.filter(a => a.total_calls_today > 0).length;
                if (elIdle) elIdle.textContent = summary.total_dials ?? res.agents.reduce((acc, a) => acc + (a.total_calls_today || 0), 0);
                if (elDelayed) elDelayed.textContent = summary.total_unique_customers ?? res.agents.reduce((acc, a) => acc + (a.unique_customers_today || 0), 0);
                if (elHighDelay) elHighDelay.textContent = totalConn;
                if (elTeamAvgGap) elTeamAvgGap.textContent = window.formatLiveDuration(summary.team_avg_gap_seconds) || '0s';
                if (elOffline) elOffline.textContent = summary.offline_count ?? res.agents.filter(a => a.total_calls_today === 0).length;
            }

            // 3. Telecaller Count Badge & Last Updated Timestamp
            const badgeEl = document.getElementById('liveAgentCountBadge');
            if (badgeEl) badgeEl.textContent = `${res.agents.length} Telecaller${res.agents.length === 1 ? '' : 's'}`;

            const updatedEl = document.getElementById('liveStatusLastUpdated');
            if (updatedEl) {
                const now = new Date();
                updatedEl.textContent = `Updated: ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}`;
            }

            // 4. Render Table
            window.renderLiveAgentsTable(res.agents);

            // 5. Ensure Auto-Refresh is active if Today and tab is visible
            if (isToday && !window.liveStatusAutoRefreshPaused) {
                const livePanel = document.getElementById('tab-panel-live-status');
                const isTabActive = livePanel && livePanel.style.display !== 'none';
                if (isTabActive && !window.liveStatusAutoRefreshInterval) {
                    window.startLiveStatusAutoRefresh();
                }
            }
        } else {
            console.warn("Live agent status response error:", res);
        }
    } catch (err) {
        console.error("Failed to load live agent status:", err);
        const tbody = document.getElementById('liveAgentTableBody');
        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="9" style="text-align: center; padding: 2rem; color: #ef4444;">
                        <i class="fas fa-exclamation-triangle" style="font-size: 1.5rem; margin-bottom: 0.5rem; display: block;"></i>
                        Failed to fetch live agent status: ${err.message}
                    </td>
                </tr>
            `;
        }
    } finally {
        if (refreshIcon) refreshIcon.classList.remove('fa-spin');
    }
};

// Render Table with Filtering & Searching
window.renderLiveAgentsTable = function (agents) {
    const tbody = document.getElementById('liveAgentTableBody');
    if (!tbody) return;

    const searchTerm = (document.getElementById('liveAgentSearch')?.value || '').toLowerCase().trim();
    const statusFilter = (document.getElementById('liveStatusFilter')?.value || 'ALL').toUpperCase();

    // Filter agents
    let filtered = (agents || []).filter(agent => {
        // Status filter
        if (statusFilter !== 'ALL') {
            if (statusFilter === 'IN_CALL' && agent.status !== 'IN_CALL') return false;
            if (statusFilter === 'IDLE' && agent.status !== 'IDLE') return false;
            if (statusFilter === 'DELAYED' && agent.status !== 'DELAYED') return false;
            if (statusFilter === 'HIGH_DELAY' && agent.status !== 'HIGH_DELAY') return false;
            if (statusFilter === 'OFFLINE' && agent.status !== 'OFFLINE') return false;
        }
        // Search term filter (name, phone, role, last customer, active customer)
        if (searchTerm) {
            const name = (agent.telecaller_name || '').toLowerCase();
            const phone = (agent.phone || '').toLowerCase();
            const role = (agent.crm_role || '').toLowerCase();
            const lastCust = (agent.last_call?.customer_phone || '').toLowerCase();
            const activeCust = (agent.active_call?.customer_phone || '').toLowerCase();
            if (!name.includes(searchTerm) && !phone.includes(searchTerm) && !role.includes(searchTerm) && !lastCust.includes(searchTerm) && !activeCust.includes(searchTerm)) {
                return false;
            }
        }
        return true;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="9" style="text-align: center; padding: 2.5rem; color: #94a3b8;">
                    <i class="fas fa-search" style="font-size: 1.5rem; margin-bottom: 0.5rem; display: block; color: #cbd5e1;"></i>
                    No telecallers match the current filter or search criteria.
                </td>
            </tr>
        `;
        return;
    }

    let rowsHtml = '';
    filtered.forEach(agent => {
        // Initials avatar
        const initials = (agent.telecaller_name || 'AG')
            .split(' ')
            .map(w => w[0])
            .slice(0, 2)
            .join('')
            .toUpperCase();

        // Status Styling & Avatar Ring
        let avatarBorder = '#94a3b8';
        let statusBadge = '';
        let delayDisplay = '';
        let activeCallSnippet = '';

        if (agent.status === 'IN_CALL') {
            avatarBorder = '#10b981';
            const active = agent.active_call || {};
            const custPhone = active.customer_phone || 'Customer';
            const dur = active.duration_seconds || 0;
            const src = active.source === 'crm_live' ? 'CRM Direct' : 'Acefone Live';

            statusBadge = `
                <div style="display:inline-flex;align-items:center;gap:6px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;padding:4px 9px;border-radius:20px;font-size:0.75rem;font-weight:700;">
                    <span style="width:7px;height:7px;border-radius:50%;background:#10b981;box-shadow:0 0 0 2px rgba(16,185,129,0.3);animation:pulse-dot 1.5s infinite;"></span>
                    IN CALL
                </div>
            `;
            activeCallSnippet = `
                <div style="margin-top:4px;font-size:0.75rem;color:#0f172a;display:flex;flex-direction:column;gap:2px;">
                    <span style="font-weight:600;"><i class="fas fa-phone-alt" style="color:#10b981;font-size:0.7rem;"></i> ${custPhone}</span>
                    <span style="font-size:0.7rem;color:#64748b;">Duration: <strong style="color:#059669;">${window.formatLiveDuration(dur)}</strong> (${src})</span>
                </div>
            `;

            delayDisplay = `
                <div style="display:inline-flex;align-items:center;gap:4px;color:#10b981;font-weight:700;font-size:0.85rem;">
                    <i class="fas fa-headset"></i> 0s
                </div>
                <div style="font-size:0.7rem;color:#059669;font-weight:600;">Speaking Now</div>
            `;
        } else if (agent.status === 'IDLE') {
            avatarBorder = '#3b82f6';
            statusBadge = `
                <span class="badge-status" style="background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;">
                    <i class="fas fa-check-circle" style="margin-right:4px;"></i> Idle / Ready
                </span>
            `;
            delayDisplay = `
                <span style="color:#2563eb;font-weight:700;font-size:0.92rem;">${window.formatLiveDuration(agent.current_delay_seconds)}</span>
                <div style="font-size:0.7rem;color:#64748b;">Ready / Dialing</div>
            `;
        } else if (agent.status === 'DELAYED') {
            avatarBorder = '#f59e0b';
            statusBadge = `
                <span class="badge-status" style="background:#fffbeb;color:#b45309;border:1px solid #fde68a;">
                    <i class="fas fa-clock" style="margin-right:4px;"></i> Delayed (5-15m)
                </span>
            `;
            delayDisplay = `
                <span style="color:#d97706;font-weight:700;font-size:0.92rem;"><i class="fas fa-hourglass-half"></i> ${window.formatLiveDuration(agent.current_delay_seconds)}</span>
                <div style="font-size:0.7rem;color:#b45309;font-weight:600;">Inter-call delay</div>
            `;
        } else if (agent.status === 'HIGH_DELAY') {
            avatarBorder = '#ef4444';
            statusBadge = `
                <span class="badge-status" style="background:#fef2f2;color:#991b1b;border:1px solid #fecaca;">
                    <i class="fas fa-exclamation-triangle" style="margin-right:4px;"></i> High Delay (&gt;15m)
                </span>
            `;
            delayDisplay = `
                <div style="display:inline-flex;align-items:center;gap:4px;background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:6px;border:1px solid #fca5a5;font-weight:800;font-size:0.88rem;">
                    <i class="fas fa-exclamation-circle"></i> ${window.formatLiveDuration(agent.current_delay_seconds)}
                </div>
                <div style="font-size:0.7rem;color:#dc2626;font-weight:700;margin-top:2px;">⚠️ Inactive / Wasting time</div>
            `;
        } else if (agent.status === 'COMPLETED') {
            // Shift completed on historical date
            avatarBorder = '#10b981';
            statusBadge = `
                <span class="badge-status" style="background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;">
                    <i class="fas fa-check-double" style="margin-right:4px;"></i> Active Shift
                </span>
            `;
            delayDisplay = `
                <span style="color:#059669;font-weight:700;font-size:0.88rem;"><i class="fas fa-flag-checkered"></i> Completed</span>
                <div style="font-size:0.7rem;color:#64748b;">${agent.last_call ? 'Last call ' + window.formatLiveClockTime(agent.last_call.started_at) : 'Active Day'}</div>
            `;
        } else {
            // OFFLINE
            avatarBorder = '#94a3b8';
            statusBadge = `
                <span class="badge-status" style="background:#f1f5f9;color:#64748b;border:1px solid #e2e8f0;">
                    <i class="fas fa-moon" style="margin-right:4px;"></i> Offline
                </span>
            `;
            delayDisplay = `
                <span style="color:#94a3b8;font-size:0.85rem;">--</span>
                <div style="font-size:0.7rem;color:#94a3b8;">No calls on date</div>
            `;
        }

        // Avg Gap & Speed Badge
        let avgGapHtml = '--';
        if (agent.avg_gap_seconds > 0) {
            const avgSec = agent.avg_gap_seconds;
            let speedBadge = '';
            if (avgSec <= 90) {
                speedBadge = '<span style="display:inline-block;margin-top:3px;font-size:0.68rem;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;padding:1px 6px;border-radius:4px;font-weight:700;">⚡ Fast Dialing</span>';
            } else if (avgSec <= 240) {
                speedBadge = '<span style="display:inline-block;margin-top:3px;font-size:0.68rem;background:#eff6ff;color:#1e40af;border:1px solid #bfdbfe;padding:1px 6px;border-radius:4px;font-weight:600;">✓ Normal Pace</span>';
            } else {
                speedBadge = '<span style="display:inline-block;margin-top:3px;font-size:0.68rem;background:#fffbeb;color:#92400e;border:1px solid #fde68a;padding:1px 6px;border-radius:4px;font-weight:600;">⚠️ Slow Pace</span>';
            }
            avgGapHtml = `
                <div style="font-weight:700;font-size:0.92rem;color:#0f172a;">${window.formatLiveDuration(avgSec)}</div>
                ${speedBadge}
            `;
        }

        // Max Gap / Break on Date
        let maxGapHtml = '--';
        if (agent.max_gap_seconds > 0) {
            let intervalText = '';
            if (agent.max_gap_interval && agent.max_gap_interval.from && agent.max_gap_interval.to) {
                intervalText = `${window.formatLiveClockTime(agent.max_gap_interval.from)} - ${window.formatLiveClockTime(agent.max_gap_interval.to)}`;
            }
            maxGapHtml = `
                <div style="font-weight:700;font-size:0.9rem;color:#475569;">${window.formatLiveDuration(agent.max_gap_seconds)}</div>
                ${intervalText ? `<div style="font-size:0.68rem;color:#94a3b8;">${intervalText}</div>` : ''}
            `;
        }

        // Calls on Date Breakdown
        const totalCalls = agent.total_calls_today || 0;
        const connCalls = agent.connected_calls_today || 0;
        const missCalls = agent.missed_calls_today || 0;
        const connPct = totalCalls > 0 ? Math.round((connCalls / totalCalls) * 100) : 0;

        const callsHtml = totalCalls > 0 ? `
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
                <span style="font-weight:800;font-size:0.95rem;color:#0f172a;">${totalCalls}</span>
                <span style="font-size:0.7rem;color:#64748b;font-weight:600;">dials (${connPct}% conn.)</span>
            </div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <span style="background:#dcfce7;color:#166534;font-size:0.68rem;font-weight:700;padding:2px 5px;border-radius:4px;">${connCalls} Conn</span>
                <span style="background:#fee2e2;color:#991b1b;font-size:0.68rem;font-weight:700;padding:2px 5px;border-radius:4px;">${missCalls} Miss</span>
            </div>
        ` : `
            <span style="color:#94a3b8;font-size:0.85rem;">0 calls</span>
        `;

        // Unique Customers Called on Date
        const uniqueCust = agent.unique_customers_today || 0;
        const uniqueHtml = uniqueCust > 0 ? `
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:2px;">
                <span style="font-weight:800;font-size:0.95rem;color:#0f172a;">${uniqueCust}</span>
                <span style="font-size:0.7rem;color:#64748b;font-weight:600;">customers</span>
            </div>
            <div style="font-size:0.68rem;color:#2563eb;font-weight:600;display:inline-flex;align-items:center;gap:3px;">
                <i class="fas fa-users" style="font-size:0.65rem;"></i> Unique Leads
            </div>
        ` : `
            <span style="color:#94a3b8;font-size:0.85rem;">0 leads</span>
        `;

        // Total Talk Time
        const talkHtml = agent.total_talk_time_seconds > 0 ? `
            <span style="font-weight:700;font-size:0.92rem;color:#0f172a;">${window.formatLiveDuration(agent.total_talk_time_seconds)}</span>
        ` : `
            <span style="color:#94a3b8;font-size:0.85rem;">0s</span>
        `;

        // Last Call Info
        let lastCallHtml = '<span style="color:#94a3b8;font-size:0.85rem;">No calls on date</span>';
        if (agent.last_call) {
            const lc = agent.last_call;
            const isConn = (lc.technical_status || '').toUpperCase() === 'COMPLETED' || (lc.talk_time_seconds > 0);
            const statusClass = isConn ? 'badge-connected' : 'badge-missed';
            const statusText = isConn ? 'Connected' : 'Missed';
            lastCallHtml = `
                <div style="display:flex;align-items:center;gap:6px;">
                    <span class="badge-status ${statusClass}" style="font-size:0.65rem;padding:1px 5px;">${statusText}</span>
                    <span style="font-weight:600;font-size:0.8rem;color:#0f172a;">${lc.customer_phone || '--'}</span>
                </div>
                <div style="font-size:0.7rem;color:#64748b;margin-top:2px;">
                    <span>${window.formatLiveClockTime(lc.started_at)}</span> &bull; 
                    <span>Dur: ${window.formatLiveDuration(lc.duration_seconds || lc.talk_time_seconds)}</span>
                </div>
            `;
        }

        // Clean role name
        const cleanRole = (agent.crm_role || 'telecaller').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

        rowsHtml += `
            <tr>
                <td>
                    <div style="display:flex;align-items:center;gap:0.75rem;">
                        <div style="width:38px;height:38px;border-radius:50%;background:#f1f5f9;color:#1e293b;border:2px solid ${avatarBorder};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:0.8rem;flex-shrink:0;box-shadow:0 1px 3px rgba(0,0,0,0.05);overflow:hidden;">
                            ${acefoneAvatarInner(agent.avatar_url, initials)}
                        </div>
                        <div>
                            <div style="font-weight:800;color:#0f172a;font-size:0.9rem;">${agent.telecaller_name}</div>
                            <div style="font-size:0.72rem;color:#64748b;display:flex;align-items:center;gap:6px;margin-top:1px;">
                                <span><i class="fas fa-phone" style="font-size:0.65rem;"></i> ${agent.phone || '--'}</span>
                                ${agent.extension ? `<span>&bull; Ext: ${agent.extension}</span>` : ''}
                            </div>
                            <div style="font-size:0.68rem;color:#94a3b8;font-weight:500;">${cleanRole}</div>
                        </div>
                    </div>
                </td>
                <td>
                    ${statusBadge}
                    ${activeCallSnippet}
                </td>
                <td>${delayDisplay}</td>
                <td>${avgGapHtml}</td>
                <td>${maxGapHtml}</td>
                <td>${callsHtml}</td>
                <td>${uniqueHtml}</td>
                <td>${talkHtml}</td>
                <td>${lastCallHtml}</td>
            </tr>
        `;
    });

    tbody.innerHTML = rowsHtml;
};

// Filter live agents table on user search or dropdown select
window.filterLiveAgentsTable = function () {
    window.renderLiveAgentsTable(window.rawLiveAgentsData || []);
};

// Auto-Refresh Logic (every 10 seconds)
window.startLiveStatusAutoRefresh = function () {
    window.stopLiveStatusAutoRefresh();

    const dateInput = document.getElementById('liveAgentDateInput');
    const todayStr = window.getTodayLocalDateString();
    const isToday = !dateInput || !dateInput.value || (dateInput.value === todayStr);

    if (!isToday || window.isHistoricalLiveDate) {
        const timerEl = document.getElementById('liveStatusRefreshTimer');
        if (timerEl) timerEl.textContent = 'Auto-refresh paused';
        return;
    }

    window.liveStatusAutoRefreshRemaining = 10;
    window.liveStatusAutoRefreshPaused = false;

    const timerEl = document.getElementById('liveStatusRefreshTimer');
    const toggleBtn = document.getElementById('btnToggleLiveAutoRefresh');
    if (toggleBtn) toggleBtn.innerHTML = '<i class="fas fa-pause"></i> Pause';
    if (timerEl) timerEl.textContent = 'Refreshes in 10s';

    window.liveStatusAutoRefreshInterval = setInterval(async () => {
        if (window.liveStatusAutoRefreshPaused || window.isHistoricalLiveDate) return;

        // Check if tab panel is visible
        const livePanel = document.getElementById('tab-panel-live-status');
        if (livePanel && livePanel.style.display === 'none') {
            window.stopLiveStatusAutoRefresh();
            return;
        }

        const tEl = document.getElementById('liveStatusRefreshTimer');
        window.liveStatusAutoRefreshRemaining--;

        if (window.liveStatusAutoRefreshRemaining <= 0) {
            window.liveStatusAutoRefreshRemaining = 10;
            if (tEl) tEl.textContent = 'Refreshing...';
            try {
                await window.loadLiveAgentStatus();
            } catch (e) {
                console.warn('Auto refresh error:', e);
            }
            if (tEl && !window.liveStatusAutoRefreshPaused && !window.isHistoricalLiveDate) {
                tEl.textContent = 'Refreshes in 10s';
            }
        } else {
            if (tEl) tEl.textContent = `Refreshes in ${window.liveStatusAutoRefreshRemaining}s`;
        }
    }, 1000);
};

window.stopLiveStatusAutoRefresh = function () {
    if (window.liveStatusAutoRefreshInterval) {
        clearInterval(window.liveStatusAutoRefreshInterval);
        window.liveStatusAutoRefreshInterval = null;
    }
};

window.toggleLiveStatusAutoRefresh = function () {
    if (window.isHistoricalLiveDate) return;
    window.liveStatusAutoRefreshPaused = !window.liveStatusAutoRefreshPaused;
    const toggleBtn = document.getElementById('btnToggleLiveAutoRefresh');
    const timerEl = document.getElementById('liveStatusRefreshTimer');

    if (window.liveStatusAutoRefreshPaused) {
        if (toggleBtn) toggleBtn.innerHTML = '<i class="fas fa-play"></i> Resume';
        if (timerEl) timerEl.textContent = 'Auto-refresh paused';
        window.stopLiveStatusAutoRefresh();
    } else {
        if (toggleBtn) toggleBtn.innerHTML = '<i class="fas fa-pause"></i> Pause';
        window.liveStatusAutoRefreshRemaining = 10;
        if (timerEl) timerEl.textContent = 'Refreshes in 10s';
        window.startLiveStatusAutoRefresh();
    }
};

// ============================================================================
// RECORDINGS TAB — REAL-TIME DYNAMIC DATA & PLAYER
// ============================================================================
window.recCurrentPage = 1;
window.recPageLimit = 25;
window.recDateFrom = '';
window.recDateTo = '';
window.recCurrentRows = [];
window.recSelectedRow = null;
window._recFlatpickr = null;
let _recSearchTimer = null;

function initRecDateRangePicker() {
    const el = document.getElementById('recDateRangePicker');
    if (!el || typeof flatpickr === 'undefined' || el._flatpickr) return;
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const toggleClear = (show) => {
        const clr = document.getElementById('recDateClearBtn');
        if (clr) clr.style.display = show ? 'block' : 'none';
    };
    window._recFlatpickr = flatpickr(el, {
        mode: 'range',
        dateFormat: 'Y-m-d',
        maxDate: 'today',
        onChange: (selectedDates) => {
            if (selectedDates.length === 2) {
                window.recDateFrom = fmt(selectedDates[0]);
                window.recDateTo = fmt(selectedDates[1]);
                document.querySelectorAll('.rec-preset-btn').forEach(b => b.classList.remove('active'));
                toggleClear(true);
                window.loadRecordings(1);
            } else if (selectedDates.length === 0) {
                window.recDateFrom = '';
                window.recDateTo = '';
                toggleClear(false);
                window.loadRecordings(1);
            }
        },
        onClose: (selectedDates) => {
            if (selectedDates.length === 1) {
                const one = fmt(selectedDates[0]);
                if (window.recDateFrom !== one || window.recDateTo !== one) {
                    window.recDateFrom = one;
                    window.recDateTo = one;
                    document.querySelectorAll('.rec-preset-btn').forEach(b => b.classList.remove('active'));
                    toggleClear(true);
                    window.loadRecordings(1);
                }
            }
        }
    });
}

window.setRecDatePreset = function (preset, btnEl) {
    document.querySelectorAll('.rec-preset-btn').forEach(b => b.classList.toggle('active', b === btnEl));
    const now = new Date();
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (preset === 'today') {
        window.recDateFrom = fmt(now);
        window.recDateTo = fmt(now);
    } else if (preset === '7d') {
        const s = new Date(now);
        s.setDate(s.getDate() - 6);
        window.recDateFrom = fmt(s);
        window.recDateTo = fmt(now);
    } else if (preset === 'month') {
        const s = new Date(now.getFullYear(), now.getMonth(), 1);
        window.recDateFrom = fmt(s);
        window.recDateTo = fmt(now);
    } else if (preset === 'prev_month') {
        const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const e = new Date(now.getFullYear(), now.getMonth(), 0);
        window.recDateFrom = fmt(s);
        window.recDateTo = fmt(e);
    } else {
        window.recDateFrom = '';
        window.recDateTo = '';
    }
    const clr = document.getElementById('recDateClearBtn');
    if (clr) clr.style.display = (window.recDateFrom && window.recDateTo) ? 'block' : 'none';
    if (window._recFlatpickr) {
        if (window.recDateFrom && window.recDateTo) {
            window._recFlatpickr.setDate([window.recDateFrom, window.recDateTo], false);
        } else {
            window._recFlatpickr.clear(false);
        }
    }
    window.loadRecordings(1);
};

window.debounceRecSearch = function () {
    clearTimeout(_recSearchTimer);
    _recSearchTimer = setTimeout(() => window.loadRecordings(1), 350);
};

window.clearRecFilters = function () {
    const st = document.getElementById('recFilterStatus');
    const tc = document.getElementById('recFilterTelecaller');
    const tp = document.getElementById('recFilterType');
    const sr = document.getElementById('recSearchInput');
    if (st) st.value = 'All';
    if (tc) tc.value = 'All';
    if (tp) tp.value = 'All';
    if (sr) sr.value = '';
    window.setRecDatePreset('all', document.querySelector('.rec-preset-btn[data-preset="all"]'));
};

window.loadRecordings = async function (page = window.recCurrentPage) {
    initRecDateRangePicker();
    window.recCurrentPage = page;
    const tbody = document.getElementById('recTableBody');
    if (tbody) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:2.5rem;color:#64748b;"><i class="fas fa-spinner fa-spin" style="margin-right:6px;"></i> Loading real recordings...</td></tr>';
    }

    try {
        const params = new URLSearchParams({
            page: String(window.recCurrentPage),
            limit: String(window.recPageLimit || 25)
        });
        const st = document.getElementById('recFilterStatus')?.value;
        const tc = document.getElementById('recFilterTelecaller')?.value;
        const tp = document.getElementById('recFilterType')?.value;
        const sr = document.getElementById('recSearchInput')?.value?.trim();

        if (st && st !== 'All') params.append('status', st);
        if (tc && tc !== 'All') params.append('telecaller', tc);
        if (tp && tp !== 'All') params.append('direction', tp);
        if (window.recDateFrom) params.append('date_from', window.recDateFrom);
        if (window.recDateTo) params.append('date_to', window.recDateTo);
        if (sr) params.append('search', sr);

        const data = await safeFetchJson(`/telephony/recordings?${params.toString()}`);
        if (!data || !data.success) {
            if (tbody) tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:2rem;color:#ef4444;">Failed to load recordings</td></tr>';
            return;
        }

        if (data.stats) {
            const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
            setTxt('recKpiTotal', (data.stats.total_recordings || 0).toLocaleString('en-IN'));
            setTxt('recKpiConnected', (data.stats.connected_calls || 0).toLocaleString('en-IN'));
            setTxt('recKpiConnectedPct', `${data.stats.connected_pct || 0}%`);
            setTxt('recKpiMissed', (data.stats.missed_calls || 0).toLocaleString('en-IN'));
            setTxt('recKpiMissedPct', `${data.stats.missed_pct || 0}%`);
            setTxt('recKpiDuration', data.stats.total_recording_formatted || '0h 0m');
            setTxt('recKpiR2Pct', `${data.stats.stored_r2_pct || 0}%`);
        }

        if (data.charts) {
            initRecordingStorageChart(data.charts.storage);
            initRecordingDurationTrendChart(data.charts.durationTrend || []);
            initTopTelecallersRecordingChart(data.charts.topTelecallers || []);
        }

        window.recCurrentRows = Array.isArray(data.recordings) ? data.recordings : [];
        renderRecordingsTable(window.recCurrentRows);
        renderRecPagination(data.pagination || { page: 1, limit: 25, total: window.recCurrentRows.length, totalPages: 1 });

        if (window.recCurrentRows.length > 0) {
            selectRecordingDetail(window.recCurrentRows[0].id, false);
        }
    } catch (err) {
        console.error('[Recordings] load error:', err);
        if (tbody) tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:2rem;color:#ef4444;">Error loading recordings: ${err.message}</td></tr>`;
    }
};

function renderRecordingsTable(rows) {
    const tbody = document.getElementById('recTableBody');
    if (!tbody) return;
    if (!rows || !rows.length) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:3rem;color:#64748b;">No recordings found matching the selected filters.</td></tr>';
        return;
    }
    const startIdx = (window.recCurrentPage - 1) * (window.recPageLimit || 25);
    tbody.innerHTML = rows.map((r, idx) => {
        const dt = formatCdrDate(r.started_at || r.created_at);
        const isConn = ['CONNECTED', 'COMPLETED', 'ANSWERED'].includes(String(r.technical_status || '').toUpperCase()) && Number(r.talk_time_seconds || 0) > 0;
        const stCls = isConn ? 'status-pill-connected' : (r.technical_status === 'BUSY' ? 'status-pill-busy' : 'status-pill-missed');
        const stLbl = isConn ? 'Connected' : (r.technical_status === 'BUSY' ? 'Busy' : (r.technical_status === 'NO_ANSWER' ? 'No Answer' : 'Missed'));
        const isOut = String(r.direction || '').toLowerCase().includes('out');
        const dur = formatCdrDuration(r.talk_time_seconds || 0);
        const hasAudio = Boolean(r.r2_object_key || r.acefone_recording_url || r.recording_url);
        const name = r.crm_user_name || r.agent_name || 'Telecaller';
        const initials = name.split(' ').map(s => s[0]).join('').substring(0, 2).toUpperCase();
        const leadBadge = r.lead_id ? `<span style="font-weight:700;color:#2563eb;">#${r.lead_id}</span>` : '<span style="color:#94a3b8;">--</span>';
        return `
            <tr style="cursor:pointer;" onclick="selectRecordingDetail(${r.id}, false)">
                <td style="font-weight:600;color:#64748b;font-size:0.75rem;">${startIdx + idx + 1}</td>
                <td style="white-space:nowrap;">
                    <div style="font-size:0.78rem;font-weight:700;color:#1e293b;">${dt.date}</div>
                    <div style="font-size:0.68rem;color:#64748b;">${dt.time}</div>
                </td>
                <td>
                    <div style="display:flex;align-items:center;gap:0.4rem;">
                        <div class="telecaller-avatar" style="background:#dbeafe;color:#1d4ed8;font-size:0.72rem;font-weight:800;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">${acefoneAvatarInner(r.avatar_url, initials)}</div>
                        <span style="font-weight:700;color:#1e293b;font-size:0.8rem;">${name}</span>
                    </div>
                </td>
                <td style="font-weight:700;color:#0f172a;font-size:0.82rem;">${r.customer_phone || '--'}</td>
                <td>${leadBadge}</td>
                <td style="font-weight:700;color:#0f172a;">${dur}</td>
                <td><span style="font-size:0.74rem;color:${isOut ? '#047857' : '#2563eb'};font-weight:700;">${isOut ? 'Outgoing' : 'Incoming'}</span></td>
                <td><span class="status-pill ${stCls}"><span class="dot"></span> ${stLbl}</span></td>
                <td style="text-align:center;" onclick="event.stopPropagation();">
                    ${hasAudio ? `<button type="button" class="btn-play-icon" onclick="selectRecordingDetail(${r.id}, true)" title="Play Recording"><i class="fas fa-play"></i></button>` : '<span style="color:#94a3b8;">-</span>'}
                </td>
                <td style="text-align:right;" onclick="event.stopPropagation();">
                    <button type="button" class="btn-icon-action" onclick="selectRecordingDetail(${r.id}, true)" title="View &amp; Play"><i class="fas fa-eye"></i></button>
                </td>
            </tr>
        `;
    }).join('');
}

function renderRecPagination(pag) {
    const info = document.getElementById('recPaginationInfo');
    const ctrls = document.getElementById('recPaginationControls');
    if (!info || !ctrls) return;
    const total = Number(pag.total || 0);
    const page = Number(pag.page || 1);
    const limit = Number(pag.limit || 25);
    const totalPages = Math.max(1, Number(pag.totalPages || 1));
    const start = total === 0 ? 0 : (page - 1) * limit + 1;
    const end = Math.min(page * limit, total);
    info.textContent = `Showing ${start} to ${end} of ${total.toLocaleString('en-IN')} recordings`;

    let html = `<button onclick="loadRecordings(${Math.max(1, page - 1)})" ${page <= 1 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''} class="btn-outline-blue" style="padding:0.25rem 0.5rem;background:#fff;color:#64748b;border-color:#cbd5e1;border-radius:4px;"><i class="fas fa-chevron-left"></i></button>`;
    const s = Math.max(1, page - 2);
    const e = Math.min(totalPages, page + 2);
    for (let p = s; p <= e; p++) {
        if (p === page) html += `<button class="btn-solid-green" style="padding:0.25rem 0.65rem;font-size:0.75rem;border-radius:4px;">${p}</button>`;
        else html += `<button onclick="loadRecordings(${p})" class="btn-outline-blue" style="padding:0.25rem 0.65rem;font-size:0.75rem;background:#fff;color:#475569;border-color:#cbd5e1;border-radius:4px;cursor:pointer;">${p}</button>`;
    }
    html += `<button onclick="loadRecordings(${Math.min(totalPages, page + 1)})" ${page >= totalPages ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : ''} class="btn-outline-blue" style="padding:0.25rem 0.5rem;background:#fff;color:#64748b;border-color:#cbd5e1;border-radius:4px;"><i class="fas fa-chevron-right"></i></button>`;
    ctrls.innerHTML = html;
}

window.selectRecordingDetail = function (id, autoPlay = false) {
    const r = (window.recCurrentRows || []).find(x => Number(x.id) === Number(id));
    if (!r) return;
    window.recSelectedRow = r;
    const dt = formatCdrDate(r.started_at || r.created_at);
    const name = r.crm_user_name || r.agent_name || 'Telecaller';
    const initials = name.split(' ').map(s => s[0]).join('').substring(0, 2).toUpperCase();
    const dur = formatCdrDuration(r.talk_time_seconds || 0);
    const setT = (elId, v) => { const el = document.getElementById(elId); if (el) el.textContent = v; };

    const recAvatarEl = document.getElementById('recDetailAvatar');
    if (recAvatarEl) {
        recAvatarEl.style.overflow = 'hidden';
        recAvatarEl.innerHTML = acefoneAvatarInner(r.avatar_url, initials);
    }
    setT('recDetailTelecallerName', name);
    setT('recDetailTelecallerExt', r.agent_extension ? `Ext ${r.agent_extension}` : 'Telecaller');
    setT('recDetailPhone', r.customer_phone || '--');
    setT('recDetailLead', r.lead_id ? `#${r.lead_id} (${r.lead_name || 'Lead'})` : 'Customer Call');
    setT('recDetailDirection', String(r.direction || '').toLowerCase().includes('out') ? 'Outgoing' : 'Incoming');
    setT('recDetailStatus', r.technical_status || '--');
    setT('recDetailDateTime', `${dt.date}, ${dt.time}`);
    setT('recDetailDuration', dur);
    setT('recDetailDurationTop', dur);
    setT('recDetailDid', r.did_number || '--');
    setT('recDetailStorage', r.r2_object_key ? 'Cloudflare R2' : (r.acefone_recording_url ? 'Acefone Cloud' : 'Not Synced'));
    setT('recDetailStoragePill', r.r2_object_key ? 'Cloudflare R2' : 'Acefone Live');

    const audioUrl = r.r2_object_key ? getApiUrl(`/media/${r.r2_object_key}`) : (r.recording_url || r.acefone_recording_url || '');
    const player = document.getElementById('recDetailAudioPlayer');
    const noAudio = document.getElementById('recDetailNoAudio');
    const dlBtn = document.getElementById('recDetailDownloadBtn');

    if (player && audioUrl) {
        player.src = audioUrl;
        player.style.display = 'block';
        if (noAudio) noAudio.style.display = 'none';
        if (dlBtn) { dlBtn.href = audioUrl; dlBtn.style.opacity = '1'; dlBtn.style.pointerEvents = 'auto'; }
        if (autoPlay) player.play().catch(() => {});
    } else if (player) {
        player.pause();
        player.removeAttribute('src');
        player.style.display = 'none';
        if (noAudio) noAudio.style.display = 'block';
        if (dlBtn) { dlBtn.href = '#'; dlBtn.style.opacity = '0.5'; dlBtn.style.pointerEvents = 'none'; }
    }
};

window.copySelectedRecordingLink = function () {
    const r = window.recSelectedRow;
    const url = r ? (r.r2_object_key ? getApiUrl(`/media/${r.r2_object_key}`) : (r.recording_url || r.acefone_recording_url || '')) : '';
    if (!url) return alert('No recording URL available for this call.');
    navigator.clipboard?.writeText(url).then(() => window.showAlert?.('Copied', 'Recording link copied to clipboard', 'success')).catch(() => prompt('Recording URL:', url));
};

window.exportRecordingsCsv = function () {
    const rows = window.recCurrentRows || [];
    if (!rows.length) return alert('No recordings to export.');
    const csv = ['Date,Time,Telecaller,Customer,Lead,Duration,Type,Status,Recording URL'];
    rows.forEach(r => {
        const dt = formatCdrDate(r.started_at || r.created_at);
        const url = r.r2_object_key ? getApiUrl(`/media/${r.r2_object_key}`) : (r.recording_url || '');
        csv.push(`"${dt.date}","${dt.time}","${r.crm_user_name || r.agent_name || ''}","${r.customer_phone || ''}","${r.lead_id || ''}","${formatCdrDuration(r.talk_time_seconds || 0)}","${r.direction || ''}","${r.technical_status || ''}","${url}"`);
    });
    const blob = new Blob([csv.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `acefone-recordings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
};
