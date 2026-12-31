/**
 * WhatsApp Module Logic - SGB Agro CRM
 */

// Configuration
const API_BASE = `${window.API_URL}/whatsapp`;
const LEAD_API_BASE = `${window.API_URL}/leads`;
const USER_API_BASE = `${window.API_URL}/users`; // Assuming there's a users endpoint for sales people
// Auth Guard
if (typeof window.requireAuth === 'function') {
    if (!window.requireAuth(['admin', 'super-admin', 'sales', 'billing', 'whatsapp_manager'])) {
        // Redirect handled by requireAuth
    }
}

function getAuthHeader() {
    return { 'Authorization': `Bearer ${localStorage.getItem('token')}` };
}

/**
 * Pixel-precise inline SVG WhatsApp status tick component
 * Supports: pending/sending, sent, delivered, read, failed
 */
function WhatsAppStatusIcon(status, errorReason = '', extraMargin = 'margin-left: 4px;') {
    const s = String(status || 'sent').toLowerCase();
    const safeReason = String(errorReason || '').replace(/"/g, '&quot;');

    if (s === 'pending' || s === 'sending') {
        return `<span class="wa-status-tick" style="display:inline-flex;align-items:center;vertical-align:middle;flex-shrink:0;${extraMargin}" title="Sending..."><svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="#8696A0" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M8 4.8V8l2.2 1.4"/></svg></span>`;
    }
    if (s === 'failed') {
        const titleText = safeReason || 'Failed to deliver';
        return `<span class="wa-status-tick" style="display:inline-flex;align-items:center;vertical-align:middle;flex-shrink:0;${extraMargin}" title="${titleText}"><svg viewBox="0 0 16 16" width="13" height="13" fill="none"><circle cx="8" cy="8" r="6.5" fill="#EF4444"/><path d="M8 4.5v4" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="11.2" r="0.95" fill="#FFFFFF"/></svg></span>`;
    }
    if (s === 'read') {
        return `<span class="wa-status-tick" style="display:inline-flex;align-items:center;vertical-align:middle;flex-shrink:0;${extraMargin}" title="Read"><svg viewBox="0 0 20 14" width="17" height="12" fill="none" stroke="#53BDEB" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M 2.2 7.4 L 5.6 10.8 L 12.6 3.2"/><path d="M 7.2 7.4 L 10.6 10.8 L 17.6 3.2"/></svg></span>`;
    }
    if (s === 'delivered') {
        return `<span class="wa-status-tick" style="display:inline-flex;align-items:center;vertical-align:middle;flex-shrink:0;${extraMargin}" title="Delivered"><svg viewBox="0 0 20 14" width="17" height="12" fill="none" stroke="#8696A0" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M 2.2 7.4 L 5.6 10.8 L 12.6 3.2"/><path d="M 7.2 7.4 L 10.6 10.8 L 17.6 3.2"/></svg></span>`;
    }
    // Default: sent (Single Grey Tick)
    return `<span class="wa-status-tick" style="display:inline-flex;align-items:center;vertical-align:middle;flex-shrink:0;${extraMargin}" title="Sent"><svg viewBox="0 0 20 14" width="17" height="12" fill="none" stroke="#8696A0" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M 4.2 7.4 L 7.6 10.8 L 14.6 3.2"/></svg></span>`;
}

let waEventSource = null;
function handleWhatsAppStatusEvent(ev) {
    if (!ev || !ev.waMessageId || !ev.status) return;
    const nextStatus = String(ev.status).toLowerCase();
    const isDowngrade = (cur, nxt) => (cur === 'read' && (nxt === 'delivered' || nxt === 'sent')) || (cur === 'delivered' && nxt === 'sent');

    // 1. Update active chat messages cache & DOM bubble in-place
    if (Array.isArray(currentHistory)) {
        currentHistory.forEach(m => {
            if (m.message_id === ev.waMessageId) {
                const cur = String(m.status || '').toLowerCase();
                if (!isDowngrade(cur, nextStatus)) {
                    m.status = nextStatus;
                    m.errorReason = ev.errorReason || m.errorReason || '';
                    const el = document.getElementById(`msg-${m.chat_id}`);
                    if (el) {
                        const timeEl = el.querySelector('.message-time');
                        if (timeEl) {
                            const existingTick = timeEl.querySelector('.wa-status-tick');
                            const newTickHtml = WhatsAppStatusIcon(nextStatus, m.errorReason);
                            if (existingTick) {
                                existingTick.outerHTML = newTickHtml;
                            } else {
                                timeEl.insertAdjacentHTML('beforeend', ' ' + newTickHtml);
                            }
                        }
                    }
                }
            }
        });
    }

    // 2. Update cached histories
    chatHistoryCache.forEach(hist => {
        if (Array.isArray(hist)) {
            hist.forEach(m => {
                if (m.message_id === ev.waMessageId && !isDowngrade(String(m.status || '').toLowerCase(), nextStatus)) {
                    m.status = nextStatus;
                }
            });
        }
    });

    // 3. Update active conversation list snippet if last message matches
    if (activeCustomer && Array.isArray(currentHistory) && currentHistory.length > 0) {
        const lastMsg = currentHistory[currentHistory.length - 1];
        if (lastMsg && lastMsg.message_id === ev.waMessageId && lastMsg.direction === 'outgoing') {
            const cust = (allCustomers || []).find(c => c.phone === activeCustomer.phone);
            if (cust && !isDowngrade(String(cust.last_message_status || '').toLowerCase(), nextStatus)) {
                cust.last_message_status = nextStatus;
                const item = customerListEl ? customerListEl.querySelector(`.customer-item[data-phone="${activeCustomer.phone}"]`) : null;
                const tickEl = item ? item.querySelector('.last-message-snippet .wa-status-tick') : null;
                if (tickEl) tickEl.outerHTML = WhatsAppStatusIcon(nextStatus, ev.errorReason || '', 'margin-right: 4px;');
            }
        }
    }

    if (nextStatus === 'failed' && ev.errorReason && typeof window.showAlert === 'function') {
        window.showAlert('WhatsApp Delivery Failed', ev.errorReason, 'error');
    }
}

function initWhatsAppSse() {
    if (waEventSource) return;
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        waEventSource = new EventSource(`${API_BASE}/events?token=${encodeURIComponent(token)}`);
        waEventSource.onmessage = (event) => {
            try {
                const payload = JSON.parse(event.data);
                if (payload.type === 'status') {
                    handleWhatsAppStatusEvent(payload);
                }
            } catch (e) { /* ignore keepalive/parse */ }
        };
        waEventSource.onerror = () => {
            // EventSource auto-reconnects; polling fallback continues running
        };
    } catch (e) {
        console.warn('[WhatsApp SSE] init skipped:', e.message);
    }
}

let activeCustomer = null;
let currentHistory = [];
let allCustomers = [];
let totalLeadsCount = 0;
let totalUnreadCount = 0;
let totalHandoffCount = 0;
let totalPaymentCount = 0;
let userFavorites = new Set();
let totalFavoritesCount = 0;
let isLoadingMoreConversations = false;
let currentTab = 'all';
let salesUsers = [];
let activeCampaigns = [];
const activeUploads = new Map();
const chatHistoryCache = new Map();
const activeHistoryFetches = new Set();
let scrollUnreadCount = 0;

// Session Storage Persistence Helpers
function saveCacheToSession() {
    try {
        const cacheObj = {};
        const entries = Array.from(chatHistoryCache.entries()).slice(-50);
        entries.forEach(([key, value]) => {
            cacheObj[key] = value;
        });
        sessionStorage.setItem('wa_chat_history_cache', JSON.stringify(cacheObj));
    } catch (e) {
        console.warn('sessionStorage wa_chat_history_cache full, resetting cache:', e.message);
        try {
            sessionStorage.removeItem('wa_chat_history_cache');
        } catch (_) {}
    }
}

function loadCacheFromSession() {
    try {
        const cachedData = sessionStorage.getItem('wa_chat_history_cache');
        if (cachedData) {
            const cacheObj = JSON.parse(cachedData);
            for (const key in cacheObj) {
                chatHistoryCache.set(key, cacheObj[key]);
            }
        }
    } catch (e) {
        console.error('Failed to load chat cache from sessionStorage:', e);
    }
}

// Background sequential preloading of chat histories with progress bar
async function preloadAllChatHistories(customers) {
    const loadingScreen = document.getElementById('whatsapp-loading-screen');
    const loadingBar = document.getElementById('whatsapp-loading-bar');
    const loadingText = document.getElementById('whatsapp-loading-text');

    if (loadingBar) loadingBar.style.width = '100%';
    if (loadingText) loadingText.innerText = 'Ready!';
    setTimeout(fadeOutLoadingScreen, 200);
}

function fadeOutLoadingScreen() {
    const loadingScreen = document.getElementById('whatsapp-loading-screen');
    if (loadingScreen) {
        loadingScreen.style.opacity = '0';
        setTimeout(() => {
            loadingScreen.style.display = 'none';
        }, 500);
    }
}

async function loadChatHistoryInBackground(phone) {
    if (chatHistoryCache.has(phone) || activeHistoryFetches.has(phone)) return;
    activeHistoryFetches.add(phone);
    try {
        const response = await fetch(`${API_BASE}/history/${phone}?t=${Date.now()}`, { headers: getAuthHeader() });
        if (response.ok) {
            const history = await response.json();
            chatHistoryCache.set(phone, history);
            saveCacheToSession();
            
            // If the user selected this chat while it was preloading, render it
            if (activeCustomer && activeCustomer.phone === phone && (!currentHistory || currentHistory.length === 0)) {
                currentHistory = history;
                renderMessages(history);
            }
        }
    } catch (err) {
        console.error('Background preloading failed for:', phone, err);
    } finally {
        activeHistoryFetches.delete(phone);
    }
}

// DOM Elements
const appContainerEl = document.getElementById('app-container');
const customerListEl = document.getElementById('customer-list');
const chatWelcomeEl = document.getElementById('chat-welcome');
const chatWindowEl = document.getElementById('chat-window');
const messageContainerEl = document.getElementById('message-container');
const messageInputEl = document.getElementById('message-input');
const sendBtnEl = document.getElementById('send-btn');
const activeCustomerNameEl = document.getElementById('active-customer-name');
const activeCustomerPhoneEl = document.getElementById('active-customer-phone');
const activeAvatarEl = document.getElementById('active-avatar');
const attachBtnEl = document.getElementById('attach-btn');
const mediaInputEl = document.getElementById('media-input');
const mobileBackBtnEl = document.getElementById('mobile-back-btn');
const searchInputEl = document.getElementById('customer-search');

// Modal Elements
const transferBtnEl = document.getElementById('transfer-btn');
const transferModal = document.getElementById('transfer-modal');
const closeTransferModalBtn = document.getElementById('close-transfer-modal');
const salesPersonListEl = document.getElementById('sales-person-list');
const salesSearchEl = document.getElementById('sales-search');
const confirmTransferBtnEl = document.getElementById('confirm-transfer-btn');

let selectedTransferUserId = null;

// Role check for Telecallers (Hide Transfer button)
const loggedUser = JSON.parse(localStorage.getItem('user') || '{}');
const normRole = (loggedUser.role_name || loggedUser.role || '').replace(/[-_]/g, ' ').toLowerCase();
const isManager = loggedUser.is_manager || normRole.includes('manager') || normRole.includes('admin') || normRole.includes('super');
const isTelecallerUser = normRole.includes('telecaller') || normRole.includes('telecom') || (!isManager && (normRole.includes('sales') || normRole.includes('executive')));
const isAdminOrSuperAdmin = normRole === 'admin' || normRole === 'super admin' || normRole === 'superadmin';
const exportChatBtn = document.getElementById('export-chat-btn');
if (exportChatBtn && isAdminOrSuperAdmin) {
    exportChatBtn.style.display = 'inline-flex';
}
const menuBulkExport = document.getElementById('menu-bulk-export');
if (menuBulkExport && isAdminOrSuperAdmin) {
    menuBulkExport.style.display = 'block';
    menuBulkExport.addEventListener('click', (e) => {
        e.preventDefault();
        window.toggleBulkExportMode(true);
    });
}

let bulkExportMode = false;
const selectedExportPhones = new Set();

window.toggleBulkExportMode = function (enable) {
    if (!isAdminOrSuperAdmin) return;
    bulkExportMode = Boolean(enable);
    if (!bulkExportMode) selectedExportPhones.clear();
    const bar = document.getElementById('bulk-export-bar');
    if (bar) bar.style.display = bulkExportMode ? 'flex' : 'none';
    const countEl = document.getElementById('bulk-export-count');
    if (countEl) countEl.textContent = `${selectedExportPhones.size} selected`;
    if (typeof renderCustomerList === 'function') renderCustomerList(false);
};

window.toggleExportPhone = function (phone, checkbox, event) {
    event.stopPropagation();
    if (checkbox.checked) selectedExportPhones.add(phone);
    else selectedExportPhones.delete(phone);
    const countEl = document.getElementById('bulk-export-count');
    if (countEl) countEl.textContent = `${selectedExportPhones.size} selected`;
};

window.selectAllExportPhones = function () {
    if (!isAdminOrSuperAdmin) return;
    document.querySelectorAll('.customer-item').forEach(el => {
        const phone = el.dataset.phone;
        if (phone) selectedExportPhones.add(phone);
        const cb = el.querySelector('.export-select-cb');
        if (cb) cb.checked = true;
    });
    const countEl = document.getElementById('bulk-export-count');
    if (countEl) countEl.textContent = `${selectedExportPhones.size} selected`;
};

window.downloadBulkExport = async function () {
    if (!isAdminOrSuperAdmin || selectedExportPhones.size === 0) {
        if (typeof window.showAlert === 'function') window.showAlert('No Contacts Selected', 'Please select at least one contact.', 'warning');
        return;
    }
    try {
        const res = await fetch(`${API_BASE}/export-bulk`, {
            method: 'POST',
            headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ phones: Array.from(selectedExportPhones) })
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
        window.toggleBulkExportMode(false);
    } catch (err) {
        if (typeof window.showAlert === 'function') window.showAlert('Export Failed', err.message, 'error');
    }
};

