// ============================================================
// config.js — Global Configuration for SGB Agro CRM Frontend
// ============================================================

// ─── Backend URL ─────────────────────────────────────────────
const BACKEND_PORT = 5000;
const isLocal = window.location.origin.includes('localhost') || 
                window.location.origin.includes('127.0.0.1') || 
                window.location.protocol === 'file:';

const PROD_BACKEND_URL = 'https://crmapi.sgbagroindustries.com';

if (window.location.hostname.includes('ngrok')) {
    window.BASE_URL = window.location.origin.replace(/\/$/, '');
} else if (isLocal) {
    window.BASE_URL = `http://127.0.0.1:${BACKEND_PORT}`;
} else {
    window.BASE_URL = PROD_BACKEND_URL;
}
window.API_URL = `${window.BASE_URL}/api`;

window.resolveMediaUrl = function (rawUrl) {
    if (!rawUrl) return window.SVG_PRODUCT_PLACEHOLDER || '';
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return window.SVG_PRODUCT_PLACEHOLDER || '';

    // Direct data URLs or blob URLs
    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
        return trimmed;
    }

    // Static relative assets (UI illustrations, icons)
    if (trimmed.startsWith('../') || trimmed.includes('assets/images')) {
        return trimmed;
    }

    let cleanPath = trimmed;

    // Convert Meta graph media URLs to internal media proxy
    if (cleanPath.includes('graph.facebook.com')) {
        const mediaId = cleanPath.split('/').pop().replace(/\D/g, '');
        if (mediaId) {
            cleanPath = `/api/whatsapp/meta-media/${mediaId}`;
        }
    }

    // If it's an internal CRM route (/api/media, /uploads, /api/whatsapp), strip any host/origin prefix (localhost, 127.0.0.1, private IPs, or old domains)
    const internalRouteMatch = cleanPath.match(/^https?:\/\/[^/]+(\/(?:api\/media|uploads|api\/whatsapp)\/.*)$/i);
    if (internalRouteMatch) {
        cleanPath = internalRouteMatch[1];
    } else if (/^https?:\/\/(?:127\.0\.0\.1|localhost|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d+)?(\/.*)?$/i.test(cleanPath)) {
        // Any private or localhost IP with or without port
        const ipMatch = cleanPath.match(/^https?:\/\/[^/]+(\/.*)?$/);
        cleanPath = (ipMatch && ipMatch[1]) ? ipMatch[1] : '';
    } else if (cleanPath.startsWith('http://') || cleanPath.startsWith('https://')) {
        // True external third-party URL (e.g. Unsplash, external CDN)
        return cleanPath;
    }

    // If path is a bare relative storage key (e.g. "quick-replies/...", "chats/...", "chatbot-media/...", "customer_support/..."), prefix with /api/media/
    if (cleanPath.startsWith('quick-replies/') || cleanPath.startsWith('chats/') || cleanPath.startsWith('chatbot-media/') || cleanPath.startsWith('telephony/') || cleanPath.startsWith('customer_support/')) {
        cleanPath = `/api/media/${cleanPath}`;
    }

    const baseUrl = window.BASE_URL || 
                    (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '') || 
                    (window.location.origin && window.location.origin.includes(':5000') ? '' : 'http://127.0.0.1:5000');

    const cleanBase = baseUrl.replace(/\/$/, '');
    const cleanPathFormatted = cleanPath.startsWith('/') ? cleanPath : '/' + cleanPath;

    return `${cleanBase}${cleanPathFormatted}`;
};


window.FCM_VAPID_KEY = 'BCt9SBycqLOQToZjMnZ9sRedn1Etk7-HtrCeCnPxAQEmgqCnMA87QtqPflx6Wi1PAOU2to8Rd6F_AeY1OEhTRE4';


// ─── Resilient Fetch Wrapper ─────────────────────────────────
window.fetchWithRetry = async function (url, options = {}, retries = 3, delayMs = 500) {
    let lastError = null;
    let targetUrl = url;

    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            const response = await fetch(targetUrl, options);
            return response;
        } catch (err) {
            lastError = err;
            console.warn(`[Network Retry] Fetch attempt ${attempt}/${retries} failed for ${targetUrl}:`, err.message);

            if (attempt === 2 && !isLocal) {
                if (targetUrl.includes('crafzio.in')) {
                    targetUrl = targetUrl.replace(window.location.origin, PROD_BACKEND_URL);
                    console.warn(`[Network Fallback] Switched target URL to production backend: ${targetUrl}`);
                } else if (targetUrl.includes('paleturquoise-elk')) {
                    targetUrl = targetUrl.replace('https://paleturquoise-elk-361855.hostingersite.com', 'https://darksalmon-ibex-936777.hostingersite.com');
                    console.warn(`[Network Fallback] Switched target URL to backup backend: ${targetUrl}`);
                }
            }

            if (attempt < retries) {
                await new Promise(r => setTimeout(r, delayMs * attempt));
            }
        }
    }
    throw lastError;
};

