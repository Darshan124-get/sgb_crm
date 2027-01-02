// ============================================================
// components.js — Shared UI: Sidebar Loader, Search, Auth
// Loaded on every protected page. Must come AFTER config.js.
// ============================================================

(function ensureBrandFavicon() {
    if (typeof document === 'undefined' || !document.head) return;
    const root = window.ROOT_PATH || '../../';
    const logoHref = `${root}assets/logo.png`;
    if (!document.querySelector('link[rel="icon"]')) {
        const iconLink = document.createElement('link');
        iconLink.rel = 'icon';
        iconLink.type = 'image/png';
        iconLink.href = logoHref;
        document.head.appendChild(iconLink);
    }
    if (!document.querySelector('link[rel="apple-touch-icon"]')) {
        const appleLink = document.createElement('link');
        appleLink.rel = 'apple-touch-icon';
        appleLink.href = logoHref;
        document.head.appendChild(appleLink);
    }
})();

window.copyToClipboard = function (text) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
        window.showAlert("Copied", "Phone number copied to clipboard!", "success");
    }).catch(err => {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
            document.execCommand('copy');
            window.showAlert("Copied", "Phone number copied to clipboard!", "success");
        } catch (copyErr) {
            console.error('Fallback copy failed:', copyErr);
        }
        document.body.removeChild(textArea);
    });
};

// ─── Inject Acefone Global Call HUD Styles ─────────────────────────
(function injectAcefoneHudStyles() {
    if (document.getElementById('acefoneHudStyles')) return;
    const style = document.createElement('style');
    style.id = 'acefoneHudStyles';
    style.textContent = `
        .acefone-call-hud {
            position: fixed;
            bottom: 24px;
            right: 24px;
            width: 360px;
            background: linear-gradient(145deg, #0f172a 0%, #1e293b 100%);
            border: 1px solid rgba(255, 255, 255, 0.15);
            border-radius: 20px;
            box-shadow: 0 25px 60px -10px rgba(0, 0, 0, 0.6), 0 0 30px rgba(37, 99, 235, 0.25);
            color: #ffffff;
            font-family: 'Outfit', 'Inter', system-ui, -apple-system, sans-serif;
            z-index: 999999;
            overflow: hidden;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            backdrop-filter: blur(16px);
        }
        .acefone-call-hud.hud-minimized {
            width: 280px;
            height: 64px;
            overflow: hidden;
            border-radius: 32px;
        }
        .acefone-call-hud.hud-minimized .hud-body,
        .acefone-call-hud.hud-minimized .hud-footer {
            display: none !important;
        }
        .acefone-call-hud .hud-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 0.85rem 1.15rem;
            background: rgba(255, 255, 255, 0.04);
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }
        .acefone-call-hud .hud-agent-info {
            display: flex;
            align-items: center;
            gap: 0.75rem;
        }
        .acefone-call-hud .hud-avatar {
            width: 40px;
            height: 40px;
            border-radius: 50%;
            background: linear-gradient(135deg, #2563eb, #3b82f6);
            color: #ffffff;
            font-weight: 800;
            font-size: 1.05rem;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 0 14px rgba(37, 99, 235, 0.6);
            flex-shrink: 0;
        }
        .acefone-call-hud .hud-agent-name {
            font-weight: 700;
            font-size: 0.92rem;
            color: #f8fafc;
            line-height: 1.2;
        }
        .acefone-call-hud .hud-agent-status {
            font-size: 0.72rem;
            color: #94a3b8;
            margin-top: 0.15rem;
        }
        .acefone-call-hud .hud-window-controls {
            display: flex;
            gap: 0.35rem;
        }
        .acefone-call-hud .hud-window-controls button {
            background: rgba(255, 255, 255, 0.1);
            border: none;
            color: #cbd5e1;
            width: 26px;
            height: 26px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            font-size: 0.7rem;
            transition: background 0.2s, color 0.2s;
        }
        .acefone-call-hud .hud-window-controls button:hover {
            background: rgba(255, 255, 255, 0.2);
            color: #ffffff;
        }
        .acefone-call-hud .hud-body {
            padding: 1.25rem 1.15rem;
            text-align: center;
        }
        .acefone-call-hud .hud-status-badge {
            display: inline-flex;
            align-items: center;
            gap: 0.4rem;
            padding: 0.25rem 0.8rem;
            border-radius: 9999px;
            background: rgba(37, 99, 235, 0.2);
            color: #60a5fa;
            border: 1px solid rgba(96, 165, 250, 0.3);
            font-size: 0.75rem;
            font-weight: 700;
            letter-spacing: 0.03em;
            margin-bottom: 0.75rem;
        }
        .acefone-call-hud .hud-customer-phone {
            font-size: 1.25rem;
            font-weight: 800;
            color: #ffffff;
            letter-spacing: 0.02em;
            margin: 0.35rem 0 0.15rem 0;
        }
        .acefone-call-hud .hud-customer-subtext {
            font-size: 0.78rem;
            color: #94a3b8;
        }
        .acefone-call-hud .hud-dots {
            display: flex;
            justify-content: center;
            gap: 0.35rem;
            margin: 0.75rem 0;
        }
        .acefone-call-hud .hud-dots span {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: #3b82f6;
            animation: hudDotPulse 1.4s infinite ease-in-out both;
        }
        .acefone-call-hud .hud-dots span:nth-child(1) { animation-delay: 0s; }
        .acefone-call-hud .hud-dots span:nth-child(2) { animation-delay: 0.2s; }
        .acefone-call-hud .hud-dots span:nth-child(3) { animation-delay: 0.4s; }
        .acefone-call-hud .hud-dots span:nth-child(4) { animation-delay: 0.6s; }

        @keyframes hudDotPulse {
            0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
            40% { transform: scale(1.3); opacity: 1; background: #10b981; }
        }

        .acefone-call-hud .hud-waveform {
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 0.3rem;
            height: 28px;
            margin: 0.75rem 0;
        }
        .acefone-call-hud .hud-waveform .wave-bar {
            width: 4px;
            height: 100%;
            background: linear-gradient(180deg, #10b981, #059669);
            border-radius: 9999px;
            animation: hudWave 1.2s infinite ease-in-out;
        }
        .acefone-call-hud .hud-waveform .wave-bar:nth-child(1) { animation-delay: 0.1s; }
        .acefone-call-hud .hud-waveform .wave-bar:nth-child(2) { animation-delay: 0.3s; }
        .acefone-call-hud .hud-waveform .wave-bar:nth-child(3) { animation-delay: 0.5s; }
        .acefone-call-hud .hud-waveform .wave-bar:nth-child(4) { animation-delay: 0.2s; }
        .acefone-call-hud .hud-waveform .wave-bar:nth-child(5) { animation-delay: 0.4s; }
        .acefone-call-hud .hud-waveform .wave-bar:nth-child(6) { animation-delay: 0.6s; }

        @keyframes hudWave {
            0%, 100% { height: 6px; }
            50% { height: 26px; }
        }

        .acefone-call-hud .hud-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 0.85rem 1.15rem;
            background: rgba(0, 0, 0, 0.25);
            border-top: 1px solid rgba(255, 255, 255, 0.08);
        }
        .acefone-call-hud .hud-timer {
            font-family: 'JetBrains Mono', monospace;
            font-weight: 800;
            font-size: 1.1rem;
            color: #10b981;
            letter-spacing: 0.05em;
        }
        .acefone-call-hud .hud-btn-cancel {
            background: linear-gradient(135deg, #ef4444, #dc2626);
            color: #ffffff;
            border: none;
            border-radius: 9999px;
            padding: 0.45rem 1.2rem;
            font-weight: 700;
            font-size: 0.82rem;
            display: inline-flex;
            align-items: center;
            gap: 0.4rem;
            cursor: pointer;
            box-shadow: 0 4px 14px rgba(239, 68, 68, 0.4);
            transition: transform 0.15s, box-shadow 0.15s;
        }
        .acefone-call-hud .hud-btn-cancel:hover {
            transform: scale(1.04);
            box-shadow: 0 6px 20px rgba(239, 68, 68, 0.6);
        }
    `;
    document.head.appendChild(style);
})();

window.initAcefoneCallHud = function () {
    let hud = document.getElementById('acefoneGlobalCallHud');
    if (!hud) {
        hud = document.createElement('div');
        hud.id = 'acefoneGlobalCallHud';
        hud.className = 'acefone-call-hud';
        hud.style.display = 'none';
        hud.innerHTML = `
            <div class="hud-header">
                <div class="hud-agent-info">
                    <div class="hud-avatar" id="hudAgentAvatar">DK</div>
                    <div>
                        <div class="hud-agent-name" id="hudAgentName">Darshan Kumar</div>
                        <div class="hud-agent-status" id="hudAgentStatus">Calling Agent...</div>
                    </div>
                </div>
                <div class="hud-window-controls">
                    <button class="hud-btn-min" onclick="window.toggleAcefoneHudMinimize()" title="Minimize"><i class="fas fa-minus"></i></button>
                    <button class="hud-btn-close" onclick="window.closeAcefoneHud()" title="Close"><i class="fas fa-times"></i></button>
                </div>
            </div>
            <div class="hud-body">
                <div class="hud-status-badge" id="hudStatusBadge">
                    <i class="fas fa-spinner fa-spin"></i> 1. Initiating Call
                </div>
                <div class="hud-dots" id="hudDots">
                    <span></span><span></span><span></span><span></span>
                </div>
                <div class="hud-customer-info">
                    <div class="hud-customer-phone" id="hudCustomerPhone">+91 00000 00000</div>
                    <div class="hud-customer-subtext" id="hudCustomerSubtext">Connecting call request...</div>
                </div>
                <div class="hud-waveform" id="hudWaveform" style="display: none;">
                    <div class="wave-bar"></div><div class="wave-bar"></div><div class="wave-bar"></div>
                    <div class="wave-bar"></div><div class="wave-bar"></div><div class="wave-bar"></div>
                </div>
            </div>
            <div class="hud-footer">
                <div class="hud-timer" id="hudCallTimer">00:00:00</div>
                <button class="hud-btn-cancel" id="hudCancelBtn" onclick="window.cancelAcefoneHudCall()">
                    <i class="fas fa-phone-slash"></i> <span id="hudCancelBtnText">End Call</span>
                </button>
            </div>
        `;
        document.body.appendChild(hud);
    }
    return hud;
};

window.currentHudCallId = null;
window.hudLiveInterval = null;
window.hudLiveSeconds = 0;

window.showAcefoneCallHud = function ({ callId, agentName, customerPhone, customerName }) {
    window.initAcefoneCallHud();
    const hud = document.getElementById('acefoneGlobalCallHud');
    if (!hud) return;

    window.currentHudCallId = callId;
    window.hudLiveSeconds = 0;
    if (window.hudLiveInterval) {
        clearInterval(window.hudLiveInterval);
        window.hudLiveInterval = null;
    }

    hud.classList.remove('hud-minimized');
    hud.style.display = 'block';

    const user = window.getCurrentUser ? window.getCurrentUser() : {};
    const resolvedAgentName = agentName || (user ? user.name : '') || 'Telecaller';
    const initials = resolvedAgentName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'DA';

    document.getElementById('hudAgentAvatar').textContent = initials;
    document.getElementById('hudAgentName').textContent = resolvedAgentName;
    document.getElementById('hudCustomerPhone').textContent = customerPhone || 'Farmer';
    document.getElementById('hudCallTimer').textContent = '00:00:00';

    window.hudCurrentStageIndex = 1;
    window.updateAcefoneCallHudState('AGENT_RINGING');
};

window.hudCurrentStageIndex = 0;

window.setAcefoneCallHudStateProgressive = function (targetState, extraData = {}) {
    const stageMap = {
        'INITIATING': 1,
        'AGENT_RINGING': 1,
        'AGENT_ANSWERED': 2,
        'CUSTOMER_RINGING': 3,
        'CONNECTED': 4,
        'ENDED': 5,
        'COMPLETED': 5,
        'FAILED': 5
    };

    const targetIndex = stageMap[targetState] || 1;
    if (!window.hudCurrentStageIndex) window.hudCurrentStageIndex = 1;

    if (targetIndex >= 5 || targetIndex <= window.hudCurrentStageIndex) {
        window.hudCurrentStageIndex = targetIndex;
        window.updateAcefoneCallHudState(targetState, extraData);
        return;
    }

    let stepIndex = window.hudCurrentStageIndex + 1;
    window.hudCurrentStageIndex = targetIndex;

    const stepInterval = setInterval(() => {
        if (stepIndex >= targetIndex) {
            clearInterval(stepInterval);
            window.updateAcefoneCallHudState(targetState, extraData);
        } else {
            const indexToState = { 1: 'AGENT_RINGING', 2: 'AGENT_ANSWERED', 3: 'CUSTOMER_RINGING', 4: 'CONNECTED' };
            window.updateAcefoneCallHudState(indexToState[stepIndex], extraData);
            stepIndex++;
        }
    }, 400);
};

window.updateAcefoneCallHudState = function (state, extraData = {}) {
    const hud = document.getElementById('acefoneGlobalCallHud');
    if (!hud) return;

    hud.style.display = 'block';
    hud.classList.remove('hud-minimized');

    const badge = document.getElementById('hudStatusBadge');
    const agentStatus = document.getElementById('hudAgentStatus');
    const subtext = document.getElementById('hudCustomerSubtext');
    const dots = document.getElementById('hudDots');
    const waveform = document.getElementById('hudWaveform');
    const btnText = document.getElementById('hudCancelBtnText');
    const cancelBtn = document.getElementById('hudCancelBtn');

    if (state === 'INITIATING' || state === 'AGENT_RINGING') {
        badge.innerHTML = '<i class="fas fa-phone-volume"></i> 1. Agent Ringing';
        badge.style.background = 'rgba(249, 115, 22, 0.2)';
        badge.style.color = '#fb923c';
        agentStatus.textContent = 'Ringing agent phone...';
        subtext.textContent = 'Please pick up your phone / extension';
        dots.style.display = 'flex';
        waveform.style.display = 'none';
        btnText.textContent = 'End Call';
        cancelBtn.style.background = 'linear-gradient(135deg, #ef4444, #dc2626)';
    } else if (state === 'AGENT_ANSWERED') {
        badge.innerHTML = '<i class="fas fa-user-check"></i> 2. Agent Answered';
        badge.style.background = 'rgba(16, 185, 129, 0.2)';
        badge.style.color = '#34d399';
        agentStatus.textContent = 'Agent connected!';
        subtext.textContent = 'Now dialing customer phone...';
        dots.style.display = 'flex';
        waveform.style.display = 'none';
        btnText.textContent = 'End Call';
        cancelBtn.style.background = 'linear-gradient(135deg, #ef4444, #dc2626)';
    } else if (state === 'CUSTOMER_RINGING') {
        badge.innerHTML = '<i class="fas fa-mobile-alt"></i> 3. Calling Customer';
        badge.style.background = 'rgba(99, 102, 241, 0.2)';
        badge.style.color = '#818cf8';
        agentStatus.textContent = 'Dialing customer...';
        subtext.textContent = 'Customer phone is ringing...';
        dots.style.display = 'flex';
        waveform.style.display = 'none';
        btnText.textContent = 'End Call';
        cancelBtn.style.background = 'linear-gradient(135deg, #ef4444, #dc2626)';

        if (window.customerRingingTimeout) clearTimeout(window.customerRingingTimeout);
        window.customerRingingTimeout = setTimeout(() => {
            if (window.hudCurrentStageIndex === 3) {
                window.setAcefoneCallHudStateProgressive('CONNECTED');
            }
        }, 2500);
    } else if (state === 'CONNECTED') {
        if (window.customerRingingTimeout) {
            clearTimeout(window.customerRingingTimeout);
            window.customerRingingTimeout = null;
        }
        badge.innerHTML = '<i class="fas fa-circle" style="color: #10b981; font-size: 0.55rem;"></i> 4. Connected';
        badge.style.background = 'rgba(16, 185, 129, 0.25)';
        badge.style.color = '#34d399';
        agentStatus.textContent = 'Live Call Connected';
        subtext.textContent = 'Live conversation with agent & customer';
        dots.style.display = 'none';
        waveform.style.display = 'flex';
        btnText.textContent = 'End Call';
        cancelBtn.style.background = 'linear-gradient(135deg, #ef4444, #dc2626)';

        if (extraData.startSeconds && window.hudLiveSeconds === 0) {
            window.hudLiveSeconds = extraData.startSeconds;
        }

        // Start live 1-sec duration timer
        if (!window.hudLiveInterval) {
            window.hudLiveInterval = setInterval(() => {
                window.hudLiveSeconds++;
                const mins = String(Math.floor(window.hudLiveSeconds / 60)).padStart(2, '0');
                const secs = String(window.hudLiveSeconds % 60).padStart(2, '0');
                document.getElementById('hudCallTimer').textContent = `00:${mins}:${secs}`;
            }, 1000);
        }
    } else if (state === 'ENDED' || state === 'COMPLETED') {
        if (window.customerRingingTimeout) {
            clearTimeout(window.customerRingingTimeout);
            window.customerRingingTimeout = null;
        }
        if (window.hudLiveInterval) {
            clearInterval(window.hudLiveInterval);
            window.hudLiveInterval = null;
        }
        badge.innerHTML = '<i class="fas fa-check-circle"></i> 5. Call Ended';
        badge.style.background = 'rgba(100, 116, 139, 0.25)';
        badge.style.color = '#cbd5e1';
        agentStatus.textContent = 'Call Finished';
        subtext.textContent = extraData.durationText ? `Total Duration: ${extraData.durationText}` : 'Call session completed.';
        dots.style.display = 'none';
        waveform.style.display = 'none';
        btnText.textContent = 'Close';
        cancelBtn.style.background = 'linear-gradient(135deg, #475569, #334155)';
    } else if (state === 'MISSED') {
        if (window.customerRingingTimeout) {
            clearTimeout(window.customerRingingTimeout);
            window.customerRingingTimeout = null;
        }
        if (window.hudLiveInterval) {
            clearInterval(window.hudLiveInterval);
            window.hudLiveInterval = null;
        }
        badge.innerHTML = '<i class="fas fa-phone-slash"></i> Call Missed';
        badge.style.background = 'rgba(245, 158, 11, 0.25)';
        badge.style.color = '#fbbf24';
        agentStatus.textContent = 'Call Not Answered';
        subtext.textContent = extraData.reason || 'Call was not answered.';
        dots.style.display = 'none';
        waveform.style.display = 'none';
        btnText.textContent = 'Close';
        cancelBtn.style.background = 'linear-gradient(135deg, #475569, #334155)';
    } else if (state === 'FAILED') {
        if (window.customerRingingTimeout) {
            clearTimeout(window.customerRingingTimeout);
            window.customerRingingTimeout = null;
        }
        if (window.hudLiveInterval) {
            clearInterval(window.hudLiveInterval);
            window.hudLiveInterval = null;
        }
        badge.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Call Failed';
        badge.style.background = 'rgba(239, 68, 68, 0.25)';
        badge.style.color = '#fca5a5';
        agentStatus.textContent = 'Call Failed';
        subtext.textContent = extraData.reason || 'Call failed at Acefone provider.';
        dots.style.display = 'none';
        waveform.style.display = 'none';
        btnText.textContent = 'Close';
        cancelBtn.style.background = 'linear-gradient(135deg, #475569, #334155)';
    }
};

window.toggleAcefoneHudMinimize = function () {
    const hud = document.getElementById('acefoneGlobalCallHud');
    if (hud) hud.classList.toggle('hud-minimized');
};

window.closeAcefoneHud = function () {
    sessionStorage.removeItem('acefone_active_call');
    const hud = document.getElementById('acefoneGlobalCallHud');
    if (hud) hud.style.display = 'none';
    if (window.hudLiveInterval) {
        clearInterval(window.hudLiveInterval);
        window.hudLiveInterval = null;
    }
};

window.cancelAcefoneHudCall = async function () {
    const btnText = document.getElementById('hudCancelBtnText');
    const cancelBtn = document.getElementById('hudCancelBtn');

    if (btnText && btnText.textContent === 'Close') {
        window.closeAcefoneHud();
        return;
    }

    const callId = window.currentHudCallId;
    if (cancelBtn) cancelBtn.disabled = true;
    if (btnText) btnText.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Ending Call...';

    let hangupSuccess = false;

    try {
        if (callId) {
            const token = localStorage.getItem('token');
            const baseUrl = window.API_URL || 'http://127.0.0.1:5000/api';
            const response = await fetch(`${baseUrl}/telephony/calls/${callId}/hangup`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                }
            });
            const data = await response.json();
            if (data.success && data.provider_result && data.provider_result.success !== false) {
                hangupSuccess = true;
            } else {
                const failMsg = (data.provider_result && data.provider_result.message) || data.message || "Acefone line hangup pending";
                console.warn("⚠️ Acefone Line Hangup Notice:", failMsg);
                if (window.showAlert) {
                    window.showAlert("Hangup Notice ⚠️", `Line disconnection pending at Acefone (${failMsg}). Live monitoring remains active.`, "warning");
                }
            }
        }
    } catch (err) {
        console.warn("Hangup request error:", err);
    } finally {
        if (cancelBtn) cancelBtn.disabled = false;

        if (hangupSuccess) {
            // Acefone provider confirmed telecom line termination -> Safely mark HUD state as ENDED & stop polling
            if (window.currentCallPollInterval) {
                clearInterval(window.currentCallPollInterval);
                window.currentCallPollInterval = null;
            }
            sessionStorage.removeItem('acefone_active_call');
            window.updateAcefoneCallHudState('ENDED', { durationText: document.getElementById('hudCallTimer').textContent });
            if (window.currentViewingLeadId && typeof window.loadLeadTimeline === 'function') {
                window.loadLeadTimeline(window.currentViewingLeadId);
            }
        } else {
            // Acefone line not yet disconnected -> Keep live monitoring active so CRM tracks when agent answers!
            if (btnText) btnText.innerHTML = '<i class="fas fa-phone-slash"></i> End Call';
        }
    }
};

window.playCallRecordingMock = function (callId) {
    if (window.showAlert) {
        window.showAlert("Playing Call Recording 🎵", `Streaming call recording audio for Call #${callId}...`, "info");
    } else {
        alert(`Streaming call recording audio for Call #${callId}...`);
    }
};

window.restoreAcefoneActiveCallSession = async function () {
    try {
        const savedCallStr = sessionStorage.getItem('acefone_active_call');
        if (!savedCallStr) return;
        const activeCall = JSON.parse(savedCallStr);
        if (!activeCall || !activeCall.callId) return;

        const token = localStorage.getItem('token');
        const baseUrl = window.API_URL || 'http://127.0.0.1:5000/api';
        const res = await fetch(`${baseUrl}/telephony/calls/${activeCall.callId}/status`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success && data.call) {
            const status = data.call.technical_status;
            if (status === 'REQUESTED' || status === 'CONNECTED') {
                window.monitorCallStatus(activeCall.callId, activeCall.destinationPhone || data.call.customer_phone, activeCall.customerName);
            } else {
                sessionStorage.removeItem('acefone_active_call');
            }
        }
    } catch (err) {
        console.warn("Failed to restore Acefone active call session:", err);
    }
};

// Global Call Status Monitor to capture asynchronous webhook updates & drive Global HUD
window.monitorCallStatus = function (callId, destinationPhone, customerName) {
    if (!callId) return;

    window.currentHudCallId = callId;
    const targetPhone = destinationPhone || '';
    const targetName = customerName || '';

    sessionStorage.setItem('acefone_active_call', JSON.stringify({
        callId,
        destinationPhone: targetPhone,
        customerName: targetName,
        startedAt: Date.now()
    }));

    window.showAcefoneCallHud({ callId, customerPhone: targetPhone, customerName: targetName });

    if (window.currentCallPollInterval) {
        clearInterval(window.currentCallPollInterval);
    }

    let attempts = 0;
    const maxAttempts = 7200; // Allow calls up to 3 hours (7200 attempts at 1.5s poll) without stopping UI monitoring
    let hasConnected = false;

    window.currentCallPollInterval = setInterval(async () => {
        attempts++;
        try {
            const token = localStorage.getItem('token');
            const baseUrl = window.API_URL || 'http://127.0.0.1:5000/api';
            const res = await fetch(`${baseUrl}/telephony/calls/${callId}/status`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success && data.call) {
                const call = data.call;

                // Dynamically update customer phone if missing
                if (call.customer_phone) {
                    const custEl = document.getElementById('hudCustomerPhone');
                    if (custEl && (!custEl.textContent || custEl.textContent === 'Farmer' || custEl.textContent === '+91 00000 00000')) {
                        custEl.textContent = call.customer_phone;
                    }
                }

                if (call.technical_status === 'REQUESTED' || call.technical_status === 'INITIATING') {
                    window.setAcefoneCallHudStateProgressive('AGENT_RINGING');
                } else if (call.technical_status === 'RINGING_AGENT') {
                    window.setAcefoneCallHudStateProgressive('AGENT_RINGING');
                } else if (call.technical_status === 'AGENT_ANSWERED') {
                    window.setAcefoneCallHudStateProgressive('AGENT_ANSWERED');
                } else if (call.technical_status === 'CUSTOMER_RINGING') {
                    window.setAcefoneCallHudStateProgressive('CUSTOMER_RINGING');
                } else if (call.technical_status === 'CONNECTED') {
                    if (!hasConnected) {
                        hasConnected = true;
                        window.setAcefoneCallHudStateProgressive('CONNECTED', { startSeconds: parseInt(call.duration_seconds || attempts * 2) });
                    }
                } else if (call.technical_status === 'COMPLETED') {
                    sessionStorage.removeItem('acefone_active_call');
                    if (window.currentCallPollInterval) {
                        clearInterval(window.currentCallPollInterval);
                        window.currentCallPollInterval = null;
                    }
                    const durSec = parseInt(call.duration_seconds || call.talk_time_seconds || 0);
                    const mins = String(Math.floor(durSec / 60)).padStart(2, '0');
                    const secs = String(durSec % 60).padStart(2, '0');
                    const durationText = `00:${mins}:${secs}`;
                    window.updateAcefoneCallHudState('ENDED', { durationText });

                    if (window.currentViewingLeadId && typeof window.loadLeadTimeline === 'function') {
                        window.loadLeadTimeline(window.currentViewingLeadId);
                    }
                } else if (call.technical_status === 'FAILED') {
                    sessionStorage.removeItem('acefone_active_call');
                    if (window.currentCallPollInterval) {
                        clearInterval(window.currentCallPollInterval);
                        window.currentCallPollInterval = null;
                    }
                    const reason = call.hangup_reason || 'Call failed to connect to agent phone.';
                    window.updateAcefoneCallHudState('FAILED', { reason });
                    if (window.showAlert) {
                        window.showAlert('Call Failed ❌', reason, 'error');
                    }
                } else if (call.technical_status === 'MISSED' || call.technical_status === 'BUSY') {
                    sessionStorage.removeItem('acefone_active_call');
                    if (window.currentCallPollInterval) {
                        clearInterval(window.currentCallPollInterval);
                        window.currentCallPollInterval = null;
                    }
                    const reason = call.technical_status === 'BUSY'
                        ? 'Agent line was busy or call was declined.'
                        : (call.hangup_reason || 'Agent phone rang but call was not answered or was declined.');
                    window.updateAcefoneCallHudState('MISSED', { reason });
                    if (window.showAlert) {
                        window.showAlert('Call Missed ⚠️', reason, 'warning');
                    }
                    if (window.currentViewingLeadId && typeof window.loadLeadTimeline === 'function') {
                        window.loadLeadTimeline(window.currentViewingLeadId);
                    }
                }
            }
        } catch (err) {
            console.error("Call status monitoring error:", err);
        }
        if (attempts >= maxAttempts) {
            clearInterval(window.currentCallPollInterval);
            window.currentCallPollInterval = null;
        }
    }, 1000);
};

// Global Click to Call function accessible from anywhere in the CRM (leads.html, lead-details.html, etc.)
window.initiateLeadClickToCall = async function (customPhone, customLeadId) {
    const leadData = window.currentLeadData || {};
    const leadId = customLeadId || leadData.lead_id || null;
    const phoneEl = document.getElementById('leadDetailPhone');
    const destinationPhone = customPhone || (phoneEl ? phoneEl.textContent.trim() : '') || leadData.phone_number;

    if (!destinationPhone || destinationPhone === '-' || destinationPhone === 'Loading...') {
        if (window.showAlert) window.showAlert('Missing Phone Number', 'No valid farmer phone number found.', 'error');
        else alert('No valid farmer phone number found.');
        return;
    }

    // Visual loading state on call buttons if present
    const btnHeader = document.getElementById('callFarmerBtn');
    const btnInline = document.getElementById('callFarmerInlineBtn');
    const origHeaderHtml = btnHeader ? btnHeader.innerHTML : '';
    const origInlineHtml = btnInline ? btnInline.innerHTML : '';

    if (btnHeader) {
        btnHeader.disabled = true;
        btnHeader.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Dialing...';
    }
    if (btnInline) {
        btnInline.disabled = true;
        btnInline.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Calling...';
    }

    try {
        const token = localStorage.getItem('token');
        const baseUrl = window.API_URL || 'http://127.0.0.1:5000/api';
        const res = await fetch(`${baseUrl}/telephony/click-to-call`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                lead_id: leadId,
                destination_phone: destinationPhone
            })
        });

        const data = await res.json();

        if (data.success) {
            const messageText = data.message || `📞 Acefone is ringing your agent extension/mobile now! Once answered, it will connect to ${destinationPhone}.`;
            if (window.showAlert) {
                window.showAlert('Click-to-Call Initiated! 📞', messageText, 'success');
            } else {
                alert(`📞 Click-to-Call Initiated!\n\n${messageText}`);
            }
            if (data.call_id) {
                window.monitorCallStatus(data.call_id, destinationPhone);
            }
        } else {
            const errMsg = data.error || 'Failed to initiate click to call.';
            if (window.showAlert) {
                window.showAlert('Call Failed ❌', errMsg, 'error');
            } else {
                alert(`❌ Call Failed: ${errMsg}`);
            }
        }
    } catch (err) {
        console.error("Click to call error:", err);
        if (window.showAlert) {
            window.showAlert('Network Error', err.message, 'error');
        } else {
            alert(`❌ Network Error: ${err.message}`);
        }
    } finally {
        if (btnHeader) {
            btnHeader.disabled = false;
            btnHeader.innerHTML = origHeaderHtml;
        }
        if (btnInline) {
            btnInline.disabled = false;
            btnInline.innerHTML = origInlineHtml;
        }
    }
};

document.addEventListener('DOMContentLoaded', async () => {
    // ── Restore Active Call HUD Session across Page Navigations ──
    if (typeof window.restoreAcefoneActiveCallSession === 'function') {
        window.restoreAcefoneActiveCallSession();
    }

    const user = window.getCurrentUser();
    const role = (user.role || '').toLowerCase();

    const sidebarContainer = document.getElementById('sidebar-container');

    // ── Sidebar Injection & PBAC Dynamic Rendering ──
    if (sidebarContainer) {
        let userPermissions = [];
        try {
            userPermissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : (user.permissions || []);
        } catch (e) {
            userPermissions = [];
        }

        // Admins override
        if (role === 'admin' || role === 'super-admin') {
            userPermissions.push('ALL');
        }

        try {
            let sidebarFileName = 'sidebar-dynamic.html';
            const isDealerMode = localStorage.getItem('dealerMode') === 'true';

            // Admins and Super Admins always get the admin sidebar or dealer sidebar
            if (role === 'admin' || role === 'super-admin') {
                sidebarFileName = isDealerMode ? 'sidebar-dealer.html' : 'sidebar-admin.html';
            } else if (role.includes('dealer') || userPermissions.includes('dealer_dashboard')) {
                sidebarFileName = 'sidebar-dealer.html';
            } else if (role === 'whatsapp_management_executive') {
                sidebarFileName = 'sidebar-whatsapp_management_executive.html';
            } else if (role === 'billing_manager' || (role === 'manager' && userPermissions.includes('billing_billing'))) {
                sidebarFileName = 'sidebar-billing_manager.html';
            } else if (role === 'shipping_manager' || (role === 'manager' && userPermissions.includes('shipping_dashboard'))) {
                sidebarFileName = 'sidebar-shipping_manager.html';
            } else if (role.includes('support') || userPermissions.includes('customer_support_dashboard') || userPermissions.includes('support_dashboard')) {
                sidebarFileName = 'sidebar-support.html';
            }
            // If user has zero specific permissions, load their role's original default sidebar.
            else if (userPermissions.length === 0 && role) {
                const normalizedRole = role.trim().replace(/\s+/g, '_');
                sidebarFileName = `sidebar-${normalizedRole}.html`;
            }

            const cacheKey = `sgb_sidebar_html_${sidebarFileName}_${role}_${isDealerMode ? '1' : '0'}`;
            const cachedRaw = sessionStorage.getItem(cacheKey);

            const applySidebarHtml = (rawHtml) => {
                sidebarContainer.innerHTML = rawHtml;

                // 🔐 Filter Sidebar by Permissions 🔐
                const navItems = sidebarContainer.querySelectorAll('.nav-item');
                navItems.forEach(item => {
                    const reqPerm = item.getAttribute('data-perm');
                    if (reqPerm && !userPermissions.includes('ALL') && !userPermissions.includes(reqPerm)) {
                        item.remove();
                    }
                });

                // 🔐 Telephony (Acefone) is strictly restricted to Admin only 🔐
                const isUserAdmin = (role === 'admin' || role === 'super-admin');
                if (!isUserAdmin) {
                    const acefoneLinks = sidebarContainer.querySelectorAll('#nav-acefone, a[href*="acefone"]');
                    acefoneLinks.forEach(link => {
                        const item = link.closest('.nav-item');
                        if (item) item.remove();
                        else link.remove();
                    });

                    const adminOnlyLinks = sidebarContainer.querySelectorAll('#nav-dealer-activity-log, a[href*="activity_log.html"], .admin-only-nav');
                    adminOnlyLinks.forEach(link => {
                        const item = link.closest('.nav-item');
                        if (item) item.remove();
                        else link.remove();
                    });
                }

                // ── Cleanup Empty Group Titles ──
                const groups = sidebarContainer.querySelectorAll('.nav-group-title');
                groups.forEach(group => {
                    let nextSibling = group.nextElementSibling;
                    let hasItems = false;
                    while (nextSibling && !nextSibling.classList.contains('nav-group-title')) {
                        if (nextSibling.classList.contains('nav-item')) {
                            hasItems = true;
                            break;
                        }
                        nextSibling = nextSibling.nextElementSibling;
                    }
                    if (!hasItems) group.remove();
                });

                initSidebar(sidebarContainer.querySelectorAll('a'));

                // Preserve exact sidebar scroll position across page navigations
                const navMenu = sidebarContainer.querySelector('.nav-menu');
                if (navMenu) {
                    const savedScroll = Number(sessionStorage.getItem('sgb_sidebar_scroll') || 0);
                    if (savedScroll > 0) {
                        navMenu.style.scrollBehavior = 'auto';
                        navMenu.scrollTop = savedScroll;
                    }
                    navMenu.addEventListener('scroll', () => {
                        sessionStorage.setItem('sgb_sidebar_scroll', String(navMenu.scrollTop));
                    }, { passive: true });
                    sidebarContainer.querySelectorAll('a.nav-link').forEach(a => {
                        a.addEventListener('click', () => {
                            sessionStorage.setItem('sgb_sidebar_scroll', String(navMenu.scrollTop));
                        });
                    });
                }
            };

            let loadedFromCache = false;
            if (cachedRaw) {
                applySidebarHtml(cachedRaw);
                loadedFromCache = true;
            }

            if (!loadedFromCache) {
                let response = await fetch(`${window.ROOT_PATH}components/${sidebarFileName}`);

                // Fallback to dynamic sidebar if the role-specific file doesn't exist
                if (!response.ok && sidebarFileName !== 'sidebar-dynamic.html') {
                    sidebarFileName = 'sidebar-dynamic.html';
                    response = await fetch(`${window.ROOT_PATH}components/${sidebarFileName}`);
                }

                if (response.ok) {
                    const freshHtml = await response.text();
                    try { sessionStorage.setItem(cacheKey, freshHtml); } catch (e) {}
                    applySidebarHtml(freshHtml);
                } else {
                    console.error(`Sidebar file not found: sidebar-dynamic.html`);
                }
            } else {
                // Silent background refresh only if sidebar HTML actually changed
                fetch(`${window.ROOT_PATH}components/${sidebarFileName}`).then(r => r.ok ? r.text() : null).then(freshHtml => {
                    if (freshHtml && freshHtml !== cachedRaw) {
                        try { sessionStorage.setItem(cacheKey, freshHtml); } catch (e) {}
                    }
                }).catch(() => {});
            }

            if (sidebarContainer.children.length > 0) {

                // ── Update Sidebar Role Label ──
                const sidebarLabel = document.getElementById('sidebar-role-label');
                const dashboardLabel = document.querySelector('#nav-dashboard-sales .nav-label');

                if (sidebarLabel) {
                    const normRole = role.replace(/[-_]/g, ' ').toLowerCase();
                    const isManager = user.is_manager || normRole.includes('manager');
                    const currentPath = window.location.pathname.toLowerCase();
                    const isSupportPage = currentPath.includes('customer_support');
                    const hasSupportPerm = userPermissions.some(p => typeof p === 'string' && (p.includes('support') || p.includes('customer_support')));

                    if (role === 'super-admin' || role === 'super_admin') {
                        sidebarLabel.textContent = 'SUPER ADMIN PORTAL';
                    } else if (role === 'admin') {
                        sidebarLabel.textContent = 'ADMIN PANEL';
                    } else if (isSupportPage || normRole.includes('support') || hasSupportPerm) {
                        if (normRole.includes('customer support manager') || normRole.includes('support manager') || (isManager && normRole.includes('support'))) {
                            sidebarLabel.textContent = 'CUSTOMER SUPPORT MANAGER';
                        } else if (normRole.includes('customer support executive') || normRole.includes('support executive')) {
                            sidebarLabel.textContent = 'CUSTOMER SUPPORT EXECUTIVE';
                        } else if (normRole.includes('viewer')) {
                            sidebarLabel.textContent = 'CUSTOMER SUPPORT VIEWER';
                        } else {
                            sidebarLabel.textContent = 'CUSTOMER SUPPORT';
                        }
                    } else if (normRole.includes('sales manager') || (isManager && normRole.includes('sales')) || (role === 'manager' && userPermissions.includes('sales_dashboard'))) {
                        sidebarLabel.textContent = 'SALES MANAGER PANEL';
                        if (dashboardLabel) dashboardLabel.textContent = 'Sales Manager Dashboard';
                    } else if (normRole.includes('sales executive') || normRole === 'sales' || (normRole.includes('sales') && !isManager)) {
                        sidebarLabel.textContent = 'SALES EXECUTIVE PANEL';
                        if (dashboardLabel) dashboardLabel.textContent = 'Sales Executive Dashboard';
                    } else if (normRole.includes('telecaller')) {
                        sidebarLabel.textContent = 'TELECOM PANEL';
                        if (dashboardLabel) dashboardLabel.textContent = 'Telecom Dashboard';
                    } else if (normRole.includes('whatsapp manager')) {
                        sidebarLabel.textContent = 'WHATSAPP MANAGER PANEL';
                        if (dashboardLabel) dashboardLabel.textContent = 'WhatsApp Manager Dashboard';
                    } else if (normRole.includes('whatsapp executive') || normRole.includes('whatsapp_management_executive') || (normRole.includes('whatsapp') && !isManager)) {
                        sidebarLabel.textContent = 'WHATSAPP EXECUTIVE PANEL';
                        if (dashboardLabel) dashboardLabel.textContent = 'WhatsApp Dashboard';
                    } else if (normRole.includes('whatsapp')) {
                        sidebarLabel.textContent = 'WHATSAPP EXECUTIVE PANEL';
                        if (dashboardLabel) dashboardLabel.textContent = 'WhatsApp Dashboard';
                    } else if (normRole.includes('billing manager')) {
                        sidebarLabel.textContent = 'BILLING MANAGER PANEL';
                    } else if (normRole.includes('billing')) {
                        sidebarLabel.textContent = 'BILLING PANEL';
                    } else if (normRole.includes('shipping manager')) {
                        sidebarLabel.textContent = 'SHIPPING MANAGER PANEL';
                    } else if (normRole.includes('shipping')) {
                        sidebarLabel.textContent = 'SHIPPING PANEL';
                    } else if (normRole.includes('packing manager') || normRole.includes('packaging manager')) {
                        sidebarLabel.textContent = 'PACKING MANAGER PANEL';
                    } else if (normRole.includes('packing') || normRole.includes('packaging')) {
                        sidebarLabel.textContent = 'PACKING PANEL';
                    } else if (normRole.includes('dealer manager')) {
                        sidebarLabel.textContent = 'DEALER MANAGER PANEL';
                    } else if (normRole.includes('dealer executive')) {
                        sidebarLabel.textContent = 'DEALER EXECUTIVE PANEL';
                    } else if (normRole.includes('dealer viewer')) {
                        sidebarLabel.textContent = 'DEALER VIEWER PANEL';
                    } else if (normRole.includes('dealer')) {
                        sidebarLabel.textContent = 'DEALER PANEL';
                    } else if (normRole.includes('viewer')) {
                        sidebarLabel.textContent = 'VIEWER PANEL';
                        if (dashboardLabel) dashboardLabel.textContent = 'Viewer Dashboard';
                    } else if (currentPath.includes('/sales/')) {
                        sidebarLabel.textContent = isManager ? 'SALES MANAGER PANEL' : 'SALES EXECUTIVE PANEL';
                    } else if (currentPath.includes('/billing/')) {
                        sidebarLabel.textContent = isManager ? 'BILLING MANAGER PANEL' : 'BILLING PANEL';
                    } else if (currentPath.includes('/shipping/')) {
                        sidebarLabel.textContent = isManager ? 'SHIPPING MANAGER PANEL' : 'SHIPPING PANEL';
                    } else if (currentPath.includes('/packing/')) {
                        sidebarLabel.textContent = isManager ? 'PACKING MANAGER PANEL' : 'PACKING PANEL';
                    } else if (currentPath.includes('/dealer/')) {
                        sidebarLabel.textContent = isManager ? 'DEALER MANAGER PANEL' : 'DEALER PANEL';
                    } else if (currentPath.includes('/whatsapp/')) {
                        sidebarLabel.textContent = isManager ? 'WHATSAPP MANAGER PANEL' : 'WHATSAPP EXECUTIVE PANEL';
                    } else if (currentPath.includes('/admin/')) {
                        sidebarLabel.textContent = 'ADMIN PANEL';
                    } else if (role) {
                        sidebarLabel.textContent = normRole.toUpperCase() + ' PANEL';
                    } else {
                        sidebarLabel.textContent = 'CUSTOMER SUPPORT';
                    }
                }

                // Initialize B2B Dealer Mode Toggle (Only for Admin & Super Admin)
                const toggleContainer = sidebarContainer.querySelector('.sidebar-toggle-container');
                if (toggleContainer) {
                    if (role === 'admin' || role === 'super-admin') {
                        toggleContainer.style.display = 'block';
                        const dealerModeToggle = document.getElementById('dealerModeToggle');
                        if (dealerModeToggle) {
                            const isDealerMode = localStorage.getItem('dealerMode') === 'true';
                            dealerModeToggle.checked = isDealerMode;
                            dealerModeToggle.addEventListener('change', (e) => {
                                const toDealer = !!e.target.checked;
                                localStorage.setItem('dealerMode', toDealer ? 'true' : 'false');
                                const root = window.ROOT_PATH || '../../';
                                window.location.href = toDealer
                                    ? `${root}modules/dealer/dashboard.html`
                                    : `${root}modules/admin/dashboard.html`;
                            });
                        }
                    } else {
                        toggleContainer.remove();
                    }
                }
            } else {
                console.error(`Sidebar file not found: sidebar-dynamic.html`);
            }
        } catch (err) {
            console.error('Failed to load dynamic sidebar:', err);
        }
    }

    // ── Lead Nav (Lead management pages only) ──
    const leadNavPlaceholder = document.getElementById('lead-nav-placeholder');
    if (leadNavPlaceholder) {
        await loadComponent(leadNavPlaceholder, `${window.ROOT_PATH}components/lead-nav.html`, initLeadNav);
    }

    // ── Global Search ──
    initGlobalSearch();

    // ── Super Admin Read-Only UI Adjustments ──
    if (role === 'super-admin') {
        const path = window.location.pathname;
        const isAccessControlPage = path.includes('users.html') || path.includes('departments.html') || path.includes('roles.html') || path.includes('customer_support');

        const bannerText = isAccessControlPage
            ? (path.includes('customer_support') ? 'SUPER ADMIN MODE: You have full access to the Customer Support module.' : 'SUPER ADMIN MODE: You have full modification access on this User Management page.')
            : 'MONITORING MODE: You have full read-only access to the system. Modifications are disabled.';

        const banner = document.createElement('div');
        banner.innerHTML = `<div style="background: ${isAccessControlPage ? '#dcfce7' : '#fef3c7'}; border-bottom: 1px solid ${isAccessControlPage ? '#bbf7d0' : '#fde68a'}; color: ${isAccessControlPage ? '#166534' : '#92400e'}; text-align: center; padding: 0.5rem; font-weight: 700; font-size: 0.85rem; position: sticky; top: 0; z-index: 10000; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
            <i class="fa-solid ${isAccessControlPage ? 'fa-users-gear' : 'fa-eye'}" style="margin-right: 5px;"></i> ${bannerText}
        </div>`;
        document.body.prepend(banner);

        if (!isAccessControlPage) {
            const style = document.createElement('style');
            style.innerHTML = `
                /* Attempt to hide obvious creation/deletion action buttons */
                .btn-primary:not(.support-wrapper *), .btn-danger:not(.support-wrapper *), .btn-success:not(.support-wrapper *), .btn-add-lead, [onclick*="delete"], [onclick*="save"], [onclick*="create"], [onclick*="add"], [onclick*="mark"], [onclick*="convert"], [onclick*="ship"], [onclick*="verify"], [onclick*="approve"], [onclick*="reject"] {
                    opacity: 0.5;
                    pointer-events: none !important;
                }
            `;
            document.head.appendChild(style);
        }
    }

    // ── Viewer Read-Only UI Adjustments ──
    if (role === 'viewer' || role.includes('viewer')) {
        const bannerText = 'VIEWER MODE: You have read-only access to the system. Modifications are disabled.';
        const banner = document.createElement('div');
        banner.innerHTML = `<div style="background: #fef3c7; border-bottom: 1px solid #fde68a; color: #92400e; text-align: center; padding: 0.5rem; font-weight: 700; font-size: 0.85rem; position: sticky; top: 0; z-index: 10000; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
            <i class="fa-solid fa-eye" style="margin-right: 5px;"></i> ${bannerText}
        </div>`;
        document.body.prepend(banner);

        const style = document.createElement('style');
        style.innerHTML = `
            /* Hide obvious creation/deletion action buttons */
            .btn-primary, .btn-danger, .btn-success, .btn-add-lead, #bulkActionsBar, [onclick*="delete"], [onclick*="save"], [onclick*="create"], [onclick*="add"], [onclick*="openAddLeadModal"], [onclick*="mark"], [onclick*="convert"], [onclick*="ship"], [onclick*="verify"], [onclick*="approve"], [onclick*="reject"] {
                display: none !important;
            }
        `;
        document.head.appendChild(style);
    }

    // ── Inject / Bind Hamburger Menu Button for Mobile ──
    const topbar = document.querySelector('.topbar');
    if (topbar) {
        topbar.querySelectorAll('.fa-bars').forEach(icon => {
            icon.onclick = (e) => {
                e.stopPropagation();
                if (typeof window.toggleMobileSidebar === 'function') {
                    window.toggleMobileSidebar();
                }
            };
        });
        if (!topbar.querySelector('.hamburger') && !topbar.querySelector('.fa-bars')) {
            const hamburger = document.createElement('div');
            hamburger.className = 'hamburger';
            hamburger.onclick = () => {
                if (typeof window.toggleMobileSidebar === 'function') {
                    window.toggleMobileSidebar();
                }
            };
            hamburger.innerHTML = '<i class="fa-solid fa-bars"></i>';
            topbar.prepend(hamburger);
        }
    }

    // ── Update Profile Name, Role & Avatar (Unified Topbar DP across all pages) ──
    const profileNameEl = document.getElementById('profileName') || document.querySelector('.profile-name');
    if (profileNameEl && user.name) {
        profileNameEl.textContent = user.name;
    }
    const profileRoleEl = document.getElementById('profileRole') || document.querySelector('.profile-role');
    if (profileRoleEl && user.role) {
        profileRoleEl.textContent = user.role.replace(/_/g, ' ').toUpperCase();
    }
    const avatarEl = document.querySelector('.profile-section .avatar');
    const applyTopbarAvatar = (avatarUrl, nameStr) => {
        if (!avatarEl || !nameStr) return;
        const base = window.BASE_URL || (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '');
        const initial = nameStr.charAt(0).toUpperCase();
        if (avatarUrl) {
            const src = avatarUrl.startsWith('http') ? avatarUrl : `${base}${avatarUrl}`;
            avatarEl.innerHTML = `<img src="${src}" alt="${nameStr}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;" onerror="this.parentNode.innerHTML='<span style=&quot;font-weight:700;font-size:0.9rem;&quot;>${initial}</span>';">`;
        } else {
            avatarEl.innerHTML = `<span style="font-weight:700;font-size:0.9rem;">${initial}</span>`;
        }
    };
    if (avatarEl && user.name) {
        applyTopbarAvatar(user.avatar_url, user.name);
        const tok = localStorage.getItem('token');
        if (tok && window.API_URL && !sessionStorage.getItem('sgb_avatar_synced')) {
            sessionStorage.setItem('sgb_avatar_synced', '1');
            fetch(`${window.API_URL}/users/profile/me`, { headers: { Authorization: `Bearer ${tok}` } })
                .then(r => r.ok ? r.json() : null)
                .then(me => {
                    if (me && me.avatar_url && me.avatar_url !== user.avatar_url) {
                        const cur = JSON.parse(localStorage.getItem('user') || '{}');
                        cur.avatar_url = me.avatar_url;
                        localStorage.setItem('user', JSON.stringify(cur));
                        applyTopbarAvatar(me.avatar_url, cur.name || user.name);
                    }
                }).catch(() => {});
        }
    }

    // ── Bind Profile Section Navigation to profile.html ──
    const profileSections = document.querySelectorAll('.profile-section');
    profileSections.forEach(section => {
        section.style.cursor = 'pointer';
        section.title = 'View My Profile';
        section.addEventListener('click', (e) => {
            // Ignore click if clicking notification icons or dialer
            if (e.target.closest('.notif-bell') || e.target.closest('.notif-envelope') || e.target.closest('#topbarDialerBtn')) {
                return;
            }
            window.location.href = `${window.ROOT_PATH}modules/admin/profile.html`;
        });
    });

    // ── Inject Notification Bell dynamically ──
    const profileSection = document.querySelector('.profile-section');
    if (profileSection) {
        const legacyBell = profileSection.querySelector('.notification-bell');
        if (legacyBell) {
            legacyBell.remove();
        }

        if (!profileSection.querySelector('.notif-bell') && !document.getElementById('btnNotifToggle')) {
            const bellDiv = document.createElement('div');
            bellDiv.className = 'notif-bell';
            bellDiv.style.cssText = `
                margin-right: 1.25rem;
                position: relative;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
            `;
            bellDiv.innerHTML = `
                <i class="far fa-bell" style="font-size: 1.2rem; color: #6b7280; transition: color 0.2s;"></i>
                <span id="notifBadge" style="position: absolute; top: -6px; right: -6px; background: #ef4444; color: white; border-radius: 50%; width: 14px; height: 14px; font-size: 8px; display: none; align-items: center; justify-content: center; font-weight: 700; border: 1.5px solid white;">0</span>
            `;

            // Hover styling
            const bellIcon = bellDiv.querySelector('i');
            bellDiv.onmouseenter = () => bellIcon.style.color = '#1e293b';
            bellDiv.onmouseleave = () => bellIcon.style.color = '#6b7280';

            profileSection.prepend(bellDiv);
        }
    }

    // ── Initialize FCM for Authenticated Users ──
    if (user && user.id) {
        import('./fcm.js')
            .then(module => {
                module.initFCM();
            })
            .catch(err => console.error('Failed to load FCM module:', err));
    }
});

// ─── Component Loader ────────────────────────────────────────
async function loadComponent(placeholder, url, callback) {
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Component not found: ${url}`);
        const html = await response.text();
        placeholder.innerHTML = html;
        if (callback) callback();
    } catch (err) {
        console.error(`Failed to load component from ${url}:`, err);
    }
}

// ─── Sidebar Logic ───────────────────────────────────────────
function initSidebar(links) {
    const currentLoc = window.location;
    const cleanCurrentPath = currentLoc.pathname.replace(/\/+$/, '').toLowerCase();
    const effectiveCurrentHash = (currentLoc.hash || '').toLowerCase();
    const directoryDashboard = cleanCurrentPath.endsWith('/')
        ? cleanCurrentPath + 'dashboard.html'
        : cleanCurrentPath + '/dashboard.html';

    // ── 1. Smart Path Resolution ──
    // Resolve all relative links against frontend root (ROOT_PATH)
    links.forEach(link => {
        const href = link.getAttribute('href');
        if (!href || href === '#' || href.startsWith('javascript:') || href.startsWith('http://') || href.startsWith('https://') || href.startsWith('//')) return;

        try {
            const rootUrl = new URL(window.ROOT_PATH, window.location.href).href;
            const resolvedUrl = new URL(href, rootUrl).href;
            link.href = resolvedUrl;
        } catch (e) {
            console.error('Path resolution failed for:', href, e);
            if (!href.startsWith('/') && !href.startsWith('.') && !href.includes('://')) {
                link.href = `${window.ROOT_PATH}${href}`;
            }
        }
    });

    // ── 2. Accurate Active Link Detection ──
    // Clear any previous active highlights
    document.querySelectorAll('.sidebar .nav-link, .sidebar .nav-item').forEach(el => el.classList.remove('active'));

    // Count how many links in this sidebar belong to each module directory
    const moduleCounts = {};
    links.forEach(link => {
        try {
            const url = new URL(link.href, currentLoc.href);
            const pathParts = url.pathname.replace(/\/+$/, '').toLowerCase().split('/').filter(Boolean);
            if (pathParts[0] === 'modules' && pathParts[1]) {
                const mod = pathParts[1];
                moduleCounts[mod] = (moduleCounts[mod] || 0) + 1;
            }
        } catch (e) { }
    });

    let bestLink = null;
    let highestScore = 0;

    links.forEach(link => {
        const hrefAttr = link.getAttribute('href');
        if (!hrefAttr || hrefAttr === '#' || hrefAttr.startsWith('javascript:')) return;

        try {
            const linkUrl = new URL(link.href, currentLoc.href);
            const cleanLinkPath = linkUrl.pathname.replace(/\/+$/, '').toLowerCase();
            const linkHash = (linkUrl.hash || '').toLowerCase();

            let score = 0;

            // Score 100: Exact path AND exact matching non-empty hash (e.g. shipping.html#completed)
            if (cleanLinkPath === cleanCurrentPath && effectiveCurrentHash && linkHash && linkHash === effectiveCurrentHash) {
                score = 100;
            }
            // Score 95: Default hash tab (#dashboard or #overview) when page opened with no hash
            else if (cleanLinkPath === cleanCurrentPath && !effectiveCurrentHash && (linkHash === '#dashboard' || linkHash === '#overview')) {
                score = 95;
            }
            // Score 90: Exact path match without specific hash requirement
            else if (cleanLinkPath === cleanCurrentPath && !linkHash) {
                score = 90;
            }
            // Score 85: Exact path match where page has a hash but link doesn't specify one
            else if (cleanLinkPath === cleanCurrentPath && effectiveCurrentHash && !linkHash) {
                score = 85;
            }
            // Score 80: Directory index fallback (e.g. browsing /modules/admin/ matches /modules/admin/dashboard.html)
            else if (cleanLinkPath === directoryDashboard && !linkHash) {
                score = 80;
            }
            // Score 50: Single module section entry point match
            // e.g. sidebar-admin has only ONE link for customer_support, and user is on customer_support/orders_delivered.html
            else {
                const currentParts = cleanCurrentPath.split('/').filter(Boolean);
                const linkParts = cleanLinkPath.split('/').filter(Boolean);
                if (currentParts[0] === 'modules' && linkParts[0] === 'modules' &&
                    currentParts[1] && currentParts[1] === linkParts[1]) {
                    const mod = currentParts[1];
                    if (moduleCounts[mod] === 1) {
                        score = 50;
                    }
                }
            }

            if (score > highestScore) {
                highestScore = score;
                bestLink = link;
            }
        } catch (e) {
            console.warn('Sidebar link evaluation failed:', link, e);
        }
    });

    if (bestLink) {
        bestLink.classList.add('active');
        const navItem = bestLink.closest('.nav-item');
        if (navItem) navItem.classList.add('active');
    }

    // ── Dropdown Menu Toggling ──
    const sidebarElement = document.querySelector('.sidebar');
    if (sidebarElement) {
        const dropdownToggles = sidebarElement.querySelectorAll('.dropdown-toggle');
        dropdownToggles.forEach(toggle => {
            if (toggle.dataset.dropdownInitialized) return;
            toggle.dataset.dropdownInitialized = 'true';
            toggle.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const navItem = toggle.closest('.nav-item.dropdown');
                if (navItem) {
                    // Close other dropdowns if any
                    sidebarElement.querySelectorAll('.nav-item.dropdown').forEach(item => {
                        if (item !== navItem) {
                            item.classList.remove('open');
                        }
                    });
                    navItem.classList.toggle('open');
                }
            });
        });

        // Automatically open dropdown if a child link is active
        const activeSubLink = sidebarElement.querySelector('.nav-sub-bar a.active');
        if (activeSubLink) {
            const parentNavItem = activeSubLink.closest('.nav-item.dropdown');
            if (parentNavItem) {
                parentNavItem.classList.add('open');
            }
        }
    }

    // Logout binding
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.removeEventListener('click', window._logoutHandler);
        window._logoutHandler = e => {
            e.preventDefault();
            window.doLogout();
        };
        logoutBtn.addEventListener('click', window._logoutHandler);
    }

    // ── Hash Change Listener for Single-Page Tabs ──
    if (!window._sidebarHashHandlerAttached) {
        window._sidebarHashHandlerAttached = true;
        window.addEventListener('hashchange', () => {
            const container = document.getElementById('sidebar-container');
            if (container) {
                initSidebar(container.querySelectorAll('a'));
            }
        });
    }

    // ── Mobile Sidebar Logic ──
    let overlay = document.getElementById('sidebar-overlay');

    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'sidebar-overlay';
        overlay.className = 'sidebar-overlay';
        document.body.insertBefore(overlay, document.body.firstChild);
    }

    window.toggleMobileSidebar = () => {
        const currentSidebar = document.querySelector('.sidebar');
        if (!currentSidebar) return;
        const isActive = currentSidebar.classList.toggle('mobile-active');
        if (overlay) {
            overlay.classList.toggle('active', isActive);
        }
        document.body.style.overflow = (isActive && window.innerWidth <= 768) ? 'hidden' : '';
    };

    overlay.onclick = () => {
        const currentSidebar = document.querySelector('.sidebar');
        if (currentSidebar) currentSidebar.classList.remove('mobile-active');
        if (overlay) overlay.classList.remove('active');
        document.body.style.overflow = '';
    };

    // Close on link click
    links.forEach(link => {
        if (link.dataset.mobileClickBound) return;
        link.dataset.mobileClickBound = 'true';
        link.addEventListener('click', () => {
            if (window.innerWidth <= 768) {
                const currentSidebar = document.querySelector('.sidebar');
                if (currentSidebar) currentSidebar.classList.remove('mobile-active');
                if (overlay) overlay.classList.remove('active');
                document.body.style.overflow = '';
            }
        });
    });

    // Delegated click inside sidebar container
    const containerEl = document.getElementById('sidebar-container');
    if (containerEl && !containerEl.dataset.mobileDelegatedBound) {
        containerEl.dataset.mobileDelegatedBound = 'true';
        containerEl.addEventListener('click', (e) => {
            const link = e.target.closest('a');
            if (link && window.innerWidth <= 768) {
                const currentSidebar = document.querySelector('.sidebar');
                if (currentSidebar) currentSidebar.classList.remove('mobile-active');
                if (overlay) overlay.classList.remove('active');
                document.body.style.overflow = '';
            }
        });
    }

    // Close button in sidebar header
    const ensureSidebarCloseBtn = () => {
        const logo = document.querySelector('#sidebar-container .sidebar-logo, .sidebar .sidebar-logo');
        if (logo && !logo.querySelector('.sidebar-close-btn')) {
            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'sidebar-close-btn';
            closeBtn.setAttribute('aria-label', 'Close menu');
            closeBtn.innerHTML = '<i class="fas fa-times"></i>';
            closeBtn.onclick = (e) => {
                e.stopPropagation();
                const currentSidebar = document.querySelector('.sidebar');
                if (currentSidebar) currentSidebar.classList.remove('mobile-active');
                if (overlay) overlay.classList.remove('active');
                document.body.style.overflow = '';
            };
            logo.appendChild(closeBtn);
        }
    };
    ensureSidebarCloseBtn();

    // Keyboard and resize listeners
    if (!window._mobileSidebarEscapeBound) {
        window._mobileSidebarEscapeBound = true;
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && window.innerWidth <= 768) {
                const currentSidebar = document.querySelector('.sidebar');
                if (currentSidebar && currentSidebar.classList.contains('mobile-active')) {
                    currentSidebar.classList.remove('mobile-active');
                    if (overlay) overlay.classList.remove('active');
                    document.body.style.overflow = '';
                }
            }
        });
        window.addEventListener('resize', () => {
            if (window.innerWidth > 768) {
                const currentSidebar = document.querySelector('.sidebar');
                if (currentSidebar && currentSidebar.classList.contains('mobile-active')) {
                    currentSidebar.classList.remove('mobile-active');
                    if (overlay) overlay.classList.remove('active');
                    document.body.style.overflow = '';
                }
            }
        });
    }
}

// ─── Global API URL ──────────────────────────────────────────
const API_URL = window.API_URL || 'http://localhost:5000/api';

// ─── Lead Stats Badge Updater ─────────────────────────────────
async function updateLeadStats(searchQuery = '') {
    const token = localStorage.getItem('token');
    if (!token) return null;

    try {
        let url = `${API_URL}/leads/stats`;
        if (searchQuery) {
            url += `?search=${encodeURIComponent(searchQuery)}`;
        }
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (response.status === 401 || response.status === 403) { window.doLogout(); return null; }
        if (response.ok) {
            const stats = await response.json();
            const badgeMap = {
                'badge-open': stats.open,
                'badge-today': stats.today,
                'badge-hot': stats.hot,
                'badge-followup': stats.followup,
                'badge-lost': stats.lost,
                'badge-all': stats.all,
                'badge-new': stats.new
            };
            Object.entries(badgeMap).forEach(([id, val]) => {
                const el = document.getElementById(id);
                if (el) {
                    const count = val !== undefined ? val : 0;
                    el.textContent = count;
                    el.style.display = 'inline-flex';
                    if (searchQuery) {
                        el.style.background = count > 0 ? '#10b981' : '#e2e8f0';
                        el.style.color = count > 0 ? '#ffffff' : '#64748b';
                    } else {
                        el.style.background = '';
                        el.style.color = '';
                    }
                }
            });
            return stats;
        }
    } catch (err) { console.error('Error fetching stats:', err); }
    return null;
}

let leadSearchDebounceTimer = null;
function setupLeadSearchInput() {
    const searchInput = document.getElementById('leadSearch');
    if (!searchInput) return;

    if (!document.getElementById('leadSearchStyles')) {
        const style = document.createElement('style');
        style.id = 'leadSearchStyles';
        style.innerHTML = `
            .search-bar {
                position: relative !important;
                display: flex !important;
                align-items: center !important;
            }
            .search-bar input {
                padding-right: 2.2rem !important;
            }
            .search-bar .clear-search-btn {
                position: absolute;
                right: 0.75rem;
                cursor: pointer;
                color: #94a3b8;
                font-size: 0.9rem;
                padding: 2px;
                border-radius: 50%;
                transition: all 0.2s ease;
                display: none;
                z-index: 10;
            }
            .search-bar .clear-search-btn:hover {
                color: #ef4444;
                background: #fee2e2;
            }
        `;
        document.head.appendChild(style);
    }

    const searchBar = searchInput.closest('.search-bar');
    if (searchBar) {
        let clearBtn = searchBar.querySelector('.clear-search-btn');
        if (!clearBtn) {
            clearBtn = document.createElement('i');
            clearBtn.className = 'fa-solid fa-circle-xmark clear-search-btn';
            clearBtn.id = 'leadSearchClear';
            clearBtn.title = 'Clear search';
            searchBar.appendChild(clearBtn);
        }

        clearBtn.style.display = searchInput.value.trim().length > 0 ? 'inline-block' : 'none';

        clearBtn.onclick = (e) => {
            e.stopPropagation();
            searchInput.value = '';
            clearBtn.style.display = 'none';
            searchInput.focus();
            triggerLeadSearch('');
        };
    }

    if (!searchInput.dataset.listenerSet) {
        searchInput.dataset.listenerSet = 'true';

        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.trim();
            const searchBar = searchInput.closest('.search-bar');
            const clearBtn = searchBar ? searchBar.querySelector('.clear-search-btn') : null;

            if (clearBtn) {
                clearBtn.style.display = query.length > 0 ? 'inline-block' : 'none';
            }

            clearTimeout(leadSearchDebounceTimer);
            leadSearchDebounceTimer = setTimeout(() => {
                triggerLeadSearch(query);
            }, 250);
        });

        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                clearTimeout(leadSearchDebounceTimer);
                triggerLeadSearch(searchInput.value.trim());
            }
        });
    }
}

async function triggerLeadSearch(query) {
    const stats = await updateLeadStats(query);

    const activeTab = document.querySelector('.nav-tab.active');
    const activeFilter = activeTab ? activeTab.getAttribute('data-filter') : 'all';

    if (query && stats) {
        const activeCount = stats[activeFilter] || 0;
        if (activeCount === 0 && stats.all > 0) {
            let targetFilter = 'all';
            const filterOrder = ['all', 'open', 'today', 'hot', 'followup', 'new', 'lost'];
            for (const f of filterOrder) {
                if (stats[f] > 0) {
                    targetFilter = f;
                    break;
                }
            }
            const targetTab = document.querySelector(`.nav-tab[data-filter="${targetFilter}"]`);
            if (targetTab && targetTab !== activeTab) {
                targetTab.click();
                return;
            }
        }
    }

    if (typeof window.initLeadList === 'function' && window.currentBaseFilters) {
        window.initLeadList(window.currentBaseFilters);
    }
}

// ─── Lead Navigation ──────────────────────────────────────────
function initLeadNav() {
    const tabs = document.querySelectorAll('.nav-tab');
    const contentArea = document.getElementById('lead-content-area');
    if (!contentArea) return;

    tabs.forEach(tab => {
        tab.addEventListener('click', async () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            const filter = tab.getAttribute('data-filter');
            if (filter === 'manual') {
                await loadComponent(contentArea, `${window.ROOT_PATH}components/manual-lead-form.html`, initManualLeadForm);
            } else {
                const navUser = window.getCurrentUser ? window.getCurrentUser() : {};
                const navUserRole = (navUser.role || '').toLowerCase();
                const isTelecomUser = navUserRole === 'telecaller' || navUserRole === 'telecaller_executive' || (navUserRole.includes('telecaller') && !navUserRole.includes('manager'));

                const filterConfig = {
                    open: { is_open: 'true' },
                    today: { is_today: 'true' },
                    hot: { score: 'hot', status: 'interested' },
                    followup: { status: 'followup' },
                    lost: { status: 'lost,not_interested' },
                    all: {},
                    new: isTelecomUser ? { status: 'new' } : { status: 'new', is_unassigned: 'true' }
                };
                const targetFilter = filterConfig[filter] || {};
                const alreadyMounted = document.getElementById('leadsTableBody');
                if (alreadyMounted) {
                    // Fast path: Don't destroy DOM or re-fetch template, just reset secondary dropdowns and fetch leads directly
                    const statusF = document.getElementById('leadStatusFilter');
                    const scoreF = document.getElementById('leadScoreFilter');
                    const priorityF = document.getElementById('leadPriorityFilter');
                    const timeSlotF = document.getElementById('leadTimeSlotFilter');
                    const staffF = document.getElementById('leadStaffFilter');
                    const campaignF = document.getElementById('leadCampaignFilter');
                    const dateF = document.getElementById('leadDateFilter');
                    if (statusF) statusF.value = 'all';
                    if (scoreF) scoreF.value = 'all';
                    if (priorityF) priorityF.value = 'all';
                    if (timeSlotF) timeSlotF.value = 'all';
                    if (staffF) staffF.value = 'all';
                    if (campaignF) campaignF.value = 'all';
                    const campaignInactiveFReset = document.getElementById('leadCampaignInactiveFilter');
                    if (campaignInactiveFReset) campaignInactiveFReset.value = 'all';
                    if (dateF) {
                        dateF.value = '';
                        if (dateF._flatpickr) dateF._flatpickr.clear();
                    }
                    initLeadList(targetFilter);
                } else {
                    await loadComponent(contentArea, `${window.ROOT_PATH}components/lead-list.html`, () => initLeadList(targetFilter));
                }
            }
        });
    });

    setupLeadSearchInput();
    const searchInput = document.getElementById('leadSearch');
    const currentQuery = searchInput ? searchInput.value.trim() : '';
    updateLeadStats(currentQuery);

    const todayTab = document.querySelector('.nav-tab[data-filter="today"]') || document.querySelector('.nav-tab[data-filter="all"]');
    if (todayTab) todayTab.click();

    // Auto-open lead details if ?leadId= is in URL
    const urlParams = new URLSearchParams(window.location.search);
    const deepLinkLeadId = urlParams.get('leadId');
    if (deepLinkLeadId) {
        setTimeout(() => viewLeadDetails(parseInt(deepLinkLeadId)), 600);
    }
}

window.goBackToLeadsList = async function () {
    const contentArea = document.getElementById('lead-content-area');
    if (contentArea) {
        await loadComponent(contentArea, `${window.ROOT_PATH}components/lead-list.html`, () => {
            initLeadList(window.currentBaseFilters || {});
        });
    }
};

window.ensureFlatpickr = function (callback) {
    if (typeof flatpickr !== 'undefined') {
        if (typeof callback === 'function') callback();
        return;
    }
    if (!document.querySelector('link[href*="flatpickr"]')) {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = 'https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css';
        document.head.appendChild(css);
    }
    let script = document.querySelector('script[src*="flatpickr"]');
    if (!script) {
        script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/flatpickr';
        document.head.appendChild(script);
    }
    const prevOnload = script.onload;
    script.onload = function (e) {
        if (typeof prevOnload === 'function') prevOnload(e);
        if (typeof callback === 'function') callback();
    };
};

window.showLeadCampaignClicksModal = function (leadId) {
    const lead = (window.currentLeadsList || []).find(l => l.lead_id === leadId);
    if (!lead || !Array.isArray(lead.campaign_clicks) || lead.campaign_clicks.length === 0) return;

    let existing = document.getElementById('leadCampaignClicksModal');
    if (existing) existing.remove();

    const rowsHtml = lead.campaign_clicks.map((c, i) => {
        const dt = c.clicked_at ? new Date(c.clicked_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '-';
        return `
            <div style="padding: 0.7rem 0.85rem; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem;">
                <div>
                    <div style="font-weight: 700; font-size: 0.85rem; color: #0f172a;">${i + 1}. ${c.campaign_code || c.ad_headline || 'Meta Ad'}</div>
                    ${c.ad_source_id ? `<div style="font-size: 0.74rem; color: #475569; margin-top: 2px;">Meta Ad ID: <code>${c.ad_source_id}</code></div>` : ''}
                    ${c.ctwa_clid ? `<div style="font-size: 0.7rem; color: #64748b; margin-top: 1px; word-break: break-all;">ctwa_clid: ${c.ctwa_clid.slice(0, 32)}...</div>` : ''}
                </div>
                <div style="font-size: 0.74rem; color: #64748b; white-space: nowrap;">${dt}</div>
            </div>
        `;
    }).join('');

    const modal = document.createElement('div');
    modal.id = 'leadCampaignClicksModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:1rem;';
    modal.innerHTML = `
        <div style="background:#fff;border-radius:12px;width:100%;max-width:520px;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,0.25);overflow:hidden;">
            <div style="padding:1rem 1.25rem;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;background:#f8fafc;">
                <div>
                    <h3 style="margin:0;font-size:1rem;font-weight:800;color:#0f172a;">Campaign Clicks (${lead.campaign_clicks.length})</h3>
                    <div style="font-size:0.78rem;color:#64748b;">${lead.customer_name || 'Unknown'} &bull; ${lead.phone_number || ''}</div>
                </div>
                <button type="button" onclick="document.getElementById('leadCampaignClicksModal')?.remove()" style="background:none;border:none;font-size:1.35rem;color:#64748b;cursor:pointer;">&times;</button>
            </div>
            <div style="padding:1rem 1.25rem;overflow-y:auto;display:flex;flex-direction:column;gap:0.6rem;">
                ${rowsHtml}
            </div>
        </div>
    `;
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
    document.body.appendChild(modal);
};

window.initLeadList = initLeadList;
async function initLeadList(filters = {}, page = 1) {
    const _chatExportBtn = document.getElementById('btn-export-selected-chats');
    if (_chatExportBtn) {
        const _u = JSON.parse(localStorage.getItem('user') || '{}');
        const _r = (_u.role_name || _u.role || '').replace(/[-_]/g, ' ').toLowerCase().trim();
        if (_r === 'admin' || _r === 'super admin' || _r === 'superadmin') {
            _chatExportBtn.style.display = 'inline-flex';
        }
    }
    const tbody = document.getElementById('leadsTableBody');
    if (!tbody) return;

    // Inject pagination CSS if not present
    if (!document.getElementById('leadsPaginationStyles')) {
        const style = document.createElement('style');
        style.id = 'leadsPaginationStyles';
        style.innerHTML = `
            .leads-pagination-bar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 1rem 1.5rem;
                background: white;
                border-top: 1px solid #f1f5f9;
                font-family: 'Inter', sans-serif;
                font-size: 0.875rem;
                color: #64748b;
            }
            .leads-pagination-info {
                font-weight: 500;
            }
            .leads-pagination-pages {
                display: flex;
                align-items: center;
                gap: 0.25rem;
            }
            .leads-pagination-btn {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                min-width: 2rem;
                height: 2rem;
                padding: 0 0.5rem;
                border: 1px solid #e2e8f0;
                background: white;
                color: #475569;
                border-radius: 0.375rem;
                cursor: pointer;
                font-weight: 600;
                font-size: 0.85rem;
                transition: all 0.2s;
            }
            .leads-pagination-btn:hover:not(:disabled) {
                background: #f8fafc;
                border-color: #cbd5e1;
                color: #1e293b;
            }
            .leads-pagination-btn:disabled {
                opacity: 0.5;
                cursor: not-allowed;
            }
            .leads-pagination-btn.active {
                background: #10b981;
                border-color: #10b981;
                color: white;
            }
            .leads-pagination-limit {
                display: flex;
                align-items: center;
                gap: 0.5rem;
            }
            .leads-pagination-select {
                padding: 0.35rem 1.75rem 0.35rem 0.75rem;
                font-size: 0.85rem;
                font-weight: 600;
                color: #475569;
                background: white;
                border: 1px solid #cbd5e1;
                border-radius: 0.375rem;
                cursor: pointer;
                background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e");
                background-position: right 0.5rem center;
                background-repeat: no-repeat;
                background-size: 1.25rem auto;
                appearance: none;
            }
            .leads-pagination-select:focus {
                outline: none;
                border-color: #10b981;
            }
            .leads-pagination-custom-box {
                display: flex;
                align-items: center;
                gap: 0.35rem;
            }
            .leads-pagination-custom-input {
                width: 60px;
                padding: 0.35rem 0.5rem;
                font-size: 0.85rem;
                font-weight: 600;
                color: #1e293b;
                background: white;
                border: 1px solid #cbd5e1;
                border-radius: 0.375rem;
                text-align: center;
            }
            .leads-pagination-custom-input:focus {
                outline: none;
                border-color: #10b981;
                box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.15);
            }
            .leads-pagination-custom-btn {
                padding: 0.35rem 0.65rem;
                font-size: 0.8rem;
                font-weight: 600;
                color: white;
                background: #10b981;
                border: none;
                border-radius: 0.375rem;
                cursor: pointer;
                transition: background 0.2s;
            }
            .leads-pagination-custom-btn:hover {
                background: #059669;
            }
        `;
        document.head.appendChild(style);
    }

    // ─── Filter Setup ───
    setupLeadSearchInput();
    const searchInput = document.getElementById('leadSearch');
    const statusF = document.getElementById('leadStatusFilter');
    const scoreF = document.getElementById('leadScoreFilter');
    const priorityF = document.getElementById('leadPriorityFilter');
    const timeSlotF = document.getElementById('leadTimeSlotFilter');
    const staffF = document.getElementById('leadStaffFilter');
    const dateF = document.getElementById('leadDateFilter');
    const btnAll = document.getElementById('btnFilterAll');

    if (statusF && !statusF.dataset.listenerSet) {
        statusF.dataset.listenerSet = 'true';
        statusF.onchange = () => initLeadList(window.currentBaseFilters);
    }
    if (scoreF && !scoreF.dataset.listenerSet) {
        scoreF.dataset.listenerSet = 'true';
        scoreF.onchange = () => initLeadList(window.currentBaseFilters);
    }
    if (priorityF && !priorityF.dataset.listenerSet) {
        priorityF.dataset.listenerSet = 'true';
        priorityF.onchange = () => initLeadList(window.currentBaseFilters);
    }
    if (timeSlotF && !timeSlotF.dataset.listenerSet) {
        timeSlotF.dataset.listenerSet = 'true';
        timeSlotF.onchange = () => initLeadList(window.currentBaseFilters);
    }
    if (staffF && !staffF.dataset.listenerSet) {
        staffF.dataset.listenerSet = 'true';
        staffF.onchange = () => initLeadList(window.currentBaseFilters);

        if (window._cachedStaffHtml) {
            const val = staffF.value;
            staffF.innerHTML = window._cachedStaffHtml;
            staffF.value = val;
        } else {
            // Fetch staff list and populate options
            (async () => {
                try {
                    const token = localStorage.getItem('token');
                    const response = await fetch(`${API_URL}/users/sales`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    if (response.ok) {
                        const allUsers = await response.json();
                        const users = allUsers.filter(u => {
                            const r = (u.role_name || '').toLowerCase();
                            return r.includes('sales') || r.includes('telecaller') || r.includes('dealer');
                        });

                        const val = staffF.value;
                        let html = '<option value="all">All Staff</option><option value="unassigned">Unassigned</option>';
                        users.forEach(u => {
                            html += `<option value="${u.user_id}">${u.name} - ${u.language || 'General'}</option>`;
                        });
                        window._cachedStaffHtml = html;
                        staffF.innerHTML = html;
                        staffF.value = val;
                    }
                } catch (err) {
                    console.error('Failed to load staff list for filter:', err);
                }
            })();
        }
    }

    const campaignF = document.getElementById('leadCampaignFilter');
    const campaignInactiveF = document.getElementById('leadCampaignInactiveFilter');
    const btnCampaignAll = document.getElementById('btnCampaignAll');

    if (btnCampaignAll && !btnCampaignAll.dataset.listenerSet) {
        btnCampaignAll.dataset.listenerSet = 'true';
        btnCampaignAll.onclick = () => {
            if (campaignF) campaignF.value = 'all';
            if (campaignInactiveF) campaignInactiveF.value = 'all';
            initLeadList(window.currentBaseFilters);
        };
    }

    const renderCampaignFilterOptions = () => {
        if (!Array.isArray(window._cachedCampaignsList)) return;

        const formatOpt = (c) => {
            const cname = (c.meta_campaign_name || c.campaign_id || '').trim();
            const label = cname.length > 60 ? cname.substring(0, 60) + '...' : cname;
            return `<option value="${c.id}" title="${cname.replace(/"/g, '&quot;')}">${label}</option>`;
        };

        const activeCampaigns = window._cachedCampaignsList.filter(c => (c.status || '').toLowerCase() === 'active');
        const inactiveCampaigns = window._cachedCampaignsList.filter(c => (c.status || '').toLowerCase() !== 'active');

        if (campaignF) {
            const prevActive = campaignF.value;
            let activeHtml = '<option value="all">Active Campaigns (All)</option>';
            activeHtml += '<option value="all_active">All Active Campaigns Only</option>';
            activeHtml += '<option value="direct_whatsapp">Direct WhatsApp / No Campaign (Hi, Hello, etc.)</option>';
            activeHtml += activeCampaigns.map(formatOpt).join('');
            campaignF.innerHTML = activeHtml;
            campaignF.value = Array.from(campaignF.options).some(o => o.value === prevActive) ? prevActive : 'all';
        }

        if (campaignInactiveF) {
            const prevInactive = campaignInactiveF.value;
            let inactiveHtml = '<option value="all">Inactive Campaigns (All)</option>';
            inactiveHtml += '<option value="all_inactive">All Inactive Campaigns Only</option>';
            inactiveHtml += inactiveCampaigns.map(formatOpt).join('');
            campaignInactiveF.innerHTML = inactiveHtml;
            campaignInactiveF.value = Array.from(campaignInactiveF.options).some(o => o.value === prevInactive) ? prevInactive : 'all';
        }
    };

    if (campaignF && !campaignF.dataset.listenerSet) {
        campaignF.dataset.listenerSet = 'true';
        campaignF.onchange = () => {
            if (campaignF.value !== 'all' && campaignInactiveF) {
                campaignInactiveF.value = 'all';
            }
            initLeadList(window.currentBaseFilters);
        };

        if (window._cachedCampaignsList) {
            renderCampaignFilterOptions();
        } else {
            (async () => {
                try {
                    const token = localStorage.getItem('token');
                    const response = await fetch(`${API_URL}/campaigns`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    if (response.ok) {
                        window._cachedCampaignsList = await response.json();
                        renderCampaignFilterOptions();
                    }
                } catch (err) {
                    console.error('Failed to load campaigns list for filter:', err);
                }
            })();
        }
    }

    if (campaignInactiveF && !campaignInactiveF.dataset.listenerSet) {
        campaignInactiveF.dataset.listenerSet = 'true';
        campaignInactiveF.onchange = () => {
            if (campaignInactiveF.value !== 'all' && campaignF) {
                campaignF.value = 'all';
            }
            initLeadList(window.currentBaseFilters);
        };
        if (window._cachedCampaignsList) {
            renderCampaignFilterOptions();
        }
    }

    const initDateRangePicker = () => {
        if (!dateF) return;
        if (typeof flatpickr !== 'undefined') {
            if (dateF._flatpickr) return;

            const positionCalendarDirectly = (instance) => {
                if (!instance || !instance.calendarContainer || !dateF) return;
                const rect = dateF.getBoundingClientRect();
                const calendarWidth = instance.calendarContainer.offsetWidth || 308;
                let leftPos = rect.left;
                if (leftPos + calendarWidth > window.innerWidth - 16) {
                    leftPos = Math.max(16, window.innerWidth - calendarWidth - 16);
                }
                instance.calendarContainer.style.position = 'fixed';
                instance.calendarContainer.style.top = `${rect.bottom + 6}px`;
                instance.calendarContainer.style.left = `${leftPos}px`;
                instance.calendarContainer.style.right = 'auto';
                instance.calendarContainer.style.zIndex = '999999';
                instance.calendarContainer.classList.add('arrowTop', 'arrowLeft');
                instance.calendarContainer.classList.remove('arrowBottom', 'arrowRight');
            };

            flatpickr(dateF, {
                mode: "range",
                dateFormat: "Y-m-d",
                disableMobile: true,
                position: "below left",
                positionElement: dateF,
                onOpen: function (selectedDates, dateStr, instance) {
                    positionCalendarDirectly(instance);
                    requestAnimationFrame(() => positionCalendarDirectly(instance));
                    setTimeout(() => positionCalendarDirectly(instance), 10);
                },
                onChange: function (selectedDates, dateStr, instance) {
                    if (selectedDates.length === 2) {
                        instance.close();
                        initLeadList(window.currentBaseFilters);
                    }
                },
                onClose: function (selectedDates, dateStr, instance) {
                    if (selectedDates.length === 1) {
                        initLeadList(window.currentBaseFilters);
                    }
                }
            });

            if (!dateF.dataset.scrollBound) {
                dateF.dataset.scrollBound = 'true';
                window.addEventListener('scroll', () => {
                    if (dateF._flatpickr && dateF._flatpickr.isOpen) {
                        const r = dateF.getBoundingClientRect();
                        if (r.bottom < 0 || r.top > window.innerHeight) {
                            dateF._flatpickr.close();
                        } else {
                            positionCalendarDirectly(dateF._flatpickr);
                        }
                    }
                }, true);
            }
        } else if (window.ensureFlatpickr) {
            window.ensureFlatpickr(() => {
                initDateRangePicker();
            });
        }
    };

    if (dateF) {
        initDateRangePicker();
        if (!dateF.dataset.listenerSet) {
            dateF.dataset.listenerSet = 'true';
            dateF.onchange = () => {
                if (!dateF._flatpickr) {
                    initLeadList(window.currentBaseFilters);
                }
            };
        }
    }
    if (btnAll && !btnAll.dataset.listenerSet) {
        btnAll.dataset.listenerSet = 'true';
        btnAll.onclick = () => {
            if (statusF) statusF.value = 'all';
            if (scoreF) scoreF.value = 'all';
            if (priorityF) priorityF.value = 'all';
            if (timeSlotF) timeSlotF.value = 'all';
            if (staffF) staffF.value = 'all';
            if (campaignF) campaignF.value = 'all';
            if (dateF) {
                dateF.value = '';
                if (dateF._flatpickr) {
                    dateF._flatpickr.clear();
                }
            }
            if (searchInput) {
                searchInput.value = '';
                const searchBar = searchInput.closest('.search-bar');
                const clearBtn = searchBar ? searchBar.querySelector('.clear-search-btn') : null;
                if (clearBtn) clearBtn.style.display = 'none';
                updateLeadStats('');
            }
            initLeadList(window.currentBaseFilters);
        };
    }

    tbody.innerHTML = '<tr><td colspan="14" class="loading-state"><i class="fa-solid fa-circle-notch fa-spin"></i> Loading leads...</td></tr>';

    window.currentBaseFilters = filters; // Original context (e.g. {assigned_to: NULL})
    window.currentLeadsPage = page;
    window.currentLeadsLimit = parseInt(localStorage.getItem('leadsPageSize')) || 100;

    const token = localStorage.getItem('token');
    const params = new URLSearchParams();

    // Start with base filters
    Object.entries(filters).forEach(([k, v]) => { if (v) params.append(k, v); });

    // Overlay with dynamic UI filters
    if (statusF && statusF.value !== 'all') params.set('status', statusF.value);
    if (scoreF && scoreF.value !== 'all') params.set('score', scoreF.value);
    if (priorityF && priorityF.value !== 'all') params.set('priority', priorityF.value);
    if (timeSlotF && timeSlotF.value !== 'all') params.set('time_slot', timeSlotF.value);
    const activeCampVal = (campaignF && campaignF.value !== 'all') ? campaignF.value : (campaignInactiveF && campaignInactiveF.value !== 'all' ? campaignInactiveF.value : 'all');
    if (activeCampVal !== 'all') params.set('campaign_id', activeCampVal);

    if (staffF && staffF.value !== 'all') {
        if (staffF.value === 'unassigned') {
            params.set('is_unassigned', 'true');
        } else {
            params.set('assigned_to', staffF.value);
        }
    }

    if (dateF && dateF.value) params.set('date', dateF.value);
    if (searchInput && searchInput.value) params.set('search', searchInput.value);

    // Apply pagination params
    params.set('page', window.currentLeadsPage);
    params.set('limit', window.currentLeadsLimit);

    try {
        const response = await fetch(`${API_URL}/leads?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('API Error');
        const data = await response.json();

        const leads = data.leads || [];
        window.currentLeadsList = leads; // For export

        const dateTotalBadge = document.getElementById('dateFilterTotalBadge');
        if (dateTotalBadge) {
            if (dateF && dateF.value) {
                const count = data.totalLeads ?? leads.length;
                const repeatClicks = data.campaignClickSummary?.repeatCampaignClicks || 0;
                const adClicks = data.campaignClickSummary?.totalCampaignClicks || 0;
                const combinedTotal = count + repeatClicks;
                if (repeatClicks > 0) {
                    dateTotalBadge.innerHTML = `<i class="fa-solid fa-users" style="color: #10b981;"></i> Total: <strong>${combinedTotal}</strong> <span style="font-weight:500;color:#047857;">(${count} Unique + ${repeatClicks} Repeat &bull; ${adClicks} Ad Clicks)</span>`;
                } else {
                    dateTotalBadge.innerHTML = `<i class="fa-solid fa-users" style="color: #10b981;"></i> Total Leads: <strong>${count}</strong>${adClicks > 0 ? ` <span style="font-weight:500;color:#047857;">(${adClicks} Ad Clicks)</span>` : ''}`;
                }
                dateTotalBadge.style.display = 'inline-flex';
            } else {
                dateTotalBadge.style.display = 'none';
                dateTotalBadge.textContent = '';
            }
        }

        if (!leads || leads.length === 0) {
            tbody.innerHTML = '<tr><td colspan="14" class="empty-state">No leads available.</td></tr>';
            // Clear pagination controls if empty
            const pagContainer = document.getElementById('leadsPagination');
            if (pagContainer) pagContainer.style.display = 'none';
            return;
        }

        const currentUser = window.getCurrentUser ? window.getCurrentUser() : {};
        const currentUserRole = (currentUser.role || '').toLowerCase();
        const isTelecomPanelUser = currentUserRole === 'telecaller' || currentUserRole === 'telecaller_executive' || (currentUserRole.includes('telecaller') && !currentUserRole.includes('manager'));

        tbody.innerHTML = leads.map((lead, idx) => {
            const slNo = ((window.currentLeadsPage - 1) * window.currentLeadsLimit) + idx + 1;
            const rawStatus = (lead.status || '').toLowerCase();
            const hasAssignee = Boolean(lead.assigned_to || (lead.assigned_to_name && lead.assigned_to_name !== 'Unassigned' && lead.assigned_to_name !== 'null') || (lead.assigned_staff && lead.assigned_staff !== 'Unassigned') || rawStatus === 'assigned');
            const isFreshLead = rawStatus === 'new' || rawStatus === 'assigned' || !rawStatus;

            let displayStatus = 'New';
            let statusClass = 'badge-new';

            if (isTelecomPanelUser) {
                // Telecaller panel & mobile app: assigned leads appear as 'New'
                if (isFreshLead) {
                    displayStatus = 'New';
                    statusClass = 'badge-new';
                } else {
                    displayStatus = lead.status ? (lead.status.charAt(0).toUpperCase() + lead.status.slice(1).replace(/_/g, ' ')) : 'New';
                    statusClass = 'badge-state';
                }
            } else {
                // Admin, Sales Manager, WhatsApp Manager, WhatsApp Executive panels:
                // Assigned leads show 'Assigned'. Only unassigned leads show 'New'.
                if (hasAssignee || rawStatus === 'assigned') {
                    if (isFreshLead) {
                        displayStatus = 'Assigned';
                        statusClass = 'badge-assigned';
                    } else {
                        displayStatus = lead.status ? (lead.status.charAt(0).toUpperCase() + lead.status.slice(1).replace(/_/g, ' ')) : 'Assigned';
                        statusClass = 'badge-state';
                    }
                } else {
                    if (isFreshLead) {
                        displayStatus = 'New';
                        statusClass = 'badge-new';
                    } else {
                        displayStatus = lead.status ? (lead.status.charAt(0).toUpperCase() + lead.status.slice(1).replace(/_/g, ' ')) : 'New';
                        statusClass = 'badge-state';
                    }
                }
            }
            const relevantDate = lead.created_at;
            const _dateObj = new Date(relevantDate);
            const date = _dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
            const time = _dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
            const nameInitial = lead.customer_name ? lead.customer_name.charAt(0).toUpperCase() : '?';
            const isChecked = window.currentSelectedLeadIds && window.currentSelectedLeadIds.includes(lead.lead_id) ? 'checked' : '';

            const callTag = lead.call_count >= 3 ? '<span class="call-tag tag-3">3rd Call</span>' :
                (lead.call_count === 2 ? '<span class="call-tag tag-2">2nd Call</span>' :
                    (lead.call_count === 1 ? '<span class="call-tag tag-1">1st Call</span>' : ''));

            let dateHtml = '';
            if (lead.next_followup_date) {
                const fuDate = new Date(lead.next_followup_date);
                const d = fuDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                const t = fuDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

                const diffHrs = (fuDate - new Date()) / (1000 * 60 * 60);
                let colorClass = '#10b981';
                let icon = '📅';
                if (diffHrs < 0) { colorClass = '#ef4444'; icon = '⚠'; }
                else if (diffHrs < 24) { colorClass = '#f59e0b'; icon = '🔴'; }

                dateHtml = `<div style="font-size:0.75rem;font-weight:700;color:${colorClass};text-transform:uppercase;margin-bottom:2px;">${icon} Follow-up</div>
                            <div style="font-size:0.85rem;font-weight:600;color:#1e293b;white-space:nowrap;">${d}</div>
                            <div style="font-size:0.72rem;color:#64748b;margin-top:2px;">${t}</div>`;
            } else {
                dateHtml = `<div style="font-size:0.75rem;font-weight:600;color:#94a3b8;text-transform:uppercase;margin-bottom:2px;">Added</div>
                            <div style="font-size:0.85rem;font-weight:600;color:#1e293b;white-space:nowrap;">${date}</div>
                            <div style="font-size:0.72rem;color:#64748b;margin-top:2px;">${time}</div>`;
            }

            // 1. CRM Score Badge
            const scoreUpper = (lead.score || 'COLD').toUpperCase();
            let scoreBadgeHtml = '';
            if (scoreUpper === 'HOT') {
                scoreBadgeHtml = `<span class="badge-score" style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; font-weight:700; padding:2px 6px; border-radius:999px; font-size:0.68rem; white-space:nowrap;">HOT</span>`;
            } else if (scoreUpper === 'WARM' || scoreUpper === 'MILD') {
                scoreBadgeHtml = `<span class="badge-score" style="background:#fef3c7; color:#b45309; border:1px solid #fde68a; font-weight:700; padding:2px 6px; border-radius:999px; font-size:0.68rem; white-space:nowrap;">MILD</span>`;
            } else {
                scoreBadgeHtml = `<span class="badge-score" style="background:#f1f5f9; color:#64748b; border:1px solid #e2e8f0; font-weight:700; padding:2px 6px; border-radius:999px; font-size:0.68rem; white-space:nowrap;">COLD</span>`;
            }

            // 2. Chatbot Priority Badge & Progress Pill
            let priorityBadgeHtml = '-';
            if (lead.bot_answered !== undefined && lead.bot_answered > 0) {
                const bAns = lead.bot_answered;
                const bTot = lead.bot_total || 5;
                if (bAns >= 4) {
                    priorityBadgeHtml = `<div style="display:flex; flex-direction:column; align-items:center;"><span class="badge-score" style="background:#dcfce7; color:#15803d; border:1px solid #bbf7d0; font-weight:700; padding:2px 6px; border-radius:999px; font-size:0.68rem; white-space:nowrap;">HIGH</span><div style="font-size:0.62rem; font-weight:700; color:#10b981; margin-top:2px; display:inline-flex; align-items:center; gap:2px; white-space:nowrap;" title="${bAns} of ${bTot} Chatbot questions answered"><i class="fas fa-robot" style="font-size:0.6rem;"></i> ${bAns}/${bTot}</div></div>`;
                } else if (bAns >= 2) {
                    priorityBadgeHtml = `<div style="display:flex; flex-direction:column; align-items:center;"><span class="badge-score" style="background:#fef3c7; color:#b45309; border:1px solid #fde68a; font-weight:700; padding:2px 6px; border-radius:999px; font-size:0.68rem; white-space:nowrap;">MED</span><div style="font-size:0.62rem; font-weight:700; color:#d97706; margin-top:2px; display:inline-flex; align-items:center; gap:2px; white-space:nowrap;" title="${bAns} of ${bTot} Chatbot questions answered"><i class="fas fa-robot" style="font-size:0.6rem;"></i> ${bAns}/${bTot}</div></div>`;
                } else {
                    priorityBadgeHtml = `<div style="display:flex; flex-direction:column; align-items:center;"><span class="badge-score" style="background:#f1f5f9; color:#64748b; border:1px solid #e2e8f0; font-weight:700; padding:2px 6px; border-radius:999px; font-size:0.68rem; white-space:nowrap;">LOW</span><div style="font-size:0.62rem; font-weight:700; color:#64748b; margin-top:2px; display:inline-flex; align-items:center; gap:2px; white-space:nowrap;" title="${bAns} of ${bTot} Chatbot questions answered"><i class="fas fa-robot" style="font-size:0.6rem;"></i> ${bAns}/${bTot}</div></div>`;
                }
            } else {
                priorityBadgeHtml = `<span style="color:#94a3b8; font-size:0.8rem;">-</span>`;
            }

            // 3. Preferred Time Slot Badge (Morning Sky-Blue / Afternoon Amber / Evening Purple / Neutral Gray)
            const rawSlot = lead.preferred_time_slot || '';
            let timeSlotBadgeHtml = '';
            if (rawSlot.includes('09:30')) {
                timeSlotBadgeHtml = `<span style="display:inline-flex;align-items:center;gap:3px;background:#e0f2fe;color:#0369a1;border:1px solid #7dd3fc;padding:2px 6px;border-radius:4px;font-size:0.67rem;font-weight:700;white-space:nowrap;" title="Preferred Contact Time: 09:30 AM - 12:00 PM (Morning)"><i class="fas fa-sun" style="font-size:0.62rem;color:#0284c7;"></i> 09:30-12:00</span>`;
            } else if (rawSlot.includes('12:00')) {
                timeSlotBadgeHtml = `<span style="display:inline-flex;align-items:center;gap:3px;background:#fef3c7;color:#b45309;border:1px solid #fde68a;padding:2px 6px;border-radius:4px;font-size:0.67rem;font-weight:700;white-space:nowrap;" title="Preferred Contact Time: 12:00 PM - 03:00 PM (Afternoon)"><i class="fas fa-clock" style="font-size:0.62rem;color:#d97706;"></i> 12:00-03:00</span>`;
            } else if (rawSlot.includes('03:00') || rawSlot.includes('3:00')) {
                timeSlotBadgeHtml = `<span style="display:inline-flex;align-items:center;gap:3px;background:#ede9fe;color:#6d28d9;border:1px solid #c4b5fd;padding:2px 6px;border-radius:4px;font-size:0.67rem;font-weight:700;white-space:nowrap;" title="Preferred Contact Time: 03:00 PM - 06:00 PM (Evening)"><i class="fas fa-moon" style="font-size:0.62rem;color:#7c3aed;"></i> 03:00-06:00</span>`;
            } else {
                timeSlotBadgeHtml = `<span style="display:inline-flex;align-items:center;gap:3px;background:#f1f5f9;color:#64748b;border:1px solid #e2e8f0;padding:2px 6px;border-radius:4px;font-size:0.67rem;font-weight:600;white-space:nowrap;" title="No time slot specified - Call anytime"><i class="fas fa-phone-volume" style="font-size:0.62rem;color:#94a3b8;"></i> Anytime</span>`;
            }

            const rawName = (lead.customer_name || 'Unknown').replace(/[\r\n]+/g, ' ').trim();
            const rawMsg = (lead.first_message || '-').replace(/[\r\n]+/g, ' ').trim();
            const clicksList = Array.isArray(lead.campaign_clicks) ? lead.campaign_clicks : [];
            const primaryCode = lead.campaign_id_code || (clicksList[0] && clicksList[0].campaign_code) || '';
            const extraCount = clicksList.length > 1 ? (clicksList.length - 1) : 0;
            const campaignBadgeHtml = primaryCode ? (() => {
                const fullCode = primaryCode;
                const shortCode = fullCode.length > 12 ? fullCode.substring(0, 10) + '...' : fullCode;
                const extraTooltip = clicksList.map(c => c.campaign_code || c.ad_source_id || 'Ad').join(', ');
                const extraPill = extraCount > 0
                    ? `<span onclick="event.stopPropagation(); showLeadCampaignClicksModal(${lead.lead_id})" title="Clicked ${clicksList.length} campaigns: ${extraTooltip}" style="display: inline-block; margin-left: 3px; background: #fef3c7; color: #b45309; border: 1px solid #fcd34d; font-size: 0.62rem; font-weight: 800; padding: 1px 5px; border-radius: 999px; cursor: pointer; white-space: nowrap;">+${extraCount} (${clicksList.length})</span>`
                    : '';
                return `<span class="campaign-tag" title="${fullCode}" style="display: inline-block; background: #eff6ff; color: #3b82f6; border: 1px solid #bfdbfe; font-size: 0.65rem; font-weight: 700; padding: 1px 4px; border-radius: 4px; text-transform: uppercase; cursor: help; white-space: nowrap;">📣 ${shortCode}</span>${extraPill}`;
            })() : '';

            // Assigned Staff representation: Green for Assigned To, Orange for Assigned By
            let assignedStaffHtml = '<span style="color: #94a3b8; font-size: 0.78rem; font-weight: 500;">Unassigned</span>';
            const hasAssigneeTo = Boolean(lead.assigned_to_name && lead.assigned_to_name !== 'Unassigned' && lead.assigned_to_name !== 'null');
            const hasAssigneeBy = Boolean(lead.assigned_by_name && lead.assigned_by_name !== 'null');

            if (hasAssigneeTo) {
                const toName = lead.assigned_to_name;
                const byName = hasAssigneeBy ? lead.assigned_by_name : 'System';
                assignedStaffHtml = `
                    <div style="display: flex; flex-direction: column; gap: 4px; font-size: 0.75rem;" title="Assigned To: ${toName} | Assigned By: ${byName}">
                        <div style="display: inline-flex; align-items: center; gap: 5px;">
                            <span style="background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; font-size: 0.62rem; font-weight: 800; padding: 1px 5px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.3px; line-height: 1.2;">To</span>
                            <span style="color: #166534; font-weight: 700; font-size: 0.78rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 130px;">${toName}</span>
                        </div>
                        <div style="display: inline-flex; align-items: center; gap: 5px;">
                            <span style="background: #ffedd5; color: #c2410c; border: 1px solid #fed7aa; font-size: 0.62rem; font-weight: 800; padding: 1px 5px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.3px; line-height: 1.2;">By</span>
                            <span style="color: #ea580c; font-weight: 600; font-size: 0.76rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 130px;">${byName}</span>
                        </div>
                    </div>
                `;
            }

            const campNameText = (lead.campaign_name || '').trim();
            return `
            <tr id="lead-row-${lead.lead_id}" onclick="viewLeadDetails(${lead.lead_id})" style="cursor:pointer;">
                <td onclick="event.stopPropagation()" style="text-align: center; width: 30px; padding: 0.4rem 0.2rem;"><input type="checkbox" class="lead-checkbox" data-id="${lead.lead_id}" ${isChecked} onclick="event.stopPropagation(); toggleLeadSelection(this)"></td>
                <td style="text-align: center; font-weight: 600; color: #64748b; font-size: 0.72rem;">${slNo}</td>
                <td title="${rawName}">
                    <div class="name-cell">
                        <div class="name-initial">${nameInitial}</div>
                        <div class="name-content">
                            <div class="name-title" title="${rawName}">${rawName}</div>
                            <div class="name-meta">${callTag}${campaignBadgeHtml}</div>
                        </div>
                    </div>
                </td>
                <td title="${campNameText || '-'}">
                    <div class="cell-truncate" style="font-size: 0.71rem; font-weight: 600; color: ${campNameText ? '#1e40af' : '#94a3b8'};">${campNameText || '-'}</div>
                </td>
                <td style="text-align: center;"><span class="${statusClass}" style="white-space: nowrap; font-size: 0.66rem; padding: 0.16rem 0.4rem;">${displayStatus}</span></td>
                <td style="text-align: center;">${scoreBadgeHtml}</td>
                <td style="text-align: center;">${priorityBadgeHtml}</td>
                <td title="${lead.state || '-'}"><div class="cell-truncate" style="font-size: 0.78rem; color: #475569;">${lead.state || '-'}</div></td>
                <td style="text-align: center;" title="${lead.language || 'EN'}"><span class="language-tag" style="font-size: 0.75rem; font-weight: 600;">${(lead.language || 'EN').toUpperCase()}</span></td>
                <td onclick="event.stopPropagation()" style="white-space: nowrap;">
                    ${isTelecomPanelUser ? `
                        <a href="javascript:void(0)" onclick="window.copyToClipboard('${lead.phone_number || ''}')" style="color:#25d366;font-weight:600;font-size:0.78rem;text-decoration:none;display:inline-flex;align-items:center;gap:4px;" title="Click to Copy Number">
                            <i class="fab fa-whatsapp" style="font-size:0.85rem;"></i>${lead.phone_number || '-'}
                        </a>
                    ` : `
                        <a href="${window.ROOT_PATH}modules/whatsapp/whatsapp.html?phone=${lead.phone_number || ''}" target="_self" style="color:#25d366;font-weight:600;font-size:0.78rem;text-decoration:none;display:inline-flex;align-items:center;gap:4px;" title="Open WhatsApp Chat">
                            <i class="fab fa-whatsapp" style="font-size:0.85rem;"></i>${lead.phone_number || '-'}
                        </a>
                    `}
                </td>
                <td title="${rawMsg}"><div class="msg-trunk" title="${rawMsg}">${rawMsg}</div></td>
                <td style="white-space: nowrap;">
                    ${dateHtml}
                    <div style="margin-top: 4px;">${timeSlotBadgeHtml}</div>
                </td>
                <td style="white-space: nowrap; vertical-align: middle;">
                    ${assignedStaffHtml}
                </td>
                <td onclick="event.stopPropagation()" style="text-align: center; white-space: nowrap;">
                    <button class="btn-table-call" onclick="event.stopPropagation(); window.initiateLeadClickToCall('${lead.phone_number || ''}', ${lead.lead_id})" style="background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; padding: 0.3rem 0.55rem; border-radius: 6px; font-size: 0.74rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 0.3rem; box-shadow: 0 2px 4px rgba(16, 185, 129, 0.25); transition: all 0.2s;" title="Click to Call via Acefone">
                        <i class="fas fa-phone-alt" style="font-size:0.68rem;"></i> Call
                    </button>
                </td>
            </tr>`;
        }).join('');

        // Render Pagination Controls below the table
        renderPaginationControls({
            totalLeads: data.totalLeads || 0,
            totalPages: data.totalPages || 1,
            currentPage: data.currentPage || 1,
            limit: data.limit || 100
        });

        // Bind Select All
        const selectAll = document.getElementById('selectAllLeads');
        if (selectAll) {
            const allChecked = leads.length > 0 && leads.every(lead => window.currentSelectedLeadIds && window.currentSelectedLeadIds.includes(lead.lead_id));
            selectAll.checked = allChecked;
            selectAll.onclick = (e) => selectAllLeadsToggle(e.target);
        }
        updateBulkActionsBar();

        // Restore scroll position by focusing/scrolling the clicked lead row into view
        if (window._lastClickedLeadId !== undefined) {
            const targetRow = document.getElementById(`lead-row-${window._lastClickedLeadId}`);
            delete window._lastClickedLeadId;
            if (targetRow) {
                setTimeout(() => {
                    targetRow.scrollIntoView({ block: 'center', behavior: 'instant' });
                    // Add a temporary highlight class so they can see which one they clicked!
                    targetRow.style.backgroundColor = '#ecfdf5'; // light emerald green
                    setTimeout(() => {
                        targetRow.style.transition = 'background-color 1s ease';
                        targetRow.style.backgroundColor = '';
                    }, 1500);
                }, 80);
            } else if (window._savedScrollY !== undefined) {
                const targetScroll = window._savedScrollY;
                delete window._savedScrollY;
                setTimeout(() => {
                    const scrollContainer = document.querySelector('.main-content');
                    if (scrollContainer) {
                        scrollContainer.scrollTop = targetScroll;
                    } else {
                        window.scrollTo({ top: targetScroll, behavior: 'instant' });
                    }
                }, 80);
            }
        }
    } catch (err) {
        console.error('[fetchAndRenderLeads Error]', err);
        tbody.innerHTML = '<tr><td colspan="10" class="empty-state">Failed to load leads.</td></tr>';
    }
}

// ─── Pagination Rendering and Handlers ───────────────────────
window.renderPaginationControls = function ({ totalLeads, totalPages, currentPage, limit }) {
    let pagContainer = document.getElementById('leadsPagination');
    if (!pagContainer) {
        pagContainer = document.createElement('div');
        pagContainer.id = 'leadsPagination';
        pagContainer.className = 'leads-pagination-bar';
        const wrapper = document.querySelector('.lead-table-scroll-wrapper');
        if (wrapper) {
            wrapper.parentNode.insertBefore(pagContainer, wrapper.nextSibling);
        }
    }

    if (totalLeads === 0) {
        pagContainer.innerHTML = '';
        pagContainer.style.display = 'none';
        return;
    }
    pagContainer.style.display = 'flex';

    // Calculate showing range
    const startRange = (currentPage - 1) * limit + 1;
    const endRange = Math.min(currentPage * limit, totalLeads);

    // Build page buttons
    let pageButtonsHtml = '';

    // Prev button
    pageButtonsHtml += `
        <button class="leads-pagination-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="changeLeadsPage(${currentPage - 1})">
            <i class="fa-solid fa-chevron-left"></i>
        </button>
    `;

    // Smart visible pages range
    const maxVisiblePages = 5;
    let startPage = Math.max(1, currentPage - 2);
    let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);

    if (endPage - startPage < maxVisiblePages - 1) {
        startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }

    if (startPage > 1) {
        pageButtonsHtml += `
            <button class="leads-pagination-btn" onclick="changeLeadsPage(1)">1</button>
        `;
        if (startPage > 2) {
            pageButtonsHtml += `<span style="padding: 0 0.25rem;">...</span>`;
        }
    }

    for (let p = startPage; p <= endPage; p++) {
        pageButtonsHtml += `
            <button class="leads-pagination-btn ${p === currentPage ? 'active' : ''}" onclick="changeLeadsPage(${p})">${p}</button>
        `;
    }

    if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
            pageButtonsHtml += `<span style="padding: 0 0.25rem;">...</span>`;
        }
        pageButtonsHtml += `
            <button class="leads-pagination-btn" onclick="changeLeadsPage(${totalPages})">${totalPages}</button>
        `;
    }

    // Next button
    pageButtonsHtml += `
        <button class="leads-pagination-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="changeLeadsPage(${currentPage + 1})">
            <i class="fa-solid fa-chevron-right"></i>
        </button>
    `;

    // Build limit selector
    const limitOptions = [10, 20, 30, 40, 50, 100, 200, 500];
    const isCustom = !limitOptions.includes(Number(limit));

    let limitSelectHtml = `
        <div class="leads-pagination-limit">
            <span>Rows per page:</span>
            <select id="leadsPaginationLimitSelect" name="leadsPaginationLimitSelect" class="leads-pagination-select" onchange="handleLeadsLimitSelectChange(this)">
    `;
    limitOptions.forEach(opt => {
        limitSelectHtml += `<option value="${opt}" ${!isCustom && opt === limit ? 'selected' : ''}>${opt}</option>`;
    });
    limitSelectHtml += `
                <option value="custom" ${isCustom ? 'selected' : ''}>Custom${isCustom ? ` (${limit})` : '...'}</option>
            </select>
            <div id="leadsCustomLimitBox" class="leads-pagination-custom-box" style="display: ${isCustom ? 'flex' : 'none'};">
                <input type="number" id="leadsCustomLimitInput" class="leads-pagination-custom-input" min="1" max="100" value="${isCustom ? limit : ''}" placeholder="1-100" title="Custom rows per page (max 100)" onkeydown="if(event.key==='Enter') applyLeadsCustomLimit();" />
                <button type="button" class="leads-pagination-custom-btn" onclick="applyLeadsCustomLimit()" title="Apply custom limit">Set</button>
            </div>
        </div>
    `;

    pagContainer.innerHTML = `
        <div class="leads-pagination-info">
            Showing <strong style="color: #1e293b;">${startRange}-${endRange}</strong> of <strong style="color: #1e293b;">${totalLeads}</strong> leads
        </div>
        <div class="leads-pagination-pages">
            ${pageButtonsHtml}
        </div>
        ${limitSelectHtml}
    `;
};

window.handleLeadsLimitSelectChange = function (selectEl) {
    const val = selectEl.value;
    const box = document.getElementById('leadsCustomLimitBox');
    const input = document.getElementById('leadsCustomLimitInput');
    if (val === 'custom') {
        if (box) box.style.display = 'flex';
        if (input) {
            input.focus();
            if (input.value) input.select();
        }
    } else {
        if (box) box.style.display = 'none';
        changeLeadsLimit(val);
    }
};

window.applyLeadsCustomLimit = function () {
    const input = document.getElementById('leadsCustomLimitInput');
    if (!input) return;
    let val = parseInt(input.value, 10);
    if (isNaN(val) || val < 1) {
        if (typeof showToast === 'function') {
            showToast('Please enter a valid number of rows (1-100)', 'error');
        } else {
            alert('Please enter a valid number of rows (1-100)');
        }
        return;
    }
    if (val > 100) {
        val = 100;
        input.value = 100;
        if (typeof showToast === 'function') {
            showToast('Custom rows per page is capped at 100', 'warning');
        } else {
            alert('Custom rows per page maximum limit is 100.');
        }
    }
    changeLeadsLimit(val);
};

window.changeLeadsPage = function (page) {
    initLeadList(window.currentBaseFilters, page);
};

window.changeLeadsLimit = function (limit) {
    let parsed = parseInt(limit, 10);
    if (isNaN(parsed) || parsed < 1) parsed = 10;
    localStorage.setItem('leadsPageSize', parsed);
    initLeadList(window.currentBaseFilters, 1);
};

// ─── Lead Selection Logic ─────────────────────────────────────
window.currentSelectedLeadIds = [];
window.selectedLeadsCache = {};

window.toggleLeadSelection = function (checkbox) {
    const id = parseInt(checkbox.getAttribute('data-id'));
    if (checkbox.checked) {
        if (!window.currentSelectedLeadIds.includes(id)) window.currentSelectedLeadIds.push(id);
        const leadObj = (window.currentLeadsList || []).find(l => l.lead_id === id);
        if (leadObj) window.selectedLeadsCache[id] = leadObj;
    } else {
        window.currentSelectedLeadIds = window.currentSelectedLeadIds.filter(lid => lid !== id);
        delete window.selectedLeadsCache[id];
    }
    updateBulkActionsBar();
};

window.selectAllLeadsToggle = function (masterCheckbox) {
    const checkboxes = document.querySelectorAll('.lead-checkbox');
    checkboxes.forEach(cb => {
        cb.checked = masterCheckbox.checked;
        const id = parseInt(cb.getAttribute('data-id'));
        if (cb.checked) {
            if (!window.currentSelectedLeadIds.includes(id)) window.currentSelectedLeadIds.push(id);
            const leadObj = (window.currentLeadsList || []).find(l => l.lead_id === id);
            if (leadObj) window.selectedLeadsCache[id] = leadObj;
        } else {
            window.currentSelectedLeadIds = window.currentSelectedLeadIds.filter(lid => lid !== id);
            delete window.selectedLeadsCache[id];
        }
    });
    updateBulkActionsBar();
};

window.updateBulkActionsBar = function () {
    const bar = document.getElementById('bulkActionsBar');
    const countEl = document.getElementById('selectedCount');
    if (!bar) return;

    const user = window.getCurrentUser();
    const role = (user.role || '').toLowerCase();
    const canManageBulk = ['admin', 'super-admin', 'sales', 'manager', 'sales_manager', 'telecaller_manager', 'whatsapp_manager', 'sales_executive'].includes(role) || role.includes('manager') || role.includes('admin') || role.includes('sales') || !!user.is_manager;

    if (window.currentSelectedLeadIds.length > 0 && canManageBulk) {
        bar.style.display = 'flex';
        if (countEl) countEl.textContent = `${window.currentSelectedLeadIds.length} Selected`;
    } else {
        bar.style.display = 'none';
        const selectAll = document.getElementById('selectAllLeads');
        if (selectAll) selectAll.checked = false;
    }
};

window.clearSelection = function () {
    window.currentSelectedLeadIds = [];
    window.selectedLeadsCache = {};
    document.querySelectorAll('.lead-checkbox').forEach(cb => cb.checked = false);
    const selectAll = document.getElementById('selectAllLeads');
    if (selectAll) selectAll.checked = false;
    updateBulkActionsBar();
};

// ─── Manual Bulk Assignment ──────────────────────────────────
window.openBulkAssignModal = async function () {
    if (!window.currentSelectedLeadIds || window.currentSelectedLeadIds.length === 0) {
        return window.showAlert("No Selection", "Please select at least one lead.", "info");
    }

    const selectedLeads = (window.currentLeadsList || []).filter(l => window.currentSelectedLeadIds.includes(l.lead_id));
    const alreadyAssigned = selectedLeads.filter(l => l.assigned_to && l.assigned_to_name && l.assigned_to_name.toLowerCase() !== 'unassigned');

    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/users/sales`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const allUsers = await response.json();
        const users = allUsers.filter(u => u.role_name && (u.role_name.includes('executive') || u.role_name.includes('sales') || u.role_name.includes('manager') || u.role_name.includes('telecaller') || u.role_name.includes('dealer') || u.role_name === 'viewer' || u.role_name === 'sales'));

        let warningHtml = '';
        if (alreadyAssigned.length > 0) {
            const listItems = alreadyAssigned.map(l =>
                `<li style="margin-bottom: 4px;">• <strong>${l.customer_name || 'Lead'}</strong> (${l.phone_number || '-'}) is already assigned to <strong>${l.assigned_to_name}</strong></li>`
            ).join('');

            warningHtml = `
                <div style="margin-bottom: 1.25rem; padding: 0.85rem 1rem; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 10px; font-size: 0.85rem; color: #9a3412;">
                    <div style="display: flex; align-items: center; gap: 0.5rem; font-weight: 700; font-size: 0.875rem; margin-bottom: 0.4rem; color: #c2410c;">
                        <i class="fas fa-exclamation-triangle" style="font-size: 1rem;"></i> Warning: ${alreadyAssigned.length} selected lead(s) are already assigned!
                    </div>
                    <ul style="list-style: none; margin: 0; padding: 0; line-height: 1.4;">
                        ${listItems}
                    </ul>
                    <div style="margin-top: 0.5rem; font-size: 0.8rem; font-weight: 600; color: #c2410c;">
                        Check before re-assigning to avoid duplicate assignments.
                    </div>
                </div>
            `;
        }

        const content = `
            <div style="padding: 1.25rem; background: #fff;">
                <div style="margin-bottom: 1.25rem; padding: 0.85rem 1rem; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; display: flex; align-items: center; gap: 0.75rem;">
                    <i class="fas fa-users-gear" style="color: #16a34a; font-size: 1.2rem;"></i>
                    <p style="margin: 0; color: #166534; font-weight: 600;">Assigning ${window.currentSelectedLeadIds.length} selected lead(s)</p>
                </div>

                ${warningHtml}

                <div class="form-group" style="margin-bottom: 1.5rem; position: relative;">
                    <label for="bulkStaffSearchInput" style="display: block; margin-bottom: 0.5rem; color: #475569; font-weight: 700; font-size: 0.85rem;">SELECT TEAM MEMBER</label>
                    <div style="position: relative;">
                        <i class="fas fa-search" style="position: absolute; left: 0.85rem; top: 50%; transform: translateY(-50%); color: #94a3b8; font-size: 0.85rem; pointer-events: none;"></i>
                        <input type="text" id="bulkStaffSearchInput" autocomplete="off" placeholder="Type staff name or language to search..." oninput="window.filterBulkStaffSearch()" style="width: 100%; border: 1px solid #cbd5e1; padding: 0.6rem 2.2rem 0.6rem 2.25rem; border-radius: 8px; font-size: 0.9rem; outline: none;">
                        <button type="button" id="bulkStaffSearchClear" onclick="window.clearBulkStaffSearch()" style="display: none; position: absolute; right: 0.6rem; top: 50%; transform: translateY(-50%); background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 1.1rem; line-height: 1;">&times;</button>
                    </div>
                    <input type="hidden" id="bulkStaffSelect" value="">
                    <div id="bulkStaffSearchResults" style="display: none; position: absolute; left: 0; right: 0; top: 100%; margin-top: 4px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; box-shadow: 0 10px 25px rgba(0,0,0,0.12); max-height: 220px; overflow-y: auto; z-index: 100;"></div>
                </div>

                <div style="display: flex; gap: 0.75rem;">
                    <button onclick="performBulkAssign()" class="btn" style="flex: 2; height: 44px; background: #059669; color: white; display: flex; align-items: center; justify-content: center; gap: 0.5rem; font-weight: 700; border-radius: 8px;">
                        <i class="fas fa-check-circle"></i> Confirm Assignment
                    </button>
                    <button onclick="window.hideModal()" class="btn btn-outline" style="flex: 1; height: 44px; font-weight: 600; border-radius: 8px;">Cancel</button>
                </div>
            </div>
        `;
        window._bulkAssignUsersList = users;
        window.showModal({ title: 'Manual Multi-Assignment', content, hideFooter: true });
    } catch (err) {
        window.showAlert("Error", "Failed to load staff list. Please try again.", "error");
    }
};

window.filterBulkStaffSearch = function () {
    const input = document.getElementById('bulkStaffSearchInput');
    const resultsEl = document.getElementById('bulkStaffSearchResults');
    const clearBtn = document.getElementById('bulkStaffSearchClear');
    const hiddenEl = document.getElementById('bulkStaffSelect');
    if (!input || !resultsEl) return;

    const q = (input.value || '').trim().toLowerCase();
    if (clearBtn) clearBtn.style.display = q ? 'block' : 'none';
    if (hiddenEl) hiddenEl.value = '';

    if (!q) {
        resultsEl.style.display = 'none';
        resultsEl.innerHTML = '';
        return;
    }

    const matches = (window._bulkAssignUsersList || []).filter(u => {
        const name = (u.name || '').toLowerCase();
        const lang = (u.language || 'General').toLowerCase();
        return name.includes(q) || lang.includes(q);
    });

    if (!matches.length) {
        resultsEl.innerHTML = '<div style="padding: 0.75rem 1rem; color: #94a3b8; font-size: 0.85rem; text-align: center;">No matching staff found.</div>';
    } else {
        resultsEl.innerHTML = matches.map(u => `
            <div onclick="window.selectBulkStaff('${u.user_id}', '${(u.name || '').replace(/'/g, "\\'")} — ${(u.language || 'General').replace(/'/g, "\\'")}')" style="padding: 0.65rem 0.9rem; cursor: pointer; border-bottom: 1px solid #f1f5f9; font-size: 0.88rem; color: #0f172a;" onmouseover="this.style.background='#f0fdf4'" onmouseout="this.style.background='#ffffff'">
                <strong>${u.name}</strong> <span style="color: #64748b;">— ${u.language || 'General'}</span>
            </div>
        `).join('');
    }
    resultsEl.style.display = 'block';
};

window.selectBulkStaff = function (userId, label) {
    const input = document.getElementById('bulkStaffSearchInput');
    const resultsEl = document.getElementById('bulkStaffSearchResults');
    const clearBtn = document.getElementById('bulkStaffSearchClear');
    const hiddenEl = document.getElementById('bulkStaffSelect');
    if (hiddenEl) hiddenEl.value = userId;
    if (input) input.value = label;
    if (clearBtn) clearBtn.style.display = 'block';
    if (resultsEl) resultsEl.style.display = 'none';
};

window.clearBulkStaffSearch = function () {
    const input = document.getElementById('bulkStaffSearchInput');
    const resultsEl = document.getElementById('bulkStaffSearchResults');
    const clearBtn = document.getElementById('bulkStaffSearchClear');
    const hiddenEl = document.getElementById('bulkStaffSelect');
    if (hiddenEl) hiddenEl.value = '';
    if (input) {
        input.value = '';
        input.focus();
    }
    if (clearBtn) clearBtn.style.display = 'none';
    if (resultsEl) resultsEl.style.display = 'none';
};

window.autoAssignSelected = async function () {
    if (!window.currentSelectedLeadIds || window.currentSelectedLeadIds.length === 0) return window.showAlert("No Selection", "Please select at least one lead.", "info");

    const selectedLeads = (window.currentLeadsList || []).filter(l => window.currentSelectedLeadIds.includes(l.lead_id));
    const alreadyAssigned = selectedLeads.filter(l => l.assigned_to && l.assigned_to_name && l.assigned_to_name.toLowerCase() !== 'unassigned');

    let confirmMsg = `Are you sure you want to let the system auto-assign these ${window.currentSelectedLeadIds.length} lead(s) based on language?`;
    if (alreadyAssigned.length > 0) {
        const details = alreadyAssigned.map(l => `• ${l.customer_name || 'Lead'} (${l.phone_number || '-'}) is already assigned to ${l.assigned_to_name}`).join('\n');
        confirmMsg = `Notice: ${alreadyAssigned.length} selected lead(s) are ALREADY ASSIGNED:\n\n${details}\n\nDo you still want to re-assign them?`;
    }

    if (!confirm(confirmMsg)) return;

    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/leads/auto-assign`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ leadIds: window.currentSelectedLeadIds })
        });

        if (response.ok) {
            const result = await response.json();
            window.currentSelectedLeadIds = [];
            if (typeof clearSelection === 'function') clearSelection();
            const currentSearch = document.getElementById('leadSearch')?.value.trim() || '';
            updateLeadStats(currentSearch);
            initLeadList(window.currentBaseFilters || {});
            window.showAlert("Success", `Auto-assignment complete: ${result.count} leads assigned.`, "success");
        } else {
            const err = await response.json();
            window.showAlert("Error", `Auto-assign failed: ${err.message}`, "error");
        }
    } catch (err) {
        window.showAlert("Network Error", "Network error during auto-assignment.", "error");
    }
};

window.performBulkAssign = async function () {
    const staffId = document.getElementById('bulkStaffSelect').value;
    if (!staffId) return alert('Please select a staff member.');

    const selectedLeads = (window.currentLeadsList || []).filter(l => (window.currentSelectedLeadIds || []).includes(l.lead_id));
    const alreadyAssigned = selectedLeads.filter(l => l.assigned_to && l.assigned_to_name && l.assigned_to_name.toLowerCase() !== 'unassigned');

    if (alreadyAssigned.length > 0) {
        const details = alreadyAssigned.map(l => `• ${l.customer_name || 'Lead'} (${l.phone_number || '-'}) is currently assigned to ${l.assigned_to_name}`).join('\n');
        if (!confirm(`Warning: ${alreadyAssigned.length} of the selected lead(s) are already assigned:\n\n${details}\n\nDo you still want to re-assign them?`)) {
            return;
        }
    }

    const token = localStorage.getItem('token');
    const btn = document.querySelector('#globalModal .btn');
    const originalText = btn ? btn.textContent : 'Assign';
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Assigning...';
    }

    try {
        const response = await fetch(`${API_URL}/leads/bulk-assign`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                leadIds: window.currentSelectedLeadIds,
                staffId: staffId
            })
        });

        if (response.ok) {
            window.currentSelectedLeadIds = [];
            if (typeof clearSelection === 'function') clearSelection();
            window.hideModal();
            const currentSearch = document.getElementById('leadSearch')?.value.trim() || '';
            updateLeadStats(currentSearch);
            initLeadList(window.currentBaseFilters || {});
            window.showAlert("Success", "Leads assigned successfully!", "success");
        } else {
            const err = await response.json();
            alert(`Error: ${err.message}`);
        }
    } catch (err) {
        alert('Failed to connect to server.');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = originalText;
        }
    }
};

window.bulkUnassignLeads = async function () {
    if (!window.currentSelectedLeadIds || window.currentSelectedLeadIds.length === 0) {
        return window.showAlert("No Selection", "Please select at least one lead.", "info");
    }

    if (!confirm(`Are you sure you want to unassign the selected ${window.currentSelectedLeadIds.length} leads?`)) {
        return;
    }

    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/leads/bulk-unassign`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                leadIds: window.currentSelectedLeadIds
            })
        });

        if (response.ok) {
            const result = await response.json();
            window.currentSelectedLeadIds = [];
            if (typeof clearSelection === 'function') clearSelection();
            const currentSearch = document.getElementById('leadSearch')?.value.trim() || '';
            updateLeadStats(currentSearch);
            initLeadList(window.currentBaseFilters || {});
            window.showAlert("Success", `Successfully unassigned ${result.count} leads.`, "success");
        } else {
            const err = await response.json();
            window.showAlert("Error", `Failed to unassign leads: ${err.message}`, "error");
        }
    } catch (err) {
        console.error('Bulk unassign error:', err);
        window.showAlert("Error", "Failed to connect to server.", "error");
    }
};



// ─── Lead Detail View ─────────────────────────────────────────
async function viewLeadDetails(leadId) {
    // Save scroll position of the .main-content scrollable container and last clicked lead ID before loading details
    const scrollContainer = document.querySelector('.main-content');
    window._savedScrollY = scrollContainer ? scrollContainer.scrollTop : (window.scrollY || window.pageYOffset);
    window._lastClickedLeadId = leadId;

    if (window.currentViewingLeadId !== leadId) {
        window.timelineShowAll = false;
        window.historyShowAll = false;
    }
    window.currentViewingLeadId = leadId;
    const contentArea = document.getElementById('lead-content-area');
    if (contentArea) {
        await loadComponent(contentArea, `${window.ROOT_PATH}components/lead-details.html`, async () => {
            await populateLeadDetails(leadId);
            const container = document.querySelector('.main-content');
            if (container) {
                container.scrollTop = 0;
            } else {
                window.scrollTo({ top: 0, behavior: 'instant' });
            }
        });
    }
}

async function populateLeadDetails(leadId) {
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/leads/${leadId}`, { headers: { 'Authorization': `Bearer ${token}` } });
        if (response.ok) {
            const lead = await response.json();
            window.currentLeadData = lead; // Store globally for decision engine

            const detailUser = window.getCurrentUser ? window.getCurrentUser() : {};
            const detailUserRole = (detailUser.role || '').toLowerCase();
            const isTelecallerDetail = detailUserRole === 'telecaller' || detailUserRole === 'telecaller_executive' || (detailUserRole.includes('telecaller') && !detailUserRole.includes('manager'));
            const detailRawStatus = (lead.status || '').toLowerCase();
            const detailHasAssignee = Boolean(lead.assigned_to || (lead.assigned_to_name && lead.assigned_to_name !== 'Unassigned' && lead.assigned_to_name !== 'null') || (lead.assigned_staff && lead.assigned_staff !== 'Unassigned') || detailRawStatus === 'assigned');
            const detailIsFresh = detailRawStatus === 'new' || detailRawStatus === 'assigned' || !detailRawStatus;

            let saleStatusDisplay = 'New';
            if (isTelecallerDetail) {
                saleStatusDisplay = detailIsFresh ? 'New' : (lead.status || 'New');
            } else {
                if (detailHasAssignee) {
                    saleStatusDisplay = detailIsFresh ? 'Assigned' : (lead.status || 'Assigned');
                } else {
                    saleStatusDisplay = detailIsFresh ? 'New' : (lead.status || 'New');
                }
            }

            // ── Primary Field Mapping ──
            const fields = {
                leadDetailName: lead.customer_name,
                leadDetailPhone: lead.phone_number,
                leadDetailAddress: lead.address || (lead.blade_delivery && lead.blade_delivery.delivery_address) || '-',
                leadDetailVillage: lead.village || lead.city || '-',
                leadDetailTaluk: lead.taluk || lead.sub_district || '-',
                leadDetailState: lead.state,
                leadDetailDistrict: lead.district || '-',
                leadDetailPincode: lead.pincode || (lead.blade_delivery && lead.blade_delivery.pincode) || '-',
                leadDetailLanguage: lead.language || 'EN',
                leadDetailLanguageInfo: lead.language || 'English',
                leadDetailAssigned: lead.assigned_to_name || 'Unassigned',
                leadDetailAssignedId: lead.assigned_to || '',
                topCustomerNameDisplay: lead.first_message || lead.customer_name || (lead.phone_number ? `Lead (${lead.phone_number})` : 'Lead Details'),
                leadDetailSaleStatus: saleStatusDisplay,
                leadDetailStatusSelect: lead.status || 'new',
                leadDetailStatusSelect: lead.status || 'new',
                leadDetailScoreSelect: lead.score || 'cold',
                leadDetailCrop: lead.current_crop || '-',
                leadDetailAcreage: lead.acreage || '-',
                leadDetailFeedback: lead.feedback || '-',
                leadDetailAttempt: lead.call_count || '0',

                // Edit Inputs mapping
                editName: lead.customer_name,
                phone_number: lead.phone_number,
                editPhone: lead.phone_number,
                editAddress: lead.address || (lead.blade_delivery && lead.blade_delivery.delivery_address) || '',
                editVillage: lead.village || lead.city || '',
                editTaluk: lead.taluk || lead.sub_district || '',
                editState: lead.state,
                editDistrict: lead.district,
                editPincode: lead.pincode || (lead.blade_delivery && lead.blade_delivery.pincode) || '',
                editLanguage: lead.language || 'EN',
                editCrop: lead.current_crop,
                editAcreage: lead.acreage,
                editInterest: lead.interests ? lead.interests.map(i => i.product_name).join(', ') : '',
                editSaleStatus: lead.status,
                editFeedback: lead.feedback
            };

            Object.entries(fields).forEach(([id, val]) => {
                const el = document.getElementById(id);
                if (el) {
                    if (el.tagName === 'INPUT' || el.tagName === 'SELECT') el.value = val || '';
                    else el.textContent = val || '-';
                }
            });

            // Preferred Contact Time Slot badge & edit select
            const timeSlotContainer = document.getElementById('leadDetailTimeSlot');
            if (timeSlotContainer) {
                const rawSlot = lead.preferred_time_slot || '';
                if (rawSlot.includes('09:30')) {
                    timeSlotContainer.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;background:#e0f2fe;color:#0369a1;border:1px solid #7dd3fc;padding:4px 10px;border-radius:6px;font-size:0.82rem;font-weight:700;"><i class="fas fa-sun" style="color:#0284c7;"></i> 09:30 - 12:00 PM (Morning)</span>`;
                } else if (rawSlot.includes('12:00')) {
                    timeSlotContainer.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;background:#fef3c7;color:#b45309;border:1px solid #fde68a;padding:4px 10px;border-radius:6px;font-size:0.82rem;font-weight:700;"><i class="fas fa-clock" style="color:#d97706;"></i> 12:00 - 03:00 PM (Afternoon)</span>`;
                } else if (rawSlot.includes('03:00') || rawSlot.includes('3:00')) {
                    timeSlotContainer.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;background:#ede9fe;color:#6d28d9;border:1px solid #c4b5fd;padding:4px 10px;border-radius:6px;font-size:0.82rem;font-weight:700;"><i class="fas fa-moon" style="color:#7c3aed;"></i> 03:00 - 06:00 PM (Evening)</span>`;
                } else {
                    timeSlotContainer.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;background:#f1f5f9;color:#64748b;border:1px solid #e2e8f0;padding:4px 10px;border-radius:6px;font-size:0.82rem;font-weight:600;"><i class="fas fa-phone-volume" style="color:#94a3b8;"></i> Anytime / Not Set</span>`;
                }
            }
            const editTimeSlotEl = document.getElementById('editTimeSlot');
            if (editTimeSlotEl) {
                editTimeSlotEl.value = lead.preferred_time_slot || '';
            }

            const assignedByWrapper = document.getElementById('leadDetailAssignedByWrapper');
            const assignedByEl = document.getElementById('leadDetailAssignedBy');
            if (assignedByWrapper && assignedByEl) {
                if (detailHasAssignee) {
                    assignedByEl.textContent = lead.assigned_by_name || 'System';
                    assignedByWrapper.style.display = 'inline-flex';
                } else {
                    assignedByWrapper.style.display = 'none';
                }
            }

            // Style and set Campaign Tag
            const tagEl = document.getElementById('leadCampaignTag');
            if (tagEl) {
                if (lead.campaign_name) {
                    tagEl.textContent = lead.campaign_name;
                    tagEl.style.background = '#e0f2fe';
                    tagEl.style.color = '#0369a1';
                    tagEl.style.border = '1px solid #bae6fd';
                } else {
                    tagEl.textContent = lead.source || 'Direct Lead';
                    tagEl.style.background = '#f1f5f9';
                    tagEl.style.color = '#475569';
                    tagEl.style.border = '1px solid #e2e8f0';
                }
            }

            // ── Order Visibility ──
            const orderFields = document.querySelectorAll('.order-only');
            const nonOrderFields = document.querySelectorAll('.non-order-fields');

            if (lead.order) {
                orderFields.forEach(el => el.style.display = 'block');
                nonOrderFields.forEach(el => el.style.display = 'none');

                const pEl = document.getElementById('leadDetailProducts');
                const aEl = document.getElementById('leadDetailAmount');
                const adEl = document.getElementById('leadDetailAdvance');
                const dEl = document.getElementById('leadDetailDue');

                if (pEl) pEl.textContent = lead.order.items_summary || 'Products Mapped';
                if (aEl) aEl.textContent = `₹${parseFloat(lead.order.total_amount).toLocaleString()}`;
                if (adEl) adEl.textContent = `₹${parseFloat(lead.order.advance_amount).toLocaleString()}`;
                if (dEl) dEl.textContent = `₹${parseFloat(lead.order.balance_amount).toLocaleString()}`;
            } else {
                orderFields.forEach(el => el.style.display = 'none');
                nonOrderFields.forEach(el => el.style.display = 'block');
            }

            // ── Interest Badges ──
            const interestContainer = document.getElementById('leadDetailInterest');
            if (interestContainer && lead.interests) {
                interestContainer.innerHTML = lead.interests.map(i => `<span class="badge-pill">${i.product_name}</span>`).join('') || '-';
            }

            // ── Follow-up Card ──
            const fDate = document.getElementById('leadDetailFollowupDate');
            const fAction = document.getElementById('leadDetailFollowupAction');
            if (lead.next_followup_date || lead.next_followup) {
                const followupDate = lead.next_followup_date || (lead.next_followup ? lead.next_followup.followup_date : null);
                const dateObj = new Date(followupDate);
                if (fDate) fDate.textContent = dateObj.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
                if (fAction) fAction.textContent = (lead.next_followup && lead.next_followup.remarks) ? lead.next_followup.remarks : "Scheduled call";
            } else {
                if (fDate) fDate.textContent = "No Schedule";
                if (fAction) fAction.textContent = "No pending action";
            }

            // ── Initials ──
            const avatar = document.getElementById('assigneeAvatar');
            if (avatar) {
                const nameStr = lead.assigned_to_name || '?';
                avatar.textContent = nameStr.charAt(0).toUpperCase();
            }
            // ── WhatsApp Button ──
            const waBtn = document.getElementById('whatsappBtn');
            if (waBtn && lead.phone_number) {
                // Link to our internal WhatsApp module with deep linking
                waBtn.href = `${window.ROOT_PATH}modules/whatsapp/whatsapp.html?phone=${lead.phone_number}`;
                waBtn.target = '_self'; // Open in same window/tab
                waBtn.onclick = null; // Remove any old handlers
            }

            // ── Global Lead Click-to-Call Handler ──
            window.initiateLeadClickToCall = async function (customPhone, customLeadId) {
                const leadData = window.currentLeadData || {};
                const leadId = customLeadId || leadData.lead_id || null;
                const phoneEl = document.getElementById('leadDetailPhone');
                const destinationPhone = customPhone || (phoneEl ? phoneEl.textContent.trim() : '') || leadData.phone_number;

                if (!destinationPhone || destinationPhone === '-' || destinationPhone === 'Loading...') {
                    if (window.showAlert) window.showAlert('Missing Phone Number', 'No valid farmer phone number found.', 'error');
                    else alert('No valid farmer phone number found.');
                    return;
                }

                // Visual loading state on call buttons
                const btnHeader = document.getElementById('callFarmerBtn');
                const btnInline = document.getElementById('callFarmerInlineBtn');
                const origHeaderHtml = btnHeader ? btnHeader.innerHTML : '';
                const origInlineHtml = btnInline ? btnInline.innerHTML : '';

                if (btnHeader) {
                    btnHeader.disabled = true;
                    btnHeader.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Dialing...';
                }
                if (btnInline) {
                    btnInline.disabled = true;
                    btnInline.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Calling...';
                }

                try {
                    const token = localStorage.getItem('token');
                    const res = await fetch(`${API_URL}/telephony/click-to-call`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({
                            lead_id: leadId,
                            destination_phone: destinationPhone
                        })
                    });

                    const data = await res.json();

                    if (data.success) {
                        const messageText = data.message || `📞 Acefone is ringing your agent extension/mobile now! Once answered, it will connect to ${destinationPhone}.`;
                        if (window.showAlert) {
                            window.showAlert('Click-to-Call Initiated! 📞', messageText, 'success');
                        } else {
                            alert(`📞 Click-to-Call Initiated!\n\n${messageText}`);
                        }
                        if (data.call_id) {
                            window.monitorCallStatus(data.call_id, destinationPhone);
                        }
                    } else {
                        const errMsg = data.error || 'Failed to initiate click to call.';
                        if (window.showAlert) {
                            window.showAlert('Call Failed ❌', errMsg, 'error');
                        } else {
                            alert(`❌ Call Failed: ${errMsg}`);
                        }
                    }
                } catch (err) {
                    console.error("Click to call error:", err);
                    if (window.showAlert) {
                        window.showAlert('Network Error', err.message, 'error');
                    } else {
                        alert(`❌ Network Error: ${err.message}`);
                    }
                } finally {
                    if (btnHeader) {
                        btnHeader.disabled = false;
                        btnHeader.innerHTML = origHeaderHtml;
                    }
                    if (btnInline) {
                        btnInline.disabled = false;
                        btnInline.innerHTML = origInlineHtml;
                    }
                }
            };

            // ── Purchase History ──
            const historyContainer = document.getElementById('purchaseHistoryContainer');
            if (historyContainer) {
                if (!window.historyShowAll) window.historyShowAll = false; // Initialize if not set

                if (lead.order_history && lead.order_history.length > 0) {
                    const originalHistoryCount = lead.order_history.length;
                    let displayHistory = lead.order_history;
                    const historyLimit = 3;

                    if (!window.historyShowAll && originalHistoryCount > historyLimit) {
                        displayHistory = lead.order_history.slice(0, historyLimit);
                    }

                    let historyHtml = displayHistory.map(order => `
                        <div class="history-item" style="padding: 1rem; border-bottom: 1px solid #f1f5f9; display: flex; justify-content: space-between; align-items: start;">
                            <div style="flex: 1;">
                                <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;">
                                    <span style="font-weight: 700; color: #1e293b;">${order.items_summary || 'Products'}</span>
                                    <span class="badge" style="background: ${order.order_status === 'delivered' ? '#dcfce7' : '#fef9c3'}; color: ${order.order_status === 'delivered' ? '#166534' : '#854d0e'}; font-size: 0.65rem;">${(order.order_status || 'Draft').toUpperCase()}</span>
                                </div>
                                <div style="font-size: 0.75rem; color: #64748b;">
                                     <i class="far fa-calendar-alt"></i> ${new Date(order.created_at).toLocaleDateString()} &bull; Order ID: ${window.formatOrderId(order.order_id, order.created_at)}
                                </div>
                            </div>
                            <div style="text-align: right;">
                                <div style="font-weight: 800; color: #1e293b;">₹${parseFloat(order.total_amount).toLocaleString()}</div>
                                <div style="font-size: 0.7rem; color: #10b981;">Paid: ₹${parseFloat(order.advance_amount).toLocaleString()}</div>
                            </div>
                        </div>
                    `).join('');

                    if (originalHistoryCount > historyLimit) {
                        if (!window.historyShowAll) {
                            historyHtml += `
                                <div style="text-align: center; margin-top: 1rem;">
                                    <button onclick="viewFullHistory()" class="btn-text" style="color: var(--primary-color); font-weight: 700; font-size: 0.8125rem; background: none; border: none; cursor: pointer; width: 100%;">
                                        View All Orders (${originalHistoryCount})
                                    </button>
                                </div>
                            `;
                        } else {
                            historyHtml += `
                                <div style="text-align: center; margin-top: 1rem;">
                                    <button onclick="collapseHistory()" class="btn-text" style="color: #94a3b8; font-weight: 700; font-size: 0.8125rem; background: none; border: none; cursor: pointer; width: 100%;">
                                        Show Less
                                    </button>
                                </div>
                            `;
                        }
                    }
                    historyContainer.innerHTML = historyHtml;
                } else {
                    historyContainer.innerHTML = '<p class="text-muted text-center py-4">No previous orders found for this customer.</p>';
                }
            }

            // ── Load Timeline ──
            await loadLeadTimeline(leadId);

            // ── Render Chatbot Summary Card ──
            renderChatbotSummaryCard(lead.chatbot_summary);

            // ── Render Blade Protector Delivery Details Card ──
            renderBladeDeliveryCard(lead.blade_delivery, lead);

            // ── Render Payment Proofs Card ──
            if (typeof renderLeadPaymentProofsCard === 'function') {
                renderLeadPaymentProofsCard(lead.payment_proofs || []);
            }

            // ── Hide Change Assignee for Telecaller Role ──
            const user = window.getCurrentUser();
            const role = (user.role || '').toLowerCase();
            const changeAssigneeBtn = document.getElementById('changeAssigneeBtn');
            if (changeAssigneeBtn) {
                if (role.includes('telecaller')) {
                    changeAssigneeBtn.style.display = 'none';
                } else {
                    changeAssigneeBtn.style.display = '';
                }
            }
        }
    } catch (err) { console.error('Lead detail error:', err); }
}

// ─── Payment Proofs Card & Lightbox ────────────────────────────────
window.openPaymentProofLightbox = function (imgUrl) {
    let modal = document.getElementById('payment-proof-lightbox');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'payment-proof-lightbox';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.85);display:flex;align-items:center;justify-content:center;padding:20px;cursor:zoom-out;';
    modal.onclick = () => modal.remove();
    modal.innerHTML = `
        <div style="position:relative;max-width:92vw;max-height:90vh;display:flex;flex-direction:column;align-items:center;" onclick="event.stopPropagation()">
            <button onclick="document.getElementById('payment-proof-lightbox').remove()" style="position:absolute;top:-14px;right:-14px;width:34px;height:34px;border-radius:50%;border:none;background:#fff;color:#0f172a;font-size:16px;font-weight:800;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.3);">✕</button>
            <img src="${imgUrl}" alt="Payment Proof" style="max-width:90vw;max-height:86vh;border-radius:12px;box-shadow:0 20px 50px rgba(0,0,0,0.45);object-fit:contain;background:#fff;">
        </div>`;
    document.body.appendChild(modal);
};

function renderLeadPaymentProofsCard(proofs) {
    const existing = document.getElementById('lead-payment-proofs-card');
    if (existing) existing.remove();
    const list = Array.isArray(proofs) ? proofs : [];

    const chatbotContainer = document.getElementById('chatbotSummaryContainer');
    const anchor =
        document.getElementById('bladeDeliveryCard') ||
        (chatbotContainer ? chatbotContainer.parentElement : null);
    if (!anchor || !anchor.parentElement) return;

    const baseUrl = (window.API_URL || '').replace(/\/api\/?$/, '');
    const rows = list.length === 0
        ? '<tr><td colspan="5" style="padding:12px;text-align:center;color:#94a3b8;font-size:12px;">No payment proofs marked yet.</td></tr>'
        : list.map(p => {
            const imgUrl = p.screenshot_url
                ? (p.screenshot_url.startsWith('http') ? p.screenshot_url : `${baseUrl}/api/media/${encodeURIComponent(p.screenshot_url)}`)
                : '';
            const dateStr = p.created_at ? new Date(p.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
            const statusColor = (p.status || '').toLowerCase() === 'verified' ? '#16a34a' : '#ea580c';
            const statusBg = (p.status || '').toLowerCase() === 'verified' ? '#dcfce7' : '#ffedd5';
            return `
                <tr style="border-bottom:1px solid #f1f5f9;">
                    <td style="padding:8px 6px;">
                        ${imgUrl ? `<img src="${imgUrl}" onclick="window.openPaymentProofLightbox('${imgUrl}')" title="Click to view full screenshot" style="width:42px;height:42px;object-fit:cover;border-radius:8px;border:1.5px solid #f97316;cursor:zoom-in;">` : '<span style="color:#94a3b8;">-</span>'}
                    </td>
                    <td style="padding:8px 6px;font-size:12px;color:#475569;">${dateStr}</td>
                    <td style="padding:8px 6px;font-family:monospace;font-size:12px;font-weight:700;color:#0f172a;">${p.utr_number || 'N/A'}</td>
                    <td style="padding:8px 6px;font-weight:800;color:#059669;">₹${Number(p.amount || 0).toLocaleString()}</td>
                    <td style="padding:8px 6px;">
                        <span style="background:${statusBg};color:${statusColor};padding:2px 8px;border-radius:12px;font-size:11px;font-weight:700;text-transform:uppercase;">${p.status || 'pending'}</span>
                    </td>
                </tr>`;
        }).join('');

    const card = document.createElement('div');
    card.id = 'lead-payment-proofs-card';
    card.className = 'detail-card';
    card.style.cssText = 'margin-top:16px;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px;';
    card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span style="font-size:13px;font-weight:800;color:#0f172a;"><i class="fas fa-receipt" style="color:#f97316;margin-right:6px;"></i>PAYMENT PROOFS (${list.length})</span>
        </div>
        <div style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left;">
                <thead>
                    <tr style="border-bottom:1px solid #e2e8f0;color:#64748b;font-size:11px;text-transform:uppercase;">
                        <th style="padding:6px;">Proof</th>
                        <th style="padding:6px;">Date</th>
                        <th style="padding:6px;">UTR #</th>
                        <th style="padding:6px;">Amount</th>
                        <th style="padding:6px;">Status</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        </div>`;
    anchor.parentElement.insertBefore(card, anchor.nextSibling);
}

// ─── Chatbot Summary Renderer ────────────────────────────────────
function renderChatbotSummaryCard(chatbotSummary) {
    const badgeEl = document.getElementById('chatbotPriorityBadge');
    const containerEl = document.getElementById('chatbotSummaryContainer');
    if (!containerEl) return;

    if (!chatbotSummary || !chatbotSummary.steps || chatbotSummary.steps.length === 0) {
        if (badgeEl) badgeEl.style.display = 'none';
        containerEl.innerHTML = `
            <div style="text-align: center; padding: 1.25rem 0.75rem; background: #f8fafc; border-radius: 0.75rem; border: 1px dashed #cbd5e1;">
                <i class="fab fa-whatsapp" style="font-size: 1.75rem; color: #94a3b8; margin-bottom: 0.5rem; display: block;"></i>
                <p style="font-size: 0.8125rem; color: #64748b; font-weight: 600; margin: 0;">No Chatbot Activity</p>
                <p style="font-size: 0.75rem; color: #94a3b8; margin: 0.25rem 0 0 0;">This customer hasn't completed any WhatsApp bot questions yet.</p>
            </div>
        `;
        return;
    }

    // Render Priority Badge
    if (badgeEl) {
        badgeEl.style.display = 'inline-flex';
        badgeEl.textContent = chatbotSummary.priority_label;
        badgeEl.style.padding = '0.2rem 0.6rem';
        badgeEl.style.borderRadius = '9999px';
        badgeEl.style.fontSize = '0.7rem';
        badgeEl.style.fontWeight = '700';
        badgeEl.style.fontFamily = "'Outfit', sans-serif";

        if (chatbotSummary.priority_level === 'qualified') {
            badgeEl.style.background = '#dcfce7';
            badgeEl.style.color = '#15803d';
            badgeEl.style.border = '1px solid #bbf7d0';
        } else if (chatbotSummary.priority_level === 'medium') {
            badgeEl.style.background = '#fef3c7';
            badgeEl.style.color = '#b45309';
            badgeEl.style.border = '1px solid #fde68a';
        } else {
            badgeEl.style.background = '#f1f5f9';
            badgeEl.style.color = '#64748b';
            badgeEl.style.border = '1px solid #e2e8f0';
        }
    }

    // Progress Bar
    const pct = chatbotSummary.completion_percentage || 0;
    const answered = chatbotSummary.answered_questions || 0;
    const total = chatbotSummary.total_questions || 5;

    let html = `
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 0.75rem; padding: 0.85rem 1rem; margin-bottom: 1rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; font-size: 0.75rem; font-weight: 700; color: #475569;">
                <span>STAGE PROGRESS</span>
                <span style="color: #0284c7;">${answered} / ${total} Questions (${pct}%)</span>
            </div>
            <div style="width: 100%; height: 8px; background: #e2e8f0; border-radius: 999px; overflow: hidden;">
                <div style="width: ${pct}%; height: 100%; background: linear-gradient(90deg, #0284c7, #10b981); border-radius: 999px; transition: width 0.4s ease;"></div>
            </div>
        </div>

        <div style="margin-bottom: 1rem;">
            <h4 style="font-size: 0.75rem; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; font-weight: 700; margin-bottom: 0.65rem;">Question Flow Stages</h4>
            <div style="display: flex; flex-direction: column; gap: 0.5rem;">
    `;

    chatbotSummary.steps.forEach(step => {
        const isDone = step.answered;
        const icon = isDone
            ? `<div style="width: 22px; height: 22px; border-radius: 50%; background: #10b981; color: white; display: flex; align-items: center; justify-content: center; font-size: 0.65rem; font-weight: 700; flex-shrink: 0;"><i class="fas fa-check"></i></div>`
            : `<div style="width: 22px; height: 22px; border-radius: 50%; background: #e2e8f0; color: #94a3b8; display: flex; align-items: center; justify-content: center; font-size: 0.7rem; font-weight: 700; flex-shrink: 0;">${step.step_number}</div>`;

        const valDisplay = isDone
            ? `<span style="font-weight: 700; color: #0f172a; font-size: 0.8125rem;">${step.answer_value}</span>`
            : `<span style="color: #94a3b8; font-size: 0.75rem; font-style: italic;">Pending response</span>`;

        html += `
            <div style="display: flex; align-items: center; gap: 0.75rem; padding: 0.5rem 0.75rem; background: ${isDone ? '#ffffff' : '#f8fafc'}; border: 1px solid ${isDone ? '#cbd5e1' : '#f1f5f9'}; border-radius: 0.5rem; transition: all 0.2s;">
                ${icon}
                <div style="flex: 1; overflow: hidden;">
                    <div style="font-size: 0.7rem; color: #64748b; font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em;">Step ${step.step_number}: ${step.title}</div>
                    <div style="margin-top: 0.1rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${valDisplay}</div>
                </div>
            </div>
        `;
    });

    html += `
            </div>
        </div>
    `;

    const isHumanNeeded = chatbotSummary.status === 'paused_for_human' || (window.currentLeadData && window.currentLeadData.status === 'human_needed');
    const phone = window.currentLeadData ? window.currentLeadData.phone_number : '';

    html += `
        <div style="background: ${isHumanNeeded ? '#fef2f2' : '#eff6ff'}; border: 1px solid ${isHumanNeeded ? '#fecaca' : '#dbeafe'}; border-radius: 0.75rem; padding: 0.85rem; font-size: 0.75rem; margin-bottom: 0.75rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                <span style="color: ${isHumanNeeded ? '#991b1b' : '#1e40af'}; font-weight: 700;">
                    <i class="fas ${isHumanNeeded ? 'fa-triangle-exclamation' : 'fa-info-circle'} mr-1"></i> 
                    Flow: ${chatbotSummary.flow_name || 'Enquiry Flow'}
                </span>
                <span class="badge" style="background: ${isHumanNeeded ? '#ef4444' : (chatbotSummary.status === 'completed' ? '#dcfce7' : '#fef9c3')}; color: ${isHumanNeeded ? '#ffffff' : (chatbotSummary.status === 'completed' ? '#166534' : '#854d0e')}; font-size: 0.65rem; text-transform: uppercase; padding: 0.2rem 0.5rem; border-radius: 0.25rem; font-weight: 700;">
                    ${isHumanNeeded ? '🚨 HUMAN NEEDED' : (chatbotSummary.status || 'active')}
                </span>
            </div>
            
            <div style="display: flex; gap: 0.5rem; margin-top: 0.5rem;">
                <button onclick="window.retriggerBotFlow('${phone}')" class="login-btn" style="flex: 1; padding: 0.45rem 0.5rem; font-size: 0.75rem; background: #3b82f6; border: none; color: white; border-radius: 0.375rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.3rem;">
                    <i class="fas fa-rotate-right"></i> Re-Trigger Bot
                </button>
                <button onclick="window.takeoverBotFlow('${phone}')" class="login-btn" style="flex: 1; padding: 0.45rem 0.5rem; font-size: 0.75rem; background: #f59e0b; border: none; color: white; border-radius: 0.375rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.3rem;">
                    <i class="fas fa-pause"></i> Pause & Takeover
                </button>
            </div>
        </div>
    `;

    containerEl.innerHTML = html;
}

// ─── Blade Protector Delivery Details Renderer ──────────────────
function renderBladeDeliveryCard(bladeDelivery, lead) {
    const sectionEl = document.getElementById('bladeDeliverySection');
    const badgeEl = document.getElementById('bladeDeliveryBadge');
    const containerEl = document.getElementById('bladeDeliveryContainer');
    if (!sectionEl || !containerEl) return;

    // Check if this lead has Blade Protector context or delivery address
    const isBladeContext = Boolean(
        (bladeDelivery && bladeDelivery.is_blade_protector) ||
        (lead && lead.first_message && lead.first_message.toLowerCase().includes('blade')) ||
        (lead && lead.campaign_name && lead.campaign_name.toLowerCase().includes('blade')) ||
        (lead && lead.interests && lead.interests.some(i => i.product_name && i.product_name.toLowerCase().includes('blade'))) ||
        (bladeDelivery && bladeDelivery.has_address) ||
        (lead && lead.address && String(lead.address).trim() !== '')
    );

    if (!isBladeContext) {
        sectionEl.style.display = 'none';
        return;
    }

    sectionEl.style.display = 'block';

    const hasAddress = Boolean(bladeDelivery && bladeDelivery.has_address && bladeDelivery.delivery_address && bladeDelivery.delivery_address.trim() !== '') || Boolean(lead && lead.address && lead.address.trim() !== '');
    const phone = (lead && lead.phone_number) || (bladeDelivery ? bladeDelivery.phone : '') || '';
    const recipientName = (bladeDelivery && bladeDelivery.recipient_name) || (lead && lead.customer_name) || 'Customer';
    const deliveryAddress = (bladeDelivery && bladeDelivery.delivery_address) || (lead && lead.address) || '';
    const pincode = (bladeDelivery && bladeDelivery.pincode) || (lead && lead.pincode) || '-';
    const amount = (bladeDelivery && bladeDelivery.payable_amount) || 600;
    const orderId = (bladeDelivery && bladeDelivery.order_id) || (lead && lead.order ? lead.order.order_id : null);
    const paymentStatus = (bladeDelivery && bladeDelivery.payment_status) || (lead && lead.order ? lead.order.order_status : 'Pending');
    const screenshotUrl = (bladeDelivery && bladeDelivery.payment_screenshot_url) || null;

    let submittedTime = '';
    if (bladeDelivery && bladeDelivery.submitted_at) {
        try {
            submittedTime = new Date(bladeDelivery.submitted_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
        } catch (e) {
            submittedTime = String(bladeDelivery.submitted_at);
        }
    }

    // Update Badge
    if (badgeEl) {
        badgeEl.style.display = 'inline-flex';
        if (hasAddress) {
            badgeEl.className = 'badge';
            badgeEl.style.cssText = 'background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; font-size: 0.7rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 9999px;';
            badgeEl.innerHTML = '<i class="fas fa-check-circle" style="margin-right: 4px;"></i> Address Collected';
        } else {
            badgeEl.className = 'badge';
            badgeEl.style.cssText = 'background: #fef3c7; color: #b45309; border: 1px solid #fde68a; font-size: 0.7rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 9999px;';
            badgeEl.innerHTML = '<i class="fas fa-clock" style="margin-right: 4px;"></i> Awaiting Address';
        }
    }

    if (hasAddress) {
        const fullAddressText = `Name: ${recipientName}\nPhone: ${phone}\nAddress: ${deliveryAddress}\nPIN Code: ${pincode}\nProduct: SGB Blade Protector (₹${amount})`;
        const encodedAddress = encodeURIComponent(fullAddressText);

        containerEl.innerHTML = `
            <div style="background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border: 1.5px solid #fcd34d; border-radius: 0.75rem; padding: 1rem; margin-bottom: 0.5rem; box-shadow: 0 2px 6px rgba(245, 158, 11, 0.08);">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.65rem; border-bottom: 1px solid #fde68a; padding-bottom: 0.55rem;">
                    <div>
                        <span style="font-size: 0.68rem; text-transform: uppercase; color: #92400e; font-weight: 800; letter-spacing: 0.04em;">Recipient / Contact</span>
                        <h4 style="font-size: 0.95rem; font-weight: 800; color: #451a03; margin: 0.1rem 0 0 0;">
                            <i class="fas fa-user-circle mr-1" style="color: #d97706;"></i> ${escapeHtml(recipientName)}
                        </h4>
                        <p style="font-size: 0.78rem; color: #78350f; margin: 0.15rem 0 0 0; font-weight: 600;">
                            <i class="fas fa-phone-alt mr-1" style="font-size: 0.7rem;"></i> ${escapeHtml(phone)}
                        </p>
                    </div>
                    <span style="background: #fef08a; color: #854d0e; border: 1px solid #fde047; font-weight: 800; font-size: 0.7rem; padding: 0.2rem 0.55rem; border-radius: 6px;">
                        ₹${amount} · COD/QR
                    </span>
                </div>

                <!-- Highlighted Delivery Address Box -->
                <div style="background: #ffffff; border: 1px solid #fde68a; border-radius: 0.5rem; padding: 0.75rem; margin-bottom: 0.65rem;">
                    <div style="font-size: 0.68rem; text-transform: uppercase; color: #78350f; font-weight: 700; margin-bottom: 0.3rem; display: flex; align-items: center; justify-content: space-between;">
                        <span><i class="fas fa-location-dot mr-1" style="color: #ea580c;"></i> Delivery Address</span>
                        <span style="font-size: 0.68rem; color: #15803d; font-weight: 700;"><i class="fas fa-check-double mr-1"></i> WhatsApp Form</span>
                    </div>
                    <div id="bladeDeliveryAddressText" style="font-size: 0.875rem; color: #1e293b; font-weight: 700; line-height: 1.45; word-break: break-word;">
                        ${escapeHtml(deliveryAddress)}
                    </div>
                    <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 0.5rem; padding-top: 0.5rem; border-top: 1px dashed #f1f5f9; flex-wrap: wrap; gap: 0.4rem;">
                        <span style="background: #f8fafc; border: 1px solid #e2e8f0; color: #334155; padding: 0.2rem 0.55rem; border-radius: 4px; font-weight: 800; font-size: 0.75rem;">
                            📮 PIN: <strong>${escapeHtml(pincode)}</strong>
                        </span>
                        <span style="color: #15803d; font-size: 0.72rem; font-weight: 700; display: inline-flex; align-items: center; gap: 0.25rem;">
                            <i class="fas fa-circle-check"></i> Confirmed by Farmer
                        </span>
                    </div>
                </div>

                <!-- Product & Order Summary -->
                <div style="display: flex; flex-direction: column; gap: 0.35rem; font-size: 0.72rem; color: #78350f; margin-bottom: 0.75rem; background: rgba(254, 243, 199, 0.6); padding: 0.5rem 0.65rem; border-radius: 6px;">
                    <div style="display: flex; justify-content: space-between;">
                        <span>Product:</span>
                        <strong style="color: #451a03;">SGB Blade Protector (₹${amount})</strong>
                    </div>
                    ${orderId ? `
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span>CRM Order:</span>
                        <strong style="color: #047857; background: #ecfdf5; padding: 0.1rem 0.4rem; border-radius: 4px; border: 1px solid #a7f3d0;">#SGB-${orderId} (${escapeHtml(paymentStatus)})</strong>
                    </div>` : ''}
                    ${submittedTime ? `
                    <div style="display: flex; justify-content: space-between;">
                        <span>Captured At:</span>
                        <span>${submittedTime}</span>
                    </div>` : ''}
                    ${screenshotUrl ? `
                    <div style="display: flex; justify-content: space-between; align-items: center; padding-top: 0.25rem; border-top: 1px dashed rgba(245, 158, 11, 0.3);">
                        <span>Payment Evidence:</span>
                        <button type="button" onclick="window.viewBladePaymentScreenshot('${encodeURIComponent(screenshotUrl)}', '${encodeURIComponent(recipientName)}', '${orderId || ''}', '${phone}', '${amount}')" style="background: none; border: none; padding: 0; color: #059669; font-weight: 700; text-decoration: underline; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; font-size: 0.75rem;">
                            <i class="fas fa-image mr-1"></i> View Screenshot
                        </button>
                    </div>` : ''}
                </div>

                <!-- Actions Grid -->
                <div style="display: flex; gap: 0.45rem; flex-wrap: wrap;">
                    <button onclick="window.copyBladeDeliveryAddress('${encodedAddress}')" class="login-btn" style="flex: 1; min-width: 120px; padding: 0.45rem 0.5rem; font-size: 0.75rem; background: #d97706; color: white; border: none; border-radius: 0.375rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.35rem; box-shadow: 0 1px 3px rgba(217, 119, 6, 0.3);">
                        <i class="fas fa-copy"></i> Copy Address
                    </button>
                    <button onclick="window.openLeadWhatsAppChat('${phone}')" class="login-btn btn-outline" style="flex: 1; min-width: 120px; padding: 0.45rem 0.5rem; font-size: 0.75rem; background: white; border: 1px solid #25d366; color: #166534; border-radius: 0.375rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.35rem;">
                        <i class="fab fa-whatsapp" style="color: #25d366;"></i> WhatsApp Chat
                    </button>
                    <button onclick="window.toggleBladeAddressEdit()" class="login-btn btn-outline" style="width: 100%; margin-top: 0.25rem; padding: 0.35rem 0.5rem; font-size: 0.72rem; background: transparent; border: 1px dashed #d97706; color: #b45309; border-radius: 0.375rem; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.3rem;">
                        <i class="fas fa-edit"></i> Edit Delivery Address
                    </button>
                </div>

                <!-- Inline Edit Form (Hidden by default) -->
                <div id="bladeAddressEditBox" style="display: none; margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px dashed #fcd34d;">
                    <div style="font-size: 0.7rem; font-weight: 700; color: #78350f; margin-bottom: 0.35rem;">Edit Delivery Address:</div>
                    <textarea id="bladeEditAddressInput" class="form-control-premium" rows="2" style="font-size: 0.78rem; width: 100%; box-sizing: border-box; margin-bottom: 0.4rem;" placeholder="Enter full delivery address">${escapeHtml(deliveryAddress)}</textarea>
                    <div style="display: flex; gap: 0.4rem; margin-bottom: 0.4rem;">
                        <input id="bladeEditPincodeInput" type="text" class="form-control-premium" style="flex: 1; font-size: 0.78rem;" placeholder="PIN code (e.g. 572101)" value="${escapeHtml(pincode !== '-' ? pincode : '')}">
                        <input id="bladeEditNameInput" type="text" class="form-control-premium" style="flex: 1.2; font-size: 0.78rem;" placeholder="Recipient name" value="${escapeHtml(recipientName)}">
                    </div>
                    <div style="display: flex; gap: 0.4rem;">
                        <button onclick="window.saveBladeAddressEdit('${lead.lead_id}')" class="login-btn btn-sm" style="flex: 1; font-size: 0.72rem; background: #059669; border: none; padding: 0.35rem; color: white; cursor: pointer; border-radius: 4px; font-weight: 700;">Save Changes</button>
                        <button onclick="window.toggleBladeAddressEdit()" class="login-btn btn-outline btn-sm" style="flex: 1; font-size: 0.72rem; padding: 0.35rem; cursor: pointer; border-radius: 4px;">Cancel</button>
                    </div>
                </div>
            </div>
        `;
    } else {
        containerEl.innerHTML = `
            <div style="background: #fffbeb; border: 1px dashed #f59e0b; border-radius: 0.75rem; padding: 1rem; text-align: center;">
                <i class="fas fa-map-location-dot" style="font-size: 1.75rem; color: #d97706; margin-bottom: 0.4rem; display: block;"></i>
                <h4 style="font-size: 0.85rem; font-weight: 700; color: #92400e; margin: 0 0 0.25rem 0;">Delivery Address Not Submitted Yet</h4>
                <p style="font-size: 0.75rem; color: #b45309; margin: 0 0 0.75rem 0; line-height: 1.4;">Customer is in the SGB Blade Protector sales flow, but has not submitted the delivery address form yet.</p>
                <div style="display: flex; gap: 0.45rem; justify-content: center; flex-wrap: wrap;">
                    <button onclick="window.openLeadWhatsAppChat('${phone}')" class="login-btn" style="padding: 0.4rem 0.75rem; font-size: 0.75rem; background: #25d366; color: white; border: none; border-radius: 0.375rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 0.3rem;">
                        <i class="fab fa-whatsapp"></i> Chat on WhatsApp
                    </button>
                    <button onclick="window.toggleBladeAddressEdit()" class="login-btn btn-outline" style="padding: 0.4rem 0.75rem; font-size: 0.75rem; background: white; border: 1px solid #d97706; color: #92400e; border-radius: 0.375rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 0.3rem;">
                        <i class="fas fa-plus"></i> Enter Address Manually
                    </button>
                </div>
                <!-- Inline manual entry box if agent takes it over phone -->
                <div id="bladeAddressEditBox" style="display: none; margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px dashed #fcd34d; text-align: left;">
                    <div style="font-size: 0.7rem; font-weight: 700; color: #78350f; margin-bottom: 0.35rem;">Enter Delivery Address Taken on Call:</div>
                    <textarea id="bladeEditAddressInput" class="form-control-premium" rows="2" style="font-size: 0.78rem; width: 100%; box-sizing: border-box; margin-bottom: 0.4rem;" placeholder="Full delivery address"></textarea>
                    <div style="display: flex; gap: 0.4rem; margin-bottom: 0.4rem;">
                        <input id="bladeEditPincodeInput" type="text" class="form-control-premium" style="flex: 1; font-size: 0.78rem;" placeholder="PIN code (e.g. 572101)">
                        <input id="bladeEditNameInput" type="text" class="form-control-premium" style="flex: 1.2; font-size: 0.78rem;" placeholder="Customer name" value="${escapeHtml(recipientName)}">
                    </div>
                    <div style="display: flex; gap: 0.4rem;">
                        <button onclick="window.saveBladeAddressEdit('${lead.lead_id}')" class="login-btn btn-sm" style="flex: 1; font-size: 0.72rem; background: #059669; border: none; padding: 0.35rem; color: white; cursor: pointer; border-radius: 4px; font-weight: 700;">Save Delivery Address</button>
                        <button onclick="window.toggleBladeAddressEdit()" class="login-btn btn-outline btn-sm" style="flex: 1; font-size: 0.72rem; padding: 0.35rem; cursor: pointer; border-radius: 4px;">Cancel</button>
                    </div>
                </div>
            </div>
        `;
    }
}

// ─── Blade Address Action Helpers ──────────────────────────────
window.viewBladePaymentScreenshot = function (encodedUrl, encodedName, orderId, phone, amount) {
    const rawUrl = decodeURIComponent(encodedUrl || '');
    const customerName = decodeURIComponent(encodedName || 'WhatsApp Customer');
    const resolvedUrl = (typeof window.resolveMediaUrl === 'function') ? window.resolveMediaUrl(rawUrl) : rawUrl;

    const modalData = {
        order_id: orderId || '',
        order_number: orderId ? `SGB-${orderId}` : '',
        customer_name: customerName,
        phone: phone || '',
        total_amount: parseFloat(amount) || 600
    };

    if (typeof window.viewPaymentScreenshotModal === 'function') {
        window.viewPaymentScreenshotModal(resolvedUrl, encodeURIComponent(JSON.stringify(modalData)));
    } else if (resolvedUrl) {
        window.open(resolvedUrl, '_blank');
    }
};

window.copyBladeDeliveryAddress = function (encodedStr) {
    try {
        const text = decodeURIComponent(encodedStr);
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                if (typeof window.showAlert === 'function') {
                    window.showAlert('Copied! 📋', 'Blade Protector delivery address copied to clipboard.', 'success');
                } else {
                    alert('Delivery address copied to clipboard!');
                }
            }).catch(() => fallbackCopy(text));
        } else {
            fallbackCopy(text);
        }
    } catch (e) {
        console.error('Failed to copy address:', e);
    }

    function fallbackCopy(str) {
        const textarea = document.createElement('textarea');
        textarea.value = str;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        if (typeof window.showAlert === 'function') {
            window.showAlert('Copied! 📋', 'Blade Protector delivery address copied to clipboard.', 'success');
        } else {
            alert('Delivery address copied to clipboard!');
        }
    }
};

window.toggleBladeAddressEdit = function () {
    const box = document.getElementById('bladeAddressEditBox');
    if (box) {
        box.style.display = box.style.display === 'none' ? 'block' : 'none';
    }
};

window.saveBladeAddressEdit = async function (leadId) {
    const address = document.getElementById('bladeEditAddressInput')?.value?.trim();
    const pincode = document.getElementById('bladeEditPincodeInput')?.value?.trim();
    const customerName = document.getElementById('bladeEditNameInput')?.value?.trim();

    if (!address) {
        if (typeof window.showAlert === 'function') {
            window.showAlert('Missing Address', 'Please enter a delivery address.', 'error');
        } else {
            alert('Please enter a delivery address.');
        }
        return;
    }

    try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_URL}/leads/${leadId}`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                address: address,
                pincode: pincode,
                customer_name: customerName
            })
        });

        if (res.ok) {
            if (typeof window.showAlert === 'function') {
                window.showAlert('Saved! ✓', 'Delivery address updated successfully.', 'success');
            }
            populateLeadDetails(leadId);
        } else {
            const err = await res.json();
            alert('Failed to update address: ' + (err.message || 'Error'));
        }
    } catch (err) {
        console.error('Error saving address:', err);
        alert('Network error while saving address.');
    }
};

window.openLeadWhatsAppChat = function (phone) {
    if (!phone) return;
    const cleanPhone = phone.replace(/[^\d]/g, '');
    window.location.href = `${window.ROOT_PATH}modules/whatsapp/whatsapp.html?phone=${encodeURIComponent(cleanPhone)}`;
};

// ─── Lead Helpers ─────────────────────────────────────────────
function getScoreFromStatus(status) {
    const hotStatus = ['converted', 'interested'];
    const warmStatus = ['followup', 'callback', 'dealer'];
    const coldStatus = ['not_interested', 'lost', 'new'];

    if (hotStatus.includes(status)) return 'hot';
    if (warmStatus.includes(status)) return 'warm';
    if (coldStatus.includes(status)) return 'cold';
    return 'cold'; // Fallback
}

// ─── Lead Details Interaction ──────────────────────────────────
window.updateLeadFromHeader = async function () {
    const leadId = window.currentViewingLeadId;
    const token = localStorage.getItem('token');

    const status = document.getElementById('leadDetailStatusSelect').value;
    const scoreSelect = document.getElementById('leadDetailScoreSelect');

    // Auto-update score based on status
    const autoScore = getScoreFromStatus(status);
    scoreSelect.value = autoScore;

    const payload = {
        status: status,
        score: autoScore
    };

    try {
        const response = await fetch(`${API_URL}/leads/${leadId}`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            populateLeadDetails(leadId);
            window.showAlert("Updated", `Status set to ${payload.status}`, "success");
        }
    } catch (err) {
        console.error('Header update error:', err);
    }
};

window.toggleLeadEdit = function (sectionId) {
    const section = document.getElementById(sectionId);
    if (!section) return;

    const isEditing = section.classList.toggle('is-editing');
    section.querySelectorAll('.view-item').forEach(el => el.style.display = isEditing ? 'none' : '');
    section.querySelectorAll('.edit-item').forEach(el => el.style.display = isEditing ? 'block' : 'none');
};

window.saveLeadSection = async function (sectionId) {
    const leadId = window.currentViewingLeadId;
    const token = localStorage.getItem('token');
    const section = document.getElementById(sectionId);

    // Build payload based on section
    const payload = {};
    if (sectionId === 'farmerInfoSection') {
        payload.customer_name = document.getElementById('editName').value;
        payload.phone_number = document.getElementById('editPhone').value;
        const addrEl = document.getElementById('editAddress');
        if (addrEl) payload.address = addrEl.value;
        payload.village = document.getElementById('editVillage')?.value || '';
        payload.city = payload.village || '';
        if (document.getElementById('editTaluk')) {
            payload.taluk = document.getElementById('editTaluk').value || '';
            payload.sub_district = payload.taluk;
        }
        payload.state = document.getElementById('editState').value;
        payload.district = document.getElementById('editDistrict').value;
        payload.pincode = document.getElementById('editPincode').value;
        payload.language = document.getElementById('editLanguage').value;

        const cropEl = document.getElementById('editCrop');
        if (cropEl) payload.current_crop = cropEl.value;

        const acreEl = document.getElementById('editAcreage');
        if (acreEl) payload.acreage = acreEl.value ? parseFloat(acreEl.value) : null;

        const timeSlotEl = document.getElementById('editTimeSlot');
        if (timeSlotEl) payload.preferred_time_slot = timeSlotEl.value || null;
    } else if (sectionId === 'requirementSection') {
        // Interests might need a specialized endpoint or array formatting
        payload.interests_raw = document.getElementById('editInterest') ? document.getElementById('editInterest').value : '';
    } else if (sectionId === 'salesSection') {
        payload.status = document.getElementById('editSaleStatus').value;
        payload.feedback = document.getElementById('editFeedback').value;
    }

    try {
        const response = await fetch(`${API_URL}/leads/${leadId}`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            window.toggleLeadEdit(sectionId);
            populateLeadDetails(leadId);
            window.showAlert("Updated", "Lead information saved.", "success");
        } else {
            const err = await response.json();
            window.showAlert("Error", err.message || "Failed to update lead", "error");
        }
    } catch (err) {
        window.showAlert("Connection Error", "Check server connectivity", "error");
    }
};

window.rescheduleCallFromDetails = function () {
    const leadId = window.currentViewingLeadId;
    const content = `
        <div style="padding: 1rem;">
            <div class="form-group">
                <label for="rescheduleDate">Next Call Date & Time</label>
                <input type="text" id="rescheduleDate" class="form-control-premium flatpickr-input" style="width: 100%;" placeholder="Select Date & Time">
            </div>
            <div class="form-group" style="margin-top: 1rem;">
                <label for="rescheduleNote">Reason / Note</label>
                <textarea id="rescheduleNote" class="form-control-premium" placeholder="Reminder for next call..." style="width: 100%; height: 80px;"></textarea>
            </div>
            <div style="margin-top: 1.5rem; display: flex; gap: 1rem;">
                <button onclick="performReschedule(${leadId})" class="btn" style="flex: 2; background: #ea580c; color: white;">Save Schedule</button>
                <button onclick="window.hideModal()" class="btn btn-outline" style="flex: 1;">Cancel</button>
            </div>
        </div>
    `;
    window.showModal({ title: 'Reschedule Follow-up', content, hideFooter: true });

    setTimeout(() => {
        if (typeof flatpickr !== 'undefined') {
            const defaultDate = new Date();
            defaultDate.setMinutes(defaultDate.getMinutes() + 30);
            flatpickr("#rescheduleDate", {
                enableTime: true,
                dateFormat: "Y-m-d\\TH:i",
                altInput: true,
                altFormat: "d M Y h:i K",
                minDate: "today",
                defaultDate: defaultDate
            });
        }
    }, 50);
};

window.performReschedule = async function (leadId) {
    const date = document.getElementById('rescheduleDate').value;
    const note = document.getElementById('rescheduleNote').value;
    if (!date) return alert('Please select a date.');

    const token = localStorage.getItem('token');
    try {
        // 1. Log the rescheduling as a note
        await fetch(`${API_URL}/leads/${leadId}/notes`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ note: `System: Call rescheduled for ${date}. Reason: ${note || 'None'}` })
        });

        // 2. Update the lead's next followup date and status
        const response = await fetch(`${API_URL}/leads/${leadId}`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ next_followup_date: date, status: 'followup' })
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.message || 'Failed to update schedule');
        }

        window.hideModal();
        populateLeadDetails(leadId);
        window.showAlert("Scheduled", "Callback successfully scheduled.", "success");
        if (typeof window.initLeadList === 'function') {
            window.initLeadList(window.currentFilters || window.currentBaseFilters || {});
        } else if (typeof initLeadList === 'function') {
            initLeadList(window.currentFilters || window.currentBaseFilters || {});
        }
    } catch (err) {
        window.showAlert("Error", "Failed to save schedule.", "error");
    }
};

window.viewFullTimeline = function () {
    window.timelineShowAll = true;
    if (window.currentViewingLeadId) loadLeadTimeline(window.currentViewingLeadId);
};

window.collapseTimeline = function () {
    window.timelineShowAll = false;
    if (window.currentViewingLeadId) loadLeadTimeline(window.currentViewingLeadId);
};

window.viewFullHistory = function () {
    window.historyShowAll = true;
    if (window.currentViewingLeadId) populateLeadDetails(window.currentViewingLeadId);
};

window.collapseHistory = function () {
    window.historyShowAll = false;
    if (window.currentViewingLeadId) populateLeadDetails(window.currentViewingLeadId);
};

async function loadLeadTimeline(leadId) {
    const container = document.getElementById('timelineContainer');
    if (!container) return;

    try {
        const token = localStorage.getItem('token');

        // Fetch notes & calls in parallel
        const [notesRes, callsRes] = await Promise.all([
            fetch(`${API_URL}/leads/${leadId}/notes`, { headers: { 'Authorization': `Bearer ${token}` } }),
            fetch(`${API_URL}/telephony/calls?lead_id=${leadId}&limit=50`, { headers: { 'Authorization': `Bearer ${token}` } })
        ]);

        const notes = notesRes.ok ? await notesRes.json() : [];
        const callsData = callsRes.ok ? await callsRes.json() : {};
        const calls = callsData.calls || [];

        // Build unified items array
        const mergedItems = [];

        if (Array.isArray(notes)) {
            notes.forEach(note => {
                mergedItems.push({
                    type: 'note',
                    timestamp: new Date(note.created_at).getTime(),
                    data: note
                });
            });
        }

        if (Array.isArray(calls)) {
            calls.forEach(call => {
                mergedItems.push({
                    type: 'call',
                    timestamp: new Date(call.started_at || call.created_at).getTime(),
                    data: call
                });
            });
        }

        // Sort descending by timestamp
        mergedItems.sort((a, b) => b.timestamp - a.timestamp);

        if (mergedItems.length === 0) {
            container.innerHTML = '<p style="color: #94a3b8; font-size: 0.8125rem; text-align: center; padding: 2rem;">No interaction history found for this lead.</p>';
            return;
        }

        const originalCount = mergedItems.length;
        let displayItems = mergedItems;
        const limit = 5;

        if (!window.timelineShowAll && originalCount > limit) {
            displayItems = mergedItems.slice(0, limit);
        }

        let html = displayItems.map(item => {
            if (item.type === 'note') {
                const note = item.data;
                const date = new Date(note.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
                let icon = 'fa-comment-dots';
                let color = '#64748b';

                if (note.note.includes('converted')) { icon = 'fa-shopping-cart'; color = '#10b981'; }
                else if (note.note.includes('assigned')) { icon = 'fa-user-check'; color = '#3b82f6'; }
                else if (note.note.includes('rescheduled')) { icon = 'fa-calendar-alt'; color = '#f59e0b'; }
                else if (note.note.includes('System:')) { icon = 'fa-robot'; color = '#94a3b8'; }

                return `
                    <div class="timeline-item" style="display: flex; gap: 1rem; margin-bottom: 1.25rem; position: relative;">
                        <div style="width: 32px; height: 32px; border-radius: 50%; background: ${color}20; color: ${color}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; z-index: 1;">
                            <i class="fas ${icon}" style="font-size: 0.875rem;"></i>
                        </div>
                        <div style="flex-grow: 1;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                                <span style="font-weight: 700; font-size: 0.8125rem; color: #1e293b;">${note.user_name || 'System'}</span>
                                <span style="font-size: 0.75rem; color: #94a3b8;">${date}</span>
                            </div>
                            <p style="font-size: 0.875rem; color: #475569; line-height: 1.4; margin: 0;">${note.note}</p>
                        </div>
                    </div>
                `;
            } else {
                // Call entry
                const call = item.data;
                const date = new Date(call.started_at || call.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
                const durSec = parseInt(call.duration_seconds || call.talk_time_seconds || 0);
                const hrs = Math.floor(durSec / 3600);
                const mins = Math.floor((durSec % 3600) / 60);
                const secs = durSec % 60;
                const formattedDuration = hrs > 0
                    ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
                    : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

                let statusBg = '#dcfce7';
                let statusFg = '#166534';
                let statusText = 'Completed';
                let callColor = '#10b981';

                if (call.technical_status === 'MISSED' || call.technical_status === 'FAILED') {
                    statusBg = '#fee2e2';
                    statusFg = '#991b1b';
                    statusText = call.technical_status;
                    callColor = '#ef4444';
                } else if (call.technical_status === 'REQUESTED' || call.technical_status === 'CONNECTED') {
                    statusBg = '#dbeafe';
                    statusFg = '#1e40af';
                    statusText = 'In Progress';
                    callColor = '#2563eb';
                }

                return `
                    <div class="timeline-item call-timeline-card" style="display: flex; gap: 1rem; margin-bottom: 1.25rem; position: relative; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 0.85rem 1rem; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                        <div style="width: 34px; height: 34px; border-radius: 50%; background: ${callColor}15; color: ${callColor}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 0.85rem;">
                            <i class="fas fa-phone-alt"></i>
                        </div>
                        <div style="flex-grow: 1;">
                            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.35rem;">
                                <div style="display: flex; align-items: center; gap: 0.5rem;">
                                    <span style="font-weight: 800; font-size: 0.85rem; color: #0f172a;">Outbound Call</span>
                                    <span style="background: ${statusBg}; color: ${statusFg}; font-size: 0.65rem; font-weight: 800; border-radius: 9999px; padding: 0.15rem 0.55rem; text-transform: uppercase;">${statusText}</span>
                                </div>
                                <span style="font-size: 0.73rem; color: #64748b; font-weight: 600;"><i class="far fa-clock mr-1"></i> ${date}</span>
                            </div>
                            
                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 0.4rem; font-size: 0.76rem; color: #475569; background: #f8fafc; padding: 0.5rem 0.75rem; border-radius: 8px; margin-top: 0.35rem; border: 1px solid #f1f5f9;">
                                <div><strong style="color: #1e293b;">Agent:</strong> ${call.crm_user_name || call.agent_phone || 'Telecaller'}</div>
                                <div><strong style="color: #1e293b;">DID:</strong> ${call.did_number || '-'}</div>
                                <div><strong style="color: #1e293b;">Duration:</strong> <span style="font-family: monospace; font-weight: 700; color: #059669;">${formattedDuration}</span></div>
                            </div>

                            ${call.technical_status === 'COMPLETED' ? `
                                <div style="margin-top: 0.5rem; background: #0f172a; border-radius: 8px; padding: 0.45rem 0.75rem; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; color: white;">
                                    <div style="display: flex; align-items: center; gap: 0.5rem;">
                                        <button onclick="window.playCallRecordingMock('${call.id}')" style="width: 26px; height: 26px; border-radius: 50%; background: #2563eb; border: none; color: white; display: flex; align-items: center; justify-content: center; cursor: pointer;" title="Play Call Recording">
                                            <i class="fas fa-play" style="font-size: 0.65rem; margin-left: 2px;"></i>
                                        </button>
                                        <span style="font-size: 0.73rem; font-weight: 600; color: #cbd5e1;">Call Recording (${formattedDuration})</span>
                                    </div>
                                    <div style="display: flex; align-items: center; gap: 0.2rem;">
                                        <div style="height: 10px; width: 3px; background: #10b981; border-radius: 2px;"></div>
                                        <div style="height: 16px; width: 3px; background: #10b981; border-radius: 2px;"></div>
                                        <div style="height: 8px; width: 3px; background: #10b981; border-radius: 2px;"></div>
                                        <div style="height: 14px; width: 3px; background: #3b82f6; border-radius: 2px;"></div>
                                        <div style="height: 18px; width: 3px; background: #3b82f6; border-radius: 2px;"></div>
                                    </div>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            }
        }).join('');

        // Add Toggle Button if needed
        if (originalCount > limit) {
            if (!window.timelineShowAll) {
                html += `
                    <div style="text-align: center; margin-top: 1rem; padding-top: 1rem; border-top: 1px dashed #e2e8f0;">
                        <button onclick="viewFullTimeline()" class="btn-text" style="color: var(--primary-color); font-weight: 700; font-size: 0.8125rem; background: none; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 100%; gap: 0.5rem;">
                            <i class="fas fa-ellipsis-h"></i> View Full History (${originalCount} interactions)
                        </button>
                    </div>
                `;
            } else {
                html += `
                    <div style="text-align: center; margin-top: 1rem; padding-top: 1rem; border-top: 1px dashed #e2e8f0;">
                        <button onclick="collapseTimeline()" class="btn-text" style="color: #94a3b8; font-weight: 700; font-size: 0.8125rem; background: none; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 100%; gap: 0.5rem;">
                            <i class="fas fa-chevron-up"></i> Show Less
                        </button>
                    </div>
                `;
            }
        }

        container.innerHTML = html;
    } catch (err) {
        console.error('Timeline error:', err);
    }
}


// ─── Single Assignment ─────────────────────────────────────────
window.changeAssigneeFromDetails = async function () {
    const leadId = window.currentViewingLeadId;
    if (!leadId) return alert('No lead selected.');

    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/users/sales`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const allUsers = await response.json();
        const users = allUsers.filter(u => u.role_name && (u.role_name.includes('executive') || u.role_name === 'sales' || u.role_name === 'viewer' || u.role_name === 'manager'));

        let warningHtml = '';
        if (window.currentLeadData && window.currentLeadData.assigned_to_name && window.currentLeadData.assigned_to_name.toLowerCase() !== 'unassigned') {
            warningHtml = `
                <div style="margin-bottom: 1rem; padding: 0.75rem 1rem; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; font-size: 0.825rem; color: #9a3412;">
                    <div style="display: flex; align-items: center; gap: 0.4rem; font-weight: 700; color: #c2410c; margin-bottom: 0.25rem;">
                        <i class="fas fa-exclamation-triangle"></i> Notice: Lead Already Assigned
                    </div>
                    This lead (<strong>${window.currentLeadData.customer_name || window.currentLeadData.phone_number || 'Lead'}</strong>) is currently assigned to <strong>${window.currentLeadData.assigned_to_name}</strong>. Re-assigning will transfer ownership.
                </div>
            `;
        }

        const content = `
            <div style="padding: 1rem;">
                ${warningHtml}
                <p style="margin-bottom: 0.75rem; color: #475569; font-weight: 600; font-size: 0.875rem;">Assign this lead to a staff member:</p>
                <select id="singleStaffSelect" style="width: 100%; padding: 0.75rem; border: 1px solid #e2e8f0; border-radius: 8px;">
                    <option value="">Select Staff Member...</option>
                    ${users.map(u => {
            const langMap = { EN: 'English', HI: 'Hindi', KA: 'Kannada', KN: 'Kannada', TN: 'Tamil', TA: 'Tamil', TE: 'Telugu', ML: 'Malayalam', MR: 'Marathi' };
            const langs = u.language ? u.language.split(',').map(l => langMap[l.trim()] || l.trim()).join(', ') : 'General';
            return `<option value="${u.user_id}">${u.name} (${langs})</option>`;
        }).join('')}
                </select>
                <div style="margin-top: 1.5rem; display: flex; gap: 1rem;">
                    <button onclick="performSingleAssign(${leadId})" class="btn" style="flex: 2; background: #059669; color: white; font-weight: 700;">Confirm Change</button>
                    <button onclick="window.hideModal()" class="btn btn-outline" style="flex: 1; font-weight: 600;">Cancel</button>
                </div>
            </div>
        `;
        window.showModal({ title: 'Change Assignee', content, hideFooter: true });
    } catch (err) {
        window.showAlert("Error", "Failed to load staff list.", "error");
    }
};

window.performSingleAssign = async function (leadId) {
    const staffId = document.getElementById('singleStaffSelect').value;
    if (!staffId) return alert('Please select a staff member.');

    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/leads/${leadId}/assign`, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ assigned_to: staffId })
        });

        if (response.ok) {
            window.hideModal();
            populateLeadDetails(leadId); // Refresh details
            updateLeadStats();
            window.showAlert("Success", "Lead assigned successfully!", "success");
        } else {
            const err = await response.json();
            alert(`Error: ${err.message}`);
        }
    } catch (err) {
        alert('Failed to connect to server.');
    }
};

window.transferLead = async function (leadId) {
    if (!leadId) return alert('No lead selected.');

    const content = `
        <div style="padding: 1rem;">
            <p style="margin-bottom: 1rem; color: #64748b;">Transfer this lead to a staff member proficient in:</p>
            <select id="transferLangSelect" style="width: 100%; padding: 0.75rem; border: 1px solid #e2e8f0; border-radius: 8px;">
                <option value="KA">Kannada</option>
                <option value="TN">Tamil</option>
                <option value="TE">Telugu</option>
                <option value="ML">Malayalam</option>
                <option value="HI">Hindi</option>
                <option value="EN">English</option>
            </select>
            <div style="margin-top: 1.5rem; display: flex; gap: 1rem;">
                <button id="confirmTransferBtn" class="btn" style="flex: 2; background: #2563eb; color: white;">Transfer Lead</button>
                <button onclick="window.hideModal()" class="btn btn-outline" style="flex: 1;">Cancel</button>
            </div>
        </div>
    `;

    window.showModal({ title: 'Language Transfer', content, hideFooter: true });

    document.getElementById('confirmTransferBtn').onclick = async () => {
        const lang = document.getElementById('transferLangSelect').value;
        const token = localStorage.getItem('token');
        const btn = document.getElementById('confirmTransferBtn');
        btn.disabled = true;
        btn.textContent = 'Transferring...';

        try {
            const response = await fetch(`${API_URL}/leads/${leadId}/transfer`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ target_language: lang })
            });

            const data = await response.json();
            if (response.ok) {
                window.hideModal();
                populateLeadDetails(leadId);
                updateLeadStats();
                alert(`Lead transferred successfully to ${data.target_user}!`);
            } else {
                alert(`Error: ${data.message}`);
            }
        } catch (err) {
            alert('Failed to connect to server.');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Transfer Lead';
        }
    };
};

function handleAuthError() {
    localStorage.clear();
    window.location.href = `${window.ROOT_PATH}index.html?error=session_expired`;
}

// ─── Modal System ─────────────────────────────────────────────
window.showModal = function ({ title, content, hideFooter }) {
    let modal = document.getElementById('globalModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'globalModal';
        modal.className = 'modal';
        document.body.appendChild(modal);
    }

    // Ensure internal structure exists using innerHTML only if needed
    let titleEl = modal.querySelector('#modalTitle');
    let bodyEl = modal.querySelector('#modalBody');
    let footerEl = modal.querySelector('#modalFooter');

    if (!titleEl || !bodyEl || !footerEl) {
        modal.innerHTML = `
            <div class="modal-content premium-card">
                <div class="modal-header" style="background: var(--primary-color, #2563eb); color: white; padding: 1.25rem 1.5rem; display: flex; justify-content: space-between; align-items: center;">
                    <h3 id="modalTitle" style="margin: 0; font-size: 1.125rem;"></h3>
                    <button onclick="window.hideModal()" style="background: none; border: none; color: white; cursor: pointer;"><i class="fas fa-times"></i></button>
                </div>
                <div id="modalBody" class="modal-body"></div>
                <div id="modalFooter" class="modal-footer" style="padding: 1rem 1.5rem; border-top: 1px solid #f1f5f9; display: flex; justify-content: flex-end; gap: 0.75rem;">
                    <button onclick="window.hideModal()" class="btn btn-outline">Close</button>
                </div>
            </div>
        `;
        // Re-query after setting innerHTML
        titleEl = modal.querySelector('#modalTitle');
        bodyEl = modal.querySelector('#modalBody');
        footerEl = modal.querySelector('#modalFooter');
    }

    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.innerHTML = content;
    if (footerEl) footerEl.style.display = hideFooter ? 'none' : 'flex';

    modal.classList.add('active');
    document.body.classList.add('modal-open');
};

window.hideModal = function () {
    const modal = document.getElementById('globalModal');
    if (modal) modal.classList.remove('active');
    document.body.classList.remove('modal-open');
};

window.openAddLeadModal = async function () {
    try {
        const url = `${window.ROOT_PATH}components/quick-lead-form.html`;
        const res = await fetch(url);
        if (!res.ok) {
            alert(`Error: Failed to fetch modal content from ${url} (status: ${res.status})`);
            return;
        }
        const text = await res.text();
        window.showModal({ title: 'Quick Lead Entry', content: text, hideFooter: true });
    } catch (err) {
        alert('Add lead modal error: ' + err.message);
        console.error('Add lead modal error:', err);
    }
};

window.submitQuickLead = async function () {
    const phone = document.getElementById('q-phone').value.trim();
    const name = document.getElementById('q-name').value.trim();
    const village = document.getElementById('q-village').value.trim();
    const district = document.getElementById('q-district').value.trim();
    const pincode = document.getElementById('q-pincode').value.trim();
    const submitBtn = document.getElementById('q-submit-btn');

    if (!phone || phone.length < 10) {
        return window.showAlert("Validation", "Please enter a valid 10-digit phone number", "error");
    }

    const originalHtml = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Saving...';
    submitBtn.disabled = true;

    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${window.API_URL}/leads`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                phone_number: phone,
                customer_name: name,
                city: village,
                district: district,
                pincode: pincode,
                source: 'manual',
                language: 'EN' // Default
            })
        });

        const result = await response.json();

        if (response.ok) {
            window.hideModal();
            window.showAlert("Success", "Lead created successfully!", "success");
            // Refresh lead list if function exists
            if (typeof window.initLeadList === 'function') {
                window.initLeadList(window.currentBaseFilters || {});
            }
        } else {
            // Check for specific duplicate flag from backend
            if (result.duplicate && result.lead_id) {
                window.showAlert("Duplicate Lead", result.message, "warning");
                // Option: Redirect to the existing lead's detail page if desired
                // window.location.href = `lead-details.html?id=${result.lead_id}`;
            } else {
                window.showAlert("Creation Failed", result.message || "Failed to create lead", "error");
            }
        }
    } catch (err) {
        console.error('Submit lead error:', err);
        window.showAlert("Connection Error", "Failed to connect to server", "error");
    } finally {
        submitBtn.innerHTML = originalHtml;
        submitBtn.disabled = false;
    }
};

// ─── Export Selected Leads' WhatsApp Chats (Admin & Super Admin Only) ──
window.exportSelectedChats = async function () {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const normRole = (user.role_name || user.role || '').replace(/[-_]/g, ' ').toLowerCase().trim();
    if (normRole !== 'admin' && normRole !== 'super admin' && normRole !== 'superadmin') {
        if (typeof window.showAlert === 'function') window.showAlert('Access Denied', 'Only Admin and Super Admin can export chats.', 'error');
        return;
    }

    const currentById = new Map((window.currentLeadsList || []).map(l => [l.lead_id, l]));
    const phones = (window.currentSelectedLeadIds || [])
        .map(id => currentById.get(id) || (window.selectedLeadsCache && window.selectedLeadsCache[id]))
        .filter(Boolean)
        .map(l => l.phone_number || l.phone)
        .filter(Boolean);

    if (phones.length === 0) {
        if (typeof window.showAlert === 'function') window.showAlert('No Leads Selected', 'Please select at least one lead.', 'warning');
        else alert('Please select at least one lead.');
        return;
    }

    const btn = document.getElementById('btn-export-selected-chats');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Exporting...';
    }

    try {
        const token = localStorage.getItem('token');
        const apiUrl = (typeof API_URL !== 'undefined' ? API_URL : window.API_URL);
        const res = await fetch(`${apiUrl}/whatsapp/export-bulk`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ phones })
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to export chats');
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'chat_export_bulk.txt';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    } catch (err) {
        if (typeof window.showAlert === 'function') window.showAlert('Export Failed', err.message, 'error');
        else alert('Export Failed: ' + err.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
};

// Show Chat Export button only for Admin & Super Admin
(function initChatExportBtnVisibility() {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const normRole = (user.role_name || user.role || '').replace(/[-_]/g, ' ').toLowerCase().trim();
    if (normRole === 'admin' || normRole === 'super admin' || normRole === 'superadmin') {
        const checkBtn = () => {
            const btn = document.getElementById('btn-export-selected-chats');
            if (btn) btn.style.display = 'inline-flex';
        };
        checkBtn();
        document.addEventListener('DOMContentLoaded', checkBtn);
    }
})();

// ─── Export Leads to Excel (CSV) ──────────────────────────────
window.exportLeadsToExcel = async function () {
    // Determine which leads to export
    let leadsToExport = [];

    if (window.currentSelectedLeadIds && window.currentSelectedLeadIds.length > 0) {
        // Export all checked leads across all pages
        const currentById = new Map((window.currentLeadsList || []).map(l => [l.lead_id, l]));
        leadsToExport = window.currentSelectedLeadIds
            .map(id => currentById.get(id) || (window.selectedLeadsCache && window.selectedLeadsCache[id]))
            .filter(Boolean);
    } else {
        // Fetch all matching leads from backend (limit=all) with current filters
        const btn = document.getElementById('btnExportExcel');
        const originalHtml = btn ? btn.innerHTML : 'Export Excel';
        if (btn) {
            btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Exporting...';
            btn.disabled = true;
        }

        try {
            const token = localStorage.getItem('token');
            const params = new URLSearchParams();

            // Reconstruct current filters
            if (window.currentBaseFilters) {
                Object.entries(window.currentBaseFilters).forEach(([k, v]) => { if (v) params.append(k, v); });
            }

            const statusF = document.getElementById('leadStatusFilter');
            const scoreF = document.getElementById('leadScoreFilter');
            const priorityF = document.getElementById('leadPriorityFilter');
            const timeSlotF = document.getElementById('leadTimeSlotFilter');
            const staffF = document.getElementById('leadStaffFilter');
            const campaignF = document.getElementById('leadCampaignFilter');
            const dateF = document.getElementById('leadDateFilter');
            const searchInput = document.getElementById('leadSearch');

            if (statusF && statusF.value !== 'all') params.set('status', statusF.value);
            if (scoreF && scoreF.value !== 'all') params.set('score', scoreF.value);
            if (priorityF && priorityF.value !== 'all') params.set('priority', priorityF.value);
            if (timeSlotF && timeSlotF.value !== 'all') params.set('time_slot', timeSlotF.value);
            const activeCampVal = (campaignF && campaignF.value !== 'all') ? campaignF.value : (campaignInactiveF && campaignInactiveF.value !== 'all' ? campaignInactiveF.value : 'all');
        if (activeCampVal !== 'all') params.set('campaign_id', activeCampVal);
            if (staffF && staffF.value !== 'all') {
                if (staffF.value === 'unassigned') {
                    params.set('is_unassigned', 'true');
                } else {
                    params.set('assigned_to', staffF.value);
                }
            }
            if (dateF && dateF.value) params.set('date', dateF.value);
            if (searchInput && searchInput.value) params.set('search', searchInput.value);

            // Request full list
            params.set('limit', 'all');

            const response = await fetch(`${API_URL}/leads?${params.toString()}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!response.ok) throw new Error('API Error');
            const result = await response.json();
            leadsToExport = result.leads || [];
        } catch (err) {
            console.error('Export fetch error:', err);
            window.showAlert("Export Failed", "Failed to retrieve matching leads from server", "error");
            if (btn) {
                btn.innerHTML = originalHtml;
                btn.disabled = false;
            }
            return;
        }

        if (btn) {
            btn.innerHTML = originalHtml;
            btn.disabled = false;
        }
    }

    if (!leadsToExport || leadsToExport.length === 0) {
        if (window.showAlert) {
            window.showAlert("Export Failed", "No leads available to export.", "info");
        } else {
            alert("No leads available to export.");
        }
        return;
    }

    // Standardized export layout across ALL tabs (All Leads, Lost, Followups, MildHot, Today, Open, New, etc.)
    const headers = ["Phone Number", "Priority", "Preferred Time Slot", "Product Name", "Campaign Tag / Code", "Assigned Staff", "Date and Time", "Farmer Name"];
    let csvContent = headers.join(",") + "\n";

    leadsToExport.forEach(lead => {
        const bAns = lead.bot_answered !== undefined ? lead.bot_answered : 0;
        const bTot = lead.bot_total || 5;
        let priorityStr = 'NONE';
        if (lead.bot_priority) {
            priorityStr = lead.bot_priority.toUpperCase();
        } else if (lead.score) {
            priorityStr = lead.score.toUpperCase();
        } else if (bAns >= 4) {
            priorityStr = 'HIGH';
        } else if (bAns >= 2) {
            priorityStr = 'MEDIUM';
        } else if (bAns >= 1) {
            priorityStr = 'LOW';
        }
        const priorityFull = priorityStr.includes('/') ? priorityStr : `${priorityStr} (${bAns}/${bTot})`;

        let prodName = lead.campaign_product_name || lead.product_name || lead.product_interest || '';
        if (!prodName && lead.bot_variables) {
            try {
                const vars = typeof lead.bot_variables === 'string' ? JSON.parse(lead.bot_variables) : lead.bot_variables;
                prodName = vars.product_interest || vars.product || vars.barrow_type || '';
            } catch (e) { }
        }
        if (!prodName) prodName = '-';

        const campaignCode = lead.campaign_id_code || lead.campaign_name || lead.campaign_tag || lead.first_message || lead.source || 'Direct';
        const farmerName = lead.customer_name || lead.farmer_name || '-';
        const assignedStaff = lead.assigned_to_name ? `${lead.assigned_to_name}${lead.assigned_by_name ? ` (By: ${lead.assigned_by_name})` : ''}` : (lead.assigned_name || lead.staff_name || 'Unassigned');
        const dateTimeStr = lead.created_at ? new Date(lead.created_at).toLocaleString('en-IN') : '-';
        const timeSlotStr = lead.preferred_time_slot || 'Anytime';

        const row = [
            `"${lead.phone_number || ''}"`,
            `"${priorityFull}"`,
            `"${timeSlotStr.replace(/"/g, '""')}"`,
            `"${prodName.replace(/"/g, '""')}"`,
            `"${campaignCode.replace(/"/g, '""').replace(/\n/g, ' ')}"`,
            `"${assignedStaff.replace(/"/g, '""')}"`,
            `"${dateTimeStr}"`,
            `"${farmerName.replace(/"/g, '""')}"`
        ];
        csvContent += row.join(",") + "\n";
    });

    // Create a Blob and trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    // Get active tab name for filename
    const activeTab = document.querySelector('.nav-tab.active');
    let tabName = "Leads";
    if (activeTab) {
        const filter = activeTab.getAttribute('data-filter');
        const nameMap = {
            open: 'Open_Leads',
            today: 'Todays_Leads',
            hot: 'Hot_Leads',
            followup: 'FollowUps_Mild',
            lost: 'Lost_Leads',
            all: 'All_Leads',
            new: 'New_Leads'
        };
        tabName = nameMap[filter] || 'Leads';
    }

    const dateStr = new Date().toISOString().split('T')[0];
    const filename = `${tabName}_${dateStr}.csv`;

    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

function initGlobalSearch() {
    document.querySelectorAll('.search-bar input').forEach(input => {
        input.addEventListener('focus', () => console.log('Search focus...'));
    });
}

// Clear legacy permanent session dismissal blacklist keys so alerts aren't blocked
try {
    sessionStorage.removeItem('dismissed_human_alerts');
    sessionStorage.removeItem('dismissed_payment_order_ids');
    sessionStorage.removeItem('dismissed_payment_order_id');
} catch (e) { }

// Helper to manage temporary snoozed human alert IDs (45s default snooze)
function getDismissedAlerts() {
    try {
        const snoozed = JSON.parse(sessionStorage.getItem('snoozed_human_alerts') || '{}');
        const now = Date.now();
        const activeSnoozes = [];
        for (const [id, exp] of Object.entries(snoozed)) {
            if (exp && now < exp) {
                activeSnoozes.push(String(id));
            }
        }
        return activeSnoozes;
    } catch (e) {
        return [];
    }
}

function markAlertAsDismissed(identifier, durationMs = 45000) {
    if (!identifier) return;
    try {
        const snoozed = JSON.parse(sessionStorage.getItem('snoozed_human_alerts') || '{}');
        snoozed[String(identifier)] = Date.now() + durationMs;
        sessionStorage.setItem('snoozed_human_alerts', JSON.stringify(snoozed));
    } catch (e) { }
}

window.unmarkAlertAsDismissed = function (identifier) {
    if (!identifier) return;
    try {
        const snoozed = JSON.parse(sessionStorage.getItem('snoozed_human_alerts') || '{}');
        delete snoozed[String(identifier)];
        sessionStorage.setItem('snoozed_human_alerts', JSON.stringify(snoozed));
    } catch (e) { }
};

window.retriggerBotFlow = async function (sessionIdOrPhone) {
    if (!sessionIdOrPhone) return;
    const token = localStorage.getItem('token');
    try {
        const res = await fetch(`${window.API_URL}/chatbot/sessions/retrigger`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ sessionId: sessionIdOrPhone, phone: sessionIdOrPhone })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to re-trigger flow');

        window.showAlert('Flow Re-Triggered', 'Chatbot flow resumed and prompt sent to customer on WhatsApp!', 'success');

        // Remove toast if active
        const toast = document.getElementById('telecaller-human-alert-toast');
        if (toast) toast.remove();

        // Refresh UI if functions exist
        if (typeof window.fetchPendingHumanAlerts === 'function') window.fetchPendingHumanAlerts();
        if (typeof window.loadLeads === 'function') window.loadLeads();
    } catch (err) {
        window.showAlert('Error', err.message, 'error');
    }
};

window.takeoverBotFlow = async function (sessionIdOrPhone) {
    if (!sessionIdOrPhone) return;
    const token = localStorage.getItem('token');
    try {
        const res = await fetch(`${window.API_URL}/chatbot/sessions/takeover`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ sessionId: sessionIdOrPhone, phone: sessionIdOrPhone })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to take over flow');

        markAlertAsDismissed(sessionIdOrPhone);
        const toast = document.getElementById('telecaller-human-alert-toast');
        if (toast) toast.remove();

        window.showAlert('Bot Paused', 'Chatbot flow paused for manual telecaller takeover!', 'info');
    } catch (err) {
        window.showAlert('Error', err.message, 'error');
    }
};

window.openTelecallerChat = function (phone, sessionId) {
    if (!phone) return;
    markAlertAsDismissed(phone);
    if (sessionId) markAlertAsDismissed(sessionId);
    const toast = document.getElementById('telecaller-human-alert-toast');
    if (toast) toast.remove();
    window.location.href = `${window.ROOT_PATH}modules/whatsapp/whatsapp.html?phone=${encodeURIComponent(phone)}`;
};

window.dismissHumanAlertToast = function (identifier) {
    if (identifier) {
        markAlertAsDismissed(identifier);
    } else if (window._currentActiveAlertId) {
        markAlertAsDismissed(window._currentActiveAlertId);
    }
    const toast = document.getElementById('telecaller-human-alert-toast');
    if (toast) toast.remove();
};

window.areNotificationPopupsEnabled = function () {
    return localStorage.getItem('notifications_enabled') !== 'false';
};

window.dismissAllNotificationPopups = function () {
    const toast = document.getElementById('telecaller-human-alert-toast');
    if (toast) toast.remove();
    const callAlert = document.getElementById('floatingCallSupportAlert');
    if (callAlert) callAlert.remove();
    const payAlert = document.getElementById('floatingPaymentAlert');
    if (payAlert) payAlert.remove();
};

let lastAlertCount = 0;
window.fetchPendingHumanAlerts = async function () {
    const token = localStorage.getItem('token');
    if (!token) return;

    // Skip polling if browser network IO is suspended or offline
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    // Notifications popup check: if disabled, ensure all popups are removed and do not fetch/display
    if (!window.areNotificationPopupsEnabled()) {
        const toast = document.getElementById('telecaller-human-alert-toast');
        if (toast) toast.remove();
        const callAlert = document.getElementById('floatingCallSupportAlert');
        if (callAlert) callAlert.remove();
        lastAlertCount = 0;
        return;
    }

    const soundMuted = localStorage.getItem('notification_sound_muted') === 'true';

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);

        const res = await fetch(`${window.API_URL}/chatbot/sessions/human-needed`, {
            headers: { 'Authorization': `Bearer ${token}` },
            signal: controller.signal
        }).catch(err => {
            // Silently swallow suspended network / offline errors
            return null;
        });

        clearTimeout(timeoutId);

        if (!res || !res.ok) return;

        let alerts = await res.json();
        if (!Array.isArray(alerts) || alerts.length === 0) {
            const toast = document.getElementById('telecaller-human-alert-toast');
            if (toast) toast.remove();
            const callAlert = document.getElementById('floatingCallSupportAlert');
            if (callAlert) callAlert.remove();
            lastAlertCount = 0;
            return;
        }

        // Telecaller client-side assignment check: only show alerts for leads assigned to this user
        try {
            const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
            const role = String(currentUser.role || '').toLowerCase();
            const isAdmin = role === 'admin' || role === 'super-admin' || role.includes('admin');
            const isWm = role === 'whatsapp_manager' || role.includes('whatsapp');
            if (!isAdmin && !isWm) {
                const currentUserId = String(currentUser.id || currentUser.user_id || '');
                if (currentUserId) {
                    alerts = alerts.filter(a => a.assigned_to && String(a.assigned_to) === currentUserId);
                } else {
                    alerts = [];
                }
            }
        } catch (e) { }

        const dismissedList = getDismissedAlerts();
        const activeAlerts = alerts.filter(a =>
            !dismissedList.includes(String(a.session_id)) &&
            !dismissedList.includes(String(a.phone))
        );

        if (activeAlerts.length === 0) {
            const toast = document.getElementById('telecaller-human-alert-toast');
            if (toast) toast.remove();
            const callAlert = document.getElementById('floatingCallSupportAlert');
            if (callAlert) callAlert.remove();
            lastAlertCount = 0;
            return;
        }

        const callSupportAlerts = activeAlerts.filter(a => a.is_call_support);
        const nonSupportAlerts = activeAlerts.filter(a => !a.is_call_support);

        // 1. Show Yellow Floating Alert for Call Support
        if (callSupportAlerts.length > 0) {
            if (typeof window.showCallSupportAlert === 'function') {
                window.showCallSupportAlert(callSupportAlerts[0], callSupportAlerts.length);
            }
        } else {
            const callAlert = document.getElementById('floatingCallSupportAlert');
            if (callAlert) callAlert.remove();
        }

        const firstAlert = activeAlerts[0];
        window._currentActiveAlertId = firstAlert.session_id || firstAlert.phone;

        // Play alert chime sound if new alert arrives AND sound is not muted
        if (activeAlerts.length > lastAlertCount && !soundMuted) {
            if (typeof window.playPaymentNotificationSound === 'function') {
                window.playPaymentNotificationSound();
            } else {
                try {
                    const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
                    audio.play().catch(() => { });
                } catch (e) { }
            }
        }
        lastAlertCount = activeAlerts.length;

        // 2. Show Red Bottom Toast ONLY for Standard Non-Support Human Takeovers
        if (nonSupportAlerts.length === 0) {
            const toast = document.getElementById('telecaller-human-alert-toast');
            if (toast) toast.remove();
        } else {
            let toast = document.getElementById('telecaller-human-alert-toast');
            if (!toast) {
                toast = document.createElement('div');
                toast.id = 'telecaller-human-alert-toast';
                toast.style.cssText = `
                    position: fixed;
                    bottom: 24px;
                    right: 24px;
                    background: #0f172a;
                    color: #ffffff;
                    padding: 16px 20px;
                    border-radius: 14px;
                    box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3), 0 8px 10px -6px rgba(0,0,0,0.2);
                    border-left: 5px solid #ef4444;
                    z-index: 99999;
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                    max-width: 380px;
                    font-family: 'Inter', sans-serif;
                    animation: fcmSlideIn 0.35s ease-out;
                `;
                document.body.appendChild(toast);
            }

            const alertItem = nonSupportAlerts[0];
            const custName = alertItem.customer_name || 'WhatsApp Customer';
            const phone = alertItem.phone || alertItem.phone_number || '';
            const sessionId = alertItem.session_id || phone;
            const msgSnippet = alertItem.last_message ? `"${alertItem.last_message.slice(0, 45)}..."` : 'Requested human agent takeover';

            toast.style.borderLeft = '5px solid #ef4444';
            toast.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-weight:700; font-size:13.5px; color:#f87171; display:flex; align-items:center; gap:6px;">
                        <i class="fa-solid fa-triangle-exclamation" style="font-size:15px;"></i>
                        🚨 Human Assistance Needed (${nonSupportAlerts.length})
                    </span>
                    <button onclick="window.dismissHumanAlertToast('${sessionId}')" style="background:transparent; border:none; color:#94a3b8; cursor:pointer; font-size:14px;">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
                <div style="display:flex; font-size:12.5px; color:#cbd5e1; line-height:1.4;">
                    Customer <strong>${escapeHtml(custName)}</strong> (${escapeHtml(phone)})<br>
                    <span style="font-size:11.5px; color:#94a3b8; font-style:italic;">${escapeHtml(msgSnippet)}</span>
                </div>
                <div style="display:flex; gap:8px; margin-top:4px;">
                    <button onclick="window.openTelecallerChat('${phone}', '${sessionId}')" style="background:#ef4444; color:#fff; border:none; padding:7px 12px; border-radius:7px; font-weight:700; font-size:12px; cursor:pointer; flex:1;">
                        <i class="fa-solid fa-headset"></i> Takeover Chat
                    </button>
                    <button onclick="window.retriggerBotFlow('${sessionId}')" style="background:#3b82f6; color:#fff; border:none; padding:7px 12px; border-radius:7px; font-weight:700; font-size:12px; cursor:pointer; flex:1;">
                        <i class="fa-solid fa-rotate-right"></i> Re-Trigger Flow
                    </button>
                </div>
            `;
        }
    } catch (err) {
        // Silently swallow network polling errors
    }
};

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Start polling pending human handoff alerts every 6 seconds
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(window.fetchPendingHumanAlerts, 500);
        setInterval(() => {
            if (!document.hidden) window.fetchPendingHumanAlerts();
        }, 6000);
    });
} else {
    setTimeout(window.fetchPendingHumanAlerts, 500);
    setInterval(() => {
        if (!document.hidden) window.fetchPendingHumanAlerts();
    }, 6000);
}

// Global protection: Prevent mouse wheel scroll from incrementing/decrementing number inputs
document.addEventListener('wheel', function (e) {
    if (document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'number') {
        document.activeElement.blur();
    }
}, { passive: true });

// ============================================================
// Global OTP Reset / Change Password Modal
// ============================================================
window.openPasswordResetOtpModal = function (options = {}) {
    const targetUserId = options.targetUserId || null;
    const targetUserEmail = options.targetUserEmail || null;

    // Remove existing modal if any
    const existingModal = document.getElementById('sgbOtpResetModal');
    if (existingModal) existingModal.remove();

    // Create Modal Element
    const modalDiv = document.createElement('div');
    modalDiv.id = 'sgbOtpResetModal';
    modalDiv.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
        background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(4px);
        display: flex; align-items: center; justify-content: center;
        z-index: 999999; animation: fadeInModal 0.2s ease-out;
    `;

    modalDiv.innerHTML = `
        <style>
            @keyframes fadeInModal { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
            .otp-digit-box {
                width: 50px; height: 55px; text-align: center; font-size: 1.5rem; font-weight: 700;
                border: 2px solid #cbd5e1; border-radius: 10px; outline: none; transition: all 0.2s;
                background: #f8fafc; color: #0f172a;
            }
            .otp-digit-box:focus {
                border-color: #2563eb; background: #ffffff; box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.15);
            }
            .otp-digit-box:disabled {
                background: #e2e8f0; cursor: not-allowed; opacity: 0.6;
            }
        </style>
        <div style="background: #ffffff; width: 100%; max-width: 480px; border-radius: 16px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25); overflow: hidden; font-family: inherit;">
            <!-- Modal Header -->
            <div style="background: linear-gradient(135deg, #064e3b 0%, #047857 100%); padding: 1.25rem 1.5rem; color: #ffffff; display: flex; justify-content: space-between; align-items: center;">
                <div style="display: flex; align-items: center; gap: 0.75rem;">
                    <div style="width: 36px; height: 36px; background: rgba(255,255,255,0.15); border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 1.1rem;">
                        <i class="fas fa-key"></i>
                    </div>
                    <div>
                        <h3 style="margin: 0; font-size: 1.1rem; font-weight: 700; color: #ffffff;">Reset Password</h3>
                        <p style="margin: 2px 0 0 0; font-size: 0.78rem; color: #a7f3d0;">OTP Email Verification</p>
                    </div>
                </div>
                <button type="button" id="closeOtpModalBtn" style="background: none; border: none; color: #ffffff; font-size: 1.5rem; cursor: pointer; opacity: 0.8; transition: opacity 0.2s;">&times;</button>
            </div>

            <!-- Modal Body -->
            <div style="padding: 1.5rem;">
                <!-- Error Alert Box -->
                <div id="otpModalAlert" style="display: none; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.85rem; margin-bottom: 1.25rem; font-weight: 500;"></div>

                <!-- Password Inputs -->
                <div style="margin-bottom: 1rem;">
                    <label for="otpNewPasswordInput" style="display: block; font-size: 0.85rem; font-weight: 600; color: #334155; margin-bottom: 0.4rem;">New Password</label>
                    <div style="position: relative;">
                        <input type="password" id="otpNewPasswordInput" placeholder="Enter new password (min 6 chars)" style="width: 100%; padding: 0.65rem 2.5rem 0.65rem 0.85rem; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.9rem; outline: none; box-sizing: border-box;">
                        <i class="fas fa-eye" id="toggleNewPwdEye" style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8; cursor: pointer;"></i>
                    </div>
                </div>

                <div style="margin-bottom: 1.25rem;">
                    <label for="otpConfirmPasswordInput" style="display: block; font-size: 0.85rem; font-weight: 600; color: #334155; margin-bottom: 0.4rem;">Confirm Password</label>
                    <div style="position: relative;">
                        <input type="password" id="otpConfirmPasswordInput" placeholder="Re-enter new password" style="width: 100%; padding: 0.65rem 2.5rem 0.65rem 0.85rem; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.9rem; outline: none; box-sizing: border-box;">
                        <i class="fas fa-eye" id="toggleConfirmPwdEye" style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); color: #94a3b8; cursor: pointer;"></i>
                    </div>
                </div>

                <!-- Send OTP Button -->
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; gap: 0.75rem;">
                    <button type="button" id="btnSendResetOtp" class="btn btn-primary" style="flex: 1; padding: 0.65rem 1rem; border-radius: 8px; background: #2563eb; color: #fff; font-weight: 600; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.5rem;">
                        <i class="fas fa-paper-plane"></i> <span id="btnSendOtpText">Send OTP to Email</span>
                    </button>
                    <button type="button" id="btnResendResetOtp" class="btn btn-outline" style="display: none; padding: 0.65rem 1rem; border-radius: 8px; border: 1px solid #cbd5e1; background: #f8fafc; color: #475569; font-weight: 600; cursor: pointer;">
                        Resend OTP <span id="resendCountdownSpan"></span>
                    </button>
                </div>

                <!-- OTP Input Area (Initially Disabled) -->
                <div id="otpInputSection" style="opacity: 0.5; pointer-events: none; transition: all 0.3s; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 1.25rem; text-align: center;">
                    <div style="font-size: 0.82rem; color: #475569; margin-bottom: 1rem; font-weight: 500;">
                        Enter 4-Digit OTP received on email <span id="maskedEmailSpan" style="font-weight: 700; color: #0f172a;"></span>
                    </div>

                    <div style="display: flex; justify-content: center; gap: 0.75rem; margin-bottom: 1rem;">
                        <input type="text" maxlength="1" class="otp-digit-box" id="otpBox1" autocomplete="off" disabled>
                        <input type="text" maxlength="1" class="otp-digit-box" id="otpBox2" autocomplete="off" disabled>
                        <input type="text" maxlength="1" class="otp-digit-box" id="otpBox3" autocomplete="off" disabled>
                        <input type="text" maxlength="1" class="otp-digit-box" id="otpBox4" autocomplete="off" disabled>
                    </div>

                    <div id="otpAttemptsBadge" style="font-size: 0.78rem; font-weight: 600; color: #0284c7; margin-bottom: 0.5rem;">
                        Attempts remaining: 4 of 4
                    </div>
                </div>
            </div>

            <!-- Modal Footer -->
            <div style="background: #f8fafc; padding: 1rem 1.5rem; border-top: 1px solid #e2e8f0; display: flex; justify-content: flex-end; gap: 0.75rem;">
                <button type="button" id="btnCancelOtpModal" style="padding: 0.6rem 1.2rem; border-radius: 8px; border: 1px solid #cbd5e1; background: #ffffff; color: #475569; font-weight: 600; cursor: pointer;">Cancel</button>
                <button type="button" id="btnSubmitOtpReset" disabled style="padding: 0.6rem 1.4rem; border-radius: 8px; background: #10b981; color: #ffffff; font-weight: 600; border: none; cursor: not-allowed; opacity: 0.6; display: flex; align-items: center; gap: 0.5rem;">
                    <i class="fas fa-check-circle"></i> Reset Password
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modalDiv);

    // Elements
    const alertBox = document.getElementById('otpModalAlert');
    const newPwdInput = document.getElementById('otpNewPasswordInput');
    const confirmPwdInput = document.getElementById('otpConfirmPasswordInput');
    const btnSendOtp = document.getElementById('btnSendResetOtp');
    const btnSendOtpText = document.getElementById('btnSendOtpText');
    const btnResendOtp = document.getElementById('btnResendResetOtp');
    const resendCountdownSpan = document.getElementById('resendCountdownSpan');
    const otpSection = document.getElementById('otpInputSection');
    const maskedEmailSpan = document.getElementById('maskedEmailSpan');
    const attemptsBadge = document.getElementById('otpAttemptsBadge');
    const btnSubmit = document.getElementById('btnSubmitOtpReset');
    const boxes = [
        document.getElementById('otpBox1'),
        document.getElementById('otpBox2'),
        document.getElementById('otpBox3'),
        document.getElementById('otpBox4')
    ];

    let resendTimer = null;
    let lockTimer = null;

    function showAlert(msg, isError = true) {
        alertBox.style.display = 'block';
        alertBox.style.background = isError ? '#fef2f2' : '#f0fdf4';
        alertBox.style.color = isError ? '#991b1b' : '#166534';
        alertBox.style.border = isError ? '1px solid #fecaca' : '1px solid #bbf7d0';
        alertBox.innerHTML = msg;
    }

    function hideAlert() {
        alertBox.style.display = 'none';
    }

    // Toggle Password Visibility
    document.getElementById('toggleNewPwdEye').addEventListener('click', function () {
        const type = newPwdInput.type === 'password' ? 'text' : 'password';
        newPwdInput.type = type;
        this.className = type === 'password' ? 'fas fa-eye' : 'fas fa-eye-slash';
    });

    document.getElementById('toggleConfirmPwdEye').addEventListener('click', function () {
        const type = confirmPwdInput.type === 'password' ? 'text' : 'password';
        confirmPwdInput.type = type;
        this.className = type === 'password' ? 'fas fa-eye' : 'fas fa-eye-slash';
    });

    // Handle Close
    function closeModal() {
        if (resendTimer) clearInterval(resendTimer);
        if (lockTimer) clearInterval(lockTimer);
        modalDiv.remove();
    }
    document.getElementById('closeOtpModalBtn').addEventListener('click', closeModal);
    document.getElementById('btnCancelOtpModal').addEventListener('click', closeModal);

    // Auto-focus and navigation for OTP Boxes
    boxes.forEach((box, index) => {
        box.addEventListener('input', (e) => {
            const val = box.value.replace(/[^0-9]/g, '');
            box.value = val;
            if (val && index < 3) {
                boxes[index + 1].focus();
            }
            checkOtpComplete();
        });

        box.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' && !box.value && index > 0) {
                boxes[index - 1].focus();
            }
        });

        box.addEventListener('paste', (e) => {
            e.preventDefault();
            const pasteData = (e.clipboardData || window.clipboardData).getData('text').trim().replace(/[^0-9]/g, '');
            if (pasteData.length >= 4) {
                for (let i = 0; i < 4; i++) {
                    boxes[i].value = pasteData[i] || '';
                }
                boxes[3].focus();
                checkOtpComplete();
            }
        });
    });

    function checkOtpComplete() {
        const code = boxes.map(b => b.value).join('');
        if (code.length === 4) {
            btnSubmit.disabled = false;
            btnSubmit.style.cursor = 'pointer';
            btnSubmit.style.opacity = '1';
        } else {
            btnSubmit.disabled = true;
            btnSubmit.style.cursor = 'not-allowed';
            btnSubmit.style.opacity = '0.6';
        }
    }

    function startResendCooldown(seconds = 30) {
        btnResendOtp.style.display = 'inline-block';
        btnResendOtp.disabled = true;
        let left = seconds;
        resendCountdownSpan.textContent = `(${left}s)`;
        if (resendTimer) clearInterval(resendTimer);
        resendTimer = setInterval(() => {
            left--;
            if (left <= 0) {
                clearInterval(resendTimer);
                resendCountdownSpan.textContent = '';
                btnResendOtp.disabled = false;
            } else {
                resendCountdownSpan.textContent = `(${left}s)`;
            }
        }, 1000);
    }

    function startLockoutCountdown(lockSeconds = 120) {
        boxes.forEach(b => { b.disabled = true; b.value = ''; });
        btnSubmit.disabled = true;
        btnSubmit.style.cursor = 'not-allowed';
        btnSubmit.style.opacity = '0.6';
        btnSendOtp.disabled = true;
        btnResendOtp.disabled = true;

        let left = lockSeconds;
        showAlert(`🔒 Maximum 4 OTP attempts exceeded. Locked for <strong id="lockTimerSec">${Math.floor(left / 60)}m ${left % 60}s</strong>.`, true);

        if (lockTimer) clearInterval(lockTimer);
        lockTimer = setInterval(() => {
            left--;
            const min = Math.floor(left / 60);
            const sec = left % 60;
            const timerEl = document.getElementById('lockTimerSec');
            if (timerEl) timerEl.textContent = `${min}m ${sec < 10 ? '0' : ''}${sec}s`;

            if (left <= 0) {
                clearInterval(lockTimer);
                hideAlert();
                attemptsBadge.textContent = 'Lock period ended. Please click Send OTP to try again.';
                attemptsBadge.style.color = '#10b981';
                btnSendOtp.disabled = false;
            }
        }, 1000);
    }

    // Function to Request OTP
    async function requestOtp() {
        hideAlert();
        const pwd = newPwdInput.value;
        const confirmPwd = confirmPwdInput.value;

        if (!pwd || pwd.length < 6) {
            showAlert('New password must be at least 6 characters long.');
            newPwdInput.focus();
            return;
        }

        if (pwd !== confirmPwd) {
            showAlert('New password and confirm password do not match.');
            confirmPwdInput.focus();
            return;
        }

        btnSendOtp.disabled = true;
        btnSendOtpText.textContent = 'Sending...';

        try {
            const apiBase = window.API_URL || (window.BASE_URL ? `${window.BASE_URL}/api` : '/api');
            const url = targetUserId ? `${apiBase}/users/${targetUserId}/send-reset-otp` : `${apiBase}/users/send-reset-otp`;
            const token = localStorage.getItem('token');

            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ target_user_id: targetUserId })
            });

            let data = {};
            try {
                data = await res.json();
            } catch (jsonErr) {
                console.warn('Non-JSON response received:', jsonErr);
            }

            if (!res.ok) {
                if (data.locked) {
                    startLockoutCountdown(120);
                } else {
                    showAlert(data.message || `Failed to send OTP email (Server HTTP ${res.status}).`);
                }
                btnSendOtp.disabled = false;
                btnSendOtpText.textContent = 'Send OTP to Email';
                return;
            }

            // Success sending OTP
            showAlert(`✅ 4-Digit OTP sent successfully to ${data.masked_email || 'your email'}.`, false);
            maskedEmailSpan.textContent = `(${data.masked_email || ''})`;

            // Enable OTP input boxes
            otpSection.style.opacity = '1';
            otpSection.style.pointerEvents = 'auto';
            boxes.forEach(b => { b.disabled = false; b.value = ''; });
            boxes[0].focus();

            attemptsBadge.textContent = 'Attempts remaining: 4 of 4';
            attemptsBadge.style.color = '#0284c7';

            btnSendOtpText.textContent = 'OTP Sent';
            startResendCooldown(30);

        } catch (err) {
            console.error('Error requesting OTP:', err);
            showAlert('Network error. Unable to send OTP email.');
            btnSendOtp.disabled = false;
            btnSendOtpText.textContent = 'Send OTP to Email';
        }
    }

    btnSendOtp.addEventListener('click', requestOtp);
    btnResendOtp.addEventListener('click', requestOtp);

    // Submit Password Reset with OTP
    btnSubmit.addEventListener('click', async () => {
        hideAlert();
        const pwd = newPwdInput.value;
        const otpCode = boxes.map(b => b.value).join('');

        if (otpCode.length !== 4) {
            showAlert('Please enter the full 4-digit OTP code.');
            return;
        }

        btnSubmit.disabled = true;
        btnSubmit.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Verifying...`;

        try {
            const apiBase = window.API_URL || (window.BASE_URL ? `${window.BASE_URL}/api` : '/api');
            const url = targetUserId ? `${apiBase}/users/${targetUserId}/verify-reset-otp` : `${apiBase}/users/verify-reset-otp`;
            const token = localStorage.getItem('token');

            const res = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    target_user_id: targetUserId,
                    otp: otpCode,
                    newPassword: pwd
                })
            });

            let data = {};
            try {
                data = await res.json();
            } catch (jsonErr) {
                console.warn('Non-JSON response received:', jsonErr);
            }

            if (!res.ok) {
                btnSubmit.disabled = false;
                btnSubmit.innerHTML = `<i class="fas fa-check-circle"></i> Reset Password`;

                if (data.locked) {
                    startLockoutCountdown(120);
                } else {
                    if (data.remainingAttempts !== undefined) {
                        attemptsBadge.textContent = `Attempts remaining: ${data.remainingAttempts} of 4`;
                        attemptsBadge.style.color = data.remainingAttempts <= 1 ? '#dc2626' : '#d97706';
                    }
                    showAlert(data.message || `Invalid OTP code (HTTP ${res.status}).`);
                }
                return;
            }

            // SUCCESS!
            closeModal();
            if (window.showAlert) {
                window.showAlert('Success', 'Password has been reset successfully!', 'success');
            } else {
                alert('Password has been reset successfully!');
            }

        } catch (err) {
            console.error('Error verifying OTP:', err);
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = `<i class="fas fa-check-circle"></i> Reset Password`;
            showAlert('Network error while resetting password.');
        }
    });
};

// Helper function to make dialer modal smoothly draggable across screen
window.makeDialerDraggable = function (modalEl, handleEl) {
    if (!modalEl || !handleEl) return;
    let isDragging = false;
    let startX = 0, startY = 0, initialLeft = 0, initialTop = 0;

    handleEl.style.cursor = 'move';

    function onDragStart(e) {
        if (e.target.closest('.dialer-close-btn')) return;

        isDragging = true;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;

        const rect = modalEl.getBoundingClientRect();
        startX = clientX;
        startY = clientY;
        initialLeft = rect.left;
        initialTop = rect.top;

        modalEl.style.right = 'auto';
        modalEl.style.bottom = 'auto';
        modalEl.style.left = `${initialLeft}px`;
        modalEl.style.top = `${initialTop}px`;
        modalEl.style.userSelect = 'none';

        document.addEventListener('mousemove', onDragMove);
        document.addEventListener('mouseup', onDragEnd);
        document.addEventListener('touchmove', onDragMove, { passive: false });
        document.addEventListener('touchend', onDragEnd);
    }

    function onDragMove(e) {
        if (!isDragging) return;
        if (e.cancelable) e.preventDefault();

        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;

        const dx = clientX - startX;
        const dy = clientY - startY;

        let newLeft = initialLeft + dx;
        let newTop = initialTop + dy;

        const maxLeft = window.innerWidth - modalEl.offsetWidth - 10;
        const maxTop = window.innerHeight - modalEl.offsetHeight - 10;

        newLeft = Math.max(10, Math.min(newLeft, maxLeft));
        newTop = Math.max(10, Math.min(newTop, maxTop));

        modalEl.style.left = `${newLeft}px`;
        modalEl.style.top = `${newTop}px`;
    }

    function onDragEnd() {
        isDragging = false;
        modalEl.style.userSelect = 'auto';
        document.removeEventListener('mousemove', onDragMove);
        document.removeEventListener('mouseup', onDragEnd);
        document.removeEventListener('touchmove', onDragMove);
        document.removeEventListener('touchend', onDragEnd);
    }

    handleEl.addEventListener('mousedown', onDragStart);
    handleEl.addEventListener('touchstart', onDragStart, { passive: true });
};

// ============================================================
// GLOBAL CLICK-TO-CALL PHONE DIALER WIDGET
// ============================================================
window.initGlobalPhoneDialer = function () {
    if (document.getElementById('globalPhoneDialerModal')) return;

    // 0. Inject Dialing CSS Styles dynamically into head
    if (!document.getElementById('globalDialerStyles')) {
        const style = document.createElement('style');
        style.id = 'globalDialerStyles';
        style.innerHTML = `
            .global-dialer-floating-btn {
                position: fixed !important;
                bottom: 24px !important;
                right: 24px !important;
                width: 52px !important;
                height: 52px !important;
                border-radius: 50% !important;
                background: linear-gradient(135deg, #10b981, #059669) !important;
                color: #ffffff !important;
                border: none !important;
                box-shadow: 0 10px 25px -5px rgba(16, 185, 129, 0.4), 0 8px 10px -6px rgba(0, 0, 0, 0.1) !important;
                cursor: pointer !important;
                z-index: 99990 !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                font-size: 1.35rem !important;
                transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) !important;
            }
            .global-dialer-floating-btn:hover {
                transform: scale(1.1) rotate(5deg) !important;
                box-shadow: 0 14px 28px -4px rgba(16, 185, 129, 0.5) !important;
            }
            .global-dialer-modal {
                position: fixed !important;
                top: 56px !important;
                bottom: auto !important;
                right: 24px !important;
                width: 310px !important;
                background: #ffffff !important;
                border-radius: 16px !important;
                box-shadow: 0 20px 40px -10px rgba(15, 23, 42, 0.3), 0 0 0 1px rgba(15, 23, 42, 0.1) !important;
                z-index: 99999 !important;
                display: none;
                flex-direction: column !important;
                overflow: hidden !important;
                animation: dialerPopIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) !important;
                font-family: 'Inter', system-ui, -apple-system, sans-serif !important;
            }
            @keyframes dialerPopIn {
                from { opacity: 0; transform: translateY(20px) scale(0.95); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            .dialer-header {
                background: #0f172a !important;
                color: #ffffff !important;
                padding: 0.85rem 1rem !important;
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
            }
            .dialer-title {
                font-size: 0.85rem !important;
                font-weight: 800 !important;
                display: flex !important;
                align-items: center !important;
                gap: 0.5rem !important;
                letter-spacing: 0.02em !important;
                color: #ffffff !important;
            }
            .dialer-status-dot {
                width: 8px !important;
                height: 8px !important;
                border-radius: 50% !important;
                background: #10b981 !important;
                box-shadow: 0 0 8px #10b981 !important;
                display: inline-block !important;
            }
            .dialer-close-btn {
                background: transparent !important;
                border: none !important;
                color: #94a3b8 !important;
                font-size: 1.25rem !important;
                cursor: pointer !important;
                line-height: 1 !important;
            }
            .dialer-close-btn:hover { color: #ffffff !important; }
            .dialer-screen {
                padding: 0.85rem !important;
                background: #f8fafc !important;
                border-bottom: 1px solid #e2e8f0 !important;
            }
            .dialer-input-wrapper {
                position: relative !important;
                display: flex !important;
                align-items: center !important;
            }
            .dialer-input {
                width: 100% !important;
                height: 44px !important;
                padding: 0 2.5rem 0 0.85rem !important;
                font-size: 1.2rem !important;
                font-weight: 800 !important;
                letter-spacing: 0.06em !important;
                font-family: monospace, sans-serif !important;
                color: #0f172a !important;
                background: #ffffff !important;
                border: 1.5px solid #cbd5e1 !important;
                border-radius: 10px !important;
                outline: none !important;
                box-sizing: border-box !important;
            }
            .dialer-input:focus {
                border-color: #2563eb !important;
                box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12) !important;
            }
            .dialer-backspace-btn {
                position: absolute !important;
                right: 0.5rem !important;
                background: transparent !important;
                border: none !important;
                color: #64748b !important;
                font-size: 1.1rem !important;
                cursor: pointer !important;
            }
            .dialer-keypad {
                display: grid !important;
                grid-template-columns: repeat(3, 1fr) !important;
                gap: 0.5rem !important;
                padding: 0.85rem !important;
                background: #ffffff !important;
            }
            .keypad-btn {
                height: 48px !important;
                border-radius: 10px !important;
                border: 1px solid #e2e8f0 !important;
                background: #f8fafc !important;
                color: #0f172a !important;
                font-size: 1.2rem !important;
                font-weight: 800 !important;
                cursor: pointer !important;
                display: flex !important;
                flex-direction: column !important;
                align-items: center !important;
                justify-content: center !important;
                user-select: none !important;
                line-height: 1 !important;
            }
            .keypad-btn span.sub {
                font-size: 0.52rem !important;
                font-weight: 700 !important;
                color: #94a3b8 !important;
                margin-top: 1px !important;
            }
            .keypad-btn:hover {
                background: #eff6ff !important;
                border-color: #bfdbfe !important;
                color: #2563eb !important;
            }
            .dialer-action-bar {
                padding: 0.5rem 0.85rem 0.85rem 0.85rem !important;
                background: #ffffff !important;
                display: flex !important;
                align-items: center !important;
                gap: 0.5rem !important;
            }
            .btn-dialer-call {
                flex: 1 !important;
                height: 46px !important;
                border-radius: 10px !important;
                background: linear-gradient(135deg, #10b981, #059669) !important;
                color: #ffffff !important;
                border: none !important;
                font-weight: 800 !important;
                font-size: 0.95rem !important;
                cursor: pointer !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 0.5rem !important;
                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3) !important;
            }
            .btn-dialer-hangup {
                width: 46px !important;
                height: 46px !important;
                border-radius: 10px !important;
                background: #fef2f2 !important;
                color: #ef4444 !important;
                border: 1px solid #fecaca !important;
                font-size: 1.1rem !important;
                cursor: pointer !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
            }
            .dialer-status-banner {
                padding: 0.6rem 0.85rem !important;
                background: #eff6ff !important;
                border-top: 1px solid #dbeafe !important;
                font-size: 0.75rem !important;
                font-weight: 700 !important;
                color: #1e40af !important;
                display: flex !important;
                align-items: center !important;
                gap: 0.5rem !important;
            }
        `;
        document.head.appendChild(style);
    }

    // Remove any existing floating button if present
    const existingFloatBtn = document.getElementById('globalDialerFloatingBtn');
    if (existingFloatBtn) existingFloatBtn.remove();

    // 2. Inject Topbar Phone Icon if topbar exists (skip for customer_support)
    const isSupportPage = window.location.pathname.includes('customer_support');
    if (isSupportPage) {
        const existingDialerBtn = document.getElementById('topbarDialerBtn');
        if (existingDialerBtn) existingDialerBtn.remove();
    } else {
        const profileSection = document.querySelector('.profile-section');
        if (profileSection && !document.getElementById('topbarDialerBtn')) {
            const topbarBtn = document.createElement('button');
            topbarBtn.id = 'topbarDialerBtn';
            topbarBtn.title = 'Open Phone Dialer';
            topbarBtn.style.cssText = 'background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: 0.9rem; transition: all 0.2s;';
            topbarBtn.innerHTML = '<i class="fas fa-phone-alt"></i>';
            topbarBtn.onclick = (e) => {
                e.stopPropagation();
                window.toggleGlobalDialer();
            };
            profileSection.insertBefore(topbarBtn, profileSection.firstChild);
        }
    }

    // 3. Inject Dialer Modal HTML
    const modal = document.createElement('div');
    modal.className = 'global-dialer-modal';
    modal.id = 'globalPhoneDialerModal';
    modal.innerHTML = `
        <div class="dialer-header" id="globalDialerHeader" style="cursor: move;" title="Drag to move dialer anywhere on screen">
            <div class="dialer-title">
                <i class="fas fa-arrows-alt" style="font-size: 0.75rem; opacity: 0.7; margin-right: 2px;"></i>
                <span class="dialer-status-dot"></span>
                <span>Acefone Web Dialer</span>
            </div>
            <button class="dialer-close-btn" onclick="window.toggleGlobalDialer()">&times;</button>
        </div>

        <div class="dialer-screen">
            <div class="dialer-input-wrapper">
                <input type="text" id="globalDialerNumberInput" class="dialer-input" placeholder="Enter phone..." autocomplete="off">
                <button class="dialer-backspace-btn" onclick="window.dialerPressBackspace()" title="Backspace"><i class="fas fa-backspace"></i></button>
            </div>
        </div>

        <div class="dialer-keypad">
            <button class="keypad-btn" onclick="window.dialerPressDigit('1')">1<span class="sub">&nbsp;</span></button>
            <button class="keypad-btn" onclick="window.dialerPressDigit('2')">2<span class="sub">ABC</span></button>
            <button class="keypad-btn" onclick="window.dialerPressDigit('3')">3<span class="sub">DEF</span></button>

            <button class="keypad-btn" onclick="window.dialerPressDigit('4')">4<span class="sub">GHI</span></button>
            <button class="keypad-btn" onclick="window.dialerPressDigit('5')">5<span class="sub">JKL</span></button>
            <button class="keypad-btn" onclick="window.dialerPressDigit('6')">6<span class="sub">MNO</span></button>

            <button class="keypad-btn" onclick="window.dialerPressDigit('7')">7<span class="sub">PQRS</span></button>
            <button class="keypad-btn" onclick="window.dialerPressDigit('8')">8<span class="sub">TUV</span></button>
            <button class="keypad-btn" onclick="window.dialerPressDigit('9')">9<span class="sub">WXYZ</span></button>

            <button class="keypad-btn" onclick="window.dialerPressDigit('*')">*<span class="sub">&nbsp;</span></button>
            <button class="keypad-btn" onclick="window.dialerPressDigit('0')">0<span class="sub">+</span></button>
            <button class="keypad-btn" onclick="window.dialerPressDigit('#')">#<span class="sub">&nbsp;</span></button>
        </div>

        <div class="dialer-action-bar">
            <button class="btn-dialer-call" id="btnGlobalDialerCall" onclick="window.triggerGlobalDialerCall()">
                <i class="fas fa-phone-alt"></i> Call
            </button>
            <button class="btn-dialer-hangup" onclick="window.resetGlobalDialerCall()" title="Clear / Reset">
                <i class="fas fa-phone-slash"></i>
            </button>
        </div>

        <div class="dialer-status-banner" id="globalDialerStatusBanner" style="display: none;">
            <i class="fas fa-spinner fa-spin" id="globalDialerStatusSpinner"></i>
            <span id="globalDialerStatusText">Ready</span>
        </div>
    `;
    document.body.appendChild(modal);

    // Make modal draggable by header
    const headerEl = document.getElementById('globalDialerHeader');
    if (headerEl && window.makeDialerDraggable) {
        window.makeDialerDraggable(modal, headerEl);
    }

    // Keyboard enter key listener
    const numInput = document.getElementById('globalDialerNumberInput');
    if (numInput) {
        numInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                window.triggerGlobalDialerCall();
            }
        });
    }
};

// Toggle Dialer Modal
window.toggleGlobalDialer = function (phoneToPreload) {
    const modal = document.getElementById('globalPhoneDialerModal');
    if (!modal) {
        window.initGlobalPhoneDialer();
        return window.toggleGlobalDialer(phoneToPreload);
    }

    const isVisible = modal.style.display === 'flex';
    if (isVisible && !phoneToPreload) {
        modal.style.display = 'none';
    } else {
        modal.style.display = 'flex';
        const numInput = document.getElementById('globalDialerNumberInput');
        if (numInput) {
            if (phoneToPreload) numInput.value = phoneToPreload;
            numInput.focus();
        }
    }
};

// Keypad digit press
window.dialerPressDigit = function (digit) {
    const numInput = document.getElementById('globalDialerNumberInput');
    if (!numInput) return;
    numInput.value += digit;
    numInput.focus();
};

// Backspace
window.dialerPressBackspace = function () {
    const numInput = document.getElementById('globalDialerNumberInput');
    if (!numInput) return;
    numInput.value = numInput.value.slice(0, -1);
    numInput.focus();
};

// Reset dialer UI
window.resetGlobalDialerCall = function () {
    const numInput = document.getElementById('globalDialerNumberInput');
    if (numInput) numInput.value = '';
    const banner = document.getElementById('globalDialerStatusBanner');
    if (banner) banner.style.display = 'none';
    const callBtn = document.getElementById('btnGlobalDialerCall');
    if (callBtn) {
        callBtn.disabled = false;
        callBtn.innerHTML = '<i class="fas fa-phone-alt"></i> Call';
    }
};

// Trigger Call
window.triggerGlobalDialerCall = async function () {
    const numInput = document.getElementById('globalDialerNumberInput');
    const phone = numInput ? numInput.value.trim() : '';

    if (!phone) {
        if (window.showAlert) window.showAlert('Empty Number', 'Please enter a phone number to dial.', 'error');
        else alert('Please enter a phone number to dial.');
        return;
    }

    const banner = document.getElementById('globalDialerStatusBanner');
    const bannerText = document.getElementById('globalDialerStatusText');
    const bannerSpinner = document.getElementById('globalDialerStatusSpinner');
    const callBtn = document.getElementById('btnGlobalDialerCall');

    if (banner) banner.style.display = 'flex';
    if (bannerText) bannerText.textContent = `Dialing Acefone Agent first...`;
    if (bannerSpinner) bannerSpinner.className = 'fas fa-spinner fa-spin';
    if (callBtn) {
        callBtn.disabled = true;
        callBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Dialing...';
    }

    try {
        const token = localStorage.getItem('token');
        const baseUrl = window.API_URL || 'http://127.0.0.1:5000/api';
        const res = await fetch(`${baseUrl}/telephony/click-to-call`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                destination_phone: phone
            })
        });

        const data = await res.json();

        if (data.success) {
            if (bannerText) bannerText.textContent = `Ringing agent... Once picked, connecting ${phone}`;
            if (bannerSpinner) bannerSpinner.className = 'fas fa-phone-volume fa-pulse';
            if (window.showAlert) {
                window.showAlert('Click-to-Call Initiated! 📞', data.message || `Ringing your extension/mobile. Connecting to ${phone}`, 'success');
            }
            if (data.call_id) {
                window.monitorCallStatus(data.call_id, phone);
            }
        } else {
            if (bannerText) bannerText.textContent = `Call Failed: ${data.error || 'Failed'}`;
            if (bannerSpinner) bannerSpinner.className = 'fas fa-exclamation-circle';
            if (window.showAlert) {
                window.showAlert('Call Error', data.error || 'Failed to initiate click to call', 'error');
            }
        }
    } catch (err) {
        if (bannerText) bannerText.textContent = `Network Error: ${err.message}`;
        if (bannerSpinner) bannerSpinner.className = 'fas fa-exclamation-triangle';
        if (window.showAlert) window.showAlert('Network Error', err.message, 'error');
    } finally {
        if (callBtn) {
            callBtn.disabled = false;
            callBtn.innerHTML = '<i class="fas fa-phone-alt"></i> Call';
        }
    }
};

// Auto-initialize global dialer on page load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(window.initGlobalPhoneDialer, 300));
} else {
    setTimeout(window.initGlobalPhoneDialer, 300);
}

// ============================================================================
// Payment Verification Floating Alert & Lightbox Modal (Blade Protector Flow)
// ============================================================================
(function initPaymentVerificationModule() {
    // 1. Inject Styles
    if (!document.getElementById('paymentVerificationAlertStyles')) {
        const style = document.createElement('style');
        style.id = 'paymentVerificationAlertStyles';
        style.textContent = `
            /* Floating Payment Alert Card */
            .floating-payment-alert {
                position: fixed;
                top: 24px;
                right: 28px;
                width: 440px;
                max-width: calc(100vw - 36px);
                background: linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%);
                border: 1.5px solid #86efac;
                border-radius: 18px;
                box-shadow: 0 20px 35px -8px rgba(16, 185, 129, 0.22), 0 8px 16px -4px rgba(0, 0, 0, 0.08);
                padding: 16px 18px;
                font-family: 'Outfit', 'Inter', system-ui, -apple-system, sans-serif;
                z-index: 999998;
                animation: slideInPayAlert 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                box-sizing: border-box;
            }
            @keyframes slideInPayAlert {
                from { opacity: 0; transform: translateY(-20px) scale(0.96); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            .floating-payment-alert.hiding {
                animation: slideOutPayAlert 0.25s ease-in forwards;
            }
            @keyframes slideOutPayAlert {
                from { opacity: 1; transform: translateY(0) scale(1); }
                to { opacity: 0; transform: translateY(-16px) scale(0.94); }
            }

            .pay-alert-header {
                display: flex;
                align-items: flex-start;
                gap: 12px;
                position: relative;
            }
            .pay-alert-icon-wrapper {
                position: relative;
                flex-shrink: 0;
            }
            .pay-alert-icon-circle {
                width: 46px;
                height: 46px;
                border-radius: 50%;
                background: #10b981;
                color: #ffffff;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 24px;
                font-weight: 800;
                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.35);
            }
            .pay-alert-badge {
                position: absolute;
                top: -3px;
                right: -3px;
                background: #ef4444;
                color: #ffffff;
                border: 2px solid #ffffff;
                border-radius: 50%;
                font-size: 11px;
                font-weight: 800;
                min-width: 18px;
                height: 18px;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 2px 5px rgba(239, 68, 68, 0.4);
            }

            .pay-alert-info {
                flex: 1;
                min-width: 0;
                padding-right: 20px;
            }
            .pay-alert-title {
                font-size: 15px;
                font-weight: 800;
                color: #0f172a;
                margin: 0 0 4px 0;
                letter-spacing: -0.01em;
            }
            .pay-alert-customer {
                font-size: 13px;
                color: #334155;
                margin: 0 0 2px 0;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .pay-alert-customer strong {
                color: #0f172a;
                font-weight: 700;
            }
            .pay-alert-details {
                font-size: 13px;
                color: #1e293b;
                margin: 0 0 6px 0;
            }
            .pay-alert-details strong {
                color: #065f46;
                font-weight: 800;
            }
            .pay-alert-pill {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                background: #dcfce7;
                color: #15803d;
                border: 1px solid #bbf7d0;
                padding: 3px 10px;
                border-radius: 9999px;
                font-size: 11px;
                font-weight: 700;
                margin-top: 2px;
            }

            .pay-alert-thumbnail {
                width: 52px;
                height: 76px;
                border: 2.5px solid #1e293b;
                border-radius: 9px;
                background: #0f172a;
                overflow: hidden;
                flex-shrink: 0;
                cursor: pointer;
                box-shadow: 0 4px 10px rgba(0, 0, 0, 0.15);
                position: relative;
                transition: transform 0.2s, box-shadow 0.2s;
            }
            .pay-alert-thumbnail:hover {
                transform: scale(1.05);
                box-shadow: 0 6px 14px rgba(0, 0, 0, 0.22);
            }
            .pay-alert-thumbnail img {
                width: 100%;
                height: 100%;
                object-fit: cover;
                display: block;
            }
            .pay-alert-thumbnail-fallback {
                width: 100%;
                height: 100%;
                background: #ffffff;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                padding: 4px;
                box-sizing: border-box;
                text-align: center;
            }

            .pay-alert-close {
                position: absolute;
                top: -2px;
                right: 0;
                background: transparent;
                border: none;
                color: #64748b;
                font-size: 18px;
                line-height: 1;
                cursor: pointer;
                padding: 4px;
                border-radius: 4px;
                transition: color 0.15s;
            }
            .pay-alert-close:hover {
                color: #0f172a;
            }

            .pay-alert-actions {
                display: flex;
                gap: 10px;
                margin-top: 14px;
            }
            .btn-pay-view-screenshot {
                flex: 1;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                background: #ffffff;
                border: 1px solid #cbd5e1;
                color: #1e293b;
                font-weight: 700;
                font-size: 13px;
                padding: 9px 12px;
                border-radius: 10px;
                cursor: pointer;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
                transition: all 0.15s;
            }
            .btn-pay-view-screenshot:hover {
                background: #f8fafc;
                border-color: #94a3b8;
            }
            .btn-pay-open-chat {
                flex: 1.25;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                background: #10b981;
                border: none;
                color: #ffffff;
                font-weight: 700;
                font-size: 13px;
                padding: 9px 14px;
                border-radius: 10px;
                cursor: pointer;
                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.35);
                transition: all 0.15s;
            }
            .btn-pay-open-chat:hover {
                background: #059669;
                transform: translateY(-1px);
                box-shadow: 0 6px 16px rgba(16, 185, 129, 0.45);
            }

            /* Lightbox Modal */
            .payment-modal-overlay {
                position: fixed;
                top: 0;
                left: 0;
                width: 100vw;
                height: 100vh;
                background: rgba(15, 23, 42, 0.7);
                backdrop-filter: blur(6px);
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 1000000;
                animation: fadeInModal 0.2s ease-out;
            }
            @keyframes fadeInModal {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            .payment-modal-content {
                background: #ffffff;
                border-radius: 20px;
                width: 580px;
                max-width: 94vw;
                max-height: 90vh;
                display: flex;
                flex-direction: column;
                overflow: hidden;
                box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.4);
                animation: scaleInModal 0.25s cubic-bezier(0.16, 1, 0.3, 1);
            }
            @keyframes scaleInModal {
                from { opacity: 0; transform: scale(0.95); }
                to { opacity: 1; transform: scale(1); }
            }
            .payment-modal-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 16px 22px;
                background: #f8fafc;
                border-bottom: 1px solid #e2e8f0;
            }
            .payment-modal-title {
                font-size: 16px;
                font-weight: 800;
                color: #0f172a;
                margin: 0;
            }
            .payment-modal-subtitle {
                font-size: 13px;
                color: #64748b;
                margin-top: 2px;
            }
            .payment-modal-close {
                background: transparent;
                border: none;
                font-size: 22px;
                color: #64748b;
                cursor: pointer;
                padding: 4px 8px;
                border-radius: 6px;
            }
            .payment-modal-close:hover {
                color: #0f172a;
                background: #e2e8f0;
            }
            .payment-modal-body {
                padding: 16px 22px;
                overflow-y: auto;
                display: flex;
                flex-direction: column;
                align-items: center;
                background: #0f172a;
            }
            .payment-modal-img {
                max-width: 100%;
                max-height: 55vh;
                border-radius: 10px;
                object-fit: contain;
                box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5);
            }
            .payment-modal-footer {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 14px 22px;
                background: #f8fafc;
                border-top: 1px solid #e2e8f0;
                gap: 10px;
                flex-wrap: wrap;
            }
            .btn-modal-verify {
                background: #10b981;
                color: #ffffff;
                border: none;
                padding: 9px 18px;
                border-radius: 8px;
                font-weight: 700;
                font-size: 13px;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                transition: background 0.15s;
            }
            .btn-modal-verify:hover {
                background: #059669;
            }
            .btn-modal-reject {
                background: #ffffff;
                color: #ef4444;
                border: 1px solid #fca5a5;
                padding: 9px 16px;
                border-radius: 8px;
                font-weight: 700;
                font-size: 13px;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                transition: all 0.15s;
            }
            .btn-modal-reject:hover {
                background: #fef2f2;
                border-color: #ef4444;
            }
            .btn-modal-chat {
                background: #ffffff;
                color: #065f46;
                border: 1px solid #10b981;
                padding: 9px 16px;
                border-radius: 8px;
                font-weight: 700;
                font-size: 13px;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }
            .btn-modal-chat:hover {
                background: #ecfdf5;
            }

            /* Floating Call Support Alert Card (Yellow Theme) */
            .floating-call-support-alert {
                position: fixed;
                top: 24px;
                right: 28px;
                width: 440px;
                max-width: calc(100vw - 36px);
                background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%);
                border: 1.5px solid #f59e0b;
                border-radius: 18px;
                box-shadow: 0 20px 35px -8px rgba(245, 158, 11, 0.28), 0 8px 16px -4px rgba(0, 0, 0, 0.08);
                padding: 16px 18px;
                font-family: 'Outfit', 'Inter', system-ui, -apple-system, sans-serif;
                z-index: 999997;
                animation: slideInCallAlert 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                box-sizing: border-box;
                transition: top 0.25s ease;
            }
            @keyframes slideInCallAlert {
                from { opacity: 0; transform: translateY(-20px) scale(0.96); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            .floating-call-support-alert.hiding {
                animation: slideOutCallAlert 0.25s ease-in forwards;
            }
            @keyframes slideOutCallAlert {
                from { opacity: 1; transform: translateY(0) scale(1); }
                to { opacity: 0; transform: translateY(-16px) scale(0.94); }
            }

            .call-alert-header {
                display: flex;
                align-items: flex-start;
                gap: 12px;
                position: relative;
            }
            .call-alert-icon-wrapper {
                position: relative;
                flex-shrink: 0;
            }
            .call-alert-icon-circle {
                width: 46px;
                height: 46px;
                border-radius: 50%;
                background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
                color: #ffffff;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 20px;
                box-shadow: 0 4px 12px rgba(245, 158, 11, 0.4);
            }
            .call-alert-badge {
                position: absolute;
                top: -3px;
                right: -3px;
                background: #ef4444;
                color: #ffffff;
                border: 2px solid #ffffff;
                border-radius: 50%;
                font-size: 11px;
                font-weight: 800;
                min-width: 18px;
                height: 18px;
                display: flex;
                align-items: center;
                justify-content: center;
                box-shadow: 0 2px 5px rgba(239, 68, 68, 0.4);
            }

            .call-alert-info {
                flex: 1;
                min-width: 0;
                padding-right: 20px;
            }
            .call-alert-title {
                font-size: 15px;
                font-weight: 800;
                color: #92400e;
                margin: 0 0 4px 0;
                letter-spacing: -0.01em;
            }
            .call-alert-customer {
                font-size: 13px;
                color: #78350f;
                margin: 0 0 2px 0;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .call-alert-customer strong {
                color: #451a03;
                font-weight: 700;
            }
            .call-alert-details {
                font-size: 12.5px;
                color: #92400e;
                margin: 0 0 6px 0;
            }
            .call-alert-pill {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                background: #fde68a;
                color: #92400e;
                border: 1px solid #fcd34d;
                padding: 3px 10px;
                border-radius: 9999px;
                font-size: 11px;
                font-weight: 700;
                margin-top: 2px;
            }

            .call-alert-close {
                position: absolute;
                top: -2px;
                right: 0;
                background: transparent;
                border: none;
                color: #92400e;
                font-size: 18px;
                line-height: 1;
                cursor: pointer;
                padding: 4px;
                border-radius: 4px;
                transition: color 0.15s;
            }
            .call-alert-close:hover {
                color: #451a03;
            }

            .call-alert-actions {
                display: flex;
                gap: 10px;
                margin-top: 14px;
            }
            .btn-call-support-phone {
                flex: 1.1;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                background: #f59e0b;
                border: none;
                color: #ffffff;
                font-weight: 700;
                font-size: 13px;
                padding: 9px 12px;
                border-radius: 10px;
                cursor: pointer;
                box-shadow: 0 4px 12px rgba(245, 158, 11, 0.35);
                transition: all 0.15s;
            }
            .btn-call-support-phone:hover {
                background: #d97706;
                transform: translateY(-1px);
                box-shadow: 0 6px 16px rgba(245, 158, 11, 0.45);
            }
            .btn-call-support-chat {
                flex: 1.25;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 7px;
                background: #ffffff;
                border: 1px solid #f59e0b;
                color: #92400e;
                font-weight: 700;
                font-size: 13px;
                padding: 9px 14px;
                border-radius: 10px;
                cursor: pointer;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
                transition: all 0.15s;
            }
            .btn-call-support-chat:hover {
                background: #fffbeb;
                transform: translateY(-1px);
            }
        `;
        document.head.appendChild(style);
    }
})();

// Sound Effect Player for Notifications
window.playPaymentNotificationSound = function () {
    const soundMuted = localStorage.getItem('notification_sound_muted') === 'true' || localStorage.getItem('notifications_enabled') === 'false';
    if (soundMuted) return;
    try {
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
        audio.volume = 0.9;
        const playPromise = audio.play();
        if (playPromise !== undefined) {
            playPromise.catch(() => {
                playWebAudioChime();
            });
        }
    } catch (e) {
        playWebAudioChime();
    }
};

function playWebAudioChime() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        if (ctx.state === 'suspended') {
            ctx.resume();
        }

        const now = ctx.currentTime;

        // 2-tone melodic notification chime: D5 (587.33Hz) -> A5 (880Hz)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(587.33, now);
        gain1.gain.setValueAtTime(0.25, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.35);

        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(880, now + 0.12);
        gain2.gain.setValueAtTime(0.3, now + 0.12);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.12);
        osc2.stop(now + 0.55);
    } catch (err) {
        // AudioContext prevented by browser autoplay policy
    }
}

function isPaymentOrderDismissed(orderId) {
    if (!orderId) return false;
    try {
        const snoozed = JSON.parse(sessionStorage.getItem('snoozed_payment_orders') || '{}');
        const exp = snoozed[String(orderId)];
        if (exp && Date.now() < exp) return true;
    } catch (e) { }
    return false;
}

function snoozePaymentOrder(orderId, durationMs = 45000) {
    if (!orderId) return;
    try {
        const snoozed = JSON.parse(sessionStorage.getItem('snoozed_payment_orders') || '{}');
        snoozed[String(orderId)] = Date.now() + durationMs;
        sessionStorage.setItem('snoozed_payment_orders', JSON.stringify(snoozed));
    } catch (e) { }
}

function unmarkPaymentOrderDismissed(orderId) {
    if (!orderId) return;
    try {
        const snoozed = JSON.parse(sessionStorage.getItem('snoozed_payment_orders') || '{}');
        delete snoozed[String(orderId)];
        sessionStorage.setItem('snoozed_payment_orders', JSON.stringify(snoozed));
    } catch (e) { }
    try {
        sessionStorage.removeItem('dismissed_payment_order_id');
        sessionStorage.removeItem('dismissed_payment_order_ids');
    } catch (e) { }
}

// Floating Alert Renderer
window.showPaymentScreenshotAlert = function (data) {
    if (!data) return;
    if (typeof window.areNotificationPopupsEnabled === 'function' && !window.areNotificationPopupsEnabled()) {
        const alertEl = document.getElementById('floatingPaymentAlert');
        if (alertEl) alertEl.remove();
        return;
    }
    const orderId = data.order_id || '';
    const orderNumber = data.order_number || (orderId ? `SGB-${orderId}` : 'SGB-Order');
    const customerName = data.customer_name || 'WhatsApp Customer';
    const phone = data.phone || '';
    const amount = data.total_amount || 600;
    const count = data.count || 1;
    const rawScreenshot = data.screenshot_url || '';
    const screenshotUrl = (typeof window.resolveMediaUrl === 'function' && rawScreenshot)
        ? window.resolveMediaUrl(rawScreenshot)
        : rawScreenshot;

    // Check if user already dismissed this specific order in this session
    if (isPaymentOrderDismissed(orderId)) {
        return; // Kept pending in system, dismissed from popup view
    }

    // Play notification sound when a new alert is shown or order ID changes
    if (!window._lastSoundPlayedOrderId || window._lastSoundPlayedOrderId !== String(orderId)) {
        window._lastSoundPlayedOrderId = String(orderId);
        window.playPaymentNotificationSound();
    }

    let alertEl = document.getElementById('floatingPaymentAlert');
    if (!alertEl) {
        alertEl = document.createElement('div');
        alertEl.id = 'floatingPaymentAlert';
        alertEl.className = 'floating-payment-alert';
        document.body.appendChild(alertEl);
    }

    const encodedData = encodeURIComponent(JSON.stringify({
        order_id: orderId,
        order_number: orderNumber,
        customer_name: customerName,
        phone: phone,
        total_amount: amount,
        screenshot_url: screenshotUrl
    }));

    const thumbnailHtml = screenshotUrl ? `
        <div class="pay-alert-thumbnail" onclick="window.viewPaymentScreenshotModal('${screenshotUrl}', '${encodedData}')" title="Click to view full screenshot">
            <img src="${screenshotUrl}" alt="Payment Screenshot" onerror="this.parentElement.innerHTML='<div class=\\'pay-alert-thumbnail-fallback\\'><i class=\\'fa-solid fa-receipt\\' style=\\'color:#10b981;font-size:18px;\\'></i><span style=\\'font-size:9px;font-weight:700;color:#0f172a;margin-top:2px;\\'>₹${amount}</span></div>'">
        </div>
    ` : `
        <div class="pay-alert-thumbnail" onclick="window.viewPaymentScreenshotModal('', '${encodedData}')" title="Payment Evidence">
            <div class="pay-alert-thumbnail-fallback">
                <i class="fa-solid fa-receipt" style="color: #10b981; font-size: 18px;"></i>
                <span style="font-size: 9px; font-weight: 700; color: #0f172a; margin-top: 2px;">₹${amount}</span>
            </div>
        </div>
    `;

    alertEl.innerHTML = `
        <div class="pay-alert-header">
            <div class="pay-alert-icon-wrapper">
                <div class="pay-alert-icon-circle">₹</div>
                <span class="pay-alert-badge">${count}</span>
            </div>
            <div class="pay-alert-info">
                <h4 class="pay-alert-title">New Payment Screenshot Received!</h4>
                <div class="pay-alert-customer">Customer: <strong>${customerName}</strong> (${phone})</div>
                <div class="pay-alert-details">Order: <strong>#${orderNumber}</strong> &nbsp;|&nbsp; Amount: <strong>₹${amount}</strong></div>
                <div class="pay-alert-pill">
                    <i class="fa-solid fa-circle-check" style="font-size: 10px;"></i> Received just now · Waiting for verification
                </div>
            </div>
            ${thumbnailHtml}
            <button class="pay-alert-close" onclick="window.dismissPaymentAlert('${orderId}')" title="Dismiss alert">&times;</button>
        </div>
        <div class="pay-alert-actions">
            <button class="btn-pay-view-screenshot" onclick="window.viewPaymentScreenshotModal('${screenshotUrl}', '${encodedData}')">
                <i class="fa-regular fa-eye"></i> View Screenshot
            </button>
            <button class="btn-pay-open-chat" onclick="window.openPaymentChatAndVerify('${phone}', '${orderId}')">
                <i class="fa-brands fa-whatsapp" style="font-size: 15px;"></i> Open Chat & Verify
            </button>
        </div>
    `;

    updateFloatingAlertPositions();
    setTimeout(updateFloatingAlertPositions, 60);
    setTimeout(updateFloatingAlertPositions, 200);
};

window.dismissPaymentAlert = function (orderId) {
    if (orderId) {
        snoozePaymentOrder(orderId, 45000);
    }
    const alertEl = document.getElementById('floatingPaymentAlert');
    if (alertEl) {
        alertEl.classList.add('hiding');
        setTimeout(() => {
            alertEl.remove();
            updateFloatingAlertPositions();
        }, 250);
    }
};

// Floating Call Support Alert Renderer (Yellow Theme)
window.showCallSupportAlert = function (data, totalCount) {
    if (!data) return;
    if (typeof window.areNotificationPopupsEnabled === 'function' && !window.areNotificationPopupsEnabled()) {
        const alertEl = document.getElementById('floatingCallSupportAlert');
        if (alertEl) alertEl.remove();
        return;
    }
    const phone = data.phone || data.phone_number || '';
    const sessionId = data.session_id || phone;
    const customerName = data.customer_name || 'WhatsApp Customer';
    const product = data.call_support_product || 'SGB Blade Protector';
    const count = totalCount || 1;

    let alertEl = document.getElementById('floatingCallSupportAlert');
    if (!alertEl) {
        alertEl = document.createElement('div');
        alertEl.id = 'floatingCallSupportAlert';
        alertEl.className = 'floating-call-support-alert';
        document.body.appendChild(alertEl);
    }

    alertEl.innerHTML = `
        <div class="call-alert-header">
            <div class="call-alert-icon-wrapper">
                <div class="call-alert-icon-circle">
                    <i class="fa-solid fa-phone-volume"></i>
                </div>
                <span class="call-alert-badge">${count}</span>
            </div>
            <div class="call-alert-info">
                <h4 class="call-alert-title">Customer Requested Call Support!</h4>
                <div class="call-alert-customer">Customer: <strong>${escapeHtml(customerName)}</strong> (${escapeHtml(phone)})</div>
                <div class="call-alert-details">Product: <strong>${escapeHtml(product)}</strong> &nbsp;|&nbsp; Reason: <strong>Support Callback</strong></div>
                <div class="call-alert-pill">
                    <i class="fa-solid fa-clock"></i> Requested just now · Support callback needed
                </div>
            </div>
            <button class="call-alert-close" onclick="window.dismissCallSupportAlert('${sessionId}', '${phone}')" title="Dismiss alert">&times;</button>
        </div>
        <div class="call-alert-actions">
            <button class="btn-call-support-phone" onclick="window.initiateCallSupportCall('${phone}')">
                <i class="fa-solid fa-phone"></i> Call Customer
            </button>
            <button class="btn-call-support-chat" onclick="window.openCallSupportChat('${phone}', '${sessionId}')">
                <i class="fa-brands fa-whatsapp" style="font-size: 15px;"></i> Open Chat & Assist
            </button>
        </div>
    `;

    updateFloatingAlertPositions();
    setTimeout(updateFloatingAlertPositions, 60);
    setTimeout(updateFloatingAlertPositions, 200);
};

window.dismissCallSupportAlert = function (sessionId, phone) {
    if (sessionId) markAlertAsDismissed(sessionId, 45000);
    if (phone) markAlertAsDismissed(phone, 45000);
    const alertEl = document.getElementById('floatingCallSupportAlert');
    if (alertEl) {
        alertEl.classList.add('hiding');
        setTimeout(() => {
            alertEl.remove();
            updateFloatingAlertPositions();
        }, 250);
    }
};

window.initiateCallSupportCall = function (phone) {
    if (!phone) return;
    const cleanPhone = String(phone).replace(/[^\d+]/g, '');
    if (typeof window.initiateGlobalClickToCall === 'function') {
        window.initiateGlobalClickToCall(cleanPhone);
    } else {
        window.open(`tel:${cleanPhone}`);
    }
};

window.openCallSupportChat = function (phone, sessionId) {
    // Keep yellow alert visible on screen so it stays in handoff tab as user requested
    const isWhatsAppPage = window.location.pathname.includes('/whatsapp/') || window.location.pathname.endsWith('whatsapp.html');
    if (isWhatsAppPage) {
        if (typeof window.switchToHandoffTab === 'function') {
            window.switchToHandoffTab('handoff');
        }
        if (typeof window.openCustomerChatByPhone === 'function') {
            window.openCustomerChatByPhone(phone);
        }
    } else {
        window.location.href = `${window.ROOT_PATH}modules/whatsapp/whatsapp.html?phone=${encodeURIComponent(phone)}&tab=handoff`;
    }
};

function updateFloatingAlertPositions() {
    const payAlert = document.getElementById('floatingPaymentAlert');
    const callAlert = document.getElementById('floatingCallSupportAlert');
    let topOffset = 24;
    if (payAlert && !payAlert.classList.contains('hiding')) {
        payAlert.style.top = `${topOffset}px`;
        const payH = payAlert.offsetHeight > 50 ? payAlert.offsetHeight : 155;
        topOffset += payH + 14;
    }
    if (callAlert && !callAlert.classList.contains('hiding')) {
        callAlert.style.top = `${topOffset}px`;
    }
}

// Lightbox Modal for View Screenshot
window.viewPaymentScreenshotModal = function (imageUrl, encodedData) {
    let data = {};
    try {
        if (encodedData) data = JSON.parse(decodeURIComponent(encodedData));
    } catch (e) { }

    const orderId = data.order_id || '';
    const orderNumber = data.order_number || (orderId ? `SGB-${orderId}` : '');
    const customerName = data.customer_name || 'WhatsApp Customer';
    const phone = data.phone || '';
    const amount = data.total_amount || 600;

    let modalOverlay = document.getElementById('paymentScreenshotModal');
    if (!modalOverlay) {
        modalOverlay = document.createElement('div');
        modalOverlay.id = 'paymentScreenshotModal';
        modalOverlay.className = 'payment-modal-overlay';
        document.body.appendChild(modalOverlay);
    }

    const resolvedUrl = (imageUrl && typeof window.resolveMediaUrl === 'function')
        ? window.resolveMediaUrl(imageUrl)
        : imageUrl;

    modalOverlay.innerHTML = `
        <div class="payment-modal-content">
            <div class="payment-modal-header">
                <div>
                    <h3 class="payment-modal-title">Payment Verification — Order #${orderNumber || orderId}</h3>
                    <div class="payment-modal-subtitle">${customerName} (${phone}) &nbsp;•&nbsp; Expected Amount: <strong style="color: #065f46;">₹${amount}</strong></div>
                </div>
                <button class="payment-modal-close" onclick="window.closePaymentScreenshotModal()">&times;</button>
            </div>
            <div class="payment-modal-body">
                ${resolvedUrl ? `
                    <div style="display: flex; justify-content: flex-end; margin-bottom: 8px;">
                        <a href="${resolvedUrl}" target="_blank" style="color: #0284c7; font-size: 12px; font-weight: 700; text-decoration: none; display: inline-flex; align-items: center; gap: 4px; background: #f0f9ff; padding: 4px 10px; border-radius: 6px; border: 1px solid #bae6fd;">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i> Open Full Image
                        </a>
                    </div>
                    <img src="${resolvedUrl}" class="payment-modal-img" alt="Payment Evidence" onerror="this.outerHTML='<div style=\\'color:#94a3b8;padding:40px;text-align:center;\\'><i class=\\'fa-solid fa-triangle-exclamation\\' style=\\'font-size:32px;color:#f59e0b;margin-bottom:10px;display:block;\\'></i>Image unavailable or loading failed.<br><a href=\\'${resolvedUrl}\\' target=\\'_blank\\' style=\\'color:#38bdf8;margin-top:8px;display:inline-block;\\'>Open Raw Link</a></div>'">
                ` : `
                    <div style="color: #94a3b8; padding: 40px; text-align: center;">
                        <i class="fa-solid fa-image" style="font-size: 36px; margin-bottom: 10px; display: block;"></i>
                        No preview image attached. Please verify via WhatsApp chat.
                    </div>
                `}
            </div>
            <div class="payment-modal-footer">
                <button class="btn-modal-reject" onclick="window.rejectPaymentFromModal('${phone}', '${orderId}')">
                    <i class="fa-solid fa-xmark"></i> Reject / Request Review
                </button>
                <div style="display: flex; gap: 8px;">
                    <button class="btn-modal-chat" onclick="window.closePaymentScreenshotModal(); window.openPaymentChatAndVerify('${phone}', '${orderId}')">
                        <i class="fa-brands fa-whatsapp"></i> Open Chat
                    </button>
                    <button class="btn-modal-verify" onclick="window.verifyPaymentFromModal('${phone}', '${orderId}')">
                        <i class="fa-solid fa-check"></i> Verify Payment
                    </button>
                </div>
            </div>
        </div>
    `;

    modalOverlay.onclick = (e) => {
        if (e.target === modalOverlay) window.closePaymentScreenshotModal();
    };
};

window.closePaymentScreenshotModal = function () {
    const modalOverlay = document.getElementById('paymentScreenshotModal');
    if (modalOverlay) modalOverlay.remove();
};

window.verifyPaymentFromModal = async function (phone, orderId) {
    if (!confirm(`Confirm verification for Order #${orderId || ''}? This will confirm the order in CRM.`)) return;

    try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${window.API_URL}/whatsapp/payments/verify`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ phone, orderId })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to verify payment');

        window.closePaymentScreenshotModal();
        unmarkPaymentOrderDismissed(orderId);
        const alertEl = document.getElementById('floatingPaymentAlert');
        if (alertEl) alertEl.remove();

        if (typeof window.showAlert === 'function') {
            window.showAlert('Payment Verified', '✅ Payment verified successfully! Order confirmed.', 'success');
        } else {
            alert('✅ Payment verified successfully!');
        }

        window.pollPaymentVerificationSummary();
        if (typeof window.updateHandoffCounts === 'function') window.updateHandoffCounts();
        if (typeof window.fetchPendingHumanAlerts === 'function') window.fetchPendingHumanAlerts();
        if (typeof window.loadCustomers === 'function') window.loadCustomers();
    } catch (err) {
        console.error('Error verifying payment from modal:', err);
        if (typeof window.showAlert === 'function') {
            window.showAlert('Error', err.message, 'error');
        } else {
            alert('Error: ' + err.message);
        }
    }
};

window.rejectPaymentFromModal = async function (phone, orderId) {
    const reason = prompt('Enter rejection reason for customer:', 'Invalid screenshot or payment not received');
    if (reason === null) return;

    try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${window.API_URL}/whatsapp/payments/reject`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ phone, orderId, reason })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to reject payment');

        window.closePaymentScreenshotModal();
        unmarkPaymentOrderDismissed(orderId);
        const alertEl = document.getElementById('floatingPaymentAlert');
        if (alertEl) alertEl.remove();

        if (typeof window.showAlert === 'function') {
            window.showAlert('Payment Rejected', 'Payment marked as rejected. Order cancelled.', 'info');
        } else {
            alert('Payment marked as rejected.');
        }

        window.pollPaymentVerificationSummary();
        if (typeof window.updateHandoffCounts === 'function') window.updateHandoffCounts();
        if (typeof window.fetchPendingHumanAlerts === 'function') window.fetchPendingHumanAlerts();
        if (typeof window.loadCustomers === 'function') window.loadCustomers();
    } catch (err) {
        console.error('Error rejecting payment from modal:', err);
        if (typeof window.showAlert === 'function') {
            window.showAlert('Error', err.message, 'error');
        } else {
            alert('Error: ' + err.message);
        }
    }
};

// Open Chat & Verify
window.openPaymentChatAndVerify = function (phone, orderId) {
    const alertEl = document.getElementById('floatingPaymentAlert');
    if (alertEl) alertEl.remove();

    const isWhatsAppPage = window.location.pathname.includes('/whatsapp/') || window.location.pathname.endsWith('whatsapp.html');
    if (isWhatsAppPage && typeof window.openCustomerChatByPhone === 'function') {
        window.openCustomerChatByPhone(phone);
    } else {
        window.location.href = `${window.ROOT_PATH}modules/whatsapp/whatsapp.html?phone=${encodeURIComponent(phone)}&tab=payment`;
    }
};

// Live Polling & Topbar Badge Management
window.pollPaymentVerificationSummary = async function () {
    const isBillingPage = window.location.pathname.includes('/billing/') || window.location.pathname.endsWith('billing.html') || window.location.href.includes('/billing/billing.html');
    const isSupportPage = window.location.pathname.includes('customer_support');
    if (isBillingPage || isSupportPage) {
        const existingBtn = document.getElementById('btn-top-payment');
        if (existingBtn) existingBtn.remove();
        const alertEl = document.getElementById('floatingPaymentAlert');
        if (alertEl) alertEl.remove();
        return;
    }

    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const res = await fetch(`${window.API_URL}/whatsapp/payments/pending-summary`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!data || !data.success) return;

        const count = parseInt(data.count) || 0;

        // Update Top Bar Badge & Button
        updatePaymentTopBarBadge(count);

        // If there are pending payments
        const popupsEnabled = typeof window.areNotificationPopupsEnabled === 'function'
            ? window.areNotificationPopupsEnabled()
            : (localStorage.getItem('notifications_enabled') !== 'false');

        if (count > 0 && popupsEnabled) {
            const list = Array.isArray(data.pending) && data.pending.length > 0 ? data.pending : (data.latest ? [data.latest] : []);
            const orderToShow = list.find(item => !isPaymentOrderDismissed(item.order_id));
            if (orderToShow) {
                orderToShow.count = count;
                window.showPaymentScreenshotAlert(orderToShow);
            }
        } else {
            const alertEl = document.getElementById('floatingPaymentAlert');
            if (alertEl) alertEl.remove();
        }
    } catch (err) {
        // Silent failure for polling
    }
};

function updatePaymentTopBarBadge(count) {
    const isBillingPage = window.location.pathname.includes('/billing/') || window.location.pathname.endsWith('billing.html') || window.location.href.includes('/billing/billing.html');
    const isSupportPage = window.location.pathname.includes('customer_support');
    if (isBillingPage || isSupportPage) {
        const existingBtn = document.getElementById('btn-top-payment');
        if (existingBtn) existingBtn.remove();
        return;
    }

    let badgeEl = document.getElementById('top-payment-count');
    if (badgeEl) {
        badgeEl.textContent = count;
    } else {
        const topbar = document.querySelector('.topbar');
        if (topbar && !document.getElementById('btn-top-payment')) {
            const profileSection = topbar.querySelector('.profile-section');
            const btn = document.createElement('button');
            btn.id = 'btn-top-payment';
            btn.title = 'View Pending Payment Verifications';
            btn.onclick = () => {
                window.location.href = `${window.ROOT_PATH}modules/whatsapp/whatsapp.html?tab=payment`;
            };
            btn.style.cssText = 'display: inline-flex; align-items: center; gap: 6px; background: #ffffff; border: 1px solid #10b981; padding: 6px 14px; border-radius: 20px; font-weight: 700; font-size: 13px; color: #065f46; cursor: pointer; transition: all 0.2s; box-shadow: 0 1px 3px rgba(0,0,0,0.06); margin-right: 12px;';
            btn.innerHTML = `
                <i class="fa-solid fa-file-invoice-dollar" style="color: #059669; font-size: 13px;"></i>
                <span>Payment Verification</span>
                <span id="top-payment-count" style="background: #059669; color: #ffffff; padding: 2px 7px; border-radius: 10px; font-size: 11px; font-weight: 800; min-width: 18px; text-align: center;">${count}</span>
            `;
            if (profileSection) {
                topbar.insertBefore(btn, profileSection);
            } else {
                topbar.appendChild(btn);
            }
        }
    }
}

// Auto-run payment verification polling on load and every 6s
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(window.pollPaymentVerificationSummary, 600);
        setInterval(() => {
            if (!document.hidden) window.pollPaymentVerificationSummary();
        }, 6000);
    });
} else {
    setTimeout(window.pollPaymentVerificationSummary, 600);
    setInterval(() => {
        if (!document.hidden) window.pollPaymentVerificationSummary();
    }, 6000);
}



// Storage listener for reactive cross-tab notification toggle
window.addEventListener('storage', (e) => {
    if (e.key === 'notifications_enabled') {
        if (e.newValue === 'false') {
            if (typeof window.dismissAllNotificationPopups === 'function') {
                window.dismissAllNotificationPopups();
            }
        } else {
            if (typeof window.fetchPendingHumanAlerts === 'function') {
                window.fetchPendingHumanAlerts();
            }
            if (typeof window.pollPaymentVerificationSummary === 'function') {
                window.pollPaymentVerificationSummary();
            }
        }
    }
});

// Auto-sync notification settings from backend
(async function initNotificationSync() {
    try {
        const token = localStorage.getItem('token');
        if (!token) return;
        const res = await fetch(`${window.API_URL}/settings`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
            const data = await res.json();
            if (data && data.notifications_enabled !== undefined) {
                const isEnabled = data.notifications_enabled !== 'false';
                localStorage.setItem('notifications_enabled', isEnabled ? 'true' : 'false');
                if (!isEnabled && typeof window.dismissAllNotificationPopups === 'function') {
                    window.dismissAllNotificationPopups();
                }
            }
            if (data && data.notification_sound_muted !== undefined) {
                localStorage.setItem('notification_sound_muted', data.notification_sound_muted === 'true' ? 'true' : 'false');
            }
        }
    } catch (e) {
        // Silent fallback
    }
})();

// Clean up popups immediately if notifications disabled
if (typeof window.areNotificationPopupsEnabled === 'function' && !window.areNotificationPopupsEnabled()) {
    if (typeof window.dismissAllNotificationPopups === 'function') {
        window.dismissAllNotificationPopups();
    }
}

// Fire-and-forget helper to record Dealer client-side actions (e.g. exports, visits)
window.recordDealerActivityClient = function (action, entity_type, entity_id, details, metadata = null) {
    try {
        const token = localStorage.getItem('token');
        if (!token) return;
        const baseUrl = window.API_URL || 'http://127.0.0.1:5000/api';
        fetch(`${baseUrl}/dealers/activity-logs`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ action, entity_type, entity_id, details, metadata })
        }).catch(() => { });
    } catch (e) { }
};

// ─── Collapsible / Mini Sidebar (Icons Only) ───────────────────────
(function initSidebarCollapse() {
    if (!document.getElementById('sidebarCollapseStyles')) {
        const style = document.createElement('style');
        style.id = 'sidebarCollapseStyles';
        style.textContent = `
            .sidebar { overflow: visible !important; transition: width 0.2s ease, min-width 0.2s ease; }
            .main-content, .main-wrapper, main { transition: margin-left 0.2s ease, width 0.2s ease; }
            #sidebarCollapseBtn {
                position: absolute;
                top: 50%;
                right: -18px;
                transform: translateY(-50%);
                width: 18px;
                height: 46px;
                border-radius: 0 8px 8px 0;
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-left: none;
                background: var(--sidebar-bg, #0f172a);
                color: #94a3b8;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 0.72rem;
                z-index: 99999;
                box-shadow: 3px 0 10px rgba(15, 23, 42, 0.25);
                transition: background 0.2s ease, color 0.2s ease, width 0.15s ease, right 0.15s ease;
            }
            #sidebarCollapseBtn:hover {
                background: #10b981;
                color: #ffffff;
                border-color: #10b981;
                width: 21px;
                right: -21px;
            }
            body.sidebar-collapsed .sidebar {
                overflow: visible !important;
                width: 68px !important;
                min-width: 68px !important;
                padding: 0.65rem 0.3rem !important;
            }
            body.sidebar-collapsed .nav-menu {
                overflow-y: auto !important;
                overflow-x: hidden !important;
                padding: 0 0.15rem 0.65rem !important;
            }
            body.sidebar-collapsed .main-content,
            body.sidebar-collapsed .main-wrapper,
            body.sidebar-collapsed main {
                margin-left: 0 !important;
                flex: 1 !important;
                width: auto !important;
            }
            body.sidebar-collapsed .sidebar-logo {
                justify-content: center !important;
                padding: 0.15rem 0 0.6rem !important;
            }
            body.sidebar-collapsed .sidebar-logo img {
                max-width: 32px !important;
                height: auto !important;
            }
            body.sidebar-collapsed .nav-group-title {
                display: block !important;
                font-size: 0.44rem !important;
                letter-spacing: 0 !important;
                text-align: center !important;
                padding: 0.35rem 2px 0.15rem !important;
                margin: 0 !important;
                width: 100% !important;
                box-sizing: border-box !important;
                line-height: 1.15 !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
                color: #64748b !important;
            }
            body.sidebar-collapsed .sidebar-logo > div,
            body.sidebar-collapsed .sidebar-logo span,
            body.sidebar-collapsed .sidebar > div:not(.sidebar-logo):not(.sidebar-footer),
            body.sidebar-collapsed .nav-section-title,
            body.sidebar-collapsed .nav-section-label,
            body.sidebar-collapsed .sidebar-section-title,
            body.sidebar-collapsed .menu-header,
            body.sidebar-collapsed .nav-link span,
            body.sidebar-collapsed .dropdown-arrow,
            body.sidebar-collapsed .nav-item.dropdown > :not(.nav-link),
            body.sidebar-collapsed .sidebar [class*="dealer"],
            body.sidebar-collapsed [id*="dealerMode"],
            body.sidebar-collapsed .sidebar-footer span {
                display: none !important;
            }
            @keyframes flyoutSlideIn {
                from { opacity: 0; transform: translateX(-8px); }
                to { opacity: 1; transform: translateX(0); }
            }
            #collapsedSubmenuFlyout {
                position: fixed;
                left: 68px;
                min-width: 195px;
                max-width: 230px;
                background: linear-gradient(145deg, #161b2c 0%, #0f1423 65%, #151c30 100%);
                border: 1px solid rgba(255, 255, 255, 0.11);
                border-left: 2.5px solid #10b981;
                border-top-left-radius: 8px;
                border-bottom-left-radius: 8px;
                border-top-right-radius: 56px 50%;
                border-bottom-right-radius: 56px 50%;
                box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.1), 10px 18px 40px rgba(2, 6, 23, 0.5);
                padding: 0.6rem 1.3rem 0.6rem 0.6rem;
                z-index: 99999;
                display: none;
                animation: flyoutSlideIn 0.18s cubic-bezier(0.22, 1, 0.36, 1) both;
            }
            #collapsedSubmenuFlyout .flyout-header {
                font-size: 0.58rem;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: 0.08em;
                color: #94a3b8;
                padding: 0.1rem 0.35rem 0.38rem;
                margin-bottom: 0.35rem;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            }
            #collapsedSubmenuFlyout a {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 0.45rem;
                padding: 0.42rem 0.65rem;
                margin-bottom: 0.28rem;
                color: #e2e8f0;
                font-size: 0.72rem;
                font-weight: 600;
                line-height: 1.25;
                text-decoration: none;
                white-space: nowrap;
                background: rgba(255, 255, 255, 0.035);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 9px;
                transition: all 0.16s ease;
            }
            #collapsedSubmenuFlyout a:last-child {
                margin-bottom: 0;
            }
            #collapsedSubmenuFlyout a .flyout-link-left {
                display: inline-flex;
                align-items: center;
                gap: 0.45rem;
                min-width: 0;
            }
            #collapsedSubmenuFlyout a i.flyout-chevron {
                font-size: 0.62rem;
                opacity: 0.65;
                transition: transform 0.16s ease, opacity 0.16s ease;
            }
            #collapsedSubmenuFlyout a:hover {
                background: linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(16, 185, 129, 0.06));
                border-color: rgba(16, 185, 129, 0.55);
                color: #ffffff;
                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.15);
            }
            #collapsedSubmenuFlyout a:hover i.flyout-chevron {
                opacity: 1;
                transform: translateX(2px);
                color: #34d399;
            }
            #collapsedSidebarTooltip {
                position: fixed;
                left: 80px;
                transform: translateY(-50%);
                background: #0f172a;
                color: #f8fafc;
                border: 1px solid rgba(16, 185, 129, 0.45);
                border-left: 3px solid #10b981;
                padding: 0.36rem 0.7rem;
                border-radius: 7px;
                font-size: 0.74rem;
                font-weight: 600;
                white-space: nowrap;
                box-shadow: 0 8px 20px rgba(15, 23, 42, 0.28);
                pointer-events: none;
                z-index: 999999;
                display: none;
            }
            body.sidebar-collapsed .nav-link,
            body.sidebar-collapsed .sidebar-footer a,
            body.sidebar-collapsed .sidebar-footer button {
                justify-content: center !important;
                padding: 0.42rem 0.3rem !important;
                margin-bottom: 2px !important;
                gap: 0 !important;
                border-radius: 8px !important;
            }
            body.sidebar-collapsed .nav-link i,
            body.sidebar-collapsed .sidebar-footer i {
                font-size: 0.88rem !important;
                width: auto !important;
                margin: 0 !important;
            }
            .content-body {
                padding: 1.5rem 2rem !important;
            }
        `;
        if (window.location.pathname.includes('whatsapp.html') || window.location.pathname.includes('chatbot.html') || window.location.pathname.includes('monthly-analysis.html')) {
            style.textContent = style.textContent.replace('.content-body {\n                padding: 1.5rem 2rem !important;\n            }', '');
        }
        document.head.appendChild(style);
    }

    // Apply collapsed class immediately to prevent flash/lag on page navigation
    if (localStorage.getItem('sidebarCollapsed') === 'true' && document.body) {
        document.body.classList.add('sidebar-collapsed');
    }

    function setup() {
        const sidebar = document.querySelector('.sidebar');
        if (!sidebar || document.getElementById('sidebarCollapseBtn')) return;

        const btn = document.createElement('button');
        btn.id = 'sidebarCollapseBtn';
        btn.type = 'button';
        btn.title = 'Minimize / Maximize Sidebar';
        btn.innerHTML = '<i class="fas fa-chevron-left"></i>';

        const applyState = (collapsed) => {
            document.body.classList.toggle('sidebar-collapsed', collapsed);
            btn.innerHTML = collapsed
                ? '<i class="fas fa-chevron-right"></i>'
                : '<i class="fas fa-chevron-left"></i>';
            sidebar.querySelectorAll('.nav-link, .sidebar-footer a, .sidebar-footer button').forEach(link => {
                const label = link.querySelector('span')?.textContent?.trim() || link.textContent?.trim();
                if (label) {
                    link.setAttribute('data-collapsed-label', label);
                    link.removeAttribute('title');
                }
            });
        };

        // Themed hover tooltip for collapsed sidebar icons
        let tooltipEl = document.getElementById('collapsedSidebarTooltip');
        if (!tooltipEl) {
            tooltipEl = document.createElement('div');
            tooltipEl.id = 'collapsedSidebarTooltip';
            document.body.appendChild(tooltipEl);
        }

        sidebar.addEventListener('mouseover', (e) => {
            if (!document.body.classList.contains('sidebar-collapsed')) {
                tooltipEl.style.display = 'none';
                return;
            }
            const target = e.target.closest('.nav-link, .sidebar-footer a, .sidebar-footer button');
            if (!target) {
                tooltipEl.style.display = 'none';
                return;
            }
            const label = target.getAttribute('data-collapsed-label') || target.querySelector('span')?.textContent?.trim() || target.textContent?.trim();
            if (!label) return;
            const rect = target.getBoundingClientRect();
            tooltipEl.textContent = label;
            tooltipEl.style.top = `${rect.top + rect.height / 2}px`;
            tooltipEl.style.left = `${rect.right + 10}px`;
            tooltipEl.style.display = 'block';
        });

        sidebar.addEventListener('mouseleave', () => {
            tooltipEl.style.display = 'none';
        });

        btn.addEventListener('click', () => {
            const next = !document.body.classList.contains('sidebar-collapsed');
            localStorage.setItem('sidebarCollapsed', String(next));
            applyState(next);
        });

        sidebar.appendChild(btn);
        applyState(localStorage.getItem('sidebarCollapsed') === 'true');

        // Dedicated floating submenu flyout on document.body when collapsed
        let flyout = document.getElementById('collapsedSubmenuFlyout');
        if (!flyout) {
            flyout = document.createElement('div');
            flyout.id = 'collapsedSubmenuFlyout';
            document.body.appendChild(flyout);
        }

        sidebar.addEventListener('click', (e) => {
            if (!document.body.classList.contains('sidebar-collapsed')) {
                flyout.style.display = 'none';
                return;
            }
            const parent = e.target.closest('.nav-item.dropdown');
            if (!parent) return;
            const toggle = parent.querySelector('a, button');
            if (!toggle || !toggle.contains(e.target)) return;
            e.preventDefault();
            e.stopPropagation();
            const links = Array.from(parent.querySelectorAll('a')).filter(a => a !== toggle);
            if (links.length === 0) return;

            const isSame = flyout.dataset.sourceId === (toggle.textContent || '') && flyout.style.display === 'block';
            if (isSame) {
                flyout.style.display = 'none';
                return;
            }

            const parentTitle = toggle.querySelector('span')?.textContent?.trim() || 'Menu';
            flyout.dataset.sourceId = toggle.textContent || '';
            flyout.innerHTML = `<div class="flyout-header">${parentTitle}</div>` + links.map(a => `<a href="${a.getAttribute('href') || '#'}"><span class="flyout-link-left">${a.innerHTML}</span><i class="fas fa-chevron-right flyout-chevron"></i></a>`).join('');
            const rect = toggle.getBoundingClientRect();
            flyout.style.top = `${rect.top}px`;
            flyout.style.display = 'block';
            if (tooltipEl) tooltipEl.style.display = 'none';
        }, true);

        document.addEventListener('click', (e) => {
            if (!e.target.closest('#collapsedSubmenuFlyout') && !e.target.closest('.nav-item.dropdown')) {
                flyout.style.display = 'none';
            }
        });
    }

    let tries = 0;
    const timer = setInterval(() => {
        tries++;
        setup();
        if (document.getElementById('sidebarCollapseBtn') || tries > 30) {
            clearInterval(timer);
        }
    }, 100);
})();

// ─── Logout Confirmation Modal ─────────────────────────────────────
(function initLogoutConfirmation() {
    document.addEventListener('click', (e) => {
        const trigger = e.target.closest('#logoutBtn, .logout-link, [onclick*="logout"]');
        if (!trigger || trigger.dataset.logoutConfirmed === '1') return;

        e.preventDefault();
        e.stopPropagation();

        if (document.getElementById('logoutConfirmModal')) return;
        const modal = document.createElement('div');
        modal.id = 'logoutConfirmModal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.55);backdrop-filter:blur(3px);z-index:99999;display:flex;align-items:center;justify-content:center;padding:1rem;';
        modal.innerHTML = `
            <div style="background:#fff;border-radius:14px;max-width:380px;width:100%;padding:1.75rem;box-shadow:0 20px 45px rgba(0,0,0,0.22);text-align:center;">
                <div style="width:48px;height:48px;border-radius:50%;background:#fee2e2;color:#dc2626;display:flex;align-items:center;justify-content:center;margin:0 auto 0.9rem;font-size:1.25rem;">
                    <i class="fas fa-right-from-bracket"></i>
                </div>
                <h3 style="margin:0 0 0.4rem;font-size:1.15rem;font-weight:800;color:#0f172a;">Confirm Logout</h3>
                <p style="margin:0 0 1.35rem;font-size:0.88rem;color:#475569;">Are you sure you want to log out of SGB Agro CRM?</p>
                <div style="display:flex;gap:0.75rem;justify-content:center;">
                    <button type="button" id="cancelLogoutBtn" style="padding:0.55rem 1.25rem;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#475569;font-weight:700;cursor:pointer;">Cancel</button>
                    <button type="button" id="confirmLogoutBtn" style="padding:0.55rem 1.35rem;border-radius:8px;border:none;background:#dc2626;color:#fff;font-weight:700;cursor:pointer;">Yes, Logout</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        modal.querySelector('#cancelLogoutBtn').addEventListener('click', () => modal.remove());
        modal.querySelector('#confirmLogoutBtn').addEventListener('click', () => {
            modal.remove();
            trigger.dataset.logoutConfirmed = '1';
            trigger.click();
        });
    }, true);
})();

// ─── Monday & 1st-of-Month Leaderboard Celebration + Winner Messages ─────────
(function initLeaderboardCelebration() {
    if (window.__sgbCelebrationInit) return;
    window.__sgbCelebrationInit = true;

    function resolveAssetPrefix() {
        const p = window.location.pathname || '';
        if (p.includes('/modules/')) return '../../';
        return '';
    }

    function crownSrcForRank(rank) {
        const prefix = resolveAssetPrefix();
        if (rank === 1) return `${prefix}assets/crowns/crown-gold.png?v=20261231_1`;
        if (rank === 2) return `${prefix}assets/crowns/crown-silver.png?v=20261231_1`;
        return `${prefix}assets/crowns/crown-bronze.png?v=20261231_1`;
    }

    function resolveAvatar(url) {
        if (!url) return null;
        if (url.startsWith('http')) return url;
        const base = window.BASE_URL || (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '');
        return `${base}${url}`;
    }

    function escHtml(s) {
        return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }

    function fmtINR(v) {
        return '₹' + Math.round(Number(v) || 0).toLocaleString('en-IN');
    }

    function formatNiceDate(iso) {
        if (!iso) return '';
        const d = new Date(iso + 'T00:00:00Z');
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
    }

    function ensureCelebrationStyles() {
        if (document.getElementById('sgbCelebrationStyles')) return;
        const st = document.createElement('style');
        st.id = 'sgbCelebrationStyles';
        st.textContent = `
            @keyframes sgbCelFadeIn { from { opacity: 0; transform: scale(0.95) translateY(10px); } to { opacity: 1; transform: scale(1) translateY(0); } }
            @keyframes sgbFloatSpark { 0%, 100% { transform: translateY(0px) rotate(0deg); opacity: 0.7; } 50% { transform: translateY(-10px) rotate(12deg); opacity: 1; } }
            .sgb-cel-card { animation: sgbCelFadeIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
            .sgb-cel-spark { position: absolute; pointer-events: none; animation: sgbFloatSpark 3.6s ease-in-out infinite; }
            .sgb-cel-btn-primary {
                background: linear-gradient(135deg, #9333ea 0%, #6366f1 100%);
                color: #fff; border: 1px solid rgba(255,255,255,0.22);
                box-shadow: 0 10px 28px rgba(147, 51, 234, 0.45), inset 0 1px 0 rgba(255,255,255,0.25);
                transition: transform 0.16s ease, box-shadow 0.16s ease;
            }
            .sgb-cel-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 14px 32px rgba(147, 51, 234, 0.6); }
            .sgb-cel-btn-gold {
                background: linear-gradient(135deg, #fbbf24 0%, #d97706 100%);
                color: #1e1b4b; border: 1px solid rgba(255,255,255,0.35);
                box-shadow: 0 10px 28px rgba(245, 158, 11, 0.42), inset 0 1px 0 rgba(255,255,255,0.45);
                transition: transform 0.16s ease, box-shadow 0.16s ease;
            }
            .sgb-cel-btn-gold:hover { transform: translateY(-1px); box-shadow: 0 14px 34px rgba(245, 158, 11, 0.58); }
        `;
        document.head.appendChild(st);
    }

    function avatarWithCrownHtml(name, avatarUrl, rank, sizePx = 62, bg = '#2563eb', showRankPin = false) {
        const src = resolveAvatar(avatarUrl);
        const rim = rank === 1 ? '#fbbf24' : rank === 2 ? '#e2e8f0' : '#fb923c';
        const glow = rank === 1 ? '0 0 24px rgba(251,191,36,0.55)' : rank === 2 ? '0 0 20px rgba(226,232,240,0.45)' : '0 0 20px rgba(251,146,60,0.48)';
        const pinBg = rank === 1 ? 'linear-gradient(135deg,#fde68a,#d97706);color:#451a03;' : rank === 2 ? 'linear-gradient(135deg,#f8fafc,#94a3b8);color:#0f172a;' : 'linear-gradient(135deg,#fed7aa,#c2410c);color:#431407;';
        const initial = escHtml((name || 'U').charAt(0).toUpperCase());
        const inner = src
            ? `<img src="${escHtml(src)}" alt="${escHtml(name)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;" onerror="this.style.display='none';this.parentNode.textContent='${initial}';">`
            : initial;
        const crownW = Math.round(sizePx * 0.92);
        const pinHtml = showRankPin
            ? `<div style="position:absolute;bottom:-9px;left:50%;transform:translateX(-50%);width:24px;height:24px;border-radius:50%;background:${pinBg};font-weight:900;font-size:0.78rem;display:flex;align-items:center;justify-content:center;border:2px solid #0f0a24;box-shadow:0 4px 10px rgba(0,0,0,0.45);z-index:3;">${rank}</div>`
            : '';
        return `
            <div style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:${sizePx}px;height:${sizePx}px;margin-top:${Math.round(sizePx * 0.56)}px;">
                <img src="${crownSrcForRank(rank)}" alt="Crown" style="position:absolute;top:-${Math.round(sizePx * 0.68)}px;left:50%;transform:translateX(-50%);width:${crownW}px;height:auto;pointer-events:none;z-index:3;">
                <div style="width:${sizePx}px;height:${sizePx}px;border-radius:50%;background:${bg};color:#fff;font-weight:900;font-size:${Math.round(sizePx * 0.38)}px;display:flex;align-items:center;justify-content:center;border:3px solid ${rim};overflow:hidden;position:relative;z-index:2;">
                    ${inner}
                </div>
                ${pinHtml}
            </div>
        `;
    }

    function catLabel(cat, rank) {
        const map = {
            telecaller: 'Telecaller',
            sales_manager: 'Sales Manager',
            dealer_salesman: 'Dealer Salesman'
        };
        const medal = rank === 1 ? '1st Place' : rank === 2 ? '2nd Place' : '3rd Place';
        return `${map[cat] || 'Champion'} · ${medal}`;
    }

    function getCelStorageKey(kind, eventKey) {
        let uid = 'u';
        try {
            const u = JSON.parse(localStorage.getItem('user') || '{}');
            uid = u.user_id || u.id || 'u';
        } catch (_) {}
        return `sgb_cel_${kind}_${uid}_${eventKey}`;
    }

    async function apiPost(path, body) {
        const token = localStorage.getItem('token');
        if (!token || !window.API_URL) return;
        try {
            await fetch(`${window.API_URL}${path}`, {
                method: 'POST',
                keepalive: true,
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(body || {})
            });
        } catch (e) {
            console.warn('[Celebration] POST failed:', path, e);
        }
    }

    function showWinnersModal(data, onDone) {
        if (document.getElementById('sgbCelebrationWinnersModal')) return;
        ensureCelebrationStyles();
        const w = data.winners || {};
        const tc = w.telecallers || [];
        const sm = w.sales_manager;
        const ds = w.dealer_salesman;
        const ch = w.b2c_vs_b2b;

        const periodText = (data.start_date && data.end_date)
            ? `Performance Period: ${formatNiceDate(data.start_date)} – ${formatNiceDate(data.end_date)}`
            : (data.subtitle || '');

        const buildPodiumSlot = (u, rank, bg, pedestalStyle, widthPx, padTop, padBot) => {
            if (!u) {
                return `<div style="width:${widthPx}px;text-align:center;color:rgba(255,255,255,0.45);font-size:0.8rem;padding:1rem;">#${rank} No data</div>`;
            }
            const avatarSz = rank === 1 ? 74 : 62;
            return `
                <div style="display:flex;flex-direction:column;align-items:center;width:${widthPx}px;flex-shrink:0;">
                    <div style="margin-bottom:14px;">
                        ${avatarWithCrownHtml(u.name, u.avatar_url, rank, avatarSz, bg, true)}
                    </div>
                    <div style="width:100%;${pedestalStyle};border-radius:16px 16px 6px 6px;padding:${padTop}px 0.65rem ${padBot}px;text-align:center;position:relative;">
                        <div style="font-weight:800;font-size:${rank === 1 ? '1rem' : '0.92rem'};color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(u.name)}</div>
                        <div style="font-weight:900;font-size:${rank === 1 ? '1.12rem' : '0.98rem'};color:${rank === 1 ? '#fde68a' : '#f8fafc'};margin-top:0.2rem;">${fmtINR(u.revenue)}</div>
                        <div style="font-size:0.74rem;color:rgba(226,232,240,0.78);margin-top:0.12rem;">${Number(u.orders_count || 0)} orders</div>
                    </div>
                </div>
            `;
        };

        // Podium order: 2nd (left), 1st (center tallest), 3rd (right)
        const p2 = buildPodiumSlot(
            tc[1], 2, '#10b981',
            'background:linear-gradient(180deg,rgba(148,163,184,0.34) 0%,rgba(30,41,59,0.88) 100%);border:1px solid rgba(226,232,240,0.48);box-shadow:0 0 28px rgba(148,163,184,0.28), inset 0 2px 0 rgba(255,255,255,0.45)',
            175, 16, 16
        );
        const p1 = buildPodiumSlot(
            tc[0], 1, '#2563eb',
            'background:linear-gradient(180deg,rgba(245,158,11,0.52) 0%,rgba(120,53,15,0.88) 55%,rgba(30,27,75,0.92) 100%);border:1px solid rgba(253,224,71,0.68);box-shadow:0 0 40px rgba(245,158,11,0.42), inset 0 2px 0 rgba(254,240,138,0.65)',
            205, 22, 26
        );
        const p3 = buildPodiumSlot(
            tc[2], 3, '#f59e0b',
            'background:linear-gradient(180deg,rgba(234,88,12,0.42) 0%,rgba(67,20,7,0.88) 100%);border:1px solid rgba(251,146,60,0.52);box-shadow:0 0 28px rgba(234,88,12,0.28), inset 0 2px 0 rgba(254,215,170,0.45)',
            175, 14, 12
        );

        const catCard = (title, iconCls, userObj, bgGrad, borderCol, avatarBg, valCol, isChannel = false) => {
            if (!userObj) {
                return `<div style="background:rgba(15,23,42,0.45);border:1px dashed rgba(148,163,184,0.3);border-radius:14px;padding:1rem;text-align:center;color:rgba(226,232,240,0.5);font-size:0.8rem;">${escHtml(title)}<br>No data</div>`;
            }
            const displayName = isChannel ? userObj.label : userObj.name;
            const shortName = isChannel ? userObj.channel : userObj.name;
            return `
                <div style="background:${bgGrad};border:1px solid ${borderCol};border-radius:16px;padding:0.85rem 1rem;backdrop-filter:blur(8px);box-shadow:0 10px 24px rgba(0,0,0,0.32);">
                    <div style="display:flex;align-items:center;gap:0.45rem;font-size:0.74rem;font-weight:800;color:#e2e8f0;padding-bottom:0.55rem;border-bottom:1px solid rgba(255,255,255,0.1);margin-bottom:0.65rem;">
                        <i class="${iconCls}" style="color:${valCol};"></i>
                        <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(title)}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:0.85rem;">
                        <div style="flex-shrink:0;margin-top:-12px;">
                            ${avatarWithCrownHtml(shortName, userObj.avatar_url, 1, 52, avatarBg, false)}
                        </div>
                        <div style="min-width:0;text-align:left;">
                            <div style="font-weight:800;font-size:0.94rem;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(displayName)}</div>
                            <div style="font-weight:900;font-size:0.95rem;color:${valCol};margin-top:0.12rem;">${fmtINR(userObj.revenue)}</div>
                            <div style="font-size:0.72rem;color:rgba(226,232,240,0.75);">${Number(userObj.orders_count || 0)} orders</div>
                        </div>
                    </div>
                </div>
            `;
        };

        const modal = document.createElement('div');
        modal.id = 'sgbCelebrationWinnersModal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(6,4,20,0.78);backdrop-filter:blur(8px);z-index:100010;display:flex;align-items:center;justify-content:center;padding:1rem;overflow-y:auto;';
        modal.innerHTML = `
            <div class="sgb-cel-card" style="background:radial-gradient(circle at 50% 24%, rgba(124,58,237,0.46) 0%, rgba(28,15,69,0.97) 48%, rgba(11,7,32,0.99) 100%);border-radius:24px;max-width:860px;width:100%;box-shadow:0 30px 80px rgba(0,0,0,0.65), 0 0 0 1px rgba(167,139,250,0.28);overflow:hidden;position:relative;color:#fff;">
                <!-- High-quality SVG Cosmic Spotlight Beams, Aurora Waves & Metallic Foil Confetti -->
                <svg viewBox="0 0 860 560" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;">
                    <defs>
                        <linearGradient id="sgbBeamGold" x1="0.5" y1="0" x2="0.5" y2="1">
                            <stop offset="0%" stop-color="#fde68a" stop-opacity="0.22"/>
                            <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
                        </linearGradient>
                        <linearGradient id="sgbWaveGrad" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stop-color="#7c3aed" stop-opacity="0"/>
                            <stop offset="35%" stop-color="#a855f7" stop-opacity="0.26"/>
                            <stop offset="65%" stop-color="#fbbf24" stop-opacity="0.20"/>
                            <stop offset="100%" stop-color="#7c3aed" stop-opacity="0"/>
                        </linearGradient>
                        <linearGradient id="sgbFoilGold" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stop-color="#fef08a"/>
                            <stop offset="100%" stop-color="#d97706"/>
                        </linearGradient>
                    </defs>
                    <!-- Center Winner Spotlight Cone -->
                    <polygon points="430,-10 265,360 595,360" fill="url(#sgbBeamGold)"/>
                    <!-- Flowing Stage Aurora Waves -->
                    <path d="M0,330 Q215,280 430,335 T860,315 L860,375 Q645,355 430,370 T0,365 Z" fill="url(#sgbWaveGrad)"/>
                    <path d="M0,510 Q240,465 480,505 T860,485 L860,560 L0,560 Z" fill="url(#sgbWaveGrad)" opacity="0.55"/>
                    <!-- Crisp 4-Point Diamond Star Glints -->
                    <path d="M120,78 L123,88 L133,91 L123,94 L120,104 L117,94 L107,91 L117,88 Z" fill="#fef08a" opacity="0.85"/>
                    <path d="M740,94 L742,102 L750,104 L742,106 L740,114 L738,106 L730,104 L738,102 Z" fill="#e9d5ff" opacity="0.8"/>
                    <path d="M210,190 L212,196 L218,198 L212,200 L210,206 L208,200 L202,198 L208,196 Z" fill="#fde68a" opacity="0.65"/>
                    <path d="M665,175 L667,181 L673,183 L667,185 L665,191 L663,185 L657,183 L663,181 Z" fill="#c4b5fd" opacity="0.7"/>
                    <!-- Curved Metallic Gold Foil Ribbons -->
                    <path d="M72,135 C86,122 96,136 108,125 C100,140 84,142 72,135 Z" fill="url(#sgbFoilGold)" opacity="0.78"/>
                    <path d="M778,152 C765,140 755,154 744,143 C751,158 766,160 778,152 Z" fill="url(#sgbFoilGold)" opacity="0.78"/>
                    <path d="M150,248 C158,238 168,244 174,234 C170,248 160,253 150,248 Z" fill="#a855f7" opacity="0.65"/>
                    <path d="M712,245 C704,235 694,241 688,231 C692,245 702,250 712,245 Z" fill="url(#sgbFoilGold)" opacity="0.7"/>
                </svg>

                <button type="button" id="sgbCelCloseBtn" aria-label="Close" style="position:absolute;top:16px;right:16px;width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,0.22);background:rgba(15,23,42,0.55);color:#f8fafc;font-size:1.15rem;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;z-index:10;">&times;</button>

                <div style="padding:1.45rem 1.75rem 0.6rem;text-align:center;position:relative;z-index:2;">
                    <div style="display:inline-flex;align-items:center;gap:0.45rem;background:rgba(15,10,36,0.65);border:1px solid rgba(251,191,36,0.55);color:#fde68a;padding:0.3rem 1rem;border-radius:999px;font-size:0.75rem;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;box-shadow:0 0 18px rgba(245,158,11,0.25);">
                        <i class="fas fa-crown" style="color:#fbbf24;"></i> ${escHtml(data.title || 'Leaderboard Champions')}
                    </div>
                    <div style="display:flex;align-items:center;justify-content:center;gap:0.65rem;margin-top:0.55rem;">
                        <svg width="26" height="30" viewBox="0 0 26 30" style="flex-shrink:0;">
                            <path d="M18,27 C10,23 7,15 11,4 C13,10 15,15 19,21" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-linecap="round"/>
                            <ellipse cx="9" cy="21" rx="4" ry="2" transform="rotate(-35 9 21)" fill="#fde68a"/>
                            <ellipse cx="7" cy="15" rx="4" ry="2" transform="rotate(-15 7 15)" fill="#fbbf24"/>
                            <ellipse cx="8" cy="9" rx="3.8" ry="1.9" transform="rotate(10 8 9)" fill="#fde68a"/>
                        </svg>
                        <h2 style="margin:0;font-size:1.55rem;font-weight:900;letter-spacing:-0.01em;background:linear-gradient(180deg,#ffffff 20%,#fde68a 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">
                            Congratulations to Our Top Performers!
                        </h2>
                        <svg width="26" height="30" viewBox="0 0 26 30" style="flex-shrink:0;transform:scaleX(-1);">
                            <path d="M18,27 C10,23 7,15 11,4 C13,10 15,15 19,21" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-linecap="round"/>
                            <ellipse cx="9" cy="21" rx="4" ry="2" transform="rotate(-35 9 21)" fill="#fde68a"/>
                            <ellipse cx="7" cy="15" rx="4" ry="2" transform="rotate(-15 7 15)" fill="#fbbf24"/>
                            <ellipse cx="8" cy="9" rx="3.8" ry="1.9" transform="rotate(10 8 9)" fill="#fde68a"/>
                        </svg>
                    </div>
                    <p style="margin:0.25rem 0 0;font-size:0.84rem;color:rgba(226,232,240,0.78);">${escHtml(periodText)}</p>
                </div>

                <div style="padding:0.6rem 1.5rem 1.5rem;position:relative;z-index:2;">
                    <div style="display:flex;align-items:flex-end;justify-content:center;gap:1.15rem;flex-wrap:wrap;padding:0.5rem 0 0.35rem;">
                        ${p2}${p1}${p3}
                    </div>
                    <div style="height:6px;max-width:650px;margin:0 auto 1.15rem;border-radius:999px;background:radial-gradient(ellipse at center,rgba(167,139,250,0.55) 0%,rgba(167,139,250,0) 72%);"></div>

                    <div style="background:rgba(15,10,42,0.55);border:1px solid rgba(167,139,250,0.24);border-radius:18px;padding:1rem;">
                        <div style="text-align:center;margin-top:-1.7rem;margin-bottom:0.85rem;">
                            <span style="display:inline-flex;align-items:center;gap:0.4rem;background:#1a1040;border:1px solid rgba(251,191,36,0.45);color:#fde68a;padding:0.28rem 1rem;border-radius:999px;font-size:0.76rem;font-weight:800;">
                                <i class="fas fa-trophy" style="color:#fbbf24;"></i> Category Champions
                            </span>
                        </div>
                        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0.85rem;">
                            ${catCard('Sales Managers Leaderboard', 'fas fa-chart-line', sm, 'linear-gradient(135deg,rgba(30,58,138,0.55),rgba(15,23,42,0.75))', 'rgba(96,165,250,0.35)', '#7c3aed', '#60a5fa', false)}
                            ${catCard('Dealer Salesmen Leaderboard', 'fas fa-users', ds, 'linear-gradient(135deg,rgba(88,28,135,0.55),rgba(15,23,42,0.75))', 'rgba(192,132,252,0.38)', '#ea580c', '#fbbf24', false)}
                            ${catCard('B2C vs B2B Leaderboard', 'fas fa-shopping-cart', ch, 'linear-gradient(135deg,rgba(19,78,74,0.55),rgba(15,23,42,0.75))', 'rgba(45,212,191,0.35)', ch?.channel === 'B2B' ? '#ea580c' : '#2563eb', '#2dd4bf', true)}
                        </div>
                    </div>

                    <div style="margin-top:1.15rem;text-align:center;">
                        <button type="button" id="sgbCelDoneBtn" class="sgb-cel-btn-primary" style="padding:0.7rem 2.4rem;border-radius:999px;font-weight:800;font-size:0.94rem;cursor:pointer;">
                            Continue &rarr;
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const closeAndMark = async () => {
            if (!String(data.event_key || '').startsWith('PREVIEW-')) {
                try { localStorage.setItem(getCelStorageKey('winners', data.event_key), '1'); } catch (_) {}
            }
            modal.remove();
            apiPost('/reports/leaderboard/celebration/seen', { event_key: data.event_key });
            if (onDone) onDone();
        };
        modal.querySelector('#sgbCelCloseBtn').addEventListener('click', closeAndMark);
        modal.querySelector('#sgbCelDoneBtn').addEventListener('click', closeAndMark);
    }

    function showComposerModal(data, onDone) {
        const slot = data.winner_slot;
        if (!slot || document.getElementById('sgbWinnerComposerModal')) {
            if (onDone) onDone();
            return;
        }
        ensureCelebrationStyles();
        const modal = document.createElement('div');
        modal.id = 'sgbWinnerComposerModal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(6,4,20,0.80);backdrop-filter:blur(8px);z-index:100020;display:flex;align-items:center;justify-content:center;padding:1rem;';
        modal.innerHTML = `
            <div class="sgb-cel-card" style="background:radial-gradient(circle at 50% 0%, rgba(245,158,11,0.22) 0%, rgba(28,15,69,0.97) 45%, rgba(11,7,32,0.99) 100%);border-radius:22px;max-width:500px;width:100%;box-shadow:0 28px 70px rgba(0,0,0,0.65), 0 0 0 1px rgba(251,191,36,0.38);overflow:hidden;position:relative;color:#fff;">
                <button type="button" id="sgbCompCloseBtn" aria-label="Close" style="position:absolute;top:14px;right:14px;width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,0.22);background:rgba(15,23,42,0.55);color:#f8fafc;font-size:1.1rem;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;">&times;</button>
                <div style="padding:1.6rem 1.5rem 1rem;text-align:center;">
                    ${avatarWithCrownHtml(slot.name, slot.avatar_url, slot.rank, 76, '#2563eb', true)}
                    <div style="margin-top:0.9rem;">
                        <span style="display:inline-flex;align-items:center;gap:0.35rem;padding:0.25rem 0.85rem;border-radius:999px;font-size:0.74rem;font-weight:800;background:rgba(245,158,11,0.2);border:1px solid rgba(251,191,36,0.45);color:#fde68a;">
                            <i class="fas fa-crown" style="color:#fbbf24;"></i> ${escHtml(slot.category_label)} &middot; #${slot.rank} Winner
                        </span>
                    </div>
                    <h3 style="margin:0.55rem 0 0.25rem;font-size:1.3rem;font-weight:900;background:linear-gradient(180deg,#ffffff 20%,#fde68a 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">Share Your Winning Message!</h3>
                    <p style="margin:0;font-size:0.83rem;color:rgba(226,232,240,0.78);">Your message will be broadcast once to all CRM users today alongside your profile &amp; crown.</p>
                </div>
                <div style="padding:0.35rem 1.5rem 1.5rem;">
                    <textarea id="sgbWinnerMsgInput" maxlength="280" rows="3" placeholder="Type your inspiring message for the team..." style="width:100%;box-sizing:border-box;background:rgba(15,23,42,0.7);color:#f8fafc;border:1px solid rgba(167,139,250,0.38);border-radius:14px;padding:0.85rem 1rem;font-family:inherit;font-size:0.92rem;resize:vertical;outline:none;"></textarea>
                    <div id="sgbWinnerMsgErr" style="color:#fca5a5;font-size:0.78rem;margin-top:0.35rem;display:none;"></div>
                    <div style="display:flex;gap:0.75rem;justify-content:flex-end;margin-top:1.05rem;">
                        <button type="button" id="sgbCompSkipBtn" style="padding:0.6rem 1.25rem;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(15,23,42,0.55);color:#e2e8f0;font-weight:700;cursor:pointer;">Skip</button>
                        <button type="button" id="sgbCompSendBtn" class="sgb-cel-btn-gold" style="padding:0.6rem 1.5rem;border-radius:999px;font-weight:900;cursor:pointer;">Send to All Users</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const dismiss = async () => {
            if (!String(data.event_key || '').startsWith('PREVIEW-')) {
                try { localStorage.setItem(getCelStorageKey('composer', data.event_key), '1'); } catch (_) {}
            }
            modal.remove();
            apiPost('/reports/leaderboard/celebration/message', { event_key: data.event_key, dismiss: true });
            if (onDone) onDone();
        };
        modal.querySelector('#sgbCompCloseBtn').addEventListener('click', dismiss);
        modal.querySelector('#sgbCompSkipBtn').addEventListener('click', dismiss);

        modal.querySelector('#sgbCompSendBtn').addEventListener('click', async () => {
            const txt = (modal.querySelector('#sgbWinnerMsgInput').value || '').trim();
            const errEl = modal.querySelector('#sgbWinnerMsgErr');
            if (!txt) {
                errEl.textContent = 'Please enter a message or click Skip.';
                errEl.style.display = 'block';
                return;
            }
            const btn = modal.querySelector('#sgbCompSendBtn');
            btn.disabled = true;
            btn.textContent = 'Sending...';
            await apiPost('/reports/leaderboard/celebration/message', { event_key: data.event_key, message: txt });
            if (!String(data.event_key || '').startsWith('PREVIEW-')) {
                try { localStorage.setItem(getCelStorageKey('composer', data.event_key), '1'); } catch (_) {}
            }
            modal.remove();
            data.unread_messages = [
                {
                    id: 0,
                    user_name: slot.name,
                    avatar_url: slot.avatar_url,
                    category: slot.category,
                    rank_pos: slot.rank,
                    message: txt
                },
                ...(data.unread_messages || [])
            ];
            if (onDone) onDone();
        });
    }

    function showMessagesModal(data) {
        const msgs = data.unread_messages || [];
        if (!msgs.length || document.getElementById('sgbWinnerFloatingStack')) return;
        ensureCelebrationStyles();

        const stack = document.createElement('div');
        stack.id = 'sgbWinnerFloatingStack';
        stack.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:100030;display:flex;flex-direction:column;gap:0.95rem;max-width:430px;width:calc(100vw - 32px);overflow:visible;padding:0;pointer-events:none;';

        stack.innerHTML = msgs.map((m, idx) => `
            <div class="sgb-cel-card sgb-wmsg-card" data-msg-id="${m.id}" style="pointer-events:auto;position:relative;background:linear-gradient(135deg, #2e1065 0%, #1e1b4b 55%, #0f172a 100%);border:1.5px solid ${m.rank_pos === 1 ? '#fbbf24' : '#a78bfa'};border-radius:18px;padding:0.9rem 1.15rem;display:flex;align-items:center;gap:1rem;box-shadow:none;color:#fff;">
                <button type="button" class="sgb-wmsg-close-one" data-msg-id="${m.id}" aria-label="Close message" title="Close" style="position:absolute;top:10px;right:10px;width:28px;height:28px;border-radius:50%;border:1px solid rgba(255,255,255,0.25);background:rgba(15,23,42,0.65);color:#f8fafc;font-size:1rem;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background 0.15s;">&times;</button>
                <div style="flex-shrink:0;margin-top:-14px;">
                    ${avatarWithCrownHtml(m.user_name, m.avatar_url, m.rank_pos, 56, idx % 2 === 0 ? '#2563eb' : '#7c3aed', true)}
                </div>
                <div style="flex:1;min-width:0;padding-right:1.4rem;">
                    <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
                        <span style="font-weight:800;font-size:0.95rem;color:#ffffff;">${escHtml(m.user_name)}</span>
                        <span style="font-size:0.68rem;font-weight:800;padding:0.15rem 0.55rem;border-radius:999px;background:rgba(245,158,11,0.22);border:1px solid rgba(251,191,36,0.45);color:#fde68a;">${escHtml(catLabel(m.category, m.rank_pos))}</span>
                    </div>
                    <p style="margin:0.45rem 0 0;font-size:0.86rem;line-height:1.45;color:#e2e8f0;background:rgba(15,23,42,0.58);border-left:3px solid #fbbf24;padding:0.45rem 0.75rem;border-radius:0 10px 10px 0;">&ldquo;${escHtml(m.message)}&rdquo;</p>
                </div>
            </div>
        `).join('');

        document.body.appendChild(stack);

        stack.querySelectorAll('.sgb-wmsg-close-one').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = Number(btn.dataset.msgId);
                const card = btn.closest('.sgb-wmsg-card');
                if (card) {
                    card.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
                    card.style.opacity = '0';
                    card.style.transform = 'translateX(20px)';
                    setTimeout(() => {
                        card.remove();
                        if (!stack.querySelector('.sgb-wmsg-card')) stack.remove();
                    }, 200);
                }
                if (id) {
                    if (!String(data.event_key || '').startsWith('PREVIEW-')) {
                        try { localStorage.setItem(getCelStorageKey(`msg_${id}`, data.event_key), '1'); } catch (_) {}
                    }
                    apiPost('/reports/leaderboard/celebration/read-messages', { message_ids: [id] });
                }
            });
        });
    }

    async function checkCelebration(preview = false) {
        const token = localStorage.getItem('token');
        if (!token || !window.API_URL) return;
        const p = window.location.pathname || '';
        if (p.endsWith('login.html') || p.endsWith('index.html') || p === '/') return;

        try {
            const qs = preview ? '?preview=1' : '';
            const res = await fetch(`${window.API_URL}/reports/leaderboard/celebration${qs}`, {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store'
            });
            if (!res.ok) return;
            const data = await res.json();
            if (!data || !data.active) return;

            const isPreview = preview || String(data.event_key || '').startsWith('PREVIEW-');
            let shouldShowWinners = !!data.should_show_winners;
            let shouldShowComposer = !!data.should_show_composer;
            if (!isPreview && data.event_key) {
                try {
                    if (localStorage.getItem(getCelStorageKey('winners', data.event_key)) === '1') {
                        shouldShowWinners = false;
                    }
                    if (localStorage.getItem(getCelStorageKey('composer', data.event_key)) === '1') {
                        shouldShowComposer = false;
                    }
                    if (Array.isArray(data.unread_messages)) {
                        data.unread_messages = data.unread_messages.filter(m =>
                            localStorage.getItem(getCelStorageKey(`msg_${m.id}`, data.event_key)) !== '1'
                        );
                    }
                } catch (_) {}
            }

            const stepMessages = () => showMessagesModal(data);
            const stepComposer = () => {
                if (shouldShowComposer) showComposerModal(data, stepMessages);
                else stepMessages();
            };

            if (shouldShowWinners) {
                showWinnersModal(data, stepComposer);
            } else {
                stepComposer();
            }
        } catch (e) {
            console.warn('[Celebration] check failed:', e);
        }
    }

    window.previewLeaderboardCelebration = () => checkCelebration(true);

    const urlPreview = new URLSearchParams(window.location.search).get('celebration_preview') === '1';
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(() => checkCelebration(urlPreview), 600));
    } else {
        setTimeout(() => checkCelebration(urlPreview), 600);
    }
})();

// ─── Ensure Every Form Field Has an ID & Name (Autofill / Accessibility) ─────
(function ensureFormFieldIds() {
    let seq = 1;
    function patchFields(root) {
        if (!root || !root.querySelectorAll) return;
        root.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach(el => {
            if (!el.id && !el.name) {
                const autoId = `sgb-auto-field-${seq++}`;
                el.id = autoId;
                el.name = autoId;
            } else if (!el.name && el.id) {
                el.name = el.id;
            }
        });
        root.querySelectorAll('label:not([for])').forEach(lbl => {
            if (lbl.querySelector('input, select, textarea')) return;
            const parent = lbl.parentElement;
            const field = (lbl.nextElementSibling && lbl.nextElementSibling.matches?.('input:not([type="hidden"]), select, textarea'))
                ? lbl.nextElementSibling
                : parent?.querySelector?.('input:not([type="hidden"]), select, textarea');
            if (field) {
                if (!field.id) {
                    const autoId = `sgb-auto-field-${seq++}`;
                    field.id = autoId;
                    if (!field.name) field.name = autoId;
                }
                lbl.setAttribute('for', field.id);
            }
        });
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => patchFields(document));
    } else {
        patchFields(document);
    }
    const obs = new MutationObserver((mutations) => {
        for (const m of mutations) {
            for (const node of m.addedNodes) {
                if (node.nodeType === 1) patchFields(node);
            }
        }
    });
    if (document.body) {
        obs.observe(document.body, { childList: true, subtree: true });
    } else {
        document.addEventListener('DOMContentLoaded', () => obs.observe(document.body, { childList: true, subtree: true }));
    }
})();