window.exportCurrentChat = async function () {
    if (!isAdminOrSuperAdmin) return;
    const phone = activeCustomer?.phone;
    if (!phone) {
        if (typeof window.showAlert === 'function') window.showAlert('No Chat Selected', 'Please select a conversation first.', 'warning');
        return;
    }
    try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_BASE}/export/${encodeURIComponent(phone)}`, {
            headers: getAuthHeader()
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to export chat');
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'chat_export.txt';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    } catch (err) {
        if (typeof window.showAlert === 'function') window.showAlert('Export Failed', err.message, 'error');
    }
};

if (isTelecallerUser && transferBtnEl) {
    transferBtnEl.style.setProperty('display', 'none', 'important');
}

// ── Customer Favorites State & Helpers ──
function isCustomerFavorite(phone) {
    if (!phone) return false;
    const p = String(phone).trim();
    if (userFavorites.has(p)) return true;
    const digits = p.replace(/\D/g, '');
    if (digits.length >= 10 && userFavorites.has(digits.slice(-10))) return true;
    return false;
}

function updateFavoritesPill() {
    const pillCountEl = document.getElementById('favorites-pill-count');
    if (pillCountEl) {
        pillCountEl.textContent = userFavorites.size || totalFavoritesCount || 0;
    }
}

function updateHeaderFavoriteBtn(isFav) {
    const btn = document.getElementById('active-chat-favorite-btn');
    if (!btn) return;
    btn.style.display = 'inline-flex';
    btn.className = `header-star-btn ${isFav ? 'active' : ''}`;
    btn.title = isFav ? 'Remove from favorites' : 'Add to favorites';
    btn.innerHTML = `<i class="${isFav ? 'fas fa-star' : 'far fa-star'}"></i>`;
}

async function loadFavorites() {
    try {
        const resp = await fetch(`${API_BASE}/favorites`, { headers: getAuthHeader() });
        if (resp.ok) {
            const data = await resp.json();
            const favs = Array.isArray(data.favorites) ? data.favorites : [];
            userFavorites = new Set(favs);
            totalFavoritesCount = userFavorites.size;
            updateFavoritesPill();
            if (activeCustomer && activeCustomer.phone) {
                updateHeaderFavoriteBtn(isCustomerFavorite(activeCustomer.phone) || Boolean(activeCustomer.is_favorite));
            }
        }
    } catch (err) {
        console.warn('Failed to load favorites:', err.message);
    }
}

window.toggleCustomerFavorite = async function(phone, event) {
    if (event) event.stopPropagation();
    if (!phone) return;
    const targetPhone = String(phone).trim();
    const wasFavorite = isCustomerFavorite(targetPhone);
    const newStatus = !wasFavorite;

    // Optimistic UI updates
    if (newStatus) {
        userFavorites.add(targetPhone);
        const digits = targetPhone.replace(/\D/g, '');
        if (digits.length >= 10) userFavorites.add(digits.slice(-10));
    } else {
        userFavorites.delete(targetPhone);
        const digits = targetPhone.replace(/\D/g, '');
        if (digits.length >= 10) userFavorites.delete(digits.slice(-10));
    }
    totalFavoritesCount = userFavorites.size;

    // Update in-memory customer
    const cust = (allCustomers || []).find(c => c.phone === targetPhone || (c.phone && c.phone.endsWith(targetPhone.slice(-10))));
    if (cust) {
        cust.is_favorite = newStatus;
    }
    if (activeCustomer && (activeCustomer.phone === targetPhone || (activeCustomer.phone && activeCustomer.phone.endsWith(targetPhone.slice(-10))))) {
        activeCustomer.is_favorite = newStatus;
        updateHeaderFavoriteBtn(newStatus);
    }

    // Update star button in customer list item
    const custItem = customerListEl ? customerListEl.querySelector(`.customer-item[data-phone="${targetPhone}"]`) : null;
    if (custItem) {
        const starBtn = custItem.querySelector('.favorite-star-btn');
        if (starBtn) {
            starBtn.className = `favorite-star-btn ${newStatus ? 'active' : ''}`;
            starBtn.title = newStatus ? 'Remove from favorites' : 'Add to favorites';
            starBtn.innerHTML = `<i class="${newStatus ? 'fas fa-star' : 'far fa-star'}"></i>`;
        }
    }

    updateFavoritesPill();

    // If currently viewing favorites tab and removed, re-render
    if (currentTab === 'favorites' && !newStatus) {
        renderCustomerList(false);
    }

    // Sync with backend API
    try {
        await fetch(`${API_BASE}/favorites/toggle`, {
            method: 'POST',
            headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: targetPhone })
        });
    } catch (err) {
        console.error('Failed to sync favorite toggle with server:', err);
    }
};

window.toggleActiveCustomerFavorite = function(event) {
    if (event) event.stopPropagation();
    if (!activeCustomer || !activeCustomer.phone) return;
    window.toggleCustomerFavorite(activeCustomer.phone, event);
};

// Right Sidebar Elements
const detailsSidebarEl = document.getElementById('details-sidebar');
const detailsNameEl = document.getElementById('details-name');
const detailsPhoneEl = document.getElementById('details-phone');
const detailsAvatarEl = document.getElementById('details-avatar');
const displayLocationEl = document.getElementById('display-location');
const displayLanguageEl = document.getElementById('display-language');
const assignedToEl = document.getElementById('details-assigned-to');
const viewMoreToggleEl = document.getElementById('view-more-toggle');
const moreDetailsSectionEl = document.getElementById('more-details-section');

if (viewMoreToggleEl && moreDetailsSectionEl && !viewMoreToggleEl.dataset.bound) {
    viewMoreToggleEl.dataset.bound = 'true';
    viewMoreToggleEl.addEventListener('click', (e) => {
        e.preventDefault();
        const isHidden = moreDetailsSectionEl.classList.toggle('hidden');
        viewMoreToggleEl.innerHTML = isHidden
            ? 'View More Details <i class="fas fa-chevron-down"></i>'
            : 'Hide Details <i class="fas fa-chevron-up"></i>';
    });
}

// Edit Form Elements
const editContactBtn = document.getElementById('edit-contact-btn');
const contactDisplayEl = document.getElementById('contact-info-display');
const contactEditEl = document.getElementById('contact-info-edit');
const editNameInput = document.getElementById('edit-name');
const editCityInput = document.getElementById('edit-city');
const editDistrictInput = document.getElementById('edit-district');
const editStateInput = document.getElementById('edit-state');
const editPincodeInput = document.getElementById('edit-pincode');
const editLangInput = document.getElementById('edit-language');
const saveDetailsBtn = document.getElementById('save-details-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

// Header Actions (Already declared above)

/**
 * Navigate back to Lead Details page
 */
function goToLeadDetails() {
    if (!activeCustomer || !activeCustomer.lead_id) {
        window.showAlert('Error', 'No lead selected', 'error');
        return;
    }
    const user = window.getCurrentUser();
    const role = (user.role || '').toLowerCase();
    const basePath = (role === 'admin' || role === 'super-admin')
        ? `${window.ROOT_PATH}modules/admin/leads.html`
        : `${window.ROOT_PATH}modules/sales/leads.html`;
    window.location.href = `${basePath}?leadId=${activeCustomer.lead_id}`;
}

/**
 * Initialize
 */
document.addEventListener('DOMContentLoaded', () => {
    // Restore cache from browser session storage
    loadCacheFromSession();

    // Auth Guard
    if (!window.requireAuth(['admin', 'sales', 'whatsapp_manager'])) return;

    loadCustomers();
    loadFavorites();
    loadSalesUsers();
    loadCampaignsAndTabs();
    initResizers();

    // 3-dot menu toggle logic
    const menuBtn = document.getElementById('sidebar-menu-btn');
    const menuContent = document.getElementById('sidebar-menu-content');

    if (menuBtn && menuContent) {
        menuBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            menuContent.style.display = menuContent.style.display === 'none' ? 'block' : 'none';
        });

        document.addEventListener('click', (e) => {
            if (!menuBtn.contains(e.target) && !menuContent.contains(e.target)) {
                menuContent.style.display = 'none';
            }
        });
    }

    // Connect real-time SSE for instant status tick updates
    initWhatsAppSse();

    // Refresh customer list every 10 seconds if page is visible
    setInterval(() => {
        if (!document.hidden) {
            loadCustomers();
        }
    }, 10000);

    // Polling for new messages in active chat every 10 seconds if page is visible
    setInterval(() => {
        if (!document.hidden && activeCustomer) {
            loadChatHistory(activeCustomer.phone, true);
        }
    }, 10000);

    // Connect real-time SSE for instant status tick updates
    initWhatsAppSse();

    // Refresh customer list every 10 seconds if page is visible

    // Search Filtering & Clear Icon Logic
    const clearSearchBtnEl = document.getElementById('clear-customer-search');

    if (searchInputEl) {
        let searchDebounceTimeout = null;

        const updateClearBtnVisibility = () => {
            if (clearSearchBtnEl) {
                clearSearchBtnEl.style.display = searchInputEl.value.trim() ? 'block' : 'none';
            }
        };

        const triggerSearch = () => {
            clearTimeout(searchDebounceTimeout);
            updateClearBtnVisibility();
            renderCustomerList();
            const term = searchInputEl.value.trim();
            loadCustomers(currentTab, term);
        };

        searchInputEl.addEventListener('input', () => {
            updateClearBtnVisibility();
            renderCustomerList();
            clearTimeout(searchDebounceTimeout);
            searchDebounceTimeout = setTimeout(triggerSearch, 120);
        });

        searchInputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                triggerSearch();
            }
        });

        if (clearSearchBtnEl) {
            clearSearchBtnEl.addEventListener('click', () => {
                searchInputEl.value = '';
                updateClearBtnVisibility();
                renderCustomerList();
                triggerSearch();
                searchInputEl.focus();
            });
        }
    }

    // Tab Switching Logic (initial setup if container is not dynamically loaded yet, but loadCampaignsAndTabs handles it)
    const container = document.getElementById('sidebar-tabs-container');
    if (container) {
        container.querySelectorAll('.tab-item').forEach(tab => {
            tab.addEventListener('click', () => {
                container.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                currentTab = tab.dataset.tab;
                renderCustomerList();
            });
        });
    }

    // Check for phone & tab in URL
    const urlParams = new URLSearchParams(window.location.search);
    const phone = urlParams.get('phone');
    const tab = urlParams.get('tab');
    if (tab === 'payment') {
        currentTab = 'payment';
        const btnTopPayment = document.getElementById('btn-top-payment');
        if (btnTopPayment) {
            btnTopPayment.style.borderColor = '#059669';
            btnTopPayment.style.background = '#ecfdf5';
        }
        if (typeof window.pollPaymentVerificationSummary === 'function') {
            window.pollPaymentVerificationSummary();
        }
    } else if (tab === 'handoff' || tab === 'my_handoff') {
        currentTab = tab;
        const btnTopHandoff = document.getElementById('btn-top-handoff');
        const btnTopMyHandoff = document.getElementById('btn-top-my-handoff');
        if (btnTopHandoff && tab === 'handoff') {
            btnTopHandoff.style.borderColor = '#ef4444';
            btnTopHandoff.style.background = '#fef2f2';
        }
        if (btnTopMyHandoff && tab === 'my_handoff') {
            btnTopMyHandoff.style.borderColor = '#ef4444';
            btnTopMyHandoff.style.background = '#fef2f2';
        }
        if (typeof window.fetchPendingHumanAlerts === 'function') {
            window.fetchPendingHumanAlerts();
        }
    }
    if (phone) {
        window._pendingPhone = phone;
    }

    // Sidebar Toggles
    if (editContactBtn) {
        editContactBtn.onclick = () => {
            contactDisplayEl.classList.add('hidden');
            contactEditEl.classList.remove('hidden');
            populateEditForm();
        };
    }

    if (cancelEditBtn) {
        cancelEditBtn.onclick = () => {
            contactEditEl.classList.add('hidden');
            contactDisplayEl.classList.remove('hidden');
        };
    }

    if (saveDetailsBtn) {
        saveDetailsBtn.onclick = handleSaveDetails;
    }

    // Header Actions handled by event listeners at bottom of file
});

/**
 * Avatar Utilities
 */
function getAvatarStyle(phone) {
    if (!phone) return '#666';
    const colors = ['#00a884', '#128c7e', '#34b7f1', '#e53935', '#d81b60', '#8e24aa', '#5e35b1', '#3949ab', '#1e88e5', '#039be5', '#00acc1', '#00897b'];
    const sum = phone.split('').reduce((a, b) => a + (parseInt(b) || 0), 0);
    return colors[sum % colors.length];
}

function getInitials(name) {
    if (!name || name === '?') return '?';
    const parts = name.split(' ').filter(n => n);
    if (parts.length === 0) return '?';
    return parts.map(n => n[0]).join('').toUpperCase().substring(0, 2);
}

function renderSidebarTabs() {
    const container = document.getElementById('sidebar-tabs-container');
    if (!container) return;

    const currentUser = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : {};
    const currentUserId = currentUser.id || currentUser.user_id;
    const role = (currentUser.role || '').toLowerCase();
    const isAdminOrManager = role.includes('admin') || role.includes('whatsapp_manager') || role.includes('manager');

    // Total active customers count
    const totalCount = totalLeadsCount || (allCustomers || []).length;

    // Calculate unread count (from DB if available)
    const unreadCount = (totalUnreadCount !== undefined && totalUnreadCount !== null) 
        ? totalUnreadCount 
        : (allCustomers || []).filter(c => parseInt(c.unread_msg_count || 0) > 0).length;

    // Calculate handoff count (from DB if available)
    const handoffCustomers = (allCustomers || []).filter(c => 
        c.status === 'human_needed' || 
        c.lead_status === 'human_needed' || 
        c.session_status === 'paused_for_human'
    );
    const myHandoffs = handoffCustomers.filter(c => String(c.assigned_to) === String(currentUserId));
    const handoffCount = totalHandoffCount !== undefined ? totalHandoffCount : (isAdminOrManager ? handoffCustomers.length : myHandoffs.length);

    const isCampaignActive = activeCampaigns.some(camp => camp.tag_line === currentTab);
    const customLists = loadCustomLists();
    const isCustomListActive = customLists.some(list => list.id === currentTab) || currentTab === 'undefined' || currentTab === 'resolved';
    const isFavoritesActive = currentTab === 'favorites';
    const favoritesCount = userFavorites.size || totalFavoritesCount || 0;
    const isHandoffActive = currentTab === 'handoff' || currentTab === 'my_handoff';
    const isPaymentActive = currentTab === 'payment';
    const paymentCount = totalPaymentCount !== undefined ? totalPaymentCount : (allCustomers || []).filter(c => c.has_pending_payment).length;

    let html = `
        <div class="tab-item ${currentTab === 'all' ? 'active' : ''}" data-tab="all">All <span id="all-unread-count" style="font-weight: 600;">${totalCount}</span></div>
        <div class="tab-item ${currentTab === 'unviewed' ? 'active' : ''}" data-tab="unviewed">Unread <span id="unread-count" style="font-weight: 600;">${unreadCount}</span></div>
        <div class="tab-item ${isFavoritesActive ? 'active' : ''}" data-tab="favorites" id="tab-favorites-pill" style="${isFavoritesActive ? 'color: #b45309; border-color: #f59e0b; background: #fef3c7;' : ''}">
            <i class="fas fa-star" style="color: #f59e0b; font-size: 11px;"></i> Favorites <span id="favorites-pill-count" style="font-weight: 600;">${favoritesCount}</span>
        </div>
        <div class="tab-item ${isHandoffActive ? 'active' : ''}" data-tab="${isAdminOrManager ? 'handoff' : 'my_handoff'}" id="tab-handoff-pill" style="${isHandoffActive ? 'color: #b91c1c; border-color: #ef4444; background: #fee2e2;' : ''}">
            <span class="tab-dot" style="background: #ef4444;"></span> Handoff <span id="handoff-pill-count" style="font-weight: 600;">${handoffCount}</span>
        </div>
        <div class="tab-item ${isPaymentActive ? 'active' : ''}" data-tab="payment" id="tab-payment-pill" style="${isPaymentActive ? 'color: #be123c; border-color: #e11d48; background: #ffe4e6;' : ''}">
            <span class="tab-dot" style="background: #22c55e;"></span> Payment <span id="payment-pill-count" style="font-weight: 600;">${paymentCount}</span>
        </div>
        
        <select id="campaign-filter-select" class="tab-select ${isCampaignActive ? 'active' : ''}" style="
            flex: 0 0 auto;
            padding: 4px 10px;
            color: ${isCampaignActive ? '#008069' : '#54656f'};
            font-size: 12.5px;
            font-weight: 500;
            line-height: 1.3;
            border-radius: 999px;
            cursor: pointer;
            border: 1px solid ${isCampaignActive ? '#008069' : 'var(--whatsapp-border)'};
            border-radius: 20px;
            background: ${isCampaignActive ? 'rgba(0, 128, 105, 0.1)' : 'var(--whatsapp-header)'};
            outline: none;
            max-width: 150px;
            text-overflow: ellipsis;
        ">
            <option value="" style="background: var(--whatsapp-sidebar); color: var(--whatsapp-text);">Campaigns</option>
    `;

    activeCampaigns.forEach(camp => {
        const isSelected = currentTab === camp.tag_line;
        html += `<option value="${camp.tag_line}" ${isSelected ? 'selected' : ''} style="background: var(--whatsapp-sidebar); color: var(--whatsapp-text);">${camp.campaign_id}</option>`;
    });

    html += `
        </select>
        
        <!-- Custom Lists Dropdown Trigger -->
        <div id="list-dropdown-btn" class="tab-item ${isCustomListActive ? 'active' : ''}" style="
            padding: 6px 14px; 
            position: relative; 
            display: flex; 
            align-items: center; 
            justify-content: center;
            border-color: ${isCustomListActive ? '#008069' : ''};
            color: ${isCustomListActive ? '#008069' : ''};
            background: ${isCustomListActive ? 'rgba(0, 128, 105, 0.1)' : ''};
        ">
            <i class="fas fa-chevron-down"></i>
        </div>
    `;

    container.innerHTML = html;

    // Render list contents inside the dropdown menu
    const dropdownMenu = document.getElementById('list-dropdown-menu');
    if (dropdownMenu) {
        let listMenuHtml = `
            <div class="list-menu-item" data-list-id="undefined" style="
                display: flex;
                align-items: center;
                padding: 10px 15px;
                color: ${currentTab === 'undefined' ? 'var(--whatsapp-green)' : 'var(--whatsapp-text)'};
                font-size: 0.85rem;
                cursor: pointer;
                transition: background 0.2s;
                font-weight: ${currentTab === 'undefined' ? '600' : 'normal'};
            " onmouseover="this.style.backgroundColor='var(--whatsapp-header)'" onmouseout="this.style.backgroundColor='transparent'">
                <span style="flex: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">Undefined</span>
            </div>
            <div class="list-menu-item" data-list-id="resolved" style="
                display: flex;
                align-items: center;
                padding: 10px 15px;
                color: ${currentTab === 'resolved' ? 'var(--whatsapp-green)' : 'var(--whatsapp-text)'};
                font-size: 0.85rem;
                cursor: pointer;
                transition: background 0.2s;
                font-weight: ${currentTab === 'resolved' ? '600' : 'normal'};
            " onmouseover="this.style.backgroundColor='var(--whatsapp-header)'" onmouseout="this.style.backgroundColor='transparent'">
                <span style="flex: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">Resolved</span>
            </div>
            <div style="height: 1px; background: var(--whatsapp-border); margin: 6px 0;"></div>
        `;

        customLists.forEach(list => {
            const listUnreadCount = (allCustomers || []).filter(c => {
                if (isResolved(c)) return false;
                return list.phones.includes(c.phone) && parseInt(c.unread_msg_count || 0) > 0;
            }).length;

            const countBadge = listUnreadCount > 0
                ? `<span style="background-color: var(--whatsapp-green); color: white; border-radius: 50%; padding: 2px 6px; font-size: 0.65rem; font-weight: 700; margin-left: auto; line-height: 1;">${listUnreadCount}</span>`
                : '';

            listMenuHtml += `
                <div class="list-menu-item" data-list-id="${list.id}" style="
                    display: flex;
                    align-items: center;
                    padding: 10px 15px;
                    color: ${currentTab === list.id ? 'var(--whatsapp-green)' : 'var(--whatsapp-text)'};
                    font-size: 0.85rem;
                    cursor: pointer;
                    transition: background 0.2s;
                    font-weight: ${currentTab === list.id ? '600' : 'normal'};
                " onmouseover="this.style.backgroundColor='var(--whatsapp-header)'" onmouseout="this.style.backgroundColor='transparent'">
                    <span style="flex: 1; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">${list.name}</span>
                    ${countBadge}
                    <i class="fas fa-trash-alt delete-list-icon" data-list-id="${list.id}" style="margin-left: 10px; color: var(--whatsapp-secondary); font-size: 0.8rem; cursor: pointer; transition: color 0.2s;" onmouseover="this.style.color='#ef4444'" onmouseout="this.style.color='var(--whatsapp-secondary)'"></i>
                </div>
            `;
        });

        if (customLists.length > 0) {
            listMenuHtml += `<div style="height: 1px; background: var(--whatsapp-border); margin: 6px 0;"></div>`;
        }

        listMenuHtml += `
            <div id="create-new-list-btn" style="
                display: flex;
                align-items: center;
                padding: 10px 15px;
                color: var(--whatsapp-green);
                font-size: 0.85rem;
                font-weight: 600;
                cursor: pointer;
                gap: 8px;
                transition: background 0.2s;
            " onmouseover="this.style.backgroundColor='var(--whatsapp-header)'" onmouseout="this.style.backgroundColor='transparent'">
                <i class="fas fa-plus"></i> New list
            </div>
        `;
        dropdownMenu.innerHTML = listMenuHtml;
    }

    // Dropdown toggle logic with dynamic positioning to prevent clipping
    const dropdownBtn = document.getElementById('list-dropdown-btn');
    if (dropdownBtn && dropdownMenu) {
        dropdownBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const show = dropdownMenu.style.display === 'none' || dropdownMenu.style.display === '';
            if (show) {
                dropdownMenu.style.display = 'block'; // Show first so offsetWidth is calculated correctly

                const btnRect = dropdownBtn.getBoundingClientRect();
                const sidebar = document.querySelector('.chat-sidebar');
                const sidebarRect = sidebar.getBoundingClientRect();

                // Align right edge of the dropdown with the right edge of the button
                let leftPos = btnRect.right - sidebarRect.left - dropdownMenu.offsetWidth;
                if (leftPos < 10) leftPos = 10; // Keep some padding on left if sidebar is extremely narrow

                dropdownMenu.style.left = leftPos + 'px';
                dropdownMenu.style.top = (btnRect.bottom - sidebarRect.top + 5) + 'px';
            } else {
                dropdownMenu.style.display = 'none';
            }
        });

        document.addEventListener('click', (e) => {
            if (!dropdownBtn.contains(e.target) && !dropdownMenu.contains(e.target)) {
                dropdownMenu.style.display = 'none';
            }
        });
    }

    // Bind dropdown click handlers
    if (dropdownMenu) {
        dropdownMenu.querySelectorAll('.list-menu-item').forEach(item => {
            item.addEventListener('click', (e) => {
                // Ignore click if trash icon was clicked
                if (e.target.classList.contains('delete-list-icon') || e.target.parentElement.classList.contains('delete-list-icon')) {
                    e.stopPropagation();
                    const listId = e.target.dataset.listId || e.target.parentElement.dataset.listId;
                    if (confirm('Delete this list?')) {
                        const lists = loadCustomLists().filter(l => l.id !== listId);
                        saveCustomLists(lists);
                        if (currentTab === listId) currentTab = 'all';
                        renderSidebarTabs();
                        renderCustomerList();
                    }
                    return;
                }

                container.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
                const selectEl = document.getElementById('campaign-filter-select');
                if (selectEl) {
                    selectEl.value = "";
                    selectEl.classList.remove('active');
                    selectEl.style.color = 'var(--whatsapp-secondary)';
                    selectEl.style.borderColor = 'var(--whatsapp-border)';
                    selectEl.style.background = 'var(--whatsapp-header)';
                }

                dropdownBtn.classList.add('active');
                dropdownBtn.style.color = '#008069';
                dropdownBtn.style.borderColor = '#008069';
                dropdownBtn.style.background = 'rgba(0, 128, 105, 0.1)';

                currentTab = item.dataset.listId;
                renderCustomerList();
            });
        });

        const createBtn = document.getElementById('create-new-list-btn');
        if (createBtn) {
            createBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                dropdownMenu.style.display = 'none';

                // Show Custom List Modal
                const modal = document.getElementById('custom-list-modal');
                if (modal) {
                    document.getElementById('new-list-name').value = '';
                    const selector = document.getElementById('contact-selector-container');
                    if (selector) selector.classList.add('hidden');
                    populateListContacts();
                    validateNewListForm();
                    modal.classList.remove('hidden');
                    modal.classList.add('active');
                    document.body.classList.add('modal-open');
                }
            });
        }
    }

    container.querySelectorAll('.tab-item:not(#list-dropdown-btn)').forEach(tab => {
        tab.addEventListener('click', () => {
            container.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
            const selectEl = document.getElementById('campaign-filter-select');
            if (selectEl) {
                selectEl.value = "";
                selectEl.classList.remove('active');
                selectEl.style.color = 'var(--whatsapp-secondary)';
                selectEl.style.borderColor = 'var(--whatsapp-border)';
                selectEl.style.background = 'var(--whatsapp-header)';
            }
            tab.classList.add('active');
            currentTab = tab.dataset.tab;
            loadCustomers(currentTab);
            renderCustomerList();
        });
    });

    const selectEl = document.getElementById('campaign-filter-select');
    if (selectEl) {
        selectEl.addEventListener('change', (e) => {
            const val = e.target.value;
            if (val) {
                container.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
                selectEl.classList.add('active');
                selectEl.style.color = '#008069';
                selectEl.style.borderColor = '#008069';
                selectEl.style.background = 'rgba(0, 128, 105, 0.1)';
                currentTab = val;
            } else {
                container.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
                const allTab = container.querySelector('[data-tab="all"]');
                if (allTab) allTab.classList.add('active');
                selectEl.classList.remove('active');
                selectEl.style.color = 'var(--whatsapp-secondary)';
                selectEl.style.borderColor = 'var(--whatsapp-border)';
                selectEl.style.background = 'var(--whatsapp-header)';
                currentTab = 'all';
            }
            renderCustomerList();
        });
    }
}

async function loadCampaignsAndTabs() {
    try {
        const fetchFunc = window.fetchWithRetry || fetch;
        const response = await fetchFunc(`${window.API_URL}/campaigns`, { headers: getAuthHeader() });
        if (response.ok) {
            const allCampaigns = await response.json();
            activeCampaigns = allCampaigns.filter(c => c.status === 'active');
            renderSidebarTabs();
        }
    } catch (err) {
        console.error('Failed to load campaigns for tabs:', err);
    }
}

function updateHandoffCounts() {
    if (!Array.isArray(allCustomers)) return;
    const currentUser = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : {};
    const currentUserId = currentUser.id || currentUser.user_id;
    const role = (currentUser.role || '').toLowerCase();
    const isAdminOrManager = role.includes('admin') || role === 'whatsapp_manager';

    const btnTopHandoff = document.getElementById('btn-top-handoff');
    if (btnTopHandoff) {
        btnTopHandoff.style.display = isAdminOrManager ? 'inline-flex' : 'none';
    }

    const btnTopMyHandoff = document.getElementById('btn-top-my-handoff');
    if (btnTopMyHandoff) {
        btnTopMyHandoff.style.display = isAdminOrManager ? 'none' : 'inline-flex';
    }

    const handoffCustomers = allCustomers.filter(c => 
        c.status === 'human_needed' || 
        c.lead_status === 'human_needed' || 
        c.session_status === 'paused_for_human' ||
        c.needs_human === 1 ||
        c.needs_human === true
    );

    const myHandoffs = handoffCustomers.filter(c => String(c.assigned_to) === String(currentUserId));

    const topHandoffEl = document.getElementById('top-handoff-count');
    const handoffDisplay = totalHandoffCount !== undefined ? totalHandoffCount : handoffCustomers.length;
    if (topHandoffEl) topHandoffEl.textContent = handoffDisplay;

    const topMyHandoffEl = document.getElementById('top-my-handoff-count');
    if (topMyHandoffEl) topMyHandoffEl.textContent = myHandoffs.length;

    const handoffPillEl = document.getElementById('handoff-pill-count');
    if (handoffPillEl) handoffPillEl.textContent = handoffDisplay;
}

window.switchToHandoffTab = function(tabType) {
    const currentUser = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : {};
    const role = (currentUser.role || '').toLowerCase();
    const isAdminOrManager = role.includes('admin') || role === 'whatsapp_manager';

    currentTab = tabType || (isAdminOrManager ? 'handoff' : 'my_handoff');
    loadCustomers(currentTab);
    
    // Style active top buttons
    const btnTopHandoff = document.getElementById('btn-top-handoff');
    const btnTopMyHandoff = document.getElementById('btn-top-my-handoff');
    if (btnTopHandoff) {
        btnTopHandoff.style.borderColor = currentTab === 'handoff' ? '#ef4444' : '#cbd5e1';
        btnTopHandoff.style.background = currentTab === 'handoff' ? '#fef2f2' : '#ffffff';
    }
    if (btnTopMyHandoff) {
        btnTopMyHandoff.style.borderColor = currentTab === 'my_handoff' ? '#ef4444' : '#cbd5e1';
        btnTopMyHandoff.style.background = currentTab === 'my_handoff' ? '#fef2f2' : '#ffffff';
    }

    // Highlight sidebar tab pill if container exists
    const container = document.getElementById('sidebar-tabs-container');
    if (container) {
        container.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
        const pillEl = document.getElementById('tab-handoff-pill');
        if (pillEl) pillEl.classList.add('active');
    }

    renderCustomerList();
    if (typeof window.fetchPendingHumanAlerts === 'function') {
        window.fetchPendingHumanAlerts();
    }
};

window.resolveHandoffChat = async function(phoneParam) {
    const phone = phoneParam || (activeCustomer ? activeCustomer.phone : null);
    if (!phone) return;

    try {
        const response = await fetch(`${window.API_URL}/chatbot/sessions/resolve-handoff`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ phone: phone })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Failed to resolve handoff');

        // Update activeCustomer and matching customer in allCustomers list
        const customer = allCustomers.find(c => c.phone === phone);
        if (customer) {
            customer.status = customer.status === 'human_needed' ? 'assigned' : customer.status;
            customer.lead_status = customer.lead_status === 'human_needed' ? 'assigned' : customer.lead_status;
            customer.session_status = null;
            customer.needs_human = false;
            customer.is_call_support = false;
        }
        if (activeCustomer && activeCustomer.phone === phone) {
            activeCustomer.status = activeCustomer.status === 'human_needed' ? 'assigned' : activeCustomer.status;
            activeCustomer.lead_status = activeCustomer.lead_status === 'human_needed' ? 'assigned' : activeCustomer.lead_status;
            activeCustomer.session_status = null;
            activeCustomer.needs_human = false;
            activeCustomer.is_call_support = false;

            const bannerEl = document.getElementById('handoff-action-banner');
            if (bannerEl) bannerEl.classList.add('hidden');
        }

        // Instantly update handoff counts in top bar and sidebar tabs
        updateHandoffCounts();

        // Dismiss floating call support alert for this phone
        const callAlert = document.getElementById('floatingCallSupportAlert');
        if (callAlert) callAlert.remove();
        if (typeof window.unmarkAlertAsDismissed === 'function') {
            window.unmarkAlertAsDismissed(phone);
        }
        if (typeof window.fetchPendingHumanAlerts === 'function') {
            window.fetchPendingHumanAlerts();
        }

        if (typeof window.showAlert === 'function') {
            window.showAlert('Handoff Resolved', 'Conversation started! Chat moved to standard conversations list.', 'success', 'bottom-right');
        }

        // Re-render customer list (removes from handoff tab, shows in All tab)
        renderCustomerList();
    } catch (err) {
        console.error('Failed to resolve handoff:', err);
        if (typeof window.showAlert === 'function') {
            window.showAlert('Error', err.message || 'Failed to resolve handoff', 'error');
        }
    }
};

window.callCustomerDirect = function(phone) {
    if (!phone) return;
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    if (typeof window.initiateGlobalClickToCall === 'function') {
        window.initiateGlobalClickToCall(cleanPhone);
    } else {
        window.open(`tel:${cleanPhone}`);
    }
};

window.retriggerBotFromBanner = async function() {
    if (!activeCustomer || !activeCustomer.phone) return;
    if (typeof window.retriggerBotFlow === 'function') {
        await window.retriggerBotFlow(activeCustomer.phone);
        const bannerEl = document.getElementById('handoff-action-banner');
        if (bannerEl) bannerEl.classList.add('hidden');
        if (activeCustomer) {
            activeCustomer.session_status = 'active';
            activeCustomer.status = activeCustomer.status === 'human_needed' ? 'assigned' : activeCustomer.status;
            activeCustomer.needs_human = false;
        }
        updateHandoffCounts();
        renderCustomerList();
    }
};

function updatePaymentCounts() {
    if (!Array.isArray(allCustomers)) return;
    const paymentCustomers = allCustomers.filter(c => c.has_pending_payment);
    const paymentDisplay = totalPaymentCount !== undefined ? totalPaymentCount : paymentCustomers.length;

    const topPaymentEl = document.getElementById('top-payment-count');
    if (topPaymentEl) topPaymentEl.textContent = paymentDisplay;

    const paymentPillEl = document.getElementById('payment-pill-count');
    if (paymentPillEl) paymentPillEl.textContent = paymentDisplay;
}

window.switchToPaymentTab = function() {
    currentTab = 'payment';
    loadCustomers('payment');

    const btnTopPayment = document.getElementById('btn-top-payment');
    if (btnTopPayment) {
        btnTopPayment.style.borderColor = '#059669';
        btnTopPayment.style.background = '#ecfdf5';
    }

    const container = document.getElementById('sidebar-tabs-container');
    if (container) {
        container.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
        const pillEl = document.getElementById('tab-payment-pill');
        if (pillEl) pillEl.classList.add('active');
    }

    renderCustomerList();
    if (typeof window.pollPaymentVerificationSummary === 'function') {
        window.pollPaymentVerificationSummary();
    }
};

window.verifyCurrentPayment = async function() {
    if (!activeCustomer) return;
    const phone = activeCustomer.phone;
    const orderId = activeCustomer.payment_order_id;
    const customerName = activeCustomer.customer_name || phone;
    const amount = activeCustomer.payment_amount || 600;

    const confirmVerify = confirm(`Verify payment of ₹${amount} for ${customerName}?\n\nThis will confirm order #${orderId || ''} in CRM.`);
    if (!confirmVerify) return;

    try {
        const res = await fetch(`${API_BASE}/payments/verify`, {
            method: 'POST',
            headers: {
                ...getAuthHeader(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ phone, orderId })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to verify payment');

        activeCustomer.has_pending_payment = false;
        activeCustomer.payment_order_id = null;
        activeCustomer.session_status = 'completed';
        activeCustomer.needs_human = false;
        activeCustomer.is_call_support = false;
        if (activeCustomer.status === 'human_needed') activeCustomer.status = 'converted';
        if (activeCustomer.lead_status === 'human_needed') activeCustomer.lead_status = 'converted';

        const customerInList = allCustomers.find(c => c.phone === phone);
        if (customerInList) {
            customerInList.has_pending_payment = false;
            customerInList.payment_order_id = null;
            customerInList.session_status = 'completed';
            customerInList.needs_human = false;
            customerInList.is_call_support = false;
            if (customerInList.status === 'human_needed') customerInList.status = 'converted';
            if (customerInList.lead_status === 'human_needed') customerInList.lead_status = 'converted';
        }

        const handoffBanner = document.getElementById('handoff-action-banner');
        if (handoffBanner) handoffBanner.classList.add('hidden');

        const paymentHeaderActions = document.getElementById('payment-header-actions');
        if (paymentHeaderActions) paymentHeaderActions.style.display = 'none';

        if (totalPaymentCount > 0) totalPaymentCount--;
        updatePaymentCounts();
        updateHandoffCounts();
        renderSidebarTabs();
        renderCustomerList();

        sessionStorage.removeItem('dismissed_payment_order_id');
        const alertEl = document.getElementById('floatingPaymentAlert');
        if (alertEl) alertEl.remove();
        if (typeof window.pollPaymentVerificationSummary === 'function') {
            window.pollPaymentVerificationSummary();
        }
        if (typeof window.fetchPendingHumanAlerts === 'function') {
            window.fetchPendingHumanAlerts();
        }

        if (typeof window.showAlert === 'function') {
            window.showAlert('Payment Verified', '✅ Payment verified successfully! Order confirmed.', 'success');
        } else {
            alert('✅ Payment verified successfully! Order confirmed.');
        }
    } catch (err) {
        console.error('Error verifying payment:', err);
        if (typeof window.showAlert === 'function') {
            window.showAlert('Error', err.message || 'Failed to verify payment', 'error');
        } else {
            alert('Error: ' + err.message);
        }
    }
};

window.rejectCurrentPayment = async function() {
    if (!activeCustomer) return;
    const phone = activeCustomer.phone;
    const orderId = activeCustomer.payment_order_id;
    const customerName = activeCustomer.customer_name || phone;

    const reason = prompt(`Enter rejection reason for ${customerName}:`, 'Invalid screenshot or payment not received');
    if (reason === null) return; // User cancelled prompt

    try {
        const res = await fetch(`${API_BASE}/payments/reject`, {
            method: 'POST',
            headers: {
                ...getAuthHeader(),
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ phone, orderId, reason })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to reject payment');

        activeCustomer.has_pending_payment = false;
        activeCustomer.payment_order_id = null;
        activeCustomer.session_status = 'completed';
        activeCustomer.needs_human = false;
        activeCustomer.is_call_support = false;
        if (activeCustomer.status === 'human_needed') activeCustomer.status = 'assigned';
        if (activeCustomer.lead_status === 'human_needed') activeCustomer.lead_status = 'assigned';

        const customerInList = allCustomers.find(c => c.phone === phone);
        if (customerInList) {
            customerInList.has_pending_payment = false;
            customerInList.payment_order_id = null;
            customerInList.session_status = 'completed';
            customerInList.needs_human = false;
            customerInList.is_call_support = false;
            if (customerInList.status === 'human_needed') customerInList.status = 'assigned';
            if (customerInList.lead_status === 'human_needed') customerInList.lead_status = 'assigned';
        }

        const handoffBanner = document.getElementById('handoff-action-banner');
        if (handoffBanner) handoffBanner.classList.add('hidden');

        const paymentHeaderActions = document.getElementById('payment-header-actions');
        if (paymentHeaderActions) paymentHeaderActions.style.display = 'none';

        if (totalPaymentCount > 0) totalPaymentCount--;
        updatePaymentCounts();
        updateHandoffCounts();
        renderSidebarTabs();
        renderCustomerList();

        sessionStorage.removeItem('dismissed_payment_order_id');
        const alertEl = document.getElementById('floatingPaymentAlert');
        if (alertEl) alertEl.remove();
        if (typeof window.pollPaymentVerificationSummary === 'function') {
            window.pollPaymentVerificationSummary();
        }
        if (typeof window.fetchPendingHumanAlerts === 'function') {
            window.fetchPendingHumanAlerts();
        }

        if (typeof window.showAlert === 'function') {
            window.showAlert('Payment Rejected', 'Payment marked as rejected. Order cancelled.', 'info');
        } else {
            alert('❌ Payment marked as rejected. Order cancelled.');
        }
    } catch (err) {
        console.error('Error rejecting payment:', err);
        if (typeof window.showAlert === 'function') {
            window.showAlert('Error', err.message || 'Failed to reject payment', 'error');
        } else {
            alert('Error: ' + err.message);
        }
    }
};

window.openCustomerChatByPhone = async function (phone) {
    if (!phone) return;
    const phoneTen = String(phone).replace(/\D/g, '').slice(-10);
    const customer = allCustomers.find(c => c.phone === phone || (c.phone && c.phone.endsWith(phoneTen)));
    if (customer) {
        selectCustomer(customer);
        return;
    }
    try {
        const res = await fetch(`${API_BASE}/customers?search=${encodeURIComponent(phoneTen || phone)}`, { headers: getAuthHeader() });
        const resData = await res.json();
        const list = Array.isArray(resData) ? resData : (resData.customers || []);
        const match = list.find(c => c.phone === phone || (c.phone && c.phone.endsWith(phoneTen)));
        if (match) {
            if (!allCustomers.some(c => c.phone === match.phone)) {
                allCustomers.unshift(match);
                renderCustomerList();
            }
            selectCustomer(match);
        }
    } catch (err) {
        console.error('Error in openCustomerChatByPhone:', err);
    }
};

/**
 * Fetch and Render Customer List
 */
let currentCustomersJson = '';

async function loadCustomers(tabParam = null, searchParam = null) {
    try {
        const tabToFetch = tabParam || currentTab || 'all';
        const searchTerm = searchParam !== null ? searchParam : (searchInputEl ? searchInputEl.value.trim() : '');
        let fetchUrl = `${API_BASE}/customers?limit=${searchTerm ? 100 : 50}&page=1&tab=${encodeURIComponent(tabToFetch)}`;
        if (searchTerm) {
            fetchUrl += `&search=${encodeURIComponent(searchTerm)}`;
        }
        const fetchFunc = window.fetchWithRetry || fetch;
        const response = await fetchFunc(fetchUrl, { headers: getAuthHeader() });
        if (response.status === 401 || response.status === 403) {
            console.warn('Session expired or unauthorized. Logging out...');
            if (typeof window.doLogout === 'function') return window.doLogout();
            localStorage.removeItem('token');
            window.location.href = `${window.ROOT_PATH}index.html`;
            return;
        }
        if (!response.ok) throw new Error(`API Error: ${response.status}`);

        const rawData = await response.json();
        const data = Array.isArray(rawData) ? rawData : (rawData.customers || []);
        if (rawData) {
            if (rawData.totalCount !== undefined && (tabToFetch === 'all' || !totalLeadsCount)) totalLeadsCount = parseInt(rawData.totalCount);
            if (rawData.unreadCount !== undefined) totalUnreadCount = parseInt(rawData.unreadCount);
            if (rawData.handoffCount !== undefined) totalHandoffCount = parseInt(rawData.handoffCount);
            if (rawData.paymentCount !== undefined) totalPaymentCount = parseInt(rawData.paymentCount);
            if (rawData.favoriteCount !== undefined) totalFavoritesCount = parseInt(rawData.favoriteCount);
        }

        // Merge incoming customer records with existing in-memory allCustomers array
        const existingMap = new Map(allCustomers.map(c => [c.phone, c]));
        data.forEach(c => {
            if (c.is_favorite === true) {
                userFavorites.add(c.phone);
                const digits = (c.phone || '').replace(/\D/g, '');
                if (digits.length >= 10) userFavorites.add(digits.slice(-10));
            }
            existingMap.set(c.phone, c);
        });
        allCustomers = Array.from(existingMap.values());

        if (activeCustomer && existingMap.has(activeCustomer.phone)) {
            Object.assign(activeCustomer, existingMap.get(activeCustomer.phone));
        }

        updateHandoffCounts();
        updatePaymentCounts();
        renderSidebarTabs(); // update unread and total count
        renderCustomerList();

        // Poll pending alerts on customer update
        if (typeof window.fetchPendingHumanAlerts === 'function') window.fetchPendingHumanAlerts();
        if (typeof window.pollPaymentVerificationSummary === 'function') window.pollPaymentVerificationSummary();

        // Trigger background preloading of chat histories ONLY ONCE on initial load
        if (!window._hasPreloadedHistories) {
            window._hasPreloadedHistories = true;
            preloadAllChatHistories(allCustomers);
        }

        // Check if there is a pending phone to select on load/refresh
        if (window._pendingPhone) {
            const pendingPhone = window._pendingPhone;
            delete window._pendingPhone;
            const phoneTen = String(pendingPhone).replace(/\D/g, '').slice(-10);
            const customer = allCustomers.find(c => c.phone === pendingPhone || (c.phone && c.phone.endsWith(phoneTen)));
            if (customer) {
                selectCustomer(customer);
            } else {
                fetch(`${API_BASE}/customers?search=${encodeURIComponent(phoneTen || pendingPhone)}`, { headers: getAuthHeader() })
                    .then(r => r.json())
                    .then(resData => {
                        const list = Array.isArray(resData) ? resData : (resData.customers || []);
                        const match = list.find(c => c.phone === pendingPhone || (c.phone && c.phone.endsWith(phoneTen)));
                        if (match) {
                            if (!allCustomers.some(c => c.phone === match.phone)) {
                                allCustomers.unshift(match);
                                renderCustomerList();
                            }
                            selectCustomer(match);
                        }
                    })
                    .catch(e => console.error('Error finding pending customer:', e));
            }
        }
    } catch (err) {
        console.error('Failed to load customers:', err);
        customerListEl.innerHTML = '<div style="padding: 20px; text-align: center; color: #ef4444;">Connection error.</div>';
        fadeOutLoadingScreen();
    }
}

let customerDisplayLimit = 30;


function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function formatCustomerMessageSnippet(rawSnippet, customer) {
    if (customer && customer.has_pending_payment) {
        return '🖼️ Payment screenshot received';
    }
    if (!rawSnippet) return customer ? customer.phone : '';

    // WhatsApp Reaction check
    if (rawSnippet === 'Media/Other type: reaction' || rawSnippet.startsWith('Reacted ') || rawSnippet.includes('type: reaction')) {
        const match = rawSnippet.match(/Reacted\s+([^\s]+)/) || rawSnippet.match(/(\p{Extended_Pictographic})/u);
        const emoji = match ? match[1] : '👍';
        return `Reacted ${emoji}`;
    }

    // WhatsApp Location check
    if (rawSnippet === 'Media/Other type: location' || rawSnippet.startsWith('📍') || rawSnippet.includes('maps.google.com') || rawSnippet.includes('maps.app.goo.gl')) {
        return '📍 Location';
    }

    return rawSnippet;
}

function renderCustomerList(shouldResetLimit = true) {
    if (!Array.isArray(allCustomers) || allCustomers.length === 0) {
        customerListEl.innerHTML = '<div class="loading-spinner" style="font-size: 0.9rem; color: #8696a0;">No conversations yet.</div>';
        return;
    }

    if (shouldResetLimit) {
        customerDisplayLimit = 30;
    }

    const searchTerm = searchInputEl ? searchInputEl.value.toLowerCase().trim() : '';

    let filtered = allCustomers.filter(customer => {
        const resolved = ['converted', 'closed', 'lost'].includes(customer.status);

        // Check if currentTab matches a custom list ID
        let matchesTab = false;
        const customLists = loadCustomLists();
        const activeList = customLists.find(l => l.id === currentTab);
        if (activeList) {
            matchesTab = !resolved && activeList.phones.includes(customer.phone);
        } else if (currentTab === 'all') {
            matchesTab = true;
        } else if (currentTab === 'resolved') {
            matchesTab = resolved;
        } else if (currentTab === 'unviewed') {
            matchesTab = parseInt(customer.unread_msg_count || 0) > 0 || (activeCustomer && activeCustomer.phone === customer.phone);
        } else if (currentTab === 'handoff' || currentTab === 'my_handoff') {
            const isHumanNeeded = customer.status === 'human_needed' || customer.lead_status === 'human_needed' || customer.session_status === 'paused_for_human';
            if (currentTab === 'my_handoff') {
                const currentUser = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : {};
                const currentUserId = currentUser.id || currentUser.user_id;
                matchesTab = isHumanNeeded && String(customer.assigned_to) === String(currentUserId);
            } else {
                matchesTab = isHumanNeeded;
            }
        } else if (currentTab === 'payment') {
            matchesTab = Boolean(customer.has_pending_payment);
        } else if (currentTab === 'favorites') {
            matchesTab = isCustomerFavorite(customer.phone) || Boolean(customer.is_favorite);
        } else if (currentTab === 'undefined') {
            if (resolved) {
                matchesTab = false;
            } else if (!customer.first_message) {
                matchesTab = true;
            } else {
                const normalizedFirst = customer.first_message.toLowerCase().trim();
                matchesTab = !activeCampaigns.some(camp => {
                    if (!camp.tag_line) return false;
                    const tag = camp.tag_line.toLowerCase().trim();
                    return normalizedFirst.includes(tag) || normalizedFirst === tag;
                });
            }
        } else {
            if (resolved) {
                matchesTab = false;
            } else if (!customer.first_message || !currentTab) {
                matchesTab = false;
            } else {
                const normalizedFirst = customer.first_message.toLowerCase().trim();
                const normalizedTab = currentTab.toLowerCase().trim();
                matchesTab = normalizedFirst.includes(normalizedTab) || normalizedFirst === normalizedTab;
            }
        }

        if (!searchTerm && !matchesTab) {
            // Keep the currently active/opened conversation visible in the sidebar regardless of tab filter
            if (activeCustomer && activeCustomer.phone === customer.phone) {
                matchesTab = true;
            } else {
                return false;
            }
        }

        // Apply search filter if search term is provided
        if (searchTerm) {
            const name = (customer.customer_name || '').toLowerCase();
            const rawPhone = String(customer.phone || '').toLowerCase();
            const phoneDigits = rawPhone.replace(/\D/g, '');
            const searchDigits = searchTerm.replace(/\D/g, '');
            const lastMsg = (customer.last_message || '').toLowerCase();

            const matchPhone = rawPhone.includes(searchTerm) ||
                               (searchDigits && searchDigits.length >= 3 && phoneDigits.includes(searchDigits));

            return name.includes(searchTerm) || matchPhone || lastMsg.includes(searchTerm);
        }

        return true;
    });

    // Sort: Keep the currently opened / active conversation pinned at the top so new incoming leads do not push it down!
    filtered.sort((a, b) => {
        if (!searchTerm && activeCustomer) {
            const aIsActive = (a.phone === activeCustomer.phone);
            const bIsActive = (b.phone === activeCustomer.phone);
            if (aIsActive && !bIsActive) return -1;
            if (!aIsActive && bIsActive) return 1;
        }

        if (searchTerm) {
            const aName = (a.customer_name || '').toLowerCase();
            const aPhone = (a.phone || '').toLowerCase();
            const bName = (b.customer_name || '').toLowerCase();
            const bPhone = (b.phone || '').toLowerCase();

            const aMatchNamePhone = aName.includes(searchTerm) || aPhone.includes(searchTerm);
            const bMatchNamePhone = bName.includes(searchTerm) || bPhone.includes(searchTerm);

            // Priority 1: Direct name or phone number matches come first
            if (aMatchNamePhone && !bMatchNamePhone) return -1;
            if (!aMatchNamePhone && bMatchNamePhone) return 1;

            // Priority 1.5: If both match name/phone, prioritize starting matches
            if (aMatchNamePhone && bMatchNamePhone) {
                const aStarts = aName.startsWith(searchTerm) || aPhone.startsWith(searchTerm);
                const bStarts = bName.startsWith(searchTerm) || bPhone.startsWith(searchTerm);
                if (aStarts && !bStarts) return -1;
                if (!aStarts && bStarts) return 1;
            }
        }

        // Secondary / Default: Sort strictly by last_message_at DESC
        const aTime = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
        const bTime = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
        return bTime - aTime;
    });

    window._currentFilteredCustomers = filtered;

    if (filtered.length === 0) {
        if (searchTerm) {
            customerListEl.innerHTML = `<div style="padding: 40px 20px; text-align: center; color: #8696a0; font-size: 0.9rem;"><i class="fas fa-spinner fa-spin" style="margin-right: 8px; color: #00a884;"></i> Searching database for "${searchTerm}"...</div>`;
        } else if (currentTab === 'favorites') {
            customerListEl.innerHTML = `<div style="padding: 40px 20px; text-align: center; color: #8696a0; font-size: 0.9rem;">
                <i class="fas fa-star" style="font-size: 2.2rem; color: #f59e0b; margin-bottom: 10px; display: block;"></i>
                <strong style="color: var(--whatsapp-text); font-size: 0.95rem;">No favorite customers yet</strong><br>
                <span style="font-size: 0.82rem; color: #94a3b8; display: inline-block; margin-top: 5px;">Click the star icon ⭐ on any chat to add them to your favorites.</span>
            </div>`;
        } else {
            customerListEl.innerHTML = `<div style="padding: 40px 20px; text-align: center; color: #8696a0; font-size: 0.9rem;">No conversations in this tab.</div>`;
        }
        return;
    }

    const visibleCustomers = filtered.slice(0, customerDisplayLimit);

    const fragment = document.createDocumentFragment();
    visibleCustomers.forEach(customer => {
        const displayName = customer.customer_name || customer.phone;
        const initials = getInitials(customer.customer_name);
        const color = getAvatarStyle(customer.phone);

        let lastTime = 'New';
        if (customer.last_message_at) {
            const date = new Date(customer.last_message_at);
            if (!isNaN(date.getTime())) {
                const today = new Date();
                const yesterday = new Date(today);
                yesterday.setDate(yesterday.getDate() - 1);

                if (date.toDateString() === today.toDateString()) {
                    lastTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                } else if (date.toDateString() === yesterday.toDateString()) {
                    lastTime = 'Yesterday';
                } else {
                    lastTime = date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
                }
            }
        }

        const item = document.createElement('div');
        item.className = `customer-item ${activeCustomer && activeCustomer.phone === customer.phone ? 'active' : ''}`;
        item.dataset.phone = customer.phone;

        const lastMsg = customer.last_message || '';
        let tickHtml = '';
        if (customer.last_message_sender_type === 'admin') {
            const status = (customer.last_message_status || 'sent').toLowerCase();
            tickHtml = WhatsAppStatusIcon(status, '', 'margin-right: 4px;');
        }
        const scoreClass = (customer.score || 'cold').toLowerCase();
        const scoreLabel = customer.score ? customer.score.toUpperCase() : '';

        // 24h window remaining badge
        let windowBadge = '';
        const inboundTs = customer.last_inbound_at || customer.last_message_at;
        if (inboundTs) {
            const remaining = (24 * 60 * 60 * 1000) - (Date.now() - new Date(inboundTs).getTime());
            if (remaining > 0) {
                const hrs = Math.ceil(remaining / (60 * 60 * 1000));
                windowBadge = `<span class="window-badge window-open">${hrs}h</span>`;
            } else {
                windowBadge = `<span class="window-badge window-closed-badge">✕</span>`;
            }
        }

        const hasUnread = parseInt(customer.unread_msg_count || 0) > 0;
        const timeColor = hasUnread ? 'var(--whatsapp-green)' : 'var(--whatsapp-secondary)';
        const timeWeight = hasUnread ? 'font-weight: 600;' : '';

        const isHumanNeeded = customer.status === 'human_needed' || customer.lead_status === 'human_needed' || customer.session_status === 'paused_for_human';
        let handoffBadgeHtml = '';
        if (isHumanNeeded) {
            let waitingStr = '';
            const pausedTs = customer.paused_at || customer.updated_at;
            if (pausedTs) {
                const diffMinutes = Math.max(0, Math.floor((Date.now() - new Date(pausedTs).getTime()) / 60000));
                waitingStr = diffMinutes > 0 ? `${diffMinutes} min` : 'Just now';
            }
            const isCallSupportItem = Boolean(customer.is_call_support);
            if (isCallSupportItem) {
                handoffBadgeHtml = `<span class="score-badge" style="background: #fef3c7; color: #b45309; border: 1px solid #fcd34d; font-weight: 800; padding: 2px 7px; border-radius: 10px;"><i class="fa-solid fa-phone" style="font-size: 10px; margin-right: 3px;"></i>Call Support ${waitingStr ? '• ' + waitingStr : ''}</span>`;
            } else {
                handoffBadgeHtml = `<span class="score-badge" style="background: #fee2e2; color: #ef4444; border: 1px solid #fca5a5; font-weight: 800; padding: 2px 6px;">Needs Human ${waitingStr ? '• Waiting ' + waitingStr : ''}</span>`;
            }
        }

        let paymentBadgeHtml = '';
        if (customer.has_pending_payment) {
            paymentBadgeHtml = `<span class="score-badge" style="background: #ffe4e6; color: #e11d48; border: 1px solid #fecdd3; font-weight: 800; padding: 2px 7px; border-radius: 10px;">Payment Pending</span>`;
        }

        const snippetDisplay = formatCustomerMessageSnippet(lastMsg, customer);
        const isFav = isCustomerFavorite(customer.phone) || Boolean(customer.is_favorite);

        const exportCheckboxHtml = bulkExportMode
            ? `<input type="checkbox" class="export-select-cb" ${selectedExportPhones.has(customer.phone) ? 'checked' : ''} onclick="window.toggleExportPhone('${customer.phone}', this, event)" style="width: 16px; height: 16px; margin-right: 8px; cursor: pointer; accent-color: #10b981; flex-shrink: 0;">`
            : '';

        item.innerHTML = `
            ${exportCheckboxHtml}
            <div class="avatar-wrap">
                <div class="avatar" style="background-color: ${color}">${initials}</div>
                ${windowBadge}
            </div>
            <div class="customer-meta">
                <div class="customer-meta-header">
                    <h3>${displayName}</h3>
                    <div style="display: flex; align-items: center; gap: 5px;">
                        <button type="button" class="favorite-star-btn ${isFav ? 'active' : ''}" 
                                onclick="event.stopPropagation(); window.toggleCustomerFavorite('${customer.phone}', event)" 
                                title="${isFav ? 'Remove from favorites' : 'Add to favorites'}">
                            <i class="${isFav ? 'fas fa-star' : 'far fa-star'}"></i>
                        </button>
                        <div class="customer-time" style="color: ${timeColor}; ${timeWeight}">${lastTime}</div>
                        <div class="chat-menu-trigger" onclick="event.stopPropagation(); window.showCustomerContextMenu(event, '${customer.phone}')">
                            <i class="fas fa-chevron-down"></i>
                        </div>
                    </div>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                    <p class="last-message-snippet" style="flex: 1; min-width: 0;">${tickHtml}${snippetDisplay}</p>
                    ${hasUnread ? `<span class="unread-badge" style="background-color: var(--whatsapp-green); color: white; border-radius: 50%; width: 18px; height: 18px; font-size: 0.7rem; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; line-height: 1;">${customer.unread_msg_count}</span>` : ''}
                </div>
                <div class="customer-meta-footer">
                    ${paymentBadgeHtml}
                    ${handoffBadgeHtml}
                    ${scoreLabel ? `<span class="score-badge badge-${scoreClass}">${scoreLabel}</span>` : ''}
                    ${customer.assigned_name ? `<div class="assigned-badge"><i class="fas fa-user-check"></i> ${customer.assigned_name}</div>` : ''}
                </div>
            </div>
        `;
        item.oncontextmenu = (e) => {
            e.preventDefault();
            window.showCustomerContextMenu(e, customer.phone);
        };
        item.onclick = () => {
            selectCustomer(customer);
            refocusMessageInput();
        };
        fragment.appendChild(item);
    });

    const prevScrollTop = customerListEl ? customerListEl.scrollTop : 0;
    customerListEl.innerHTML = '';
    customerListEl.appendChild(fragment);

    if (customerListEl) {
        if (window._isSelectingCustomer) {
            customerListEl.scrollTop = 0;
        } else if (prevScrollTop > 0) {
            customerListEl.scrollTop = prevScrollTop;
        }
    }

    // Infinite scroll listener on sidebar customer list
    if (customerListEl && !customerListEl._hasLazyScroll) {
        customerListEl._hasLazyScroll = true;
        customerListEl.addEventListener('scroll', () => {
            const remaining = customerListEl.scrollHeight - customerListEl.scrollTop - customerListEl.clientHeight;
            if (remaining < 150) {
                if (window._currentFilteredCustomers && customerDisplayLimit < window._currentFilteredCustomers.length) {
                    customerDisplayLimit += 30;
                    renderCustomerList(false);
                } else if (!isLoadingMoreConversations && (totalLeadsCount === 0 || allCustomers.length < totalLeadsCount)) {
                    loadMoreConversationsFromBackend();
                }
            }
        });
    }
}

async function loadMoreConversationsFromBackend() {
    if (isLoadingMoreConversations) return;
    if (totalLeadsCount > 0 && allCustomers.length >= totalLeadsCount) return;

    isLoadingMoreConversations = true;
    const nextPage = Math.floor(allCustomers.length / 50) + 1;
    const scrollPos = customerListEl ? customerListEl.scrollTop : 0;

    let loaderEl = document.getElementById('sidebar-infinite-loader');
    if (!loaderEl && customerListEl) {
        loaderEl = document.createElement('div');
        loaderEl.id = 'sidebar-infinite-loader';
        loaderEl.style.cssText = 'padding: 12px; text-align: center; color: var(--whatsapp-secondary); font-size: 0.8rem; border-top: 1px solid var(--whatsapp-border);';
        loaderEl.innerHTML = '<i class="fas fa-circle-notch fa-spin" style="margin-right: 6px; color: var(--whatsapp-green);"></i> Loading more conversations...';
        customerListEl.appendChild(loaderEl);
    }

    try {
        const tabToFetch = currentTab || 'all';
        const response = await fetch(`${API_BASE}/customers?limit=50&page=${nextPage}&tab=${encodeURIComponent(tabToFetch)}`, { headers: getAuthHeader() });
        if (response.ok) {
            const rawData = await response.json();
            const newCustomers = Array.isArray(rawData) ? rawData : (rawData.customers || []);
            if (rawData && rawData.totalCount && (tabToFetch === 'all' || !totalLeadsCount)) totalLeadsCount = parseInt(rawData.totalCount);

            if (newCustomers.length > 0) {
                const existingPhones = new Set(allCustomers.map(c => c.phone));
                newCustomers.forEach(c => {
                    if (!existingPhones.has(c.phone)) {
                        allCustomers.push(c);
                    }
                });
                customerDisplayLimit = allCustomers.length;
                renderCustomerList(false);
                if (customerListEl) customerListEl.scrollTop = scrollPos;
            }
        }
    } catch (err) {
        console.error('Failed to load more conversations:', err);
    } finally {
        isLoadingMoreConversations = false;
        const loader = document.getElementById('sidebar-infinite-loader');
        if (loader) loader.remove();
    }
}

window._isSelectingCustomer = false;
let _chatResizeObserver = null;

function initChatResizeObserver() {
    if (!messageContainerEl || _chatResizeObserver) return;
    try {
        _chatResizeObserver = new ResizeObserver(() => {
            if (!messageContainerEl) return;
            const distanceToBottom = messageContainerEl.scrollHeight - messageContainerEl.scrollTop - messageContainerEl.clientHeight;
            if (window._isSelectingCustomer || distanceToBottom < 400) {
                messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
            }
        });
        _chatResizeObserver.observe(messageContainerEl);
    } catch (e) {
        console.error('ResizeObserver error:', e);
    }
}

function scrollToBottomInstant() {
    if (!messageContainerEl) return;
    initChatResizeObserver();
    refocusMessageInput();
    messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
    requestAnimationFrame(() => {
        if (messageContainerEl) messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
    });
    setTimeout(() => {
        if (messageContainerEl) messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
    }, 50);
    setTimeout(() => {
        if (messageContainerEl) messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
    }, 200);
    setTimeout(() => {
        if (messageContainerEl) messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
    }, 600);
}

/**
 * Select a customer
 */
async function selectCustomer(customer) {
    closeAllContextMenus();
    clearReplyPreview();
    if (typeof quickRepliesPopover !== 'undefined' && quickRepliesPopover) {
        quickRepliesPopover.style.display = 'none';
    }
    activeCustomer = customer;
    if (customer && !allCustomers.some(c => c.phone === customer.phone)) {
        allCustomers.unshift(customer);
    }
    isScrollLoadingHistory = true;
    window._isSelectingCustomer = true;

    // Reset scroll button state when changing chats
    scrollUnreadCount = 0;
    const scrollToBottomBtn = document.getElementById('scroll-to-bottom-btn');
    const scrollUnreadBadge = document.getElementById('scroll-unread-badge');
    if (scrollToBottomBtn) scrollToBottomBtn.classList.remove('show');
    if (scrollUnreadBadge) {
        scrollUnreadBadge.textContent = '0';
        scrollUnreadBadge.classList.add('hidden');
    }

    // UI Transitions MUST occur BEFORE rendering messages so container layout height is non-zero
    chatWelcomeEl.classList.add('hidden');
    chatWindowEl.classList.remove('hidden');
    
    const resizerRight = document.getElementById('resizer-right');
    if (window._detailsCollapsed) {
        detailsSidebarEl.classList.add('hidden');
        if (resizerRight) resizerRight.classList.add('hidden');
    } else {
        detailsSidebarEl.classList.remove('hidden');
        if (resizerRight) resizerRight.classList.remove('hidden');
    }
    appContainerEl.classList.add('show-chat');

    initChatResizeObserver();
    refocusMessageInput();

    // Use cached history for instant display if available
    const cached = chatHistoryCache.get(customer.phone);
    if (cached) {
        currentHistory = cached;
        renderMessages(cached, true, true);
    } else {
        currentHistory = [];
        if (messageContainerEl) {
            messageContainerEl.innerHTML = '<div class="loading-spinner" style="padding: 20px; text-align: center; color: var(--whatsapp-secondary);">Loading messages...</div>';
        }
    }

    scrollToBottomInstant();

    // Update URL query parameters without reloading
    const newUrl = `${window.location.pathname}?phone=${customer.phone}`;
    window.history.replaceState(null, '', newUrl);

    // Reset edit state
    contactEditEl.classList.add('hidden');
    contactDisplayEl.classList.remove('hidden');

    // Header Info
    const displayName = customer.customer_name || customer.phone;
    activeCustomerNameEl.innerText = displayName;
    activeCustomerPhoneEl.innerText = customer.phone;
    activeAvatarEl.innerText = getInitials(customer.customer_name);
    activeAvatarEl.style.backgroundColor = getAvatarStyle(customer.phone);
    updateHeaderFavoriteBtn(isCustomerFavorite(customer.phone) || Boolean(customer.is_favorite));

    // Sidebar Details
    detailsNameEl.innerText = displayName;
    detailsPhoneEl.innerText = customer.phone;
    detailsAvatarEl.innerText = getInitials(customer.customer_name);
    detailsAvatarEl.style.backgroundColor = getAvatarStyle(customer.phone);

    const location = [customer.city, customer.district, customer.state].filter(s => s).join(', ') || '-';
    displayLocationEl.innerText = location;
    displayLanguageEl.innerText = customer.language || '-';
    assignedToEl.innerText = customer.assigned_name || 'Unassigned';

    // Populate Additional Lead Details (View More Details)
    const dLeadId = document.getElementById('details-lead-id');
    const dStatus = document.getElementById('details-lead-status');
    const dScore = document.getElementById('details-lead-score');
    const dPin = document.getElementById('details-pincode');
    const dCrop = document.getElementById('details-crop');
    const dAcre = document.getElementById('details-acreage');
    if (dLeadId) dLeadId.innerText = customer.lead_id ? `#${customer.lead_id}` : '-';
    if (dStatus) dStatus.innerText = (customer.lead_status || customer.status || '-').replace(/_/g, ' ');
    if (dScore) dScore.innerText = customer.score ? String(customer.score).toUpperCase() : '-';
    if (dPin) dPin.innerText = customer.pincode || '-';
    if (dCrop) dCrop.innerText = customer.current_crop || '-';
    if (dAcre) dAcre.innerText = customer.acreage ? `${customer.acreage} acres` : '-';

    // 24h Window Badge
    update24hWindow(customer);

    // Handoff Action Banner
    const isHumanNeeded = customer.status === 'human_needed' || customer.lead_status === 'human_needed' || customer.session_status === 'paused_for_human' || customer.needs_human === 1 || customer.needs_human === true;
    const handoffBanner = document.getElementById('handoff-action-banner');
    const handoffBannerText = document.getElementById('handoff-banner-text');
    if (handoffBanner) {
        if (isHumanNeeded) {
            let waitingStr = '';
            const pausedTs = customer.paused_at || customer.updated_at;
            if (pausedTs) {
                const diffMinutes = Math.max(0, Math.floor((Date.now() - new Date(pausedTs).getTime()) / 60000));
                waitingStr = diffMinutes > 0 ? `${diffMinutes} min` : 'Just now';
            }

            const isCallSupportItem = Boolean(customer.is_call_support);

            if (isCallSupportItem) {
                // Apply Yellow Theme for Call Support
                handoffBanner.style.background = 'linear-gradient(90deg, #fffbeb, #fef3c7)';
                handoffBanner.style.borderBottom = '1.5px solid #fde68a';
                const bannerIcon = handoffBanner.querySelector('.fa-solid');
                if (bannerIcon) {
                    bannerIcon.className = 'fa-solid fa-phone-volume';
                    bannerIcon.style.color = '#d97706';
                }
                const bannerLeftWrap = handoffBanner.querySelector('div:first-child');
                if (bannerLeftWrap) {
                    bannerLeftWrap.style.color = '#92400e';
                }
                if (handoffBannerText) {
                    handoffBannerText.textContent = `📞 Customer requested Call Support (${customer.call_support_product || 'SGB Blade Protector'}) ${waitingStr ? '• Waiting ' + waitingStr : ''}`;
                    handoffBannerText.style.color = '#92400e';
                }

                // Add or show "Call Customer" button in banner
                let btnBannerCall = document.getElementById('btn-banner-call-customer');
                if (!btnBannerCall) {
                    btnBannerCall = document.createElement('button');
                    btnBannerCall.id = 'btn-banner-call-customer';
                    btnBannerCall.className = 'btn-banner-call';
                    btnBannerCall.style.cssText = `
                        background: #f59e0b;
                        color: #ffffff;
                        border: none;
                        padding: 6px 14px;
                        border-radius: 6px;
                        font-weight: 700;
                        font-size: 0.82rem;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                        transition: background 0.2s;
                    `;
                    btnBannerCall.onmouseover = () => btnBannerCall.style.background = '#d97706';
                    btnBannerCall.onmouseout = () => btnBannerCall.style.background = '#f59e0b';
                    const actionsDiv = handoffBanner.querySelector('div:last-child');
                    if (actionsDiv) {
                        actionsDiv.insertBefore(btnBannerCall, actionsDiv.firstChild);
                    }
                }
                btnBannerCall.style.display = 'inline-flex';
                btnBannerCall.onclick = () => window.callCustomerDirect(customer.phone);
                btnBannerCall.innerHTML = `<i class="fa-solid fa-phone"></i> Call Customer (${customer.phone})`;
            } else {
                // Restore standard red handoff style
                handoffBanner.style.background = 'linear-gradient(90deg, #fef2f2, #fff1f2)';
                handoffBanner.style.borderBottom = '1px solid #fecaca';
                const bannerIcon = handoffBanner.querySelector('.fa-solid');
                if (bannerIcon) {
                    bannerIcon.className = 'fa-solid fa-triangle-exclamation';
                    bannerIcon.style.color = '#ef4444';
                }
                const bannerLeftWrap = handoffBanner.querySelector('div:first-child');
                if (bannerLeftWrap) {
                    bannerLeftWrap.style.color = '#991b1b';
                }
                if (handoffBannerText) {
                    handoffBannerText.textContent = `🚨 Customer requested Human Handoff ${waitingStr ? '• Waiting ' + waitingStr : ''}`;
                    handoffBannerText.style.color = '#991b1b';
                }
                const btnBannerCall = document.getElementById('btn-banner-call-customer');
                if (btnBannerCall) btnBannerCall.style.display = 'none';
            }

            handoffBanner.classList.remove('hidden');
        } else {
            handoffBanner.classList.add('hidden');
        }
    }

    // Payment Verification Header Actions
    const paymentHeaderActions = document.getElementById('payment-header-actions');
    if (paymentHeaderActions) {
        paymentHeaderActions.style.display = customer.has_pending_payment ? 'inline-flex' : 'none';
    }

    // Highlight active item
    document.querySelectorAll('.customer-item').forEach(el => {
        if (el.dataset.phone === customer.phone) el.classList.add('active');
        else el.classList.remove('active');
    });

    if (parseInt(customer.unread_msg_count || 0) > 0) {
        try {
            fetch(`${API_BASE}/customers/${customer.phone}/read`, { method: 'PUT', headers: getAuthHeader() }).catch(console.error);
            customer.unread_msg_count = 0;
            if (typeof totalUnreadCount === 'number' && totalUnreadCount > 0) {
                totalUnreadCount = Math.max(0, totalUnreadCount - 1);
            }
            const existing = (allCustomers || []).find(c => c.phone === customer.phone);
            if (existing) existing.unread_msg_count = 0;
            renderSidebarTabs();
        } catch (err) {
            console.error('Failed to mark as read:', err);
        }
    }
    renderCustomerList();
    refocusMessageInput();

    await loadChatHistory(customer.phone, false, true);
    scrollToBottomInstant();
    refocusMessageInput();

    setTimeout(() => {
        isScrollLoadingHistory = false;
        refocusMessageInput();
    }, 400);

    setTimeout(() => {
        window._isSelectingCustomer = false;
        scrollToBottomInstant();
        refocusMessageInput();
    }, 1000);
}

// ── 24h Window Timer ──────────────────────────────────────────────────────────
let _windowTimerInterval = null;

function update24hWindow(customer) {
    const badge = document.getElementById('wa-window-badge');
    const openEl = document.getElementById('wa-window-open');
    const closedEl = document.getElementById('wa-window-closed');
    const countdown = document.getElementById('wa-window-countdown');
    const bar = document.getElementById('wa-window-bar');

    if (!badge) return;

    // Clear any previous timer
    if (_windowTimerInterval) { clearInterval(_windowTimerInterval); _windowTimerInterval = null; }

    const lastInbound = customer.last_inbound_at || customer.last_message_at;
    badge.style.display = 'block';

    if (!lastInbound) {
        // No messages yet — window is closed
        openEl.style.display = 'none';
        closedEl.style.display = 'block';
        return;
    }

    const WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours in ms

    function tick() {
        const now = Date.now();
        const lastTime = new Date(lastInbound).getTime();
        const remaining = WINDOW_MS - (now - lastTime);

        if (remaining <= 0) {
            // Window closed
            clearInterval(_windowTimerInterval);
            openEl.style.display = 'none';
            closedEl.style.display = 'block';
            return;
        }

        // Window still open
        openEl.style.display = 'block';
        closedEl.style.display = 'none';

        // Format HH:MM:SS
        const totalSecs = Math.floor(remaining / 1000);
        const h = Math.floor(totalSecs / 3600);
        const m = Math.floor((totalSecs % 3600) / 60);
        const s = totalSecs % 60;
        if (countdown) countdown.textContent =
            `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

        // Progress bar — goes from 100% → 0% over 24h
        if (bar) {
            const pct = Math.max(0, (remaining / WINDOW_MS) * 100);
            bar.style.width = pct + '%';
            // Color shifts: green → yellow → red as time runs out
            if (pct > 50) bar.style.background = 'linear-gradient(90deg,#10b981,#34d399)';
            else if (pct > 20) bar.style.background = 'linear-gradient(90deg,#f59e0b,#fbbf24)';
            else bar.style.background = 'linear-gradient(90deg,#ef4444,#f87171)';
        }
    }

    tick(); // run immediately
    _windowTimerInterval = setInterval(tick, 1000);
}
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Populate Edit Form
 */
function populateEditForm() {
    if (!activeCustomer) return;
    editNameInput.value = activeCustomer.customer_name || '';
    editCityInput.value = activeCustomer.city || '';
    editDistrictInput.value = activeCustomer.district || '';
    editStateInput.value = activeCustomer.state || '';
    editPincodeInput.value = activeCustomer.pincode || '';
    editLangInput.value = activeCustomer.language || 'EN';

    // Check for edit-crop and edit-acreage if they exist (they might not be defined at the top yet, so query them)
    const cropInput = document.getElementById('edit-crop');
    const acreageInput = document.getElementById('edit-acreage');
    if (cropInput) cropInput.value = activeCustomer.current_crop || '';
    if (acreageInput) acreageInput.value = activeCustomer.acreage || '';
}

/**
 * Handle Save Details
 */
async function handleSaveDetails() {
    if (!activeCustomer) return;

    const cropInput = document.getElementById('edit-crop');
    const acreageInput = document.getElementById('edit-acreage');

    const payload = {
        customer_name: editNameInput.value.trim(),
        city: editCityInput.value.trim(),
        district: editDistrictInput.value.trim(),
        state: editStateInput.value.trim(),
        pincode: editPincodeInput.value.trim(),
        language: editLangInput.value,
        current_crop: cropInput ? cropInput.value.trim() : '',
        acreage: acreageInput ? (acreageInput.value ? parseFloat(acreageInput.value) : null) : null
    };

    try {
        const response = await fetch(`${LEAD_API_BASE}/${activeCustomer.lead_id}`, {
            method: 'PUT',
            headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            window.showAlert('Success', 'Contact details updated', 'success');
            // Update local state
            Object.assign(activeCustomer, payload);
            selectCustomer(activeCustomer);
            loadCustomers(); // Refresh list to update names
        } else {
            window.showAlert('Error', 'Failed to update details', 'error');
        }
    } catch (err) {
        console.error('Update error:', err);
    }
}

let currentTransferTab = 'dealer'; // default active tab: 'dealer' or 'telecaller'

async function loadSalesUsers() {
    try {
        const fetchFunc = window.fetchWithRetry || fetch;
        let response = await fetchFunc(`${USER_API_BASE}/sales`, { headers: getAuthHeader() });
        if (!response.ok) {
            response = await fetchFunc(`${USER_API_BASE}?all_departments=true`, { headers: getAuthHeader() });
        }
        if (response.ok) {
            const data = await response.json();
            salesUsers = Array.isArray(data) ? data : (data.users || []);
            renderSalesList();
        }
    } catch (err) {
        console.error('Failed to load sales users:', err);
    }
}

function switchTransferTab(tab) {
    currentTransferTab = tab;
    
    const tabKeys = ['dealer', 'telecaller', 'sales_manager', 'whatsapp_manager'];
    tabKeys.forEach(key => {
        const btn = document.getElementById(`transfer-tab-${key}`);
        if (btn) {
            if (key === tab) {
                btn.style.color = '#FF6B00';
                btn.style.borderBottom = '2.5px solid #FF6B00';
                btn.classList.add('active');
            } else {
                btn.style.color = '#64748b';
                btn.style.borderBottom = '2.5px solid transparent';
                btn.classList.remove('active');
            }
        }
    });
    
    const searchVal = salesSearchEl ? salesSearchEl.value : '';
    renderSalesList(searchVal);
}
window.switchTransferTab = switchTransferTab;

function renderSalesList(filter = '') {
    if (!salesPersonListEl) return;
    salesPersonListEl.innerHTML = '';

    // Filter users based on active tab category
    const tabUsers = salesUsers.filter(user => {
        const role = (user.role_name || user.role || '').toLowerCase();
        if (currentTransferTab === 'dealer') {
            // Display ONLY Dealer Managers / Dealer roles
            return role.includes('dealer');
        } else if (currentTransferTab === 'telecaller') {
            // Telecaller tab: Display ONLY Telecallers (Telecaller Executives / Managers)
            return role.includes('telecaller');
        } else if (currentTransferTab === 'sales_manager') {
            // Sales Manager tab: Display Sales Managers, Sales roles, or Managers
            return role.includes('sales') || role === 'manager' || role.includes('admin');
        } else if (currentTransferTab === 'whatsapp_manager') {
            // WhatsApp Manager tab: Display WhatsApp Managers / WhatsApp roles
            return role.includes('whatsapp');
        }
        return true;
    });

    const filteredUsers = tabUsers.filter(u =>
        (u.name && u.name.toLowerCase().includes(filter.toLowerCase())) ||
        (u.phone && u.phone.includes(filter))
    );

    if (filteredUsers.length === 0) {
        let labelName = 'Team members';
        if (currentTransferTab === 'dealer') labelName = 'Dealer Managers';
        else if (currentTransferTab === 'telecaller') labelName = 'Telecallers';
        else if (currentTransferTab === 'sales_manager') labelName = 'Sales Managers';
        else if (currentTransferTab === 'whatsapp_manager') labelName = 'WhatsApp Managers';

        salesPersonListEl.innerHTML = `
            <div style="padding: 28px 16px; text-align: center; color: #94a3b8; font-size: 0.9rem;">
                <i class="fas fa-users-slash" style="font-size: 1.6rem; margin-bottom: 8px; display: block; color: #cbd5e1;"></i>
                No ${labelName} found
            </div>`;
        return;
    }

    filteredUsers.forEach(user => {
        const item = document.createElement('div');
        item.className = `sales-person-item ${selectedTransferUserId === user.user_id ? 'selected' : ''}`;
        const userRoleStr = (user.role_name || user.role || 'Staff').toUpperCase();
        const roleLower = userRoleStr.toLowerCase();

        let badgeBg = '#eff6ff';
        let badgeColor = '#2563eb';
        if (roleLower.includes('dealer')) {
            badgeBg = '#fff7ed';
            badgeColor = '#ea580c';
        } else if (roleLower.includes('telecaller')) {
            badgeBg = '#f0fdf4';
            badgeColor = '#16a34a';
        } else if (roleLower.includes('sales') || roleLower.includes('manager')) {
            badgeBg = '#faf5ff';
            badgeColor = '#9333ea';
        } else if (roleLower.includes('whatsapp')) {
            badgeBg = '#ecfdf5';
            badgeColor = '#059669';
        }

        item.innerHTML = `
            <div class="radio-circle"></div>
            <div class="sales-avatar" style="background: ${getRandomColor(user.name)}">${getInitials(user.name)}</div>
            <div class="sales-info">
                <div class="sales-name">
                    ${user.name} 
                    <span style="font-size:0.72rem; font-weight:600; background: ${badgeBg}; color: ${badgeColor}; padding:2px 7px; border-radius:4px; margin-left:6px;">
                        ${userRoleStr}
                    </span>
                </div>
                <div class="sales-phone">${user.phone || 'No phone'}</div>
            </div>
        `;
        item.onclick = () => {
            selectedTransferUserId = user.user_id;
            confirmTransferBtnEl.disabled = (activeCustomer && selectedTransferUserId === activeCustomer.assigned_to);
            renderSalesList(filter); // Re-render to update selected radio state
        };
        salesPersonListEl.appendChild(item);
    });
}

function getRandomColor(name) {
    if (!name) return '#64748b';
    const colors = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
}

function getInitials(name) {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).filter(Boolean).join('').toUpperCase().substring(0, 2);
}

async function handleTransfer() {
    if (!activeCustomer || !selectedTransferUserId) return;

    confirmTransferBtnEl.disabled = true;
    confirmTransferBtnEl.innerText = 'Transferring...';

    try {
        const response = await fetch(`${LEAD_API_BASE}/${activeCustomer.lead_id}/transfer`, {
            method: 'POST',
            headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: selectedTransferUserId })
        });

        if (response.ok) {
            const recipientLabel = currentTransferTab === 'dealer' ? 'Dealer Manager' : 'Telecaller';
            window.showAlert('Success', `Lead transferred successfully to ${recipientLabel} and added to panel!`, 'success');
            transferModal.classList.remove('active');
            document.body.classList.remove('modal-open');

            // Update local active customer state so UI changes immediately
            const newOwner = salesUsers.find(u => u.user_id === selectedTransferUserId);
            if (newOwner) {
                activeCustomer.assigned_to = newOwner.user_id;
                activeCustomer.assigned_name = newOwner.name;
                selectCustomer(activeCustomer);
            }

            loadCustomers();
        } else {
            let errorMsg = 'Transfer failed';
            try {
                const err = await response.json();
                errorMsg = err.message || errorMsg;
            } catch (e) {
                errorMsg = `Server error (${response.status})`;
            }
            window.showAlert('Error', errorMsg, 'error');
        }
    } catch (err) {
        console.error('Transfer error:', err);
        window.showAlert('Error', 'Network or connection error during transfer', 'error');
    } finally {
        confirmTransferBtnEl.disabled = false;
        confirmTransferBtnEl.innerText = 'Transfer';
    }
}

/**
 * Load Chat History
 */
async function loadChatHistory(phone, isPolling = false, forceScrollToBottom = false) {
    if (activeHistoryFetches.has(phone)) return;
    activeHistoryFetches.add(phone);
    try {
        const response = await fetch(`${API_BASE}/history/${phone}?t=${Date.now()}`, { headers: getAuthHeader() });
        if (!response.ok) throw new Error(`API Error: ${response.status}`);
        const history = await response.json();
        
        // Save to cache for future transitions
        chatHistoryCache.set(phone, history);
        saveCacheToSession();

        // Update UI only if this is still the active customer chat
        if (activeCustomer && activeCustomer.phone === phone) {
            currentHistory = history;

            if (!isPolling || forceScrollToBottom) {
                // Initial load, chat switch, reload, or send reply: always render the latest messages
                renderMessages(history, true, forceScrollToBottom || !isPolling);
                if (!isPolling) {
                    refocusMessageInput();
                }
            } else {
                // Background polling update: check if new messages arrived
                const lastMsg = history.length > 0 ? history[history.length - 1] : null;
                if (lastMsg) {
                    const lastEl = document.getElementById(`msg-${lastMsg.chat_id}`);
                    if (!lastEl) {
                        // New message arrived while polling! Render history
                        const isAtBottom = messageContainerEl ? (messageContainerEl.scrollHeight - messageContainerEl.scrollTop - messageContainerEl.clientHeight < 300) : true;
                        renderMessages(history, false, isAtBottom);
                        if (lastMsg.direction === 'incoming') {
                            fetch(`${API_BASE}/customers/${phone}/read`, { method: 'PUT', headers: getAuthHeader() }).catch(console.error);
                        }
                    } else if (lastMsg.direction === 'outgoing') {
                        // Update tick icon for status changes (delivered/read)
                        const tickContainer = lastEl.querySelector('.message-time');
                        if (tickContainer) {
                            const tickIcon = WhatsAppStatusIcon(lastMsg.status || 'sent', lastMsg.errorReason || '');
                            const date = new Date(lastMsg.timestamp);
                            tickContainer.innerHTML = `${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ${tickIcon}`;
                        }
                    }
                }
            }
        }
    } catch (err) {
        console.error('Failed to load history:', err);
    } finally {
        activeHistoryFetches.delete(phone);
    }
}

// Global State
let selectedFile = null;
let selectedFiles = [];

// UI Elements
const mediaPreviewModal = document.getElementById('media-preview-modal');
const previewImg = document.getElementById('preview-img');
const previewFileName = document.getElementById('preview-file-name');
const previewCaption = document.getElementById('preview-caption');
const sendMediaBtn = document.getElementById('send-media-btn');
const closePreviewBtn = document.getElementById('close-preview-btn');

document.addEventListener('DOMContentLoaded', () => {
    // Media Preview Events
    closePreviewBtn.onclick = () => {
        mediaPreviewModal.classList.remove('active');
        document.body.classList.remove('modal-open');
        selectedFile = null;
    };

    sendMediaBtn.onclick = handleSendMedia;

    // Allow sending media when pressing Enter inside the caption input
    previewCaption.onkeydown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSendMedia();
        }
    };

    // mediaInputEl onchange is bound in initEventListeners
});

async function handleSendMedia() {
    const filesToSend = (selectedFiles && selectedFiles.length) ? [...selectedFiles] : (selectedFile ? [selectedFile] : []);
    if (!filesToSend.length || !activeCustomer) return;

    const phone = activeCustomer.phone;
    const caption = previewCaption.value.trim();

    // 1. Immediately close the modal to prevent blocking the UI
    mediaPreviewModal.classList.remove('active');
    document.body.classList.remove('modal-open');
    selectedFile = null;
    selectedFiles = [];

    for (let idx = 0; idx < filesToSend.length; idx++) {
        const file = filesToSend[idx];
        const fileCaption = idx === 0 ? caption : '';
        await sendSingleMediaFile(file, phone, fileCaption, idx);
    }
}

async function sendSingleMediaFile(file, phone, caption, idx = 0) {
    const mimeType = file.type;
    const fileName = file.name;

    // 2. Optimistic UI update - Add uploading message to the chat
    const msgId = 'upload-' + Date.now() + '-' + idx;
    const msgEl = document.createElement('div');
    msgEl.className = `message message-outgoing`;
    msgEl.id = msgId;

    let mediaPreview = '';
    const isVisual = mimeType.startsWith('image/') || mimeType.startsWith('video/');

    if (mimeType.startsWith('image/')) {
        mediaPreview = `<img src="${URL.createObjectURL(file)}" alt="Uploading..." style="opacity: 0.6; border-radius: 8px; display: block; max-width: 100%;">`;
    } else if (mimeType.startsWith('video/')) {
        mediaPreview = `<video src="${URL.createObjectURL(file)}" style="opacity: 0.6; max-width: 100%; border-radius: 8px; display: block;"></video>`;
    } else {
        mediaPreview = `<div style="padding: 12px; background: rgba(0,0,0,0.05); border-radius: 8px; display: flex; align-items: center; gap: 10px; font-weight: 500;"><i class="fas fa-file-alt" style="font-size: 1.5rem; color: #128C7E;"></i> <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px;">${fileName}</span></div>`;
    }

    let overlayHTML = '';
    if (isVisual) {
        overlayHTML = `
            <div class="upload-overlay" style="position: absolute; inset: 0; background: rgba(0,0,0,0.55); display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 10; backdrop-filter: blur(2px); transition: all 0.3s ease; border-radius: 8px;">
                <div class="progress-container" style="position: relative; width: 60px; height: 60px; display: flex; align-items: center; justify-content: center;">
                    <svg width="60" height="60" style="transform: rotate(-90deg);">
                        <circle cx="30" cy="30" r="26" stroke="rgba(255,255,255,0.2)" stroke-width="4" fill="transparent" />
                        <circle class="progress-ring-circle" cx="30" cy="30" r="26" stroke="#25D366" stroke-width="4" fill="transparent" 
                                stroke-dasharray="163.36" stroke-dashoffset="163.36" style="transition: stroke-dashoffset 0.1s ease; stroke-linecap: round;" />
                    </svg>
                    <span class="upload-percent" style="position: absolute; color: white; font-size: 0.85rem; font-weight: 600; font-family: sans-serif;">0%</span>
                </div>
                <div class="upload-status" style="margin-top: 8px; color: rgba(255,255,255,0.9); font-size: 0.8rem; font-weight: 500; letter-spacing: 0.5px;">Uploading...</div>
            </div>
        `;
    } else {
        overlayHTML = `
            <div class="upload-overlay" style="position: absolute; inset: 0; background: rgba(0,0,0,0.7); display: flex; align-items: center; justify-content: space-between; padding: 0 15px; z-index: 10; transition: all 0.3s ease; border-radius: 8px;">
                <div style="display: flex; align-items: center; gap: 10px; color: white; font-size: 0.85rem; width: 100%;">
                    <div class="progress-container" style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                        <svg width="32" height="32" style="transform: rotate(-90deg);">
                            <circle cx="16" cy="16" r="13" stroke="rgba(255,255,255,0.2)" stroke-width="3" fill="transparent" />
                            <circle class="progress-ring-circle" cx="16" cy="16" r="13" stroke="#25D366" stroke-width="3" fill="transparent" 
                                    stroke-dasharray="81.68" stroke-dashoffset="81.68" style="transition: stroke-dashoffset 0.1s ease; stroke-linecap: round;" />
                        </svg>
                        <span class="upload-percent" style="position: absolute; color: white; font-size: 0.65rem; font-weight: 600; font-family: sans-serif;">0%</span>
                    </div>
                    <span class="upload-status" style="font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Uploading...</span>
                </div>
            </div>
        `;
    }

    msgEl.innerHTML = `
        <div class="message-media" style="position: relative; overflow: hidden; border-radius: 8px;">
            ${mediaPreview}
            ${overlayHTML}
            ${caption ? `<div class="message-content" style="opacity: 0.7; padding: 8px 12px; background: rgba(0,0,0,0.02); border-top: 1px solid rgba(0,0,0,0.05);">${caption}</div>` : ''}
        </div>
        <div class="message-time">Uploading...</div>
    `;

    if (activeCustomer && activeCustomer.phone === phone && messageContainerEl) {
        messageContainerEl.appendChild(msgEl);
        messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
    }

    // Save to global state so it persists across chat switching
    activeUploads.set(msgId, {
        phone: phone,
        element: msgEl
    });

    // 3. Process and Upload in background with Progress Tracking
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_BASE}/send`, true);
        xhr.setRequestHeader('Authorization', `Bearer ${localStorage.getItem('token')}`);
        xhr.setRequestHeader('Content-Type', 'application/json');

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                const percentComplete = Math.round((e.loaded / e.total) * 100);
                const percentEl = msgEl.querySelector('.upload-percent');
                const ringCircle = msgEl.querySelector('.progress-ring-circle');
                const statusEl = msgEl.querySelector('.upload-status');
                
                if (ringCircle) {
                    const circumference = isVisual ? 163.36 : 81.68;
                    const offset = circumference - (percentComplete / 100) * circumference;
                    ringCircle.style.strokeDashoffset = offset;
                }
                
                if (percentEl) {
                    percentEl.innerText = `${percentComplete}%`;
                }

                if (statusEl) {
                    if (percentComplete === 100) {
                        statusEl.innerText = 'Processing...';
                    } else {
                        statusEl.innerText = 'Uploading...';
                    }
                }
            }
        };

        xhr.onload = () => {
            activeUploads.delete(msgId); // Remove from global tracking
            if (xhr.status >= 200 && xhr.status < 300) {
                const overlay = msgEl.querySelector('.upload-overlay');
                if (overlay) {
                    overlay.style.opacity = '0';
                    setTimeout(() => overlay.remove(), 300);
                }
                const timeEl = msgEl.querySelector('.message-time');
                if (timeEl) timeEl.innerText = 'Sent';

                // If they are still in the same chat, reload history to get the real message
                if (activeCustomer && activeCustomer.phone === phone) {
                    setTimeout(() => {
                        loadChatHistory(phone);
                        currentCustomersJson = '';
                        loadCustomers();
                    }, 500);
                }
            } else {
                handleUploadError();
            }
        };

        xhr.onerror = () => {
            activeUploads.delete(msgId);
            handleUploadError();
        };

        function handleUploadError() {
            console.error('Media upload error');
            const overlay = msgEl.querySelector('.upload-overlay');
            if (overlay) {
                if (isVisual) {
                    overlay.innerHTML = `
                        <div style="background: rgba(239, 68, 68, 0.15); padding: 12px; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 1.5px solid #ef4444; width: 48px; height: 48px;">
                            <i class="fas fa-exclamation-triangle" style="color: #ef4444; font-size: 1.4rem;"></i>
                        </div>
                        <div style="margin-top: 8px; color: #ef4444; font-size: 0.8rem; font-weight: 600;">Upload Failed</div>
                    `;
                } else {
                    overlay.innerHTML = `
                        <div style="display: flex; align-items: center; gap: 8px; color: #ef4444; font-size: 0.85rem; font-weight: 600;">
                            <i class="fas fa-exclamation-triangle"></i>
                            <span>Upload Failed</span>
                        </div>
                    `;
                }
            }
            const timeEl = msgEl.querySelector('.message-time');
            if (timeEl) timeEl.innerText = 'Failed';

            // Re-append to DOM if it was detached but we are still on the same chat
            if (activeCustomer && activeCustomer.phone === phone && messageContainerEl && !document.getElementById(msgId)) {
                messageContainerEl.appendChild(msgEl);
                messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
            }
        }

        xhr.send(JSON.stringify({
            phone: phone,
            mediaData: reader.result,
            mimeType: mimeType,
            message: caption || ''
        }));
    };
}

// Note: beforeunload prompt removed so completed/background uploads don't block navigation or reloads.

const _markingProofIds = new Set();

async function markAsPaymentProof(chatId) {
    if (_markingProofIds.has(chatId)) return;
    _markingProofIds.add(chatId);

    const el = document.getElementById(`msg-${chatId}`);
    let loadingBadge = null;
    if (el) {
        el.style.opacity = '0.75';
        el.style.transition = 'all 0.2s ease';
        loadingBadge = document.createElement('div');
        loadingBadge.className = 'payment-proof-loading-badge';
        loadingBadge.style.cssText = 'display:inline-flex;align-items:center;gap:6px;background:#FFF7ED;color:#EA580C;border:1px solid #FDBA74;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;margin-top:6px;';
        loadingBadge.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Verifying OCR &amp; UTR...';
        el.appendChild(loadingBadge);
    }

    try {
        const res = await fetch(`${API_BASE}/messages/${chatId}/payment-proof`, {
            method: 'POST',
            headers: { ...getAuthHeader(), 'Content-Type': 'application/json' }
        });
        const data = await res.json();
        if (loadingBadge) loadingBadge.remove();
        if (el) el.style.opacity = '1';

        if (res.ok && data.success) {
            if (el) {
                el.dataset.paymentProof = '1';
                el.style.border = '2.5px solid #f97316';
                el.style.background = '#fff7ed';
                if (!el.querySelector('.payment-proof-badge')) {
                    const badge = document.createElement('div');
                    badge.className = 'payment-proof-badge';
                    badge.style.cssText = 'display:inline-block;background:#16a34a;color:#fff;font-size:10px;font-weight:800;padding:2px 8px;border-radius:6px;margin-top:4px;';
                    badge.textContent = '✓ Verified';
                    el.appendChild(badge);
                }
            }
            if (typeof showToast === 'function') {
                showToast(`Payment Proof saved! UTR: ${data.utr_number || 'N/A'} • ₹${data.amount || 0}`, 'success');
            } else {
                alert(`Payment Proof saved!\nUTR: ${data.utr_number || 'Not detected'}\nAmount: ₹${data.amount || 0}`);
            }
        } else {
            if (typeof showToast === 'function') {
                showToast(data.message || 'Failed to mark as payment proof', 'error');
            } else {
                alert(data.message || 'Failed to mark as payment proof');
            }
        }
    } catch (e) {
        if (loadingBadge) loadingBadge.remove();
        if (el) el.style.opacity = '1';
        if (typeof showToast === 'function') {
            showToast('Error marking payment proof: ' + e.message, 'error');
        } else {
            alert('Error marking payment proof: ' + e.message);
        }
    } finally {
        _markingProofIds.delete(chatId);
    }
}

async function unmarkAsPaymentProof(chatId) {
    try {
        const res = await fetch(`${API_BASE}/messages/${chatId}/payment-proof`, {
            method: 'DELETE',
            headers: getAuthHeader()
        });
        const data = await res.json();
        if (res.ok && data.success) {
            const el = document.getElementById(`msg-${chatId}`);
            if (el) {
                delete el.dataset.paymentProof;
                el.style.border = '';
                el.style.background = '';
                const badge = el.querySelector('.payment-proof-badge');
                if (badge) badge.remove();
            }
            alert('Payment Proof unmarked.');
        } else {
            alert(data.message || 'Failed to unmark payment proof');
        }
    } catch (e) {
        alert('Error unmarking payment proof: ' + e.message);
    }
}

async function deleteMessage(chatId) {
    if (!confirm('Are you sure you want to delete this message?')) return;

    try {
        const response = await fetch(`${API_BASE}/message/${chatId}`, {
            method: 'DELETE',
            headers: getAuthHeader()
        });

        if (response.ok) {
            const msgEl = document.getElementById(`msg-${chatId}`);
            if (msgEl) {
                msgEl.style.transform = 'scale(0.8)';
                msgEl.style.opacity = '0';
                setTimeout(() => msgEl.remove(), 300);
            }
        } else {
            const data = await response.json();
            alert('Failed to delete message: ' + (data.error || 'Unknown error'));
        }
    } catch (err) {
        console.error('Delete error:', err);
        alert('Error deleting message');
    }
}

// Fullscreen Image Functions
window.openFullscreen = function (url) {
    const modal = document.getElementById('fullscreenModal');
    const modalImg = document.getElementById('fullscreenImage');
    if (modal && modalImg) {
        modalImg.src = url;
        modal.style.display = 'flex';
    }
}

window.closeFullscreen = function () {
    const modal = document.getElementById('fullscreenModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

// Close fullscreen on Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeFullscreen();
});

let replyingToMessage = null;
let forwardingMessageId = null;

window.scrollToMessage = function (chatId) {
    const el = document.getElementById(`msg-${chatId}`);
    if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('highlight-flash');
        setTimeout(() => {
            el.classList.remove('highlight-flash');
        }, 2000);
    } else {
        window.showAlert('Info', 'Message not loaded in view history', 'info');
    }
};

window.replyToMessage = function (chatId) {
    closeAllContextMenus();
    const msg = currentHistory.find(m => m.chat_id === chatId);
    if (!msg) return;

    replyingToMessage = msg;
    const container = document.getElementById('reply-preview-container');
    const senderEl = document.getElementById('reply-preview-sender');
    const bodyEl = document.getElementById('reply-preview-body');

    if (container && senderEl && bodyEl) {
        const senderName = msg.direction === 'incoming' ? 'Customer' : (msg.sender_name || 'Agent');
        let previewText = msg.body;
        if (!previewText) {
            if (msg.mime_type && msg.mime_type.startsWith('image')) previewText = '📷 Photo';
            else if (msg.mime_type && msg.mime_type.startsWith('video')) previewText = '🎥 Video';
            else if (msg.mime_type && msg.mime_type.startsWith('audio')) previewText = '🎵 Audio';
            else if (msg.mime_type) previewText = '📎 Document';
            else previewText = 'Attachment';
        }
        senderEl.innerText = senderName;
        bodyEl.innerText = previewText;
        container.style.display = 'flex';
        container.classList.remove('hidden');

        if (messageInputEl) messageInputEl.focus();
    }
};

window.clearReplyPreview = function () {
    replyingToMessage = null;
    const container = document.getElementById('reply-preview-container');
    if (container) {
        container.style.display = 'none';
        container.classList.add('hidden');
    }
};

window.copyMessageText = function (chatId) {
    closeAllContextMenus();
    const msg = currentHistory.find(m => m.chat_id === chatId);
    if (!msg || !msg.body) {
        window.showAlert('Error', 'No text to copy', 'error');
        return;
    }

    navigator.clipboard.writeText(msg.body).then(() => {
        window.showAlert('Copied', 'Message text copied to clipboard', 'success');
    }).catch(err => {
        console.error('Copy failed:', err);
        window.showAlert('Error', 'Failed to copy text', 'error');
    });
};

window.downloadMessageMedia = async function (chatId, mimeType) {
    closeAllContextMenus();
    try {
        const url = `${API_BASE}/media/${chatId}?token=${localStorage.getItem('token')}`;
        const extension = mimeType ? mimeType.split('/')[1] : 'bin';
        const filename = `whatsapp-media-${chatId}.${extension}`;

        const response = await fetch(url);
        if (!response.ok) throw new Error('Download request failed');
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
    } catch (err) {
        console.error('Download failed:', err);
        window.open(`${API_BASE}/media/${chatId}?token=${localStorage.getItem('token')}`, '_blank');
    }
};

window.forwardMessage = function (chatId) {
    closeAllContextMenus();
    forwardingMessageId = chatId;
    
    // Bind listeners
    if (typeof window.initForwardAndReplyEvents === 'function') {
        window.initForwardAndReplyEvents();
    }

    const modal = document.getElementById('forward-modal');
    if (modal) {
        const searchInput = document.getElementById('forward-contact-search');
        if (searchInput) searchInput.value = '';
        
        populateForwardContacts();
        
        modal.classList.remove('hidden');
        modal.classList.add('active');
        document.body.classList.add('modal-open');
    }
};

window.populateForwardContacts = function (filter = '') {
    const container = document.getElementById('forward-contacts-container');
    if (!container) return;
    container.innerHTML = '';

    const searchFiltered = allCustomers.filter(c => {
        const name = (c.customer_name || '').toLowerCase();
        const phone = (c.phone || '').toLowerCase();
        const term = filter.toLowerCase();
        return name.includes(term) || phone.includes(term);
    });

    if (searchFiltered.length === 0) {
        container.innerHTML = '<div style="padding: 15px; text-align: center; color: var(--whatsapp-secondary); font-size: 0.9rem;">No contacts found</div>';
        return;
    }

    searchFiltered.forEach(c => {
        const displayName = c.customer_name || c.phone;
        const initials = getInitials(c.customer_name);
        const avatarBg = getAvatarStyle(c.phone);

        const contactItem = document.createElement('div');
        contactItem.style.cssText = 'display: flex; align-items: center; gap: 12px; padding: 8px 12px; cursor: pointer; border-radius: 6px; transition: background 0.2s;';
        contactItem.onmouseover = function() { this.style.backgroundColor = 'var(--whatsapp-header)'; };
        contactItem.onmouseout = function() { this.style.backgroundColor = 'transparent'; };

        contactItem.innerHTML = `
            <input type="checkbox" class="forward-checkbox" data-phone="${c.phone}" style="width: 18px; height: 18px; cursor: pointer; accent-color: var(--whatsapp-green);">
            <div class="avatar" style="width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; color: white; background-color: ${avatarBg}; font-size: 0.85rem;">${initials}</div>
            <div style="flex: 1; overflow: hidden;">
                <div style="font-weight: 600; font-size: 0.9rem; color: var(--whatsapp-text); text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">${displayName}</div>
                <div style="font-size: 0.75rem; color: var(--whatsapp-secondary);">${c.phone}</div>
            </div>
        `;

        contactItem.onclick = (e) => {
            if (e.target.tagName !== 'INPUT') {
                const cb = contactItem.querySelector('.forward-checkbox');
                if (cb) {
                    cb.checked = !cb.checked;
                    updateForwardButtonState();
                }
            } else {
                updateForwardButtonState();
            }
        };

        container.appendChild(contactItem);
    });

    updateForwardButtonState();
};

window.updateForwardButtonState = function () {
    const btn = document.getElementById('confirm-forward-btn');
    if (!btn) return;
    
    const checkboxes = document.querySelectorAll('.forward-checkbox:checked');
    btn.disabled = checkboxes.length === 0;
    btn.style.cursor = checkboxes.length === 0 ? 'not-allowed' : 'pointer';
    btn.style.opacity = checkboxes.length === 0 ? '0.6' : '1';
};

window.closeForwardModal = function () {
    const modal = document.getElementById('forward-modal');
    if (modal) {
        modal.classList.remove('active');
        modal.classList.add('hidden');
        document.body.classList.remove('modal-open');
    }
    forwardingMessageId = null;
};

window.showContextMenu = function (event, chatId) {
    event.preventDefault();
    event.stopPropagation();

    closeAllContextMenus();

    const msg = currentHistory.find(m => m.chat_id === chatId);
    if (!msg) return;

    const menu = document.createElement('div');
    menu.className = 'whatsapp-context-menu';
    menu.id = 'whatsapp-msg-context-menu';

    const effectiveMimeType = msg.mime_type || (msg.message_type === 'image' ? 'image/jpeg' : (msg.message_type === 'video' ? 'video/mp4' : ((msg.message_type === 'audio' || msg.message_type === 'voice') ? 'audio/mpeg' : (msg.message_type === 'document' ? 'application/octet-stream' : null))));
    const isMedia = !!effectiveMimeType;
    const canReact = !!(msg.message_id && String(msg.message_id).startsWith('wamid.'));
    const quickEmojis = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
    const reactionBarHtml = canReact ? `
        <div class="context-reaction-bar">
            ${quickEmojis.map(em => `<button type="button" class="context-reaction-btn ${msg.reaction === em ? 'active' : ''}" onclick="reactToMessage(${chatId}, '${em}')" title="React ${em}">${em}</button>`).join('')}
            ${msg.reaction ? `<button type="button" class="context-reaction-btn remove" onclick="reactToMessage(${chatId}, '')" title="Remove reaction">✕</button>` : ''}
        </div>
    ` : '';

    menu.innerHTML = `
        ${reactionBarHtml}
        <div class="context-menu-item" onclick="replyToMessage(${chatId})">
            <i class="fas fa-reply"></i> Reply
        </div>
        <div class="context-menu-item" onclick="copyMessageText(${chatId})">
            <i class="fas fa-copy"></i> Copy
        </div>
        ${isMedia ? (() => {
            const msgEl = document.getElementById(`msg-${chatId}`);
            const isMarked = Boolean(msgEl && (msgEl.dataset.paymentProof === '1' || msgEl.querySelector('.payment-proof-badge')));
            return isMarked ? `
        <div class="context-menu-item" style="color:#dc2626;" onclick="unmarkAsPaymentProof(${chatId})">
            <i class="fas fa-times-circle" style="color:#dc2626;"></i> Unmark Payment Proof
        </div>
        <div class="context-menu-item" onclick="downloadMessageMedia(${chatId}, '${effectiveMimeType || ''}')">
            <i class="fas fa-download"></i> Download
        </div>
        ` : `
        <div class="context-menu-item" style="color:#ea580c;" onclick="markAsPaymentProof(${chatId})">
            <i class="fas fa-receipt" style="color:#ea580c;"></i> Mark as Payment Proof
        </div>
        <div class="context-menu-item" onclick="downloadMessageMedia(${chatId}, '${effectiveMimeType || ''}')">
            <i class="fas fa-download"></i> Download
        </div>
        `;
        })() : ''}
        <div class="context-menu-item" onclick="forwardMessage(${chatId})">
            <i class="fas fa-share"></i> Forward
        </div>
        <div class="context-menu-item delete-item" onclick="deleteMessage(${chatId})">
            <i class="fas fa-trash-alt"></i> Delete
        </div>
    `;

    document.body.appendChild(menu);

    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 160;
    const menuHeight = 180;
    
    let left = rect.left;
    if (left + menuWidth > window.innerWidth) {
        left = rect.right - menuWidth;
    }
    let top = rect.bottom + window.scrollY + 5;
    if (top + menuHeight > window.innerHeight + window.scrollY) {
        top = rect.top + window.scrollY - menuHeight - 5;
    }

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;

    menu.onclick = (e) => e.stopPropagation();

    setTimeout(() => {
        document.addEventListener('click', closeAllContextMenus);
    }, 0);
};

window.reactToMessage = async function (chatId, emoji) {
    closeAllContextMenus();
    if (!activeCustomer || !activeCustomer.phone) return;
    const msg = currentHistory.find(m => m.chat_id === chatId);
    if (!msg) return;

    const prevReaction = msg.reaction || null;
    const nextReaction = (emoji && emoji === prevReaction) ? '' : (emoji || '');
    msg.reaction = nextReaction || null;
    renderMessages(currentHistory, false, false);

    try {
        const response = await fetch(`${API_BASE}/react`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...getAuthHeader()
            },
            body: JSON.stringify({
                chatId,
                phone: activeCustomer.phone,
                emoji: nextReaction
            })
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || 'Failed to send reaction');
        }
    } catch (err) {
        console.error('reactToMessage error:', err);
        msg.reaction = prevReaction;
        renderMessages(currentHistory, false, false);
        alert(err.message || 'Failed to send reaction');
    }
};

window.closeAllContextMenus = function () {
    const existingMsgMenu = document.getElementById('whatsapp-msg-context-menu');
    if (existingMsgMenu) {
        existingMsgMenu.remove();
    }
    const existingCustMenu = document.getElementById('whatsapp-customer-context-menu');
    if (existingCustMenu) {
        existingCustMenu.remove();
    }
    document.removeEventListener('click', closeAllContextMenus);
};

window.initForwardAndReplyEvents = function () {
    const closeBtn = document.getElementById('close-forward-modal-btn');
    const cancelBtn = document.getElementById('cancel-forward-btn');
    const searchInput = document.getElementById('forward-contact-search');
    const confirmBtn = document.getElementById('confirm-forward-btn');
    const closeReplyBtn = document.getElementById('reply-preview-close');

    if (closeBtn) closeBtn.onclick = closeForwardModal;
    if (cancelBtn) cancelBtn.onclick = closeForwardModal;
    if (closeReplyBtn) closeReplyBtn.onclick = clearReplyPreview;

    if (searchInput) {
        const newSearchInput = searchInput.cloneNode(true);
        searchInput.parentNode.replaceChild(newSearchInput, searchInput);
        newSearchInput.addEventListener('input', (e) => {
            populateForwardContacts(e.target.value);
        });
    }

    if (confirmBtn) {
        const newConfirmBtn = confirmBtn.cloneNode(true);
        confirmBtn.parentNode.replaceChild(newConfirmBtn, confirmBtn);
        newConfirmBtn.onclick = async () => {
            const checkboxes = document.querySelectorAll('.forward-checkbox:checked');
            if (checkboxes.length === 0 || !forwardingMessageId) return;

            const msgToForward = currentHistory.find(m => m.chat_id === forwardingMessageId);
            if (!msgToForward) {
                closeForwardModal();
                return;
            }

            newConfirmBtn.disabled = true;
            newConfirmBtn.innerText = 'Forwarding...';

            const phones = Array.from(checkboxes).map(cb => cb.dataset.phone);
            let successCount = 0;

            const effectiveMimeType = msgToForward.mime_type || (msgToForward.message_type === 'image' ? 'image/jpeg' : (msgToForward.message_type === 'video' ? 'video/mp4' : ((msgToForward.message_type === 'audio' || msgToForward.message_type === 'voice') ? 'audio/mpeg' : (msgToForward.message_type === 'document' ? 'application/octet-stream' : null))));
            const mediaUrl = msgToForward.media_url || (effectiveMimeType ? `${API_BASE}/media/${msgToForward.chat_id}?token=${localStorage.getItem('token')}` : null);

            for (const phone of phones) {
                try {
                    const payload = {
                        phone: phone,
                        is_forwarded: 1
                    };
                    if (mediaUrl) {
                        payload.mediaData = mediaUrl;
                        payload.mimeType = effectiveMimeType;
                        payload.message = msgToForward.body || '';
                    } else {
                        payload.message = msgToForward.body || '';
                    }

                    const res = await fetch(`${API_BASE}/send`, {
                        method: 'POST',
                        headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    });

                    if (res.ok) successCount++;
                } catch (err) {
                    console.error(`Forward to ${phone} failed:`, err);
                }
            }

            window.showAlert('Forwarded', `Message forwarded to ${successCount} contact(s).`, 'success');
            closeForwardModal();

            if (activeCustomer && phones.includes(activeCustomer.phone)) {
                loadChatHistory(activeCustomer.phone);
            }
        };
    }
};

window.deleteMessage = function (chatId) {
    closeAllContextMenus();
    const numChatId = Number(chatId);

    let modal = document.getElementById('delete-message-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'delete-message-modal';
        modal.innerHTML = `
            <div style="background: #1f2c34; color: #e9edef; border-radius: 14px; padding: 24px; max-width: 380px; width: 90%; box-shadow: 0 16px 48px rgba(0,0,0,0.7); border: 1px solid rgba(255,255,255,0.12); font-family: system-ui, -apple-system, sans-serif;">
                <h3 style="margin: 0 0 10px 0; font-size: 1.15rem; color: #f1f5f9; display: flex; align-items: center; gap: 10px; font-weight: 600;">
                    <i class="fas fa-trash-alt" style="color: #ef4444; font-size: 1.15rem;"></i> Delete message?
                </h3>
                <p style="font-size: 0.9rem; color: #94a3b8; margin: 0 0 20px 0; line-height: 1.5;">
                    Select an option below to delete this message:
                </p>
                <div style="display: flex; flex-direction: column; gap: 10px;">
                    <button id="btn-delete-everyone" style="background: #dc2626; color: white; border: none; padding: 12px 16px; border-radius: 8px; font-weight: 600; font-size: 0.9rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; transition: background 0.2s;">
                        <i class="fas fa-users"></i> Delete for Everyone
                    </button>
                    <button id="btn-delete-me" style="background: #334155; color: #f1f5f9; border: none; padding: 12px 16px; border-radius: 8px; font-weight: 600; font-size: 0.9rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; transition: background 0.2s;">
                        <i class="fas fa-user-slash"></i> Delete for Me
                    </button>
                    <button id="btn-delete-cancel" style="background: transparent; color: #94a3b8; border: 1px solid #475569; padding: 10px 16px; border-radius: 8px; font-weight: 500; font-size: 0.88rem; cursor: pointer; margin-top: 4px;">
                        Cancel
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    modal.style.cssText = 'position: fixed !important; inset: 0 !important; background: rgba(0,0,0,0.65) !important; display: flex !important; align-items: center !important; justify-content: center !important; z-index: 999999 !important; backdrop-filter: blur(4px) !important; opacity: 1 !important; pointer-events: auto !important;';

    const btnEveryone = modal.querySelector('#btn-delete-everyone');
    const btnMe = modal.querySelector('#btn-delete-me');
    const btnCancel = modal.querySelector('#btn-delete-cancel');

    const closeModal = () => {
        modal.style.display = 'none';
        modal.style.opacity = '0';
        modal.style.pointerEvents = 'none';
        document.body.classList.remove('modal-open');
    };

    btnCancel.onclick = closeModal;
    modal.onclick = (e) => {
        if (e.target === modal) closeModal();
    };

    const executeDelete = async (deleteType) => {
        closeModal();
        try {
            const response = await fetch(`${API_BASE}/message/${chatId}?deleteType=${deleteType}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });

            if (!response.ok) throw new Error('Delete request failed');

            const msgEl = document.getElementById(`msg-${chatId}`);
            if (msgEl) {
                msgEl.style.transition = 'all 0.25s ease';
                msgEl.style.opacity = '0';
                msgEl.style.transform = 'scale(0.9)';
                setTimeout(() => msgEl.remove(), 250);
            }

            currentHistory = currentHistory.filter(m => Number(m.chat_id) !== numChatId);
            if (activeCustomer) {
                chatHistoryCache.set(activeCustomer.phone, currentHistory);
                saveCacheToSession();
            }

            const alertText = deleteType === 'for_everyone' ? 'Message deleted for everyone' : 'Message deleted for me';
            window.showAlert('Success', alertText, 'success');
        } catch (err) {
            console.error('Delete message error:', err);
            window.showAlert('Error', 'Failed to delete message', 'error');
        }
    };

    btnEveryone.onclick = () => executeDelete('for_everyone');
    btnMe.onclick = () => executeDelete('for_me');

    document.body.classList.add('modal-open');
};

function isRawFileName(str) {
    if (!str || typeof str !== 'string') return true;
    const trimmed = str.trim();
    if (!trimmed || trimmed === 'Sent a image' || trimmed === 'Sent a video' || trimmed === 'Sent a audio' || trimmed === 'Sent a document') return true;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return true;
    if (/\.(jpg|jpeg|png|gif|webp|mp4|3gp|mov|pdf|doc|docx|mp3|ogg|m4a|aac)$/i.test(trimmed)) return true;
    return false;
}

let displayedHistoryLimit = 40;
let isScrollLoadingHistory = false;

function updateCustomerItemSnippet(phone, messageText, senderType = 'admin', status = 'sent') {
    const item = customerListEl ? customerListEl.querySelector(`.customer-item[data-phone="${phone}"]`) : null;
    if (item) {
        const snippetEl = item.querySelector('.last-message-snippet');
        const timeEl = item.querySelector('.customer-time');
        if (snippetEl) {
            let tickHtml = '';
            if (senderType === 'admin') {
                tickHtml = WhatsAppStatusIcon(status, '', 'margin-right: 4px;');
            }
            snippetEl.innerHTML = `${tickHtml}${messageText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}`;
        }
        if (timeEl) {
            timeEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
    }
}

window.playVideoMessage = function(containerEl, mediaUrl, mimeType) {
    if (!containerEl) return;
    const typeAttr = mimeType === 'video' ? 'video/mp4' : mimeType;
    containerEl.outerHTML = `
        <div class="message-media" style="border-radius: 8px; overflow: hidden; min-width: 280px; width: 300px; max-width: 100%;">
            <video controls autoplay style="max-width: 100%; width: 100%; border-radius: 8px; display: block;">
                <source src="${mediaUrl}" type="${typeAttr}">
                Your browser does not support video.
            </video>
        </div>
    `;
};

function createSingleMessageElement(msg, history = []) {
    const msgDate = new Date(msg.timestamp);
    const msgEl = document.createElement('div');
    msgEl.className = `message message-${msg.direction}`;
    msgEl.id = `msg-${msg.chat_id}`;

    let replyHtml = '';
    if (msg.reply_to_chat_id) {
        const repliedMsg = (history || []).find(m => m.chat_id === msg.reply_to_chat_id);
        if (repliedMsg) {
            const senderName = repliedMsg.direction === 'incoming' ? 'Customer' : (repliedMsg.sender_name || 'Agent');
            let textPreview = repliedMsg.body;
            if (!textPreview) {
                if (repliedMsg.mime_type && repliedMsg.mime_type.startsWith('image')) textPreview = '📷 Photo';
                else if (repliedMsg.mime_type && repliedMsg.mime_type.startsWith('video')) textPreview = '🎥 Video';
                else if (repliedMsg.mime_type && repliedMsg.mime_type.startsWith('audio')) textPreview = '🎵 Audio';
                else if (repliedMsg.mime_type) textPreview = '📎 Document';
                else textPreview = 'Attachment';
            }
            replyHtml = `
                <div class="message-reply-preview" onclick="scrollToMessage(${msg.reply_to_chat_id})">
                    <div class="reply-sender">${senderName}</div>
                    <div class="reply-body">${textPreview}</div>
                </div>
            `;
        }
    }

    let forwardedHtml = '';
    if (msg.is_forwarded) {
        forwardedHtml = `
            <div class="message-forwarded">
                <i class="fas fa-share"></i> Forwarded
            </div>
        `;
    }

    let contentHtml = '';

    // Add Down-Arrow Context Menu Action
    const actionsHtml = `<div class="message-actions" onclick="showContextMenu(event, ${msg.chat_id})" title="Message Options">
        <i class="fas fa-chevron-down"></i>
    </div>`;

    const effectiveMimeType = msg.mime_type || (msg.message_type === 'image' ? 'image/jpeg' : (msg.message_type === 'video' ? 'video/mp4' : ((msg.message_type === 'audio' || msg.message_type === 'voice') ? 'audio/mpeg' : (msg.message_type === 'document' ? 'application/octet-stream' : null))));

    const hasMedia = !!(msg.media_url || msg.media_data);

    const isLocation = msg.message_type === 'location' || (msg.body && (msg.body.startsWith('Media/Other type: location') || msg.body.includes('maps.google.com') || msg.body.includes('maps.app.goo.gl') || msg.body.includes('goo.gl/maps')));
    const isReactionMsg = msg.message_type === 'reaction' || (msg.body && (msg.body === 'Media/Other type: reaction' || msg.body.startsWith('Reacted ') || msg.body.includes('type: reaction')));

    if (isLocation) {
        let mapsUrl = msg.media_url || '';
        if (!mapsUrl && msg.body) {
            const urlMatch = msg.body.match(/https?:\/\/[^\s]+(?:maps\.google\.com|maps\.app\.goo\.gl|goo\.gl\/maps)[^\s]*/i) || msg.body.match(/https?:\/\/[^\s]+/i);
            if (urlMatch) mapsUrl = urlMatch[0];
        }
        let coordsText = '';
        const coordsMatch = (String(msg.body || '') + ' ' + String(mapsUrl || '')).match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
        if (coordsMatch) {
            coordsText = `${coordsMatch[1]}, ${coordsMatch[2]}`;
            if (!mapsUrl) {
                mapsUrl = `https://maps.google.com/?q=${coordsMatch[1]},${coordsMatch[2]}`;
            }
        }
        if (!mapsUrl) {
            mapsUrl = 'https://maps.google.com';
        }

        let locTitle = 'Shared Location';
        let locAddress = '';
        if (msg.body && !msg.body.startsWith('Media/Other') && !msg.body.startsWith('http')) {
            const lines = msg.body.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('http'));
            if (lines.length > 0) {
                locTitle = lines[0].replace(/^📍\s*/, '') || 'Shared Location';
                if (lines.length > 1) {
                    locAddress = lines.slice(1).join(', ');
                }
            }
        } else {
            locAddress = 'Click below to view this location on Google Maps';
        }

        msgEl.classList.add('has-location');
        contentHtml = `
            <div class="whatsapp-location-card">
                <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer" class="location-map-banner" title="Open in Google Maps">
                    <div class="location-pin-wrapper">
                        <i class="fa-solid fa-location-dot location-pin-icon"></i>
                        <div class="location-pin-shadow"></div>
                    </div>
                    <span class="location-live-tag"><i class="fa-solid fa-location-arrow"></i> Shared Location</span>
                </a>
                <div class="location-card-content">
                    <div class="location-card-title">
                        <i class="fa-solid fa-map-pin" style="color: #ea4335; font-size: 0.85rem;"></i>
                        <span>${escapeHtml(locTitle)}</span>
                    </div>
                    ${locAddress ? `<div class="location-card-address">${escapeHtml(locAddress)}</div>` : ''}
                    ${coordsText ? `<div class="location-card-coords"><i class="fa-solid fa-compass"></i> ${escapeHtml(coordsText)}</div>` : ''}
                    <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer" class="location-map-btn">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i> Open in Google Maps
                    </a>
                </div>
            </div>
        `;
    } else if (isReactionMsg) {
        let reactionEmoji = msg.reaction || '';
        if (!reactionEmoji && msg.body) {
            const m = msg.body.match(/Reacted\s+([^\s]+)/) || msg.body.match(/(\p{Extended_Pictographic})/u);
            if (m) reactionEmoji = m[1];
        }
        if (!reactionEmoji) reactionEmoji = '👍';

        msgEl.classList.add('is-reaction');
        contentHtml = `
            <div class="message-reaction-card">
                <span class="message-reaction-emoji">${reactionEmoji}</span>
                <div class="message-reaction-text">
                    <span class="message-reaction-title">Reacted ${reactionEmoji}</span>
                    <span class="message-reaction-subtext"><i class="fa-regular fa-face-smile"></i> WhatsApp Reaction</span>
                </div>
            </div>
        `;
    } else if (effectiveMimeType && hasMedia) {
        let rawUrl = msg.media_url || '';
        let mediaUrl = '';
        if (rawUrl) {
            mediaUrl = typeof window.resolveMediaUrl === 'function' ? window.resolveMediaUrl(rawUrl) : rawUrl;
        } else {
            mediaUrl = `${API_BASE}/media/${msg.chat_id}?token=${localStorage.getItem('token')}`;
        }

        if (effectiveMimeType.startsWith('image')) {
            msgEl.classList.add('has-media');
            contentHtml = `
                <div class="message-media" onclick="openFullscreen('${mediaUrl}')" style="min-height: 180px; width: 300px; max-width: 100%; aspect-ratio: 4/3; background: #111b21; border-radius: 8px; overflow: hidden; position: relative; cursor: pointer;">
                    <img src="${mediaUrl}" alt="Attachment" loading="lazy" decoding="async" style="width: 100%; height: 100%; object-fit: cover; display: block;"
                         onerror="this.onerror=null; this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22150%22 viewBox=%220 0 200 150%22%3E%3Crect width=%22200%22 height=%22150%22 fill=%22%23202c33%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 fill=%22%238696a0%22 font-family=%22sans-serif%22 font-size=%2214%22%3EImage Unavailable%3C/text%3E%3C/svg%3E';">
                    ${msg.body && !isRawFileName(msg.body) ? `<div class="message-content" style="position: absolute; bottom: 0; left: 0; right: 0; background: linear-gradient(transparent, rgba(0,0,0,0.85)); color: white; padding: 14px 10px 6px 10px; font-size: 0.85rem; z-index: 2;">${msg.body}</div>` : ''}
                </div>`;
        } else if (effectiveMimeType.startsWith('video')) {
            msgEl.classList.add('has-media');
            const typeAttr = effectiveMimeType === 'video' ? 'video/mp4' : effectiveMimeType;
            contentHtml = `
                <div class="message-media video-preview-card" 
                     onclick="window.playVideoMessage(this, '${mediaUrl}', '${typeAttr}')"
                     style="position: relative; min-width: 280px; width: 300px; max-width: 100%; aspect-ratio: 16/9; background: #111b21; border-radius: 8px; overflow: hidden; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,0.3);">
                    <video preload="metadata" style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.75; pointer-events: none;">
                        <source src="${mediaUrl}#t=0.1" type="${typeAttr}">
                    </video>
                    <div class="video-play-overlay" style="position: absolute; inset: 0; background: rgba(0,0,0,0.35); display: flex; flex-direction: column; align-items: center; justify-content: center; transition: background 0.2s;">
                        <div style="width: 52px; height: 52px; border-radius: 50%; background: rgba(18, 140, 126, 0.95); display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(0,0,0,0.4); transition: transform 0.2s;">
                            <i class="fas fa-play" style="color: white; font-size: 1.3rem; margin-left: 3px;"></i>
                        </div>
                        <span style="margin-top: 8px; color: white; font-size: 0.78rem; font-weight: 600; text-shadow: 0 1px 3px rgba(0,0,0,0.8); background: rgba(0,0,0,0.5); padding: 3px 10px; border-radius: 12px;"><i class="fas fa-video" style="margin-right: 4px;"></i> Click to Play Video</span>
                    </div>
                    ${msg.body && !isRawFileName(msg.body) ? `<div class="message-content" style="position: absolute; bottom: 0; left: 0; right: 0; background: linear-gradient(transparent, rgba(0,0,0,0.85)); color: white; padding: 14px 10px 6px 10px; font-size: 0.85rem; z-index: 2;">${msg.body}</div>` : ''}
                </div>`;
        } else if (effectiveMimeType.startsWith('audio')) {
            contentHtml = `
                <div class="message-media" style="padding: 4px 0; background: transparent; border-radius: 8px; min-width: 250px; width: 100%;">
                    <audio controls style="width: 100%; height: 38px; display: block; outline: none; border-radius: 20px;">
                        <source src="${mediaUrl}" type="${effectiveMimeType === 'audio' || effectiveMimeType === 'voice' ? 'audio/mpeg' : effectiveMimeType}">
                    </audio>
                </div>`;
        } else {
            contentHtml = `
                <div class="message-media">
                    <a href="${mediaUrl}" target="_blank" class="file-attachment">
                        <i class="fas fa-file"></i>
                        <span>${msg.body || 'Attachment'}</span>
                    </a>
                </div>`;
        }
    } else {
        let displayText = msg.body || '';
        if (!displayText || displayText === 'Sent a image' || displayText === 'Sent a video' || displayText === 'Sent a audio' || displayText === 'Sent a document') {
            if (effectiveMimeType) {
                const typeLabel = effectiveMimeType.startsWith('image') ? '📷 Photo' : (effectiveMimeType.startsWith('video') ? '🎥 Video' : (effectiveMimeType.startsWith('audio') ? '🎵 Audio' : '📎 Document'));
                displayText = `<span style="font-style: italic; opacity: 0.7;">${typeLabel} (Media Unavailable)</span>`;
            } else {
                displayText = '(Empty message)';
            }
        } else if (displayText === 'Media/Other type: unsupported' || msg.message_type === 'unsupported') {
            displayText = `<span style="display: inline-flex; align-items: center; gap: 6px; font-style: italic; color: #667781;"><i class="fas fa-ban" style="font-size: 0.85rem; opacity: 0.75;"></i> Deleted or unsupported message (e.g. Poll)</span>`;
        } else {
            displayText = displayText.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
        }
        contentHtml = `<div class="message-content" style="white-space: pre-wrap; word-break: break-word; line-height: 1.45;">${displayText}</div>`;
    }

    let tickHtml = '';
    if (msg.direction === 'outgoing') {
        tickHtml = WhatsAppStatusIcon(msg.status || 'sent', msg.errorReason || '');
    }

    let senderTagHtml = '';
    if (msg.direction === 'outgoing') {
        const isBot = msg.sender_id == -1 || msg.sender_name === 'Chatbot' || msg.is_bot === true || msg.is_bot === 1;
        const isCampaign = (msg.sender_id == -2 || msg.sender_name === 'Campaign') && !isBot;
        if (isBot) {
            senderTagHtml = `<div class="message-sender" style="font-size: 0.72rem; font-weight: 700; color: #3b82f6; margin-bottom: 3px; display: flex; align-items: center; gap: 4px;"><i class="fas fa-robot" style="font-size: 0.75rem;"></i> Chatbot</div>`;
        } else if (isCampaign) {
            senderTagHtml = `<div class="message-sender" style="font-size: 0.72rem; font-weight: 700; color: #8b5cf6; margin-bottom: 3px; display: flex; align-items: center; gap: 4px;"><i class="fas fa-bullhorn" style="font-size: 0.75rem;"></i> Campaign</div>`;
        } else {
            const agentName = (msg.sender_name && msg.sender_name !== 'Staff') ? msg.sender_name : 'Agent';
            const qrSuffix = msg.quick_reply_name ? ` • <i class="fas fa-bolt" style="color: #eab308; font-size: 0.7rem;"></i> Quick Reply: /${msg.quick_reply_name}` : '';
            senderTagHtml = `<div class="message-sender" style="font-size: 0.72rem; font-weight: 700; color: #008069; margin-bottom: 3px; display: flex; align-items: center; gap: 4px;"><i class="fas fa-user-tie" style="font-size: 0.75rem;"></i> ${agentName}${qrSuffix}</div>`;
        }
    }

    let reactionBadgeHtml = '';
    if (msg.reaction && String(msg.reaction).trim() && !isReactionMsg) {
        const rawReactions = String(msg.reaction)
            .split(/[\s,]+/)
            .map(r => r.trim())
            .filter(Boolean);
        if (rawReactions.length > 0) {
            const countsMap = new Map();
            rawReactions.forEach(emoji => {
                countsMap.set(emoji, (countsMap.get(emoji) || 0) + 1);
            });
            msgEl.classList.add('has-reaction-badge');
            const pillsHtml = Array.from(countsMap.entries()).map(([emoji, count]) => `
                <span class="message-reaction-pill" title="Reacted: ${escapeHtml(emoji)} (${count})">
                    <span class="reaction-emoji">${escapeHtml(emoji)}</span>
                    <span class="reaction-count">${count}</span>
                </span>
            `).join('');
            reactionBadgeHtml = `<div class="message-reactions-row">${pillsHtml}</div>`;
        }
    }

    msgEl.innerHTML = `
        ${actionsHtml}
        ${senderTagHtml}
        ${forwardedHtml}
        ${replyHtml}
        ${contentHtml}
        ${reactionBadgeHtml}
        <div class="message-time">
            ${msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            ${tickHtml}
        </div>
    `;

    // Auto-scroll when images finish loading if view is near bottom or chat is being selected
    const imgs = msgEl.querySelectorAll('img');
    imgs.forEach(img => {
        const handleSnap = () => {
            if (!messageContainerEl) return;
            const distanceToBottom = messageContainerEl.scrollHeight - messageContainerEl.scrollTop - messageContainerEl.clientHeight;
            if (window._isSelectingCustomer || distanceToBottom < 500) {
                scrollToBottomInstant();
            }
        };
        if (img.complete) {
            requestAnimationFrame(handleSnap);
        } else {
            img.addEventListener('load', handleSnap);
            img.addEventListener('error', handleSnap);
        }
    });

    if (msg.is_payment_proof) {
        msgEl.dataset.paymentProof = '1';
        msgEl.style.border = '2.5px solid #f97316';
        msgEl.style.background = '#fff7ed';
        if (!msgEl.querySelector('.payment-proof-badge')) {
            const badge = document.createElement('div');
            badge.className = 'payment-proof-badge';
            badge.style.cssText = 'display:inline-block;background:#16a34a;color:#fff;font-size:10px;font-weight:800;padding:2px 8px;border-radius:6px;margin-top:4px;';
            badge.textContent = '✓ Verified';
            msgEl.appendChild(badge);
        }
    }
    return msgEl;
}

function updatePinnedPaymentProofBar(history) {
    if (!messageContainerEl || !messageContainerEl.parentElement) return;
    let bar = document.getElementById('pinned-payment-proof-bar');
    const pinnedProof = Array.isArray(history) ? [...history].reverse().find(m => m && m.is_payment_proof) : null;

    if (!pinnedProof) {
        if (bar) bar.style.display = 'none';
        return;
    }

    const vBtn = document.getElementById('btn-verify-payment');
    const rBtn = document.getElementById('btn-reject-payment');
    if (vBtn) vBtn.style.display = 'none';
    if (rBtn) rBtn.style.display = 'none';

    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'pinned-payment-proof-bar';
        bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:8px 16px;background:#FFF7ED;border-bottom:1px solid #FDBA74;cursor:pointer;z-index:10;font-size:13px;color:#9A3412;';
        messageContainerEl.parentElement.insertBefore(bar, messageContainerEl);
    }

    const amt = pinnedProof.payment_amount ? `₹${pinnedProof.payment_amount}` : 'Payment Proof';
    const utr = pinnedProof.utr_number ? ` • UTR: ${pinnedProof.utr_number}` : '';
    bar.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;font-weight:600;">
            <span>📌 Pinned Payment Proof</span>
            <span style="background:#16A34A;color:#fff;padding:2px 8px;border-radius:999px;font-size:11px;">${amt}${utr}</span>
        </div>
        <span style="font-size:12px;font-weight:600;color:#EA580C;">View <i class="fa-solid fa-arrow-down"></i></span>
    `;
    bar.style.display = 'flex';
    bar.onclick = () => {
        let target = document.getElementById(`msg-${pinnedProof.chat_id}`) ||
                     messageContainerEl.querySelector(`[data-chat-id="${pinnedProof.chat_id}"]`) ||
                     Array.from(messageContainerEl.querySelectorAll('.payment-proof-verified, [data-payment-proof="true"]')).pop();
        if (!target && Array.isArray(history) && history.length > displayedHistoryLimit) {
            displayedHistoryLimit = history.length;
            renderMessages(history, false, false);
            target = document.getElementById(`msg-${pinnedProof.chat_id}`) ||
                     Array.from(messageContainerEl.querySelectorAll('.payment-proof-verified, [data-payment-proof="true"]')).pop();
        }
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.style.transition = 'box-shadow 0.3s ease';
            target.style.boxShadow = '0 0 0 4px rgba(249, 115, 22, 0.5)';
            setTimeout(() => { target.style.boxShadow = ''; }, 1800);
        }
    };
}

function renderMessages(history, shouldResetLimit = true, forceScrollToBottom = false) {
    if (!messageContainerEl) return;
    updatePinnedPaymentProofBar(history);

    if (shouldResetLimit) {
        displayedHistoryLimit = 40;
    }

    const existingMessageCount = messageContainerEl.querySelectorAll('.message').length;

    // Determine if we should scroll to bottom after rendering
    const isAtBottom = messageContainerEl.scrollHeight - messageContainerEl.scrollTop - messageContainerEl.clientHeight < 250;
    const isFirstLoad = messageContainerEl.querySelector('.loading-spinner') !== null || messageContainerEl.innerHTML === '';

    // If new messages arrived while user was scrolled up, increment unread badge
    if (history.length > existingMessageCount && !isAtBottom && !isFirstLoad && shouldResetLimit) {
        const diff = history.length - existingMessageCount;
        scrollUnreadCount += diff;
        const scrollUnreadBadge = document.getElementById('scroll-unread-badge');
        if (scrollUnreadBadge) {
            scrollUnreadBadge.textContent = scrollUnreadCount;
            scrollUnreadBadge.classList.remove('hidden');
        }
    }

    const fragment = document.createDocumentFragment();

    const totalCount = history.length;
    const startIndex = Math.max(0, totalCount - displayedHistoryLimit);
    const visibleHistory = history.slice(startIndex);

    // Show subtle top loading status if earlier messages are being fetched via scroll up
    if (startIndex > 0) {
        const topIndicator = document.createElement('div');
        topIndicator.id = 'history-top-indicator';
        topIndicator.style.cssText = 'text-align: center; margin: 8px 0; user-select: none; opacity: 0.8;';
        topIndicator.innerHTML = isScrollLoadingHistory 
            ? `<span style="font-size: 0.75rem; color: #8696a0; display: inline-flex; align-items: center; gap: 6px;"><i class="fas fa-circle-notch fa-spin"></i> Loading earlier messages...</span>`
            : `<span style="font-size: 0.72rem; color: #8696a0; opacity: 0.65;">Scroll up for earlier messages</span>`;
        fragment.appendChild(topIndicator);
    }

    const visibleTargetIds = new Set(
        visibleHistory
            .filter(m => m.message_type !== 'reaction' && m.chat_id)
            .map(m => String(m.chat_id))
    );

    let lastDateStr = null;

    visibleHistory.forEach(msg => {
        const isReactionLog = msg.message_type === 'reaction' || (msg.body && (msg.body === 'Media/Other type: reaction' || msg.body.startsWith('Reacted ') || msg.body === 'Removed reaction' || msg.body.includes('type: reaction')));
        if (isReactionLog) {
            if (msg.body === 'Removed reaction') return;
            if (msg.reply_to_chat_id && visibleTargetIds.has(String(msg.reply_to_chat_id))) {
                return;
            }
        }

        const msgDate = new Date(msg.timestamp);

        // --- Date Divider Logic ---
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        let dateLabel = '';
        if (msgDate.toDateString() === today.toDateString()) {
            dateLabel = 'TODAY';
        } else if (msgDate.toDateString() === yesterday.toDateString()) {
            dateLabel = 'YESTERDAY';
        } else {
            dateLabel = msgDate.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
        }

        if (dateLabel !== lastDateStr) {
            const dateDivider = document.createElement('div');
            dateDivider.style.display = 'flex';
            dateDivider.style.justifyContent = 'center';
            dateDivider.style.margin = '15px 0';
            dateDivider.innerHTML = `<span style="background: var(--whatsapp-bg); color: var(--whatsapp-secondary); padding: 5px 12px; border-radius: 8px; font-size: 0.8rem; text-transform: uppercase;">${dateLabel}</span>`;
            fragment.appendChild(dateDivider);
            lastDateStr = dateLabel;
        }

        const msgEl = createSingleMessageElement(msg, history);
        fragment.appendChild(msgEl);
    });

    // Re-append active uploads for this phone
    if (activeCustomer) {
        activeUploads.forEach((upload, msgId) => {
            if (upload.phone === activeCustomer.phone) {
                fragment.appendChild(upload.element);
            }
        });
    }

    // Single DOM mutation update
    messageContainerEl.innerHTML = '';
    messageContainerEl.appendChild(fragment);
    if (window.lucide) {
        try { window.lucide.createIcons(); } catch (e) {}
    }

    if (forceScrollToBottom || shouldResetLimit || isFirstLoad || isAtBottom) {
        scrollToBottomInstant();
    }
}

function refocusMessageInput() {
    if (!messageInputEl) return;
    const doFocus = () => {
        if (!messageInputEl) return;
        try {
            messageInputEl.focus({ preventScroll: true });
            const len = messageInputEl.value.length;
            messageInputEl.setSelectionRange(len, len);
        } catch (e) {}
    };

    doFocus();
    requestAnimationFrame(doFocus);
    setTimeout(doFocus, 25);
    setTimeout(doFocus, 75);
    setTimeout(doFocus, 150);
    setTimeout(doFocus, 300);
    setTimeout(doFocus, 500);
}

function closeQuickRepliesPopover() {
    if (typeof quickRepliesPopover !== 'undefined' && quickRepliesPopover) {
        quickRepliesPopover.style.display = 'none';
        selectedQrIndex = -1;
    }
    refocusMessageInput();
}

async function handleSend() {
    const text = messageInputEl.value.trim();
    if (!text || !activeCustomer) return;
    messageInputEl.value = '';
    messageInputEl.style.height = 'auto';
    refocusMessageInput();

    const payload = { phone: activeCustomer.phone, message: text };
    if (replyingToMessage) {
        payload.reply_to_chat_id = replyingToMessage.chat_id;
    }
    clearReplyPreview();

    // Clear handoff state locally if customer was in handoff
    if (activeCustomer) {
        const wasHandoff = activeCustomer.status === 'human_needed' || activeCustomer.lead_status === 'human_needed' || activeCustomer.session_status === 'paused_for_human' || activeCustomer.needs_human;
        if (wasHandoff) {
            activeCustomer.status = activeCustomer.status === 'human_needed' ? 'assigned' : activeCustomer.status;
            activeCustomer.lead_status = activeCustomer.lead_status === 'human_needed' ? 'assigned' : activeCustomer.lead_status;
            activeCustomer.session_status = null;
            activeCustomer.needs_human = false;

            const matchingInList = allCustomers.find(c => c.phone === activeCustomer.phone);
            if (matchingInList) {
                matchingInList.status = activeCustomer.status;
                matchingInList.lead_status = activeCustomer.lead_status;
                matchingInList.session_status = null;
                matchingInList.needs_human = false;
            }

            const bannerEl = document.getElementById('handoff-action-banner');
            if (bannerEl) bannerEl.classList.add('hidden');

            updateHandoffCounts();
        }
    }

    // Instantly append temporary outgoing message to UI (0ms latency, zero DOM wipe!)
    const currentUser = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : {};
    const tempChatId = 'temp-' + Date.now();
    const tempMsg = {
        chat_id: tempChatId,
        direction: 'outgoing',
        sender_id: currentUser.id || currentUser.user_id || 1,
        sender_name: currentUser.name || 'Agent',
        message_type: 'text',
        body: text,
        timestamp: new Date().toISOString(),
        status: 'sending',
        reply_to_chat_id: payload.reply_to_chat_id || null,
        quick_reply_name: window.lastUsedQuickReplyName || null
    };
    window.lastUsedQuickReplyName = null;

    const msgEl = createSingleMessageElement(tempMsg, currentHistory || []);
    messageContainerEl.appendChild(msgEl);
    if (Array.isArray(currentHistory)) currentHistory.push(tempMsg);

    // Instant scroll to bottom (zero screen movement, no animation jitter)
    messageContainerEl.scrollTop = messageContainerEl.scrollHeight;

    // Update customer list snippet in-place
    updateCustomerItemSnippet(activeCustomer.phone, text, 'admin', 'sending');

    try {
        const response = await fetch(`${API_BASE}/send`, {
            method: 'POST',
            headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            const resData = await response.json().catch(() => ({}));
            if (resData.waMessageId) tempMsg.message_id = resData.waMessageId;
            tempMsg.status = resData.status || 'sent';
            const renderedMsgEl = document.getElementById(`msg-${tempChatId}`);
            if (renderedMsgEl) {
                const tickContainer = renderedMsgEl.querySelector('.message-time');
                if (tickContainer) {
                    const date = new Date(tempMsg.timestamp);
                    tickContainer.innerHTML = `${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ${WhatsAppStatusIcon(tempMsg.status)}`;
                }
            }
            updateCustomerItemSnippet(activeCustomer.phone, text, 'admin', tempMsg.status);
            if (parseInt(activeCustomer.unread_msg_count || 0) > 0) {
                activeCustomer.unread_msg_count = 0;
                if (typeof totalUnreadCount === 'number' && totalUnreadCount > 0) {
                    totalUnreadCount = Math.max(0, totalUnreadCount - 1);
                }
                const existing = (allCustomers || []).find(c => c.phone === activeCustomer.phone);
                if (existing) existing.unread_msg_count = 0;
                renderSidebarTabs();
                renderCustomerList();
            }
        } else {
            window.showAlert('Error', 'Failed to send message', 'error');
        }
    } catch (err) {
        console.error('Send error:', err);
    }
}

let activePreviewIdx = 0;

function renderMultiMediaPreview(idx = 0) {
    if (!selectedFiles.length) return;
    activePreviewIdx = Math.max(0, Math.min(idx, selectedFiles.length - 1));
    const file = selectedFiles[activePreviewIdx];
    const imgCont = document.getElementById('image-preview-container');
    const fileCont = document.getElementById('file-preview-container');

    if (file.type.startsWith('image/')) {
        previewImg.src = URL.createObjectURL(file);
        imgCont.classList.remove('hidden');
        fileCont.classList.add('hidden');
    } else {
        previewFileName.innerText = file.name;
        imgCont.classList.add('hidden');
        fileCont.classList.remove('hidden');
    }

    // Create or update WhatsApp-style bottom thumbnail strip
    let strip = document.getElementById('wa-multi-thumb-strip');
    if (!strip) {
        strip = document.createElement('div');
        strip.id = 'wa-multi-thumb-strip';
        strip.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;padding:10px 12px;overflow-x:auto;border-top:1px solid rgba(255,255,255,0.1);margin-top:8px;';
        const footer = document.querySelector('#media-preview-modal .modal-footer, #media-preview-modal .preview-footer') || previewCaption.parentElement;
        if (footer && footer.parentElement) {
            footer.parentElement.insertBefore(strip, footer.nextSibling);
        }
    }

    if (selectedFiles.length > 0) {
        strip.style.display = 'flex';
        strip.innerHTML = selectedFiles.map((f, i) => {
            const isActive = i === activePreviewIdx;
            const border = isActive ? '2px solid #25D366' : '1px solid rgba(255,255,255,0.25)';
            const url = URL.createObjectURL(f);
            if (f.type.startsWith('image/')) {
                return `<div onclick="window.selectPreviewThumb(${i})" style="width:48px;height:48px;border-radius:6px;overflow:hidden;border:${border};cursor:pointer;flex-shrink:0;position:relative;">
                    <img src="${url}" style="width:100%;height:100%;object-fit:cover;display:block;">
                </div>`;
            } else {
                return `<div onclick="window.selectPreviewThumb(${i})" style="width:48px;height:48px;border-radius:6px;border:${border};cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.08);color:#25D366;">
                    <i class="fas fa-file-alt"></i>
                </div>`;
            }
        }).join('') + `
            <button type="button" onclick="document.getElementById('media-input').click()" title="Add more files" style="width:48px;height:48px;border-radius:6px;border:1px dashed rgba(255,255,255,0.35);background:transparent;color:#e2e8f0;font-size:1.2rem;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;">+</button>
        `;
    } else {
        strip.style.display = 'none';
    }
}

window.selectPreviewThumb = function (i) {
    renderMultiMediaPreview(i);
};

function handleMediaSelect(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length || !activeCustomer) return;

    const validFiles = [];
    for (const file of files) {
        const fileSizeMB = file.size / (1024 * 1024);
        let maxLimit = 16;
        let typeLabel = 'File';

        if (file.type.startsWith('image/')) {
            maxLimit = 5;
            typeLabel = 'Image';
        } else if (file.type.startsWith('audio/')) {
            maxLimit = 16;
            typeLabel = 'Audio';
        } else if (file.type.startsWith('video/')) {
            maxLimit = 16;
            typeLabel = 'Video';
        } else {
            maxLimit = 100;
            typeLabel = 'Document';
        }

        if (fileSizeMB > maxLimit) {
            window.showAlert('Error', `${file.name}: ${typeLabel} is too large. Max limit is ${maxLimit}MB.`, 'error');
            continue;
        }
        validFiles.push(file);
    }

    if (!validFiles.length) {
        e.target.value = '';
        return;
    }

    // Append if modal is already open, otherwise replace
    if (mediaPreviewModal.classList.contains('active') && selectedFiles.length > 0) {
        selectedFiles = [...selectedFiles, ...validFiles];
    } else {
        selectedFiles = validFiles;
        previewCaption.value = '';
    }
    selectedFile = selectedFiles[0];

    renderMultiMediaPreview(0);
    mediaPreviewModal.classList.remove('hidden');
    mediaPreviewModal.classList.add('active');
    document.body.classList.add('modal-open');
    
    // Auto-focus caption input for immediate typing or sending
    setTimeout(() => {
        previewCaption.focus();
    }, 50);

    // Reset file input so same file can be selected again
    e.target.value = '';
}

// Event Listeners Initialization
function initEventListeners() {
    sendBtnEl.onpointerdown = (e) => e.preventDefault();
    sendBtnEl.onmousedown = (e) => e.preventDefault();
    sendBtnEl.onclick = handleSend;
    attachBtnEl.onclick = () => mediaInputEl.click();
    mediaInputEl.onchange = handleMediaSelect;
    mobileBackBtnEl.onclick = () => {
        appContainerEl.classList.remove('show-chat');
        activeCustomer = null;
        renderCustomerList();
    };
    messageInputEl.onkeydown = (e) => {
        if (typeof quickRepliesPopover !== 'undefined' && quickRepliesPopover && quickRepliesPopover.style.display === 'block') {
            const items = qrPopoverList ? qrPopoverList.querySelectorAll('.qr-popover-item') : [];
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (items.length > 0) {
                    selectedQrIndex = (selectedQrIndex + 1) % items.length;
                    updateQrPopoverSelection(items);
                }
                return;
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (items.length > 0) {
                    selectedQrIndex = (selectedQrIndex - 1 + items.length) % items.length;
                    updateQrPopoverSelection(items);
                }
                return;
            } else if (e.key === 'Enter' || e.key === 'Tab') {
                if (selectedQrIndex >= 0 && selectedQrIndex < items.length) {
                    e.preventDefault();
                    e.stopPropagation();
                    items[selectedQrIndex].click();
                    return;
                }
            } else if (e.key === 'Escape') {
                e.preventDefault();
                closeQuickRepliesPopover();
                return;
            }
        }
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    messageInputEl.addEventListener('input', function () {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight < 100 ? this.scrollHeight : 100) + 'px';
    });

    // Transfer Modal
    if (transferBtnEl) {
        if (isTelecallerUser) {
            transferBtnEl.style.setProperty('display', 'none', 'important');
        } else {
            transferBtnEl.onclick = () => {
                transferModal.classList.remove('hidden'); // legacy cleanup
                transferModal.classList.add('active');
                document.body.classList.add('modal-open');
                selectedTransferUserId = activeCustomer ? activeCustomer.assigned_to : null;
                confirmTransferBtnEl.disabled = true; // initially disabled as it matches current assignee
                salesSearchEl.value = '';
                loadSalesUsers();
            };
        }
    }

    if (closeTransferModalBtn) {
        closeTransferModalBtn.onclick = () => {
            transferModal.classList.remove('active');
            document.body.classList.remove('modal-open');
        };
    }
    if (salesSearchEl) salesSearchEl.oninput = (e) => renderSalesList(e.target.value);
    if (confirmTransferBtnEl) confirmTransferBtnEl.onclick = handleTransfer;

    // Media Preview
    if (closePreviewBtn) {
        closePreviewBtn.onclick = () => {
            mediaPreviewModal.classList.remove('active');
            document.body.classList.remove('modal-open');
            selectedFile = null;
        };
    }
    if (sendMediaBtn) sendMediaBtn.onclick = handleSendMedia;
}

// Initialize on load
initEventListeners();

// ==========================================
// Quick Replies Implementation
// ==========================================
const qrManagerModal = document.getElementById('qr-manager-modal');
const closeQrManagerBtn = document.getElementById('close-qr-manager-btn');
const qrListView = document.getElementById('qr-list-view');
const qrEditView = document.getElementById('qr-edit-view');
const qrManagerList = document.getElementById('qr-manager-list');
const qrAddNewBtn = document.getElementById('qr-add-new-btn');
const qrSaveBtn = document.getElementById('qr-save-btn');
const qrCancelEditBtn = document.getElementById('qr-cancel-edit-btn');
const qrDeleteBtn = document.getElementById('qr-delete-btn');
const qrEditIndex = document.getElementById('qr-edit-index');
const qrEditShortcut = document.getElementById('qr-edit-shortcut');
const qrEditMessage = document.getElementById('qr-edit-message');
const menuQuickReplies = document.getElementById('menu-quick-replies');
const qrEditMedia = document.getElementById('qr-edit-media');
const qrEditMediaBtn = document.getElementById('qr-edit-media-btn');
const qrEditMediaName = document.getElementById('qr-edit-media-name');
const qrEditMediaRemove = document.getElementById('qr-edit-media-remove');
let qrSelectedFiles = [];
let qrExistingMediaUrls = [];

function renderQrMediaChips() {
    const container = document.getElementById('qr-media-list-container');
    if (!container) return;
    container.innerHTML = '';

    // 1. Render Stored Media URLs
    qrExistingMediaUrls.forEach((item, index) => {
        const chip = document.createElement('div');
        chip.style.cssText = 'display: inline-flex; align-items: center; gap: 6px; background: var(--whatsapp-header); border: 1px solid var(--whatsapp-border); border-radius: 20px; padding: 5px 12px; font-size: 0.82rem; color: var(--whatsapp-text); box-shadow: 0 1px 3px rgba(0,0,0,0.1);';
        
        const fileName = (item.url || '').split('/').pop().split('?')[0] || 'Media File';
        const isImage = (item.type || '').startsWith('image') || /\.(jpg|jpeg|png|webp|gif)$/i.test(fileName);
        const isVideo = (item.type || '').startsWith('video') || /\.(mp4|3gp|mov)$/i.test(fileName);
        const iconClass = isImage ? 'fas fa-image' : (isVideo ? 'fas fa-video' : 'fas fa-file-alt');
        
        chip.innerHTML = `
            <i class="${iconClass}" style="color: var(--whatsapp-green); font-size: 0.85rem;"></i>
            <span style="max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${fileName}">${fileName}</span>
            <button type="button" style="background: none; border: none; color: #f15c6d; cursor: pointer; padding: 0 2px; font-size: 0.95rem; font-weight: bold; display: flex; align-items: center; margin-left: 2px;" title="Remove media">&times;</button>
        `;

        chip.querySelector('button').onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            qrExistingMediaUrls.splice(index, 1);
            renderQrMediaChips();
        };

        container.appendChild(chip);
    });

    // 2. Render Newly Selected Local Files
    qrSelectedFiles.forEach((file, index) => {
        const chip = document.createElement('div');
        chip.style.cssText = 'display: inline-flex; align-items: center; gap: 6px; background: rgba(0, 128, 105, 0.15); border: 1px solid var(--whatsapp-green); border-radius: 20px; padding: 5px 12px; font-size: 0.82rem; color: var(--whatsapp-text); box-shadow: 0 1px 3px rgba(0,0,0,0.1);';
        
        const isImage = file.type.startsWith('image/');
        const isVideo = file.type.startsWith('video/');
        const iconClass = isImage ? 'fas fa-image' : (isVideo ? 'fas fa-video' : 'fas fa-file-alt');
        
        chip.innerHTML = `
            <i class="${iconClass}" style="color: var(--whatsapp-green); font-size: 0.85rem;"></i>
            <span style="max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${file.name}">${file.name}</span>
            <button type="button" style="background: none; border: none; color: #f15c6d; cursor: pointer; padding: 0 2px; font-size: 0.95rem; font-weight: bold; display: flex; align-items: center; margin-left: 2px;" title="Remove media">&times;</button>
        `;

        chip.querySelector('button').onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            qrSelectedFiles.splice(index, 1);
            renderQrMediaChips();
        };

        container.appendChild(chip);
    });
}

function showQrEdit(index = -1) {
    qrListView.classList.add('hidden');
    qrEditView.classList.remove('hidden');
    qrEditIndex.value = index;
    qrSelectedFiles = [];
    qrExistingMediaUrls = [];
    if (qrEditMedia) qrEditMedia.value = '';

    if (index >= 0) {
        qrEditShortcut.dataset.id = quickReplies[index].id || '';
        qrEditShortcut.value = quickReplies[index].shortcut;
        qrEditMessage.value = quickReplies[index].message;
        qrDeleteBtn.classList.remove('hidden');

        if (quickReplies[index].media_url && quickReplies[index].media_url !== '[]') {
            try {
                let urls = JSON.parse(quickReplies[index].media_url);
                let types = JSON.parse(quickReplies[index].media_type);
                if (Array.isArray(urls)) {
                    urls.forEach((url, idx) => {
                        qrExistingMediaUrls.push({
                            url: url,
                            type: (types && types[idx]) ? types[idx] : 'image'
                        });
                    });
                } else {
                    qrExistingMediaUrls.push({
                        url: quickReplies[index].media_url,
                        type: quickReplies[index].media_type || 'image'
                    });
                }
            } catch (e) {
                qrExistingMediaUrls.push({
                    url: quickReplies[index].media_url,
                    type: quickReplies[index].media_type || 'image'
                });
            }
        }
    } else {
        qrEditShortcut.dataset.id = '';
        qrEditShortcut.value = '';
        qrEditMessage.value = '';
        qrDeleteBtn.classList.add('hidden');
    }

    renderQrMediaChips();
}

function saveQrEdit() {
    const shortcut = qrEditShortcut.value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const message = qrEditMessage.value.trim();
    if (!shortcut) {
        window.showAlert('Error', 'Shortcut is required', 'error');
        return;
    }
    
    const hasMedia = qrExistingMediaUrls.length > 0 || qrSelectedFiles.length > 0;
    if (!message && !hasMedia) {
        window.showAlert('Error', 'Message or media is required', 'error');
        return;
    }

    if (qrSaveBtn) {
        qrSaveBtn.disabled = true;
        qrSaveBtn.innerText = 'SAVING...';
    }

    const id = qrEditShortcut.dataset.id;

    const performSave = (mediaDataArray, mimeTypeArray) => {
        saveQuickReplyAPI({ 
            id: id || undefined, 
            shortcut, 
            message, 
            mediaData: mediaDataArray, 
            mimeType: mimeTypeArray 
        }).finally(() => {
            if (qrSaveBtn) {
                qrSaveBtn.disabled = false;
                qrSaveBtn.innerText = 'SAVE';
            }
        });
    };

    if (qrSelectedFiles.length > 0) {
        const promises = qrSelectedFiles.map(file => {
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.readAsDataURL(file);
                reader.onload = () => resolve({ data: reader.result, type: file.type });
            });
        });

        Promise.all(promises).then(results => {
            const newMediaData = results.map(r => r.data);
            const newMimeType = results.map(r => r.type);

            const finalMediaData = qrExistingMediaUrls.map(m => m.url).concat(newMediaData);
            const finalMimeType = qrExistingMediaUrls.map(m => m.type).concat(newMimeType);

            performSave(finalMediaData, finalMimeType);
        });
    } else {
        const finalMediaData = qrExistingMediaUrls.map(m => m.url);
        const finalMimeType = qrExistingMediaUrls.map(m => m.type);
        performSave(finalMediaData, finalMimeType);
    }
}

const quickRepliesPopover = document.getElementById('quick-replies-popover');
const qrPopoverList = document.getElementById('qr-popover-list');
const qrPopoverEditBtn = document.getElementById('qr-popover-edit-btn');

let quickReplies = [];

async function loadQuickReplies() {
    try {
        const fetchFunc = window.fetchWithRetry || fetch;
        const response = await fetchFunc(`${API_BASE}/quick-replies`, {
            headers: getAuthHeader()
        });
        if (response.ok) {
            quickReplies = await response.json();
            console.log(`[QuickReplies] Successfully loaded ${quickReplies.length} quick replies.`);
        }
    } catch (err) {
        console.error('Failed to load quick replies', err);
    }
}
loadQuickReplies();

async function saveQuickReplyAPI(qr) {
    try {
        const response = await fetch(`${API_BASE}/quick-replies`, {
            method: 'POST',
            headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
            body: JSON.stringify(qr)
        });
        if (response.ok) {
            await loadQuickReplies();
            showQrList();
        } else {
            window.showAlert('Error', 'Failed to save quick reply', 'error');
        }
    } catch (err) {
        console.error('Failed to save quick reply', err);
        window.showAlert('Error', 'Failed to save quick reply', 'error');
    }
}

async function deleteQuickReplyAPI(id) {
    try {
        const response = await fetch(`${API_BASE}/quick-replies/${id}`, {
            method: 'DELETE',
            headers: getAuthHeader()
        });
        if (response.ok) {
            await loadQuickReplies();
            showQrList();
        } else {
            window.showAlert('Error', 'Failed to delete quick reply', 'error');
        }
    } catch (err) {
        console.error('Failed to delete quick reply', err);
        window.showAlert('Error', 'Failed to delete quick reply', 'error');
    }
}

async function openQrManager() {
    if (qrManagerModal) {
        qrManagerModal.classList.remove('hidden');
        qrManagerModal.classList.add('active');
        document.body.classList.add('modal-open');
        await loadQuickReplies();
        showQrList();
    }
}

function closeQrManager() {
    if (qrManagerModal) {
        qrManagerModal.classList.remove('active');
        qrManagerModal.classList.add('hidden');
        document.body.classList.remove('modal-open');
    }
}

function renderQrManagerList() {
    if (!qrManagerList) return;
    qrManagerList.innerHTML = '';
    quickReplies.forEach((qr, index) => {
        const item = document.createElement('div');
        item.style.padding = '15px 20px';
        item.style.borderBottom = '1px solid var(--whatsapp-border)';
        item.style.cursor = 'pointer';
        item.style.position = 'relative';
        item.innerHTML = `
            <div style="font-weight: 600; font-size: 1rem; margin-bottom: 5px;">/${qr.shortcut}</div>
            <div style="color: var(--whatsapp-secondary); font-size: 0.85rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-right: 20px;">
                ${qr.media_url && qr.media_url !== '[]' ? '<i class="fas fa-paperclip" style="margin-right: 5px;"></i>' : ''}${qr.message || 'Media Reply'}
            </div>
            
            <div class="qr-item-menu-btn" style="position: absolute; right: 20px; top: 15px; padding: 5px; color: var(--whatsapp-secondary);">
                <i class="fas fa-ellipsis-v"></i>
            </div>
            
            <div class="qr-item-dropdown" style="display: none; position: absolute; right: 20px; top: 40px; background: #233138; border-radius: 4px; box-shadow: 0 2px 10px rgba(0,0,0,0.5); z-index: 10; min-width: 100px;">
                <div class="qr-item-delete" style="padding: 12px 15px; color: #f15c6d; font-size: 0.9rem;">Delete</div>
            </div>
        `;

        const menuBtn = item.querySelector('.qr-item-menu-btn');
        const dropdown = item.querySelector('.qr-item-dropdown');
        const deleteBtn = item.querySelector('.qr-item-delete');

        menuBtn.onclick = (e) => {
            e.stopPropagation(); // prevent edit modal from opening

            // Hide all other dropdowns
            document.querySelectorAll('.qr-item-dropdown').forEach(d => {
                if (d !== dropdown) d.style.display = 'none';
            });

            dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
        };

        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            if (confirm('Are you sure you want to delete this quick reply?')) {
                deleteQuickReplyAPI(qr.id);
            }
        };

        // Click anywhere else to edit
        item.onclick = () => showQrEdit(index);

        qrManagerList.appendChild(item);
    });

    // Close dropdowns if clicking outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.qr-item-menu-btn')) {
            document.querySelectorAll('.qr-item-dropdown').forEach(d => d.style.display = 'none');
        }
    });
}

function showQrList() {
    renderQrManagerList();
    qrListView.classList.remove('hidden');
    qrEditView.classList.add('hidden');
}

function deleteQrEdit() {
    const id = qrEditShortcut.dataset.id;
    if (id) {
        deleteQuickReplyAPI(id);
    } else {
        showQrList();
    }
}

let selectedQrIndex = -1;

function updateQrPopoverSelection(items) {
    items.forEach((item, idx) => {
        if (idx === selectedQrIndex) {
            item.style.backgroundColor = 'var(--whatsapp-border)';
            item.scrollIntoView({ block: 'nearest' });
        } else {
            item.style.backgroundColor = 'transparent';
        }
    });
}

function filterAndShowPopover(searchTerm) {
    const term = searchTerm.toLowerCase();
    const matches = quickReplies.filter(qr => qr.shortcut.toLowerCase().includes(term));

    if (matches.length === 0) {
        quickRepliesPopover.style.display = 'none';
        selectedQrIndex = -1;
        return;
    }

    selectedQrIndex = 0;
    qrPopoverList.innerHTML = '';
    matches.forEach((qr, index) => {
        const item = document.createElement('div');
        item.className = 'qr-popover-item';
        item.dataset.index = index;
        item.style.padding = '12px 20px';
        item.style.cursor = 'pointer';
        item.style.borderBottom = '1px solid var(--whatsapp-border)';
        item.style.backgroundColor = index === 0 ? 'var(--whatsapp-border)' : 'transparent';
        item.onmouseover = () => {
            selectedQrIndex = index;
            const items = qrPopoverList.querySelectorAll('.qr-popover-item');
            updateQrPopoverSelection(items);
        };
        item.innerHTML = `
            <div style="font-weight: 600; color: var(--whatsapp-text); font-size: 0.95rem;">/${qr.shortcut}</div>
            <div style="color: var(--whatsapp-secondary); font-size: 0.85rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 4px;">
                ${qr.media_url && qr.media_url !== '[]' ? '<i class="fas fa-paperclip" style="margin-right: 5px;"></i>' : ''}${qr.message || 'Media Reply'}
            </div>
        `;
        item.style.userSelect = 'none';
        item.style.webkitUserSelect = 'none';
        item.onpointerdown = (e) => {
            e.preventDefault();
        };
        item.onmousedown = (e) => {
            e.preventDefault();
        };
        item.onclick = async (e) => {
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }
            closeQuickRepliesPopover();
            if (!activeCustomer || !activeCustomer.phone) {
                refocusMessageInput();
                return;
            }

            // CAPTURE THE TARGET CUSTOMER & PHONE AT THE MOMENT OF CLICK!
            const targetCustomer = activeCustomer;
            const targetPhone = targetCustomer.phone;

            // Clear handoff state locally if customer was in handoff
            const wasHandoff = targetCustomer.status === 'human_needed' || targetCustomer.lead_status === 'human_needed' || targetCustomer.session_status === 'paused_for_human' || targetCustomer.needs_human;
            if (wasHandoff) {
                targetCustomer.status = targetCustomer.status === 'human_needed' ? 'assigned' : targetCustomer.status;
                targetCustomer.lead_status = targetCustomer.lead_status === 'human_needed' ? 'assigned' : targetCustomer.lead_status;
                targetCustomer.session_status = null;
                targetCustomer.needs_human = false;

                const matchingInList = allCustomers.find(c => c.phone === targetPhone);
                if (matchingInList) {
                    matchingInList.status = targetCustomer.status;
                    matchingInList.lead_status = targetCustomer.lead_status;
                    matchingInList.session_status = null;
                    matchingInList.needs_human = false;
                }

                if (activeCustomer && activeCustomer.phone === targetPhone) {
                    const bannerEl = document.getElementById('handoff-action-banner');
                    if (bannerEl) bannerEl.classList.add('hidden');
                }
                updateHandoffCounts();
            }

            // If Quick Reply has media attached, send media upon explicit click
            if (qr.media_url && qr.media_url !== '[]') {
                if (messageInputEl && activeCustomer && activeCustomer.phone === targetPhone) {
                    messageInputEl.value = '';
                    messageInputEl.style.height = 'auto';
                    refocusMessageInput();
                }
                try {
                    let urls = [];
                    let types = [];
                    try {
                        urls = JSON.parse(qr.media_url);
                        types = JSON.parse(qr.media_type);
                        if (!Array.isArray(urls)) {
                            urls = [qr.media_url];
                            types = [qr.media_type];
                        }
                    } catch (e) {
                        urls = [qr.media_url];
                        types = [qr.media_type];
                    }

                    const currentUser = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : {};
                    let lastSnippetText = '';

                    // 1. INSTANTLY APPEND TEMPORARY ELEMENTS TO UI AT 0ms LATENCY (ZERO DOM WIPE!)
                    if (qr.message) {
                        lastSnippetText = qr.message;
                        const tempChatId = 'temp-qr-text-' + Date.now();
                        const tempMsg = {
                            chat_id: tempChatId,
                            direction: 'outgoing',
                            sender_id: currentUser.id || currentUser.user_id || 1,
                            sender_name: currentUser.name || 'Agent',
                            message_type: 'text',
                            body: qr.message,
                            timestamp: new Date().toISOString(),
                            status: 'sending',
                            quick_reply_name: qr.shortcut
                        };

                        if (activeCustomer && activeCustomer.phone === targetPhone) {
                            const msgEl = createSingleMessageElement(tempMsg, currentHistory || []);
                            messageContainerEl.appendChild(msgEl);
                            if (Array.isArray(currentHistory)) currentHistory.push(tempMsg);
                            messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
                        }
                        updateCustomerItemSnippet(targetPhone, qr.message, 'admin', 'sending');
                    }

                    for (let i = 0; i < urls.length; i++) {
                        const category = types[i] ? (types[i].startsWith('image') ? 'image' : (types[i].startsWith('video') ? 'video' : (types[i].startsWith('audio') ? 'audio' : 'document'))) : 'image';
                        lastSnippetText = `[${category}]`;
                        const tempChatId = 'temp-qr-media-' + Date.now() + '-' + i;
                        const tempMsg = {
                            chat_id: tempChatId,
                            direction: 'outgoing',
                            sender_id: currentUser.id || currentUser.user_id || 1,
                            sender_name: currentUser.name || 'Agent',
                            message_type: category,
                            body: '',
                            media_url: urls[i],
                            mime_type: types[i],
                            timestamp: new Date().toISOString(),
                            status: 'sending',
                            quick_reply_name: qr.shortcut
                        };

                        if (activeCustomer && activeCustomer.phone === targetPhone) {
                            const msgEl = createSingleMessageElement(tempMsg, currentHistory || []);
                            messageContainerEl.appendChild(msgEl);
                            if (Array.isArray(currentHistory)) currentHistory.push(tempMsg);
                            messageContainerEl.scrollTop = messageContainerEl.scrollHeight;
                        }
                        updateCustomerItemSnippet(targetPhone, `[${category}]`, 'admin', 'sending');
                    }

                    // 2. EXECUTE HTTP API CALLS BOUND STRICTLY TO targetPhone
                    if (qr.message) {
                        await fetch(`${API_BASE}/send`, {
                            method: 'POST',
                            headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                phone: targetPhone,
                                message: qr.message,
                                quick_reply_shortcut: qr.shortcut
                            })
                        });
                    }

                    for (let i = 0; i < urls.length; i++) {
                        await fetch(`${API_BASE}/send`, {
                            method: 'POST',
                            headers: { ...getAuthHeader(), 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                phone: targetPhone,
                                message: '', // Caption
                                mediaData: urls[i],
                                mimeType: types[i],
                                quick_reply_shortcut: qr.shortcut
                            })
                        });
                    }

                    updateCustomerItemSnippet(targetPhone, lastSnippetText || 'Quick reply sent', 'admin', 'sent');

                    // 3. UPDATE UI ONLY IF activeCustomer IS STILL targetPhone
                    if (activeCustomer && activeCustomer.phone === targetPhone) {
                        if (Array.isArray(currentHistory)) {
                            currentHistory.forEach(m => {
                                if (m.status === 'sending') m.status = 'sent';
                            });
                        }
                        const sendingTicks = messageContainerEl.querySelectorAll('.message-time');
                        sendingTicks.forEach(tick => {
                            if (!tick.querySelector('.fa-check')) {
                                tick.innerHTML = `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} <i class="fas fa-check" style="margin-left: 5px; font-size: 0.75rem; color: #8696a0;"></i>`;
                            }
                        });
                    }
                } catch (err) {
                    console.error('Send QR error:', err);
                    window.showAlert('Error', 'Failed to send quick reply', 'error');
                } finally {
                    refocusMessageInput();
                }
            } else if (qr.message) {
                // For text-only quick replies: populate input box for agent to review/edit before sending
                if (messageInputEl && activeCustomer && activeCustomer.phone === targetPhone) {
                    window.lastUsedQuickReplyName = qr.shortcut;
                    messageInputEl.value = qr.message;
                    messageInputEl.style.height = 'auto';
                    messageInputEl.style.height = (messageInputEl.scrollHeight < 100 ? messageInputEl.scrollHeight : 100) + 'px';
                    refocusMessageInput();
                }
            } else {
                refocusMessageInput();
            }
        };
        qrPopoverList.appendChild(item);
    });
    quickRepliesPopover.style.display = 'block';
}

// Bind QR Events
if (menuQuickReplies) {
    menuQuickReplies.onclick = (e) => {
        e.preventDefault();
        const sidebarMenu = document.getElementById('sidebar-menu-content');
        if (sidebarMenu) sidebarMenu.style.display = 'none';
        openQrManager();
    };
}
if (closeQrManagerBtn) closeQrManagerBtn.onclick = closeQrManager;
if (qrAddNewBtn) qrAddNewBtn.onclick = () => showQrEdit(-1);
if (qrCancelEditBtn) qrCancelEditBtn.onclick = showQrList;
if (qrSaveBtn) qrSaveBtn.onclick = saveQrEdit;
if (qrDeleteBtn) qrDeleteBtn.onclick = deleteQrEdit;
if (qrPopoverEditBtn) qrPopoverEditBtn.onclick = openQrManager;

if (qrEditMediaBtn) {
    qrEditMediaBtn.onclick = (e) => {
        e.preventDefault();
        qrEditMedia.click();
    };
}
if (qrEditMedia) {
    qrEditMedia.onchange = (e) => {
        const files = Array.from(e.target.files);
        if (files.length > 0) {
            // Check file sizes against Meta limitations
            for (const file of files) {
                const fileSizeMB = file.size / (1024 * 1024);
                let maxLimit = 16;
                let typeLabel = 'File';
                
                if (file.type.startsWith('image/')) {
                    maxLimit = 5;
                    typeLabel = 'Image';
                } else if (file.type.startsWith('audio/')) {
                    maxLimit = 16;
                    typeLabel = 'Audio';
                } else if (file.type.startsWith('video/')) {
                    maxLimit = 16;
                    typeLabel = 'Video';
                } else {
                    maxLimit = 100;
                    typeLabel = 'Document';
                }

                if (fileSizeMB > maxLimit) {
                    window.showAlert('Error', `"${file.name}" (${typeLabel}) is too large. Max limit is ${maxLimit}MB.`, 'error');
                    qrEditMedia.value = '';
                    return;
                }
            }
            qrSelectedFiles = qrSelectedFiles.concat(files);
            qrEditMedia.value = '';
            renderQrMediaChips();
        }
    };
}

// Bind Quick Reply Button (⚡ icon)
const quickReplyBtn = document.getElementById('quick-reply-btn');
if (quickReplyBtn) {
    quickReplyBtn.onpointerdown = (e) => {
        e.preventDefault(); // Keep focus on messageInputEl
    };
    quickReplyBtn.onmousedown = (e) => {
        e.preventDefault(); // Keep focus on messageInputEl
    };
    quickReplyBtn.onclick = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (quickRepliesPopover && quickRepliesPopover.style.display === 'block') {
            closeQuickRepliesPopover();
        } else {
            await loadQuickReplies();
            filterAndShowPopover('');
            refocusMessageInput();
        }
    };
}

if (quickRepliesPopover) {
    quickRepliesPopover.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('#qr-popover-edit-btn')) {
            e.preventDefault(); // Don't blur message input when clicking inside popover
        }
    });
    quickRepliesPopover.addEventListener('mousedown', (e) => {
        if (!e.target.closest('#qr-popover-edit-btn')) {
            e.preventDefault(); // Don't blur message input when clicking inside popover
        }
    });
}

// Trigger popover when typing '/' or '\'
if (messageInputEl) {
    messageInputEl.addEventListener('input', async (e) => {
        const val = e.target.value;
        const lastWord = val.split(/\s+/).pop();
        const isSlash = lastWord.startsWith('/') || lastWord.startsWith('\\');
        if (isSlash) {
            if (quickReplies.length === 0) {
                await loadQuickReplies();
            }
            filterAndShowPopover(lastWord.substring(1));
        } else {
            if (quickRepliesPopover) {
                quickRepliesPopover.style.display = 'none';
                selectedQrIndex = -1;
            }
        }
    });

    // Close quick reply popover when clicking outside
    document.addEventListener('click', (e) => {
        if (quickRepliesPopover && quickRepliesPopover.style.display === 'block') {
            const btn = document.getElementById('quick-reply-btn');
            if (!quickRepliesPopover.contains(e.target) && (!btn || !btn.contains(e.target)) && e.target !== messageInputEl) {
                closeQuickRepliesPopover();
            }
        }
    });
}

function initResizers() {
    const resizerLeft = document.getElementById('resizer-left');
    const resizerRight = document.getElementById('resizer-right');
    const sidebarLeft = document.querySelector('.chat-sidebar');
    const sidebarRight = document.getElementById('details-sidebar');
    const appContainer = document.getElementById('app-container');

    if (!resizerLeft || !sidebarLeft || !appContainer) return;

    // Load initial saved widths if any
    const savedLeftWidth = localStorage.getItem('whatsapp_sidebar_left_width');
    if (savedLeftWidth) {
        sidebarLeft.style.width = savedLeftWidth + 'px';
    }
    const savedRightWidth = localStorage.getItem('whatsapp_sidebar_right_width');
    if (savedRightWidth && sidebarRight) {
        sidebarRight.style.width = savedRightWidth + 'px';
    }

    // Left Resizer
    resizerLeft.addEventListener('mousedown', initDragLeft);

    function initDragLeft(e) {
        e.preventDefault();
        document.addEventListener('mousemove', dragLeft);
        document.addEventListener('mouseup', stopDragLeft);
        resizerLeft.classList.add('dragging');
        document.body.style.cursor = 'col-resize';
    }

    function dragLeft(e) {
        const containerRect = appContainer.getBoundingClientRect();
        let newWidth = e.clientX - containerRect.left;
        if (newWidth < 240) newWidth = 240;
        if (newWidth > 600) newWidth = 600;
        sidebarLeft.style.width = newWidth + 'px';
    }

    function stopDragLeft() {
        document.removeEventListener('mousemove', dragLeft);
        document.removeEventListener('mouseup', stopDragLeft);
        resizerLeft.classList.remove('dragging');
        document.body.style.cursor = '';
        localStorage.setItem('whatsapp_sidebar_left_width', sidebarLeft.getBoundingClientRect().width);
    }

    // Right Resizer
    if (resizerRight && sidebarRight) {
        resizerRight.addEventListener('mousedown', initDragRight);

        function initDragRight(e) {
            e.preventDefault();
            document.addEventListener('mousemove', dragRight);
            document.addEventListener('mouseup', stopDragRight);
            resizerRight.classList.add('dragging');
            document.body.style.cursor = 'col-resize';
        }

        function dragRight(e) {
            const containerRect = appContainer.getBoundingClientRect();
            let newWidth = containerRect.right - e.clientX;
            if (newWidth < 240) newWidth = 240;
            if (newWidth > 600) newWidth = 600;
            sidebarRight.style.width = newWidth + 'px';
        }

        function stopDragRight() {
            document.removeEventListener('mousemove', dragRight);
            document.removeEventListener('mouseup', stopDragRight);
            resizerRight.classList.remove('dragging');
            document.body.style.cursor = '';
            localStorage.setItem('whatsapp_sidebar_right_width', sidebarRight.getBoundingClientRect().width);
        }
    }
}

// ── Custom Chat Filtering Lists ────────────────────────────────────────────────────────
function loadCustomLists() {
    try {
        const stored = localStorage.getItem('whatsapp_custom_lists');
        return stored ? JSON.parse(stored) : [];
    } catch (e) {
        console.error('Failed to load custom lists:', e);
        return [];
    }
}

function saveCustomLists(lists) {
    try {
        localStorage.setItem('whatsapp_custom_lists', JSON.stringify(lists));
    } catch (e) {
        console.error('Failed to save custom lists:', e);
    }
}

function populateListContacts() {
    const container = document.getElementById('list-contacts-container');
    if (!container) return;

    let html = '';
    const activeCustomers = (allCustomers || []).filter(c => !['converted', 'closed', 'lost'].includes(c.status));

    if (activeCustomers.length === 0) {
        container.innerHTML = '<div style="padding: 10px; text-align: center; color: var(--whatsapp-secondary); font-size: 0.85rem;">No active contacts found.</div>';
        return;
    }

    activeCustomers.forEach(c => {
        const name = c.customer_name || c.phone;
        html += `
            <label class="contact-checkbox-item" style="display: flex; align-items: center; gap: 10px; padding: 8px 5px; cursor: pointer; border-bottom: 1px solid rgba(255,255,255,0.03);">
                <input type="checkbox" value="${c.phone}" class="list-contact-check" style="cursor: pointer; width: 16px; height: 16px;">
                <span style="font-size: 0.9rem; color: var(--whatsapp-text);">${name} <small style="color: var(--whatsapp-secondary); margin-left: 5px;">(${c.phone})</small></span>
            </label>
        `;
    });

    container.innerHTML = html;

    // Bind change listener to checkboxes for validation
    container.querySelectorAll('.list-contact-check').forEach(cb => {
        cb.addEventListener('change', validateNewListForm);
    });

    const searchInput = document.getElementById('list-contact-search');
    if (searchInput) {
        searchInput.value = '';
        searchInput.addEventListener('input', (e) => {
            const term = e.target.value.toLowerCase();
            container.querySelectorAll('.contact-checkbox-item').forEach(item => {
                const text = item.innerText.toLowerCase();
                if (text.includes(term)) {
                    item.style.display = 'flex';
                } else {
                    item.style.display = 'none';
                }
            });
        });
    }
}

function validateNewListForm() {
    const name = document.getElementById('new-list-name').value.trim();
    const checkedCount = document.querySelectorAll('.list-contact-check:checked').length;
    const saveBtn = document.getElementById('save-list-modal-btn');

    if (name && checkedCount > 0) {
        saveBtn.disabled = false;
        saveBtn.style.background = 'var(--whatsapp-green)';
        saveBtn.style.color = 'white';
        saveBtn.style.cursor = 'pointer';
    } else {
        saveBtn.disabled = true;
        saveBtn.style.background = '#2a3942';
        saveBtn.style.color = '#8696a0';
        saveBtn.style.cursor = 'not-allowed';
    }
}

// Bind custom list modal event listeners immediately as script loads
const modal = document.getElementById('custom-list-modal');
const closeBtn = document.getElementById('close-list-modal-btn');
const cancelBtn = document.getElementById('cancel-list-modal-btn');
const saveBtn = document.getElementById('save-list-modal-btn');
const nameInput = document.getElementById('new-list-name');
const addPeopleTrigger = document.getElementById('add-people-trigger');
const selectorContainer = document.getElementById('contact-selector-container');

if (modal && closeBtn && saveBtn && nameInput) {
    const hideModal = () => {
        modal.classList.remove('active');
        modal.classList.add('hidden');
        document.body.classList.remove('modal-open');
    };

    closeBtn.addEventListener('click', hideModal);
    if (cancelBtn) cancelBtn.addEventListener('click', hideModal);

    nameInput.addEventListener('input', validateNewListForm);

    if (addPeopleTrigger && selectorContainer) {
        addPeopleTrigger.addEventListener('click', () => {
            selectorContainer.classList.toggle('hidden');
        });
    }

    saveBtn.addEventListener('click', () => {
        const name = nameInput.value.trim();
        if (!name) return;

        const checkedBoxes = document.querySelectorAll('.list-contact-check:checked');
        const phones = Array.from(checkedBoxes).map(cb => cb.value);
        if (phones.length === 0) return;

        const lists = loadCustomLists();
        const newList = {
            id: 'list_' + Date.now(),
            name: name,
            phones: phones
        };
        lists.push(newList);
        saveCustomLists(lists);

        hideModal();

        // Auto-select the newly created list and update views
        currentTab = newList.id;
        renderSidebarTabs();
        renderCustomerList();
    });
}

// Scroll-to-bottom event listeners
if (messageContainerEl) {
    const scrollToBottomBtn = document.getElementById('scroll-to-bottom-btn');
    const scrollUnreadBadge = document.getElementById('scroll-unread-badge');

    messageContainerEl.addEventListener('scroll', () => {
        const threshold = 300; // Show if scrolled up by more than 300px
        const distanceToBottom = messageContainerEl.scrollHeight - messageContainerEl.scrollTop - messageContainerEl.clientHeight;
        
        if (distanceToBottom > threshold) {
            if (scrollToBottomBtn) scrollToBottomBtn.classList.add('show');
        } else {
            if (scrollToBottomBtn) scrollToBottomBtn.classList.remove('show');
            if (distanceToBottom < 50) {
                scrollUnreadCount = 0;
                if (scrollUnreadBadge) {
                    scrollUnreadBadge.textContent = '0';
                    scrollUnreadBadge.classList.add('hidden');
                }
            }
        }

        // Automatic Native WhatsApp-style Scroll-Up Lazy Loading
        if (messageContainerEl.scrollTop < 150 && !isScrollLoadingHistory) {
            if (distanceToBottom > 250 && currentHistory && Array.isArray(currentHistory) && currentHistory.length > displayedHistoryLimit) {
                isScrollLoadingHistory = true;
                const oldScrollHeight = messageContainerEl.scrollHeight;
                displayedHistoryLimit += 50;
                renderMessages(currentHistory, false);
                requestAnimationFrame(() => {
                    messageContainerEl.scrollTop = messageContainerEl.scrollHeight - oldScrollHeight;
                    setTimeout(() => { isScrollLoadingHistory = false; }, 200);
                });
            }
        }
    });

    if (scrollToBottomBtn) {
        scrollToBottomBtn.addEventListener('click', () => {
            scrollToBottomInstant();
            scrollUnreadCount = 0;
            if (scrollUnreadBadge) {
                scrollUnreadBadge.textContent = '0';
                scrollUnreadBadge.classList.add('hidden');
            }
        });
    }
}

// Customer List Right-click & Dropdown Context Menu logic
window.showCustomerContextMenu = function (event, customerPhone) {
    event.preventDefault();
    closeAllContextMenus();

    const menu = document.createElement('div');
    menu.className = 'whatsapp-context-menu';
    menu.id = 'whatsapp-customer-context-menu';

    const isFav = isCustomerFavorite(customerPhone);
    menu.innerHTML = `
        <div class="context-menu-item" onclick="window.toggleCustomerFavorite('${customerPhone}'); closeAllContextMenus();">
            <i class="${isFav ? 'fas fa-star' : 'far fa-star'}" style="margin-right: 8px; color: #f59e0b;"></i> ${isFav ? 'Remove from favorites' : 'Add to favorites'}
        </div>
        <div class="context-menu-item" onclick="markCustomerAsUnread('${customerPhone}')">
            <i class="fas fa-envelope" style="margin-right: 8px;"></i> Mark as unread
        </div>
    `;

    document.body.appendChild(menu);

    // Position the menu
    const menuWidth = 180;
    const menuHeight = 85;
    let left = event.pageX;
    let top = event.pageY;

    if (left + menuWidth > window.innerWidth) {
        left = window.innerWidth - menuWidth - 10;
    }
    if (top + menuHeight > window.innerHeight) {
        top = window.innerHeight - menuHeight - 10;
    }

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.style.display = 'block';

    // Prevent propagation so document listener doesn't immediately close it
    event.stopPropagation();

    setTimeout(() => {
        document.addEventListener('click', closeAllContextMenus);
    }, 10);
};

window.markCustomerAsUnread = async function (phone) {
    try {
        const response = await fetch(`${API_BASE}/customers/${phone}/unread`, {
            method: 'PUT',
            headers: getAuthHeader()
        });
        if (!response.ok) throw new Error(`API Error: ${response.status}`);
        
        // Update local memory and re-render sidebar view
        const customer = allCustomers.find(c => c.phone === phone);
        if (customer) {
            customer.unread_msg_count = 1;
            renderSidebarTabs();
            renderCustomerList();
        }
    } catch (err) {
        console.error('Failed to mark as unread:', err);
    }
};

// Sidebar Toggle States & Handlers
window._sidebarLeftCollapsed = false;
window._detailsCollapsed = true;

window.toggleLeftSidebar = function () {
    const sidebarLeft = document.querySelector('.chat-sidebar');
    const resizerLeft = document.getElementById('resizer-left');
    
    if (sidebarLeft) {
        const isCollapsed = sidebarLeft.classList.toggle('hidden');
        if (resizerLeft) {
            if (isCollapsed) resizerLeft.classList.add('hidden');
            else resizerLeft.classList.remove('hidden');
        }
        window._sidebarLeftCollapsed = isCollapsed;
    }
};

window.toggleRightSidebar = function () {
    const sidebarRight = document.getElementById('details-sidebar');
    const resizerRight = document.getElementById('resizer-right');
    
    if (sidebarRight) {
        const isCollapsed = sidebarRight.classList.toggle('hidden');
        if (resizerRight) {
            if (isCollapsed) resizerRight.classList.add('hidden');
            else resizerRight.classList.remove('hidden');
        }
        window._detailsCollapsed = isCollapsed;
    }
};