// ─── Root Path Computation ───────────────────────────────────
// Computes how many levels deep we are from the frontend root.
(function computeRootPath() {
    const path = window.location.pathname;
    const anchors = ['/modules/', '/js/', '/css/', '/components/'];
    let rootFound = false;

    for (const anchor of anchors) {
        const index = path.lastIndexOf(anchor);
        if (index !== -1) {
            const subPath = path.substring(index + 1);
            const segments = subPath.split('/').filter(Boolean);
            const depth = segments.length - 1;
            window.ROOT_PATH = '../'.repeat(Math.max(0, depth)) || './';
            rootFound = true;
            break;
        }
    }

    if (!rootFound) {
        window.ROOT_PATH = './';
    }
    console.log('Computed ROOT_PATH:', window.ROOT_PATH, 'for path:', path);
})();

window.ROLE_REDIRECTS = {
    admin: 'modules/admin/dashboard.html',
    'super-admin': 'modules/admin/dashboard.html',
    sales: 'modules/sales/dashboard.html',
    sales_manager: 'modules/sales/dashboard.html',
    dealer: 'modules/dealer/dashboard.html',
    dealer_manager: 'modules/dealer/dashboard.html',
    dealer_executive: 'modules/dealer/dashboard.html',
    dealer_viewer: 'modules/dealer/dashboard.html',
    billing: 'modules/billing/billing.html',
    billing_manager: 'modules/billing/billing.html',
    billing_executive: 'modules/billing/billing.html',
    billing_viewer: 'modules/billing/billing.html',
    packing: 'modules/packing/dashboard.html',
    packing_manager: 'modules/packing/dashboard.html',
    packing_executive: 'modules/packing/dashboard.html',
    packing_viewer: 'modules/packing/dashboard.html',
    shipping: 'modules/shipping/dashboard.html',
    shipping_manager: 'modules/shipping/dashboard.html',
    shipping_executive: 'modules/shipping/dashboard.html',
    shipping_viewer: 'modules/shipping/dashboard.html',
    whatsapp_manager: 'modules/sales/dashboard.html',
    whatsapp_management_executive: 'modules/sales/dashboard.html',
    customer_support_executive: 'modules/customer_support/dashboard.html',
    customer_support_manager: 'modules/customer_support/dashboard.html',
    customer_support_viewer: 'modules/customer_support/dashboard.html',
    support: 'modules/customer_support/dashboard.html',
    support_executive: 'modules/customer_support/dashboard.html'
};

window.getHomeUrl = function (user) {
    if (!user || !user.role) return 'index.html';
    const role = user.role.toLowerCase();

    if (role === 'admin' || role === 'super-admin') {
        return window.ROLE_REDIRECTS[role];
    }

    // Direct role match in ROLE_REDIRECTS for department-specific roles
    if (window.ROLE_REDIRECTS[role]) {
        return window.ROLE_REDIRECTS[role];
    }

    // Check if they have custom PBAC permissions
    let userPermissions = [];
    try {
        userPermissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : (user.permissions || []);
    } catch (e) { }

    // Route based on department permissions injected by auth controller
    if (userPermissions.includes('dealer_dashboard')) return 'modules/dealer/dashboard.html';
    if (userPermissions.includes('sales_dashboard')) return 'modules/sales/dashboard.html';
    if (userPermissions.includes('packing_dashboard')) return 'modules/packing/dashboard.html';
    if (userPermissions.includes('shipping_dashboard')) return 'modules/shipping/dashboard.html';
    if (userPermissions.includes('billing_billing')) return 'modules/billing/billing.html';
    if (userPermissions.includes('customer_support_dashboard') || userPermissions.includes('support_dashboard')) return 'modules/customer_support/dashboard.html';

    // Role fallbacks
    if (role.includes('dealer')) return 'modules/dealer/dashboard.html';
    if (role.includes('support')) return 'modules/customer_support/dashboard.html';

    // If they have PBAC permissions but don't match the above, or are a manager, route them to the unified dashboard as fallback
    if ((userPermissions.length > 0 || user.is_manager) && role !== 'admin' && role !== 'super-admin') {
        return 'modules/admin/dashboard.html';
    }

    // Otherwise, route them to their native role dashboard (fallback for legacy tokens)
    return window.ROLE_REDIRECTS[role] || 'index.html';
};

// ─── Get Current User ────────────────────────────────────────
window.getCurrentUser = function () {
    let user = null;
    try { user = JSON.parse(localStorage.getItem('user')); } catch (e) { }

    if (!user || !user.role) {
        const token = localStorage.getItem('token');
        if (token) {
            try {
                const b64 = token.split('.')[1]
                    .replace(/-/g, '+')
                    .replace(/_/g, '/')
                    .padEnd(Math.ceil(token.split('.')[1].length / 4) * 4, '=');
                const payload = JSON.parse(atob(b64));
                user = {
                    id: payload.id,
                    name: payload.name,
                    role: payload.role,
                    department_id: payload.department_id,
                    is_manager: payload.is_manager,
                    permissions: payload.permissions
                };
                localStorage.setItem('user', JSON.stringify(user));
            } catch (e) { console.warn('JWT error:', e); }
        }
    }
    return user || {};
};

// ─── Auth Guard ──────────────────────────────────────────────
window.requireAuth = function (allowedRoles = [], requiredPermission = null) {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = `${window.ROOT_PATH}index.html`;
        return false;
    }

    const user = window.getCurrentUser();
    const role = (user.role || '').toLowerCase();

    // Automatically allow super-admin wherever admin is allowed
    if (role === 'super-admin' && allowedRoles.includes('admin') && !allowedRoles.includes('super-admin')) {
        allowedRoles.push('super-admin');
    }

    let userPermissions = [];
    try { userPermissions = typeof user.permissions === 'string' ? JSON.parse(user.permissions) : (user.permissions || []); } catch (e) { }

    // Admins and Super Admins or ALL permission holders always pass
    if (role === 'admin' || role === 'super-admin' || userPermissions.includes('ALL')) {
        return true;
    }

    // Role-based check: if user's role is in allowedRoles, grant access
    if (allowedRoles.length > 0 && (allowedRoles.includes(role) || (role.includes('dealer') && allowedRoles.some(r => r.includes('dealer'))))) {
        return true;
    }

    // Check specific required permission if provided
    if (requiredPermission && userPermissions.includes(requiredPermission)) {
        return true;
    }

    // PBAC Bypass: Allow users with permissions or managers into standard pages
    if (userPermissions.length > 0 || user.is_manager) {
        return true;
    }

    // Redirect to home if unauthorized
    const home = window.getHomeUrl(user);
    const targetPath = new URL(home, window.location.origin + window.location.pathname).pathname;
    if (!window.location.pathname.includes(targetPath)) {
        console.warn(`Unauthorized access to ${window.location.pathname}. Redirecting to ${home}`);
        window.location.href = `${window.ROOT_PATH}${home}`;
    }
    return false;
};

// ─── Logout ──────────────────────────────────────────────────
window.doLogout = function () {
    const token = localStorage.getItem('token');
    const fcmToken = localStorage.getItem('fcm_token');
    
    if (token && fcmToken) {
        // Fire and forget FCM token cleanup on server so it doesn't block logout redirect
        fetch(`${window.API_URL}/users/fcm-token?token=${encodeURIComponent(fcmToken)}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        }).catch(e => console.warn('FCM token cleanup failed:', e));
    }

    localStorage.clear();
    window.location.href = `${window.ROOT_PATH}index.html`;
};

// ─── Global Notification Helper ─────────────────────────────
window.showAlert = function (title, message, type = 'info', position = 'top-right') {
    const isBottom = position === 'bottom-right';
    const selector = isBottom ? '.alert-overlay.alert-overlay-bottom' : '.alert-overlay:not(.alert-overlay-bottom)';
    let overlay = document.querySelector(selector);
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = isBottom ? 'alert-overlay alert-overlay-bottom' : 'alert-overlay';
        document.body.appendChild(overlay);
    }

    const toast = document.createElement('div');
    toast.className = `alert-toast alert-${type}`;

    const iconMap = {
        success: 'fa-check-circle',
        error: 'fa-circle-exclamation',
        info: 'fa-circle-info'
    };
    const iconClass = iconMap[type] || 'fa-circle-info';

    toast.innerHTML = `
        <div class="alert-icon">
            <i class="fa-solid ${iconClass}"></i>
        </div>
        <div class="alert-content">
            <div class="alert-title">${title}</div>
            <div class="alert-message">${message}</div>
        </div>
        <button class="alert-close">
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;

    // Close button logic
    toast.querySelector('.alert-close').addEventListener('click', () => {
        toast.classList.add('hiding');
        setTimeout(() => toast.remove(), 300);
    });

    overlay.appendChild(toast);

    // Auto-dismiss after 4 seconds
    setTimeout(() => {
        if (toast.parentElement) {
            toast.classList.add('hiding');
            setTimeout(() => toast.remove(), 300);
        }
    }, 4000);
};

// ─── Order ID Formatter ──────────────────────────────────────
window.formatOrderId = function (id, dateStr) {
    if (!id) return 'N/A';
    const d = dateStr ? new Date(dateStr) : new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `#SGB-${year}-${month}-${day}-${id}`;
};

window.debounce = function (func, wait) {
    let timeout;
    return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
};

window.togglePasswordVisibility = function (inputId, button) {
    const input = document.getElementById(inputId);
    const icon = button.querySelector('i');
    if (input.type === 'password') {
        input.type = 'text';
        icon.classList.remove('fa-eye');
        icon.classList.add('fa-eye-slash');
    } else {
        input.type = 'password';
        icon.classList.remove('fa-eye-slash');
        icon.classList.add('fa-eye');
    }
};

/**
 * Centralized API fetch helper with 401 session handling and JSON error parsing
 */
window.apiFetch = async function (url, options = {}) {
    const token = localStorage.getItem('token');
    const headers = { ...(options.headers || {}) };
    if (token && !headers['Authorization']) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
        localStorage.removeItem('token');
        window.location.href = '/index.html';
        throw new Error('Session expired. Please log in again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const err = new Error(data.message || `Request failed (${res.status})`);
        err.status = res.status;
        err.data = data;
        throw err;
    }
    return data;
};
 