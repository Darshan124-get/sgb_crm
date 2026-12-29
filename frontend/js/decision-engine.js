// ============================================================
// decision-engine.js — Dynamic Sales Decision Engine Logic
// ============================================================

// Global logic for Dynamic Sales Decision Engine

window.initFlatpickrForDecisionEngine = function() {
    if (typeof flatpickr === 'undefined') {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = 'https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css';
        document.head.appendChild(css);

        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/flatpickr';
        script.onload = () => {
            window.applyFlatpickrToFields();
        };
        document.head.appendChild(script);
    } else {
        window.applyFlatpickrToFields();
    }
};

window.applyFlatpickrToFields = function() {
    if (typeof flatpickr === 'undefined') return;

    const defaultDate = new Date();
    defaultDate.setMinutes(defaultDate.getMinutes() + 30);

    const config = {
        enableTime: true,
        dateFormat: "Y-m-d\\TH:i",
        altInput: true,
        altFormat: "d-m-Y h:i K", // 12-hour AM/PM with date
        minDate: "today", // Disables previous days
        defaultDate: defaultDate 
    };

    flatpickr("#de-followup-date", config);
    flatpickr("#de-nc-date", config);
    flatpickr("#m-de-followup-date", config);
    flatpickr("#m-de-nc-date", config);
};

// Initialize flatpickr script on load
window.initFlatpickrForDecisionEngine();

// Ensure Location Service & India Location Data is available
if (typeof window.LocationService === 'undefined') {
    const locScript = document.createElement('script');
    locScript.src = (window.ROOT_PATH || '') + 'js/location-data.js';
    document.head.appendChild(locScript);
}

window.initDecisionEngineLocationComboboxes = function(initialState = 'Karnataka', initialDistrict = '', initialTaluk = '') {
    if (typeof window.initSearchableCombobox !== 'function') {
        setTimeout(() => window.initDecisionEngineLocationComboboxes(initialState, initialDistrict, initialTaluk), 80);
        return;
    }

    const stateInput = document.getElementById('de-state');
    const districtInput = document.getElementById('de-district');
    const talukInput = document.getElementById('de-taluk');

    if (!stateInput || !districtInput || !talukInput) return;

    if (initialState) stateInput.value = initialState;
    if (initialDistrict) districtInput.value = initialDistrict;
    if (initialTaluk) talukInput.value = initialTaluk;

    // 1. State Combobox
    window.initSearchableCombobox('de-state', 'list-de-state', () => {
        return window.LocationService ? window.LocationService.getStates() : ['Karnataka'];
    }, (selectedState) => {
        const curDist = (districtInput.value || '').trim();
        const availableDistricts = window.LocationService ? window.LocationService.getDistricts(selectedState) : [];
        if (curDist && !availableDistricts.some(d => d.toLowerCase().includes(curDist.toLowerCase()) || curDist.toLowerCase().includes(d.toLowerCase()))) {
            districtInput.value = '';
            talukInput.value = '';
        }
    });

    // 2. District Combobox
    window.initSearchableCombobox('de-district', 'list-de-district', () => {
        const curState = stateInput.value || 'Karnataka';
        return window.LocationService ? window.LocationService.getDistricts(curState) : [];
    }, (selectedDistrict) => {
        const curState = stateInput.value || 'Karnataka';
        const curTaluk = (talukInput.value || '').trim();
        const availableTaluks = window.LocationService ? window.LocationService.getTaluks(curState, selectedDistrict) : [];
        if (curTaluk && !availableTaluks.some(t => t.toLowerCase() === curTaluk.toLowerCase())) {
            talukInput.value = '';
        }
    });

    // 3. Taluk Combobox
    window.initSearchableCombobox('de-taluk', 'list-de-taluk', () => {
        const curState = stateInput.value || 'Karnataka';
        const curDist = districtInput.value || '';
        return window.LocationService ? window.LocationService.getTaluks(curState, curDist) : [];
    }, (selectedTaluk) => {
        // Taluk selected
    });
};

document.addEventListener('DOMContentLoaded', () => {
    // We bind events later because modal might be loaded dynamically via components.js
    // We'll rely on an observer or simple delegation for static listeners.

    // Auto-save state on any input change within the modal
    document.body.addEventListener('input', (e) => {
        if (e.target.closest('#decisionEngineModal')) {
            if (typeof saveDecisionEngineState === 'function') {
                saveDecisionEngineState();
            }
        }
    });

    document.body.addEventListener('change', (e) => {
        if (e.target.closest('#decisionEngineModal')) {
            if (typeof saveDecisionEngineState === 'function') {
                saveDecisionEngineState();
            }
        }
    });

    // Delegate click event for pill buttons
    document.body.addEventListener('click', (e) => {
        if (e.target.classList.contains('status-pill')) {
            const wrapper = e.target.closest('.selection-row') || e.target.closest('.status-pill-grid');
            if (!wrapper) return;

            wrapper.querySelectorAll('.status-pill').forEach(btn => btn.classList.remove('active'));
            e.target.classList.add('active');
            const val = e.target.getAttribute('data-value');

            // Context Detection: Is this inside the Manual Wizard or the Lead Detail Modal?
            const isManual = e.target.closest('.manual-wizard-container') !== null;
            
            if (wrapper && wrapper.id.includes('call-status')) {
                const inputId = isManual ? 'm-de-call-status' : 'de-call-status';
                const input = document.getElementById(inputId);
                if (input) {
                    input.value = val;
                    if (isManual) mHandleCallStatusChange(val); else handleCallStatusChange(val);
                }
                
                // Auto-advance for Call Status
                setTimeout(() => {
                    if (isManual) mGoToStep(2); else deHandleStep1Next();
                }, 300);
                
            } else if (wrapper && wrapper.id.includes('sales-status')) {
                const inputId = isManual ? 'm-de-sales-status' : 'de-sales-status';
                const input = document.getElementById(inputId);
                if (input) {
                    input.value = val;
                    if (isManual) mHandleSalesStatusChange(val); else handleSalesStatusChange(val);
                }
                
                // Auto-advance for Sales Status
                setTimeout(() => {
                    if (val === 'converted' || val === 'Ordered') {
                        if (isManual) {
                           const nextBtn = document.getElementById('m-de-next-3');
                           if (nextBtn && nextBtn.style.display !== 'none') {
                               mDeNextStep(4);
                           }
                        } else {
                           deNextStep(4);
                        }
                    } else if (val === 'interested' || val === 'Hot/Very Interested') {
                        document.getElementById(isManual ? 'm-de-form-followup' : 'de-form-followup')?.scrollIntoView({behavior: 'smooth'});
                    }
                }, 300);
            }
        }

        // Jump to Step logic for Wizard Indicators
        if (e.target.classList.contains('step-ind')) {
            const stepId = e.target.id;
            const stepNum = parseInt(stepId.replace('step', '').replace('-ind', ''));
            if (!isNaN(stepNum)) {
                // Validation: Don't jump ahead of step 1 without a status
                if (stepNum > 1 && !document.getElementById('de-call-status').value) {
                    return window.showAlert("Selection Required", "Please select a Call Status first", "info");
                }
                goToStep(stepNum);
            }
        }

        // Jump to Step for Manual Wizard
        const mStepEl = e.target.closest('.progress-step');
        if (mStepEl) {
            const stepId = mStepEl.id;
            const stepNum = parseInt(stepId.replace('mstep-', ''));
            if (!isNaN(stepNum)) {
                if (stepNum > 1 && !document.getElementById('m-de-call-status').value) {
                    return window.showAlert("Selection Required", "Please select a Call Status first", "info");
                }
                mGoToStep(stepNum);
            }
        }
    });

    // Delegate change event for dynamic logic
    document.body.addEventListener('change', (e) => {
        if (e.target.id === 'de-sales-status') {
            handleSalesStatusChange(e.target.value);
        } else if (e.target.id === 'm-de-sales-status') {
            mHandleSalesStatusChange(e.target.value);
        } else if (['de-products', 'de-order-discount', 'de-order-advance', 'm-de-products', 'm-de-order-advance'].includes(e.target.id)) {
            calculateOrderAmounts(e.target.id.startsWith('m-') ? 'm-' : '');
        }
    });

    // Handle amount changes effectively for final/due calculation and Pincode auto-fill
    document.body.addEventListener('input', async (e) => {
        const amountIds = [
            'de-order-total', 'de-order-discount', 'de-order-advance',
            'm-de-order-total', 'm-de-order-discount', 'm-de-order-advance'
        ];
        if (amountIds.includes(e.target.id)) {
            const prefix = e.target.id.startsWith('m-') ? 'm-' : '';
            updateFinalAndDue(prefix);
        }

        // Pincode auto-fill logic
        if (e.target.id === 'de-pincode' || e.target.id === 'm-de-pincode') {
            const prefix = e.target.id.startsWith('m-') ? 'm-de-' : 'de-';
            const pincode = e.target.value.trim();
            
            if (pincode.length === 6 && /^\d{6}$/.test(pincode)) {
                try {
                    const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`);
                    const data = await response.json();
                    
                    if (data && data[0] && data[0].Status === 'Success' && data[0].PostOffice && data[0].PostOffice.length > 0) {
                        const postOffice = data[0].PostOffice[0];
                        const state = postOffice.State;
                        const district = postOffice.District;
                        
                        const stateSelect = document.getElementById(prefix + 'state');
                        const districtInput = document.getElementById(prefix + 'district');
                        
                        if (districtInput && !districtInput.value) {
                            districtInput.value = district;
                        }
                        
                        if (stateSelect) {
                            stateSelect.value = state;
                        }
                    }
                } catch (error) {
                    console.error("Failed to fetch location by pincode", error);
                }
            }
        }
    });
});

let currentStep = 1;
let leadPath = 'normal'; // 'normal', 'quick_order', 'not_connected'

// ─── Shared Helpers ───────────────────────────────────────────

function toggleOtherDelivery(val, wrapperId) {
    const wrapper = document.getElementById(wrapperId);
    if (wrapper) {
        wrapper.style.display = (val === 'other') ? 'block' : 'none';
        if (wrapper.classList.contains('hidden')) {
            if (val === 'other') wrapper.classList.remove('hidden');
            else wrapper.classList.add('hidden');
        }
    }
}


window.toggleProductSelection = function(element, prefix) {
    element.classList.toggle('selected');
    if (!element.classList.contains('selected')) {
        const qtyVal = element.querySelector('.qty-val');
        if (qtyVal) qtyVal.textContent = '1';
    }
    calculateOrderAmounts(prefix);
};

window.updateProductQuantity = function(event, button, change, prefix) {
    event.stopPropagation();
    
    const card = button.closest('.product-select-card');
    if (!card) return;
    
    const qtySpan = card.querySelector('.qty-val');
    if (!qtySpan) return;
    
    let currentQty = parseInt(qtySpan.textContent) || 1;
    let newQty = currentQty + change;
    
    if (newQty < 1) newQty = 1; // Minimum quantity 1
    
    qtySpan.textContent = newQty;
    
    // Recalculate if the card is already selected
    if (card.classList.contains('selected')) {
        calculateOrderAmounts(prefix);
    }
};

function getSelectedProducts(prefix = '') {
    const productContainer = document.getElementById(prefix + 'de-products-container');
    if (productContainer) {
        const selectedCards = productContainer.querySelectorAll('.product-select-card.selected');
        const finalItems = [];

        selectedCards.forEach(card => {
            const type = card.getAttribute('data-type') || 'product';
            const id = card.getAttribute('data-id');
            const qtySpan = card.querySelector('.qty-val');
            const qty = qtySpan ? parseInt(qtySpan.textContent) || 1 : 1;

            if (type === 'set') {
                const set = (window.loadedProductSets || []).find(s => s.set_id == id);
                if (set) {
                    (set.items || []).forEach(item => {
                        const existing = finalItems.find(fi => fi.product_id === item.product_id);
                        if (existing) {
                            existing.quantity += item.quantity * qty;
                        } else {
                            const itemPrice = (item.price !== null && item.price !== undefined) ? parseFloat(item.price) : (parseFloat(item.selling_price) || 0);
                            finalItems.push({
                                product_id: item.product_id,
                                quantity: item.quantity * qty,
                                price: itemPrice,
                                name: item.product_name
                            });
                        }
                    });
                }
            } else {
                const pid = parseInt(id);
                const existing = finalItems.find(fi => fi.product_id === pid);
                if (existing) {
                    existing.quantity += qty;
                } else {
                    finalItems.push({
                        product_id: pid,
                        quantity: qty,
                        price: parseFloat(card.getAttribute('data-price')) || 0,
                        name: card.getAttribute('data-name')
                    });
                }
            }
        });
        return finalItems;
    }
    
    // Fallback to select
    const select = document.getElementById(prefix + 'de-products');
    if (select) {
        return Array.from(select.selectedOptions).map(opt => ({
            product_id: parseInt(opt.getAttribute('data-id')) || opt.getAttribute('data-id'),
            quantity: 1,
            price: parseFloat(opt.getAttribute('data-price')) || 0,
            name: opt.value
        }));
    }
    return [];
}

async function loadProductsForEngine(prefix = '') {
    const productSelect = document.getElementById(prefix + 'de-products');
    const productContainer = document.getElementById(prefix + 'de-products-container');
    if (!productSelect && !productContainer) return;

    try {
        const token = localStorage.getItem('token');
        
        // 1. Load Preset Full Sets
        const setsResponse = await fetch(`${window.API_URL}/product-sets`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        let sets = [];
        if (setsResponse.ok) {
            sets = await setsResponse.json();
            window.loadedProductSets = sets;
        }

        // 2. Load products
        const response = await fetch(`${window.API_URL}/products`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.ok) {
            const products = await response.json();
            if (products && products.length > 0) {
                if (productSelect) {
                    productSelect.innerHTML = products.map(p => `
                        <option value="${p.name}" data-id="${p.product_id}" data-price="${p.selling_price || 0}">
                            ${p.name} — ₹${p.selling_price || 0}
                        </option>
                    `).join('');
                }
                if (productContainer) {
                    let setsHTML = '';
                    if (sets.length > 0) {
                        setsHTML = sets.map(s => {
                            let setTotal = 0;
                            (s.items || []).forEach(item => {
                                const itemPrice = (item.price !== null && item.price !== undefined) ? parseFloat(item.price) : parseFloat(item.selling_price || 0);
                                setTotal += itemPrice * (item.quantity || 1);
                            });
                            const itemsListStr = (s.items || []).map(item => {
                                const itemPrice = (item.price !== null && item.price !== undefined) ? parseFloat(item.price) : parseFloat(item.selling_price || 0);
                                return `${item.product_name} (x${item.quantity || 1} @ ₹${itemPrice})`;
                            }).join(', ');

                            return `
                                <div class="product-select-card" data-name="${s.name}" data-type="set" data-id="${s.set_id}" data-price="${setTotal}" onclick="toggleProductSelection(this, '${prefix}')" style="background:#faf5ff; border: 1px solid #d8b4fe;">
                                    <div class="product-info">
                                        <div style="font-size:0.65rem; font-weight:700; color:#8b5cf6; text-transform:uppercase; margin-bottom:2px;"><i class="fas fa-cubes"></i> FULL SET BUNDLE</div>
                                        <div class="product-name" style="font-weight:700; color:#1e293b;">${s.name}</div>
                                        <div class="product-price" style="color:#8b5cf6; font-weight:700;">₹${setTotal}</div>
                                        <div style="font-size:0.7rem; color:#64748b; margin-top:4px; max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${itemsListStr}">${itemsListStr}</div>
                                    </div>
                                    <div class="quantity-controls" onclick="event.stopPropagation();">
                                        <button type="button" class="qty-btn" onclick="updateProductQuantity(event, this, -1, '${prefix}')">-</button>
                                        <span class="qty-val">1</span>
                                        <button type="button" class="qty-btn" onclick="updateProductQuantity(event, this, 1, '${prefix}')">+</button>
                                    </div>
                                    <div class="check-indicator" style="color:#8b5cf6;"><i class="fas fa-check-circle"></i></div>
                                </div>
                            `;
                        }).join('');
                    }

                    const productsHTML = products.map(p => `
                        <div class="product-select-card" data-name="${p.name}" data-type="product" data-id="${p.product_id}" data-price="${p.selling_price || 0}" onclick="toggleProductSelection(this, '${prefix}')">
                            <div class="product-info">
                                <div class="product-name">${p.name}</div>
                                <div class="product-price">₹${p.selling_price || 0}</div>
                            </div>
                            <div class="quantity-controls" onclick="event.stopPropagation();">
                                <button type="button" class="qty-btn" onclick="updateProductQuantity(event, this, -1, '${prefix}')">-</button>
                                <span class="qty-val">1</span>
                                <button type="button" class="qty-btn" onclick="updateProductQuantity(event, this, 1, '${prefix}')">+</button>
                            </div>
                            <div class="check-indicator"><i class="fas fa-check-circle"></i></div>
                        </div>
                    `).join('');
                    
                    productContainer.innerHTML = setsHTML + productsHTML;
                }
            }
        }
    } catch (err) {
        console.error("Failed to load products/sets for engine:", err);
    }
}

function calculateOrderAmounts(prefix = '') {
    let total = 0;
    let selectedNames = [];

    const items = getSelectedProducts(prefix);
    items.forEach(item => {
        total += item.price * item.quantity;
        selectedNames.push(item.quantity > 1 ? `${item.name} (x${item.quantity})` : item.name);
    });

    // Update product display list
    const displayEl = document.getElementById(prefix + 'de-order-products-display');
    if (displayEl) {
        displayEl.textContent = selectedNames.length > 0 ? selectedNames.join(', ') : 'None';
    }

    // Auto-update Total Amount in Step 4
    const totalInput = document.getElementById(prefix + 'de-order-total');
    if (totalInput) {
        // We auto-load the total, but avoid overwriting if it's already set and total is 0 
        // (to handle manual modifications that might have happened)
        if (total > 0 || !totalInput.value) {
            totalInput.value = Math.round(total);
        }
    }

    const mTotalSpan = document.getElementById(prefix + 'de-summary-total');
    if (mTotalSpan) {
        mTotalSpan.textContent = total;
    }
    const mCountSpan = document.getElementById(prefix + 'de-summary-count');
    if (mCountSpan) {
        mCountSpan.textContent = items.reduce((sum, item) => sum + item.quantity, 0);
    }

    updateFinalAndDue(prefix);
}

function updateFinalAndDue(prefix = '') {
    const totalInput = document.getElementById(prefix + 'de-order-total');
    const discountInput = document.getElementById(prefix + 'de-order-discount');
    const finalInput = document.getElementById(prefix + 'de-order-final');
    const advanceInput = document.getElementById(prefix + 'de-order-advance');
    const dueInput = document.getElementById(prefix + 'de-order-due');

    const total = parseFloat(totalInput?.value) || 0;
    const discount = parseFloat(discountInput?.value) || 0;
    const advance = parseFloat(advanceInput?.value) || 0;

    const final = Math.max(0, total - discount);
    const due = Math.max(0, final - advance);

    if (finalInput) finalInput.value = Math.round(final);
    if (dueInput) {
        dueInput.value = Math.round(due);
        // Visual feedback for due amount
        dueInput.style.color = due > 0 ? '#ef4444' : '#10b981';
    }
}


/**
 * Triggers the Decision Engine modal from the Lead Details view.
 * Renamed to handleLeadConversionModal to avoid any unintentional collisions.
 */
window.handleLeadConversionModal = function () {
    console.log("[DecisionEngine] handleLeadConversionModal activated...");
    const modal = document.getElementById('decisionEngineModal');
    if (!modal) {
        window.showAlert("System Error", "Conversion modal container not found. Please refresh (Ctrl+F5).", "error");
        return;
    }

    // 1. Reset everything first
    resetDecisionEngine();

    // 2. Auto-fill available details from the View
    const leadPhone = document.getElementById('leadDetailPhone')?.textContent || '';
    const leadName = document.getElementById('leadDetailName')?.textContent || '';
    
    // Fill village from lead.village (or fallback to city)
    const rawVillage = window.currentLeadData?.village || 
                       (window.currentLeadData?.city && window.currentLeadData.city !== '-' ? window.currentLeadData.city : '') || 
                       (document.getElementById('leadDetailVillage')?.textContent !== '-' ? document.getElementById('leadDetailVillage')?.textContent : '');
    const leadVillage = (rawVillage && rawVillage !== '-') ? rawVillage : '';

    // Fill taluk from lead.taluk or lead.sub_district
    const rawTaluk = window.currentLeadData?.taluk || 
                     window.currentLeadData?.sub_district || 
                     (document.getElementById('leadDetailTaluk')?.textContent !== '-' ? document.getElementById('leadDetailTaluk')?.textContent : '');
    const leadTaluk = (rawTaluk && rawTaluk !== '-') ? rawTaluk : '';

    const rawDistrict = window.currentLeadData?.district || (document.getElementById('leadDetailDistrict')?.textContent !== '-' ? document.getElementById('leadDetailDistrict')?.textContent : '');
    const leadDistrict = (rawDistrict && rawDistrict !== '-') ? rawDistrict : '';

    const rawPincode = window.currentLeadData?.pincode || (document.getElementById('leadDetailPincode')?.textContent !== '-' ? document.getElementById('leadDetailPincode')?.textContent : '');
    const leadPincode = (rawPincode && rawPincode !== '-') ? rawPincode : '';

    const rawState = window.currentLeadData?.state || (document.getElementById('leadDetailState')?.textContent !== '-' ? document.getElementById('leadDetailState')?.textContent : 'Karnataka');
    const leadState = (rawState && rawState !== '-') ? rawState : 'Karnataka';

    const leadLanguage = window.currentLeadData?.language || document.getElementById('leadDetailLanguage')?.textContent || 'EN';

    const phoneInput = document.getElementById('de-phone');
    const nameInput = document.getElementById('de-customer-name');
    const villageInput = document.getElementById('de-village');
    const talukInput = document.getElementById('de-taluk');
    const districtInput = document.getElementById('de-district');
    const pincodeInput = document.getElementById('de-pincode');
    const stateInput = document.getElementById('de-state');
    const langInput = document.getElementById('de-language');

    if (phoneInput) phoneInput.value = leadPhone;
    if (nameInput) nameInput.value = leadName;

    const cleanVillage = (leadVillage && leadVillage !== '-') ? leadVillage : '';
    if (villageInput) villageInput.value = cleanVillage;

    const cleanState = (leadState && leadState !== '-') ? leadState : 'Karnataka';
    const normalizedState = window.LocationService ? window.LocationService.normalizeState(cleanState) : cleanState;

    const cleanDistrict = (leadDistrict && leadDistrict !== '-') ? leadDistrict : '';
    const normalizedDistrict = window.LocationService ? window.LocationService.normalizeDistrict(normalizedState, cleanDistrict) : cleanDistrict;

    const cleanTaluk = (leadTaluk && leadTaluk !== '-') ? leadTaluk : '';

    if (stateInput) stateInput.value = normalizedState || 'Karnataka';
    if (districtInput) districtInput.value = normalizedDistrict;
    if (talukInput) talukInput.value = cleanTaluk;

    window.initDecisionEngineLocationComboboxes(normalizedState, normalizedDistrict, cleanTaluk);

    if (pincodeInput && leadPincode && leadPincode !== '-') {
        pincodeInput.value = leadPincode;
        // Dispatch input event to trigger auto-fill for State/District if State is 'Other' or missing
        if (!leadState || leadState === '-' || leadState.toLowerCase() === 'other') {
            pincodeInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }

    if (langInput && leadLanguage && leadLanguage !== '-') {
        const cleanLang = (leadLanguage === 'Language') ? 'EN' : leadLanguage;
        langInput.value = cleanLang;
    }

    // 3. Load dynamic products
    loadProductsForEngine();

    // 4. Auto-select Next Attempt
    const currentCount = parseInt(window.currentLeadData?.call_count || 0);
    const nextAttempt = Math.min(currentCount + 1, 3);
    const attemptInput = document.getElementById('de-call-attempt');
    if (attemptInput) {
        attemptInput.value = nextAttempt;
        // Update UI pills
        document.querySelectorAll('#de-call-attempt-wrapper .status-pill').forEach(pill => {
            pill.classList.toggle('active', pill.getAttribute('data-value') == nextAttempt);
        });
    }

    // 4.5. Restore state from DB if available
    if (window.currentLeadData && window.currentLeadData.decision_engine_state) {
        let stateObj = window.currentLeadData.decision_engine_state;
        if (typeof stateObj === 'string') {
            try { stateObj = JSON.parse(stateObj); } catch(e) {}
        }
        restoreDecisionEngineState(stateObj);
    }

    // 5. Show Modal
    modal.classList.add('active');
    document.body.classList.add('modal-open');
    console.log("Modal activated.");
    if (window.applyFlatpickrToFields) window.applyFlatpickrToFields();
    
    // Initialize flatpickr fields
    if (window.applyFlatpickrToFields) window.applyFlatpickrToFields();
}

function closeDecisionEngine() {
    const modal = document.getElementById('decisionEngineModal');
    if (modal) {
        modal.classList.remove('active');
        document.body.classList.remove('modal-open');
    }
}

// ─── Core Logic ───────────────────────────────────────────────

function handleCallStatusChange(status) {
    if (!status) return;

    if (status === 'Received' || status === 'Booked') {
        leadPath = (status === 'Booked') ? 'quick_order' : 'connected';
    } else if (status === 'Not Interested') {
        leadPath = 'not_interested';
    } else if (['Not Received', 'Switched Off', 'Busy', 'Not Reachable', 'WhatsApp'].includes(status)) {
        leadPath = 'not_connected';
    }

    // Check for auto-routing to Lost on 3rd attempt
    const currentAttemptInput = document.getElementById('de-call-attempt');
    const currentAttempt = currentAttemptInput ? currentAttemptInput.value : '1';
    const unsuccessfulStatuses = ['Not Received', 'Switched Off', 'Busy', 'Not Reachable', 'Not Interested'];
    
    if (currentAttempt == '3' && unsuccessfulStatuses.includes(status)) {
        console.log("[DecisionEngine] 3rd Attempt Unsuccessful - Recommendation: Route to Lost");
    }
}

function hideAllSubforms() {
    const ids = ['de-form-order', 'de-form-followup', 'de-form-reason', 'de-form-feedback', 'de-form-notconnected', 'de-form-dealer'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });

    // Remove required attributes from all
    const reqIds = ['de-order-screenshot', 'de-followup-date', 'de-lost-reason', 'de-feedback-satisfaction', 'de-nc-date', 'de-dealer-manager-select'];
    reqIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.removeAttribute('required');
    });
}

async function loadDealerManagersList() {
    const select = document.getElementById('de-dealer-manager-select');
    if (!select) return;

    select.innerHTML = '<option value="">Loading Dealer Managers...</option>';

    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${window.API_URL}/users`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (response.ok) {
            const users = await response.json();
            // Strictly filter for Dealer Managers only
            const dealerManagers = users.filter(u => {
                const role = (u.role_name || u.role || '').toLowerCase().trim();
                return role === 'dealer_manager' || role === 'dealer manager' || role.includes('dealer_manager') || (role.includes('dealer') && role.includes('manager'));
            });

            if (dealerManagers.length > 0) {
                let options = '<option value="">-- Select Dealer Manager --</option>';
                dealerManagers.forEach(u => {
                    options += `<option value="${u.user_id || u.id}" data-name="${u.name}">${u.name}</option>`;
                });
                select.innerHTML = options;
                return;
            }
        }
    } catch (e) {
        console.warn('Dealer manager fetch error, using fallback list:', e);
    }

    select.innerHTML = `
        <option value="">-- Select Dealer Manager --</option>
        <option value="77" data-name="D TEST3">D TEST3</option>
        <option value="83" data-name="ABHIJITH">ABHIJITH</option>
        <option value="84" data-name="venkat">venkat</option>
    `;
}

function handleSalesStatusChange(status) {
    hideAllSubforms();

    const nextBtn = document.getElementById('de-next-3');
    const saveBtn = document.getElementById('de-save-3');

    if (status === 'converted' || status === 'Ordered') {
        // If ordered, we MUST go to step 4 (Product Selection)
        if (nextBtn) nextBtn.style.display = 'block';
        if (saveBtn) saveBtn.style.display = 'none';

        // Show the order form in STEP 4 (it will be visible when we go there)
        document.getElementById('de-form-order').style.display = 'block';
        document.getElementById('de-order-screenshot').setAttribute('required', 'true');
        calculateOrderAmounts(); // Fresh calculation
    } else if (status === 'dealer' || status === 'Dealer') {
        // Dealer selected: REMOVE follow-up, show Dealer Manager Selection form
        if (nextBtn) nextBtn.style.display = 'none';
        if (saveBtn) saveBtn.style.display = 'block';

        const dealerForm = document.getElementById('de-form-dealer');
        if (dealerForm) dealerForm.style.display = 'block';
        const mgrSelect = document.getElementById('de-dealer-manager-select');
        if (mgrSelect) mgrSelect.setAttribute('required', 'true');

        loadDealerManagersList();
    } else if (status === 'interested' || status === 'followup' || status === 'Hot/Very Interested' || status === 'Mild/Later') {
        // For interest/followup, show Follow-up Details
        if (nextBtn) nextBtn.style.display = 'block';
        if (saveBtn) saveBtn.style.display = 'block';

        document.getElementById('de-form-followup').style.display = 'block';
        document.getElementById('de-followup-date').setAttribute('required', 'true');
    } else if (status === 'not_interested' || status === 'Cold/Not Interested') {
        // Just save
        if (nextBtn) nextBtn.style.display = 'none';
        if (saveBtn) saveBtn.style.display = 'block';

        document.getElementById('de-form-reason').style.display = 'block';
        document.getElementById('de-lost-reason').setAttribute('required', 'true');
    } else if (status === 'lost' || status === 'Old Purchased') {
        // Just save
        if (nextBtn) nextBtn.style.display = 'none';
        if (saveBtn) saveBtn.style.display = 'block';

        document.getElementById('de-form-feedback').style.display = 'block';
        document.getElementById('de-feedback-satisfaction').setAttribute('required', 'true');
    } else {
        if (nextBtn) nextBtn.style.display = 'block';
        if (saveBtn) saveBtn.style.display = 'none';
    }
}

// ─── Step Navigation ──────────────────────────────────────────

function qcSelectCallStatus(status, btn) {
    document.getElementById('de-call-status').value = status;
    document.querySelectorAll('#de-call-status-wrapper .status-pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');

    const interestBlock = document.getElementById('qc-block-interest');
    const customerBlock = document.getElementById('qc-block-customer');
    const followUpBlock = document.getElementById('qc-block-followup');
    if (interestBlock) interestBlock.style.display = status === 'Received' ? 'block' : 'none';
    if (followUpBlock) {
        followUpBlock.style.display = status === 'Not Received' ? 'block' : 'none';
        if (status === 'Not Received') followUpBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    if (customerBlock && status !== 'Received') customerBlock.style.display = 'none';
    if (status !== 'Received') {
        ['qc-block-decision', 'qc-block-products', 'qc-block-calc', 'qc-block-address', 'qc-block-close'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
    }
    if (typeof qcAutoSaveDraft === 'function') qcAutoSaveDraft();
}

function qcQuickFollowUp(hours) {
    const d = new Date(Date.now() + hours * 3600 * 1000);
    const pad = n => String(n).padStart(2, '0');
    const val = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const inp = document.getElementById('qc-followup-dt');
    if (inp) inp.value = val;
}

async function qcSaveFollowUp() {
    const dt = document.getElementById('qc-followup-dt')?.value;
    if (!dt) return alert('Please select Follow-up Date & Time.');
    const leadId = window.currentLeadData?.lead_id || window.currentLeadId;
    try {
        const res = await fetch(`${API_URL}/leads/${leadId}/conversion-followup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({
                next_followup_date: dt,
                notes: document.getElementById('qc-followup-notes')?.value || '',
                decision_engine_state: qcCollectState()
            })
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        if (typeof closeDecisionEngine === 'function') closeDecisionEngine();
        if (typeof loadLeads === 'function') loadLeads();
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

function qcSelectInterest(val, btn) {
    document.getElementById('qc-interest').value = val;
    document.querySelectorAll('#qc-interest-wrapper .status-pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');

    const customerBlock = document.getElementById('qc-block-customer');
    const closeBlock = document.getElementById('qc-block-close');
    if (customerBlock) {
        customerBlock.style.display = (val === 'Hot' || val === 'Warm') ? 'block' : 'none';
        if (val === 'Hot' || val === 'Warm') {
            customerBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }
    if (closeBlock) {
        closeBlock.style.display = val === 'Cold' ? 'block' : 'none';
        if (val === 'Cold') {
            ['qc-block-decision', 'qc-block-products', 'qc-block-calc', 'qc-block-address', 'qc-block-followup'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.style.display = 'none';
            });
            const cb = document.getElementById('qc-btn-confirm-order');
            if (cb) cb.style.display = 'none';
            closeBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }
    if (typeof qcAutoSaveDraft === 'function') qcAutoSaveDraft();
}

function qcQuickCloseRemark(text) {
    const inp = document.getElementById('qc-close-remarks');
    if (inp) inp.value = text;
}

async function qcSaveCloseLead() {
    const rem = document.getElementById('qc-close-remarks')?.value?.trim();
    if (!rem) return alert('Please enter a Remark Note.');
    const leadId = window.currentLeadData?.lead_id || window.currentLeadId;
    try {
        const res = await fetch(`${API_URL}/leads/${leadId}/conversion-close`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({ remarks: rem, decision_engine_state: qcCollectState() })
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        if (typeof closeDecisionEngine === 'function') closeDecisionEngine();
        if (typeof loadLeads === 'function') loadLeads();
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

function qcSelectProductType(type, btn) {
    document.getElementById('qc-prod-type').value = type;
    document.querySelectorAll('#qc-prod-wrapper .status-pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');

    const box = document.getElementById('qc-prod-detail-box');
    const lbl = document.getElementById('qc-prod-detail-label');
    const inp = document.getElementById('qc-prod-detail');
    if (box && lbl && inp) {
        box.style.display = 'block';
        if (type === 'Trolley') {
            lbl.innerText = 'Land in Acres and Crops *';
            inp.placeholder = 'e.g. 5 Acres - Paddy, Sugarcane';
        } else if (type === 'Dumper') {
            lbl.innerText = 'Purpose of Usage *';
            inp.placeholder = 'e.g. Construction / Material Transport';
        } else {
            lbl.innerText = 'Customer Requirements *';
            inp.placeholder = 'Describe customer requirements...';
        }
    }

    const decBlock = document.getElementById('qc-block-decision');
    if (decBlock) {
        decBlock.style.display = 'block';
        decBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    if (typeof qcAutoSaveDraft === 'function') qcAutoSaveDraft();
}

let qcProductsCache = [];
let qcSelectedProductIds = new Set();

function qcSelectDecision(val, btn) {
    document.getElementById('qc-decision').value = val;
    document.querySelectorAll('#qc-decision-wrapper .status-pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');

    const prodBlock = document.getElementById('qc-block-products');
    const calcBlock = document.getElementById('qc-block-calc');
    const addrBlock = document.getElementById('qc-block-address');
    const confirmBtn = document.getElementById('qc-btn-confirm-order');
    const followUpBlock = document.getElementById('qc-block-followup');
    const closeBlock = document.getElementById('qc-block-close');

    if (prodBlock) prodBlock.style.display = val === 'Order' ? 'block' : 'none';
    if (val !== 'Order') {
        if (calcBlock) calcBlock.style.display = 'none';
        if (addrBlock) addrBlock.style.display = 'none';
        if (confirmBtn) confirmBtn.style.display = 'none';
    } else if (qcSelectedProductIds.size > 0) {
        if (calcBlock) calcBlock.style.display = 'block';
        if (addrBlock) addrBlock.style.display = 'block';
        if (confirmBtn) confirmBtn.style.display = 'inline-flex';
    }
    if (followUpBlock) followUpBlock.style.display = val === 'Follow-up' ? 'block' : 'none';
    if (closeBlock) closeBlock.style.display = val === 'Not Interested' ? 'block' : 'none';

    if (val === 'Order') {
        qcLoadProducts();
        prodBlock?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (val === 'Follow-up') {
        followUpBlock?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (val === 'Not Interested') {
        closeBlock?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    if (typeof qcAutoSaveDraft === 'function') qcAutoSaveDraft();
}

async function qcLoadProducts() {
    const grid = document.getElementById('qc-products-grid');
    if (!grid) return;
    if (qcProductsCache.length === 0) {
        grid.innerHTML = '<div style="color:#64748b; font-size:0.82rem;">Loading products...</div>';
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/products`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            qcProductsCache = Array.isArray(data) ? data : (data.products || []);
        } catch (e) {
            grid.innerHTML = '<div style="color:#dc2626; font-size:0.82rem;">Failed to load products.</div>';
            return;
        }
    }
    qcRenderProducts(qcProductsCache);
}

function qcFilterProducts(query) {
    const term = (query || '').toLowerCase().trim();
    const filtered = qcProductsCache.filter(p => (p.name || p.product_name || '').toLowerCase().includes(term));
    qcRenderProducts(filtered);
}

function qcRenderProducts(list) {
    const grid = document.getElementById('qc-products-grid');
    if (!grid) return;
    if (!list || list.length === 0) {
        grid.innerHTML = '<div style="color:#64748b; font-size:0.82rem;">No products found.</div>';
        return;
    }
    grid.innerHTML = list.map(p => {
        const id = String(p.product_id || p.id);
        const name = p.name || p.product_name || 'Product';
        const price = parseFloat(p.price || p.selling_price || 0).toFixed(2);
        const isSel = qcSelectedProductIds.has(id);
        return `
            <div onclick="qcToggleProduct('${id}')" style="cursor:pointer; border:2px solid ${isSel ? '#16a34a' : '#e2e8f0'}; background:${isSel ? '#f0fdf4' : '#fff'}; border-radius:8px; padding:0.65rem 0.75rem; position:relative; transition:all 0.15s;">
                ${isSel ? '<i class="fa-solid fa-circle-check" style="position:absolute; top:6px; right:6px; color:#16a34a; font-size:0.9rem;"></i>' : ''}
                <div style="font-size:0.82rem; font-weight:700; color:#0f172a; padding-right:1.1rem;">${name}</div>
                <div style="font-size:0.78rem; font-weight:600; color:#16a34a; margin-top:4px;">₹${price}</div>
            </div>
        `;
    }).join('');
    const cnt = document.getElementById('qc-selected-count');
    if (cnt) cnt.innerText = `${qcSelectedProductIds.size} selected`;
}

let qcLineItems = {}; // { id: { name, qty, price, discount } }

function qcToggleProduct(id) {
    if (qcSelectedProductIds.has(id)) {
        qcSelectedProductIds.delete(id);
        delete qcLineItems[id];
    } else {
        qcSelectedProductIds.add(id);
        const p = qcProductsCache.find(x => String(x.product_id || x.id) === id);
        if (p) {
            qcLineItems[id] = {
                name: p.name || p.product_name || 'Product',
                qty: 1,
                price: parseFloat(p.price || p.selling_price || 0),
                discount: 0
            };
        }
    }
    qcFilterProducts(document.getElementById('qc-product-search')?.value || '');
    qcRenderCalcSection();
    if (typeof qcAutoSaveDraft === 'function') qcAutoSaveDraft();
}

function qcRenderCalcSection() {
    const calcBlock = document.getElementById('qc-block-calc');
    const itemsBox = document.getElementById('qc-calc-items');
    if (!calcBlock || !itemsBox) return;

    const ids = Array.from(qcSelectedProductIds);
    const addrBlock = document.getElementById('qc-block-address');
    const confirmBtn = document.getElementById('qc-btn-confirm-order');
    if (ids.length === 0) {
        calcBlock.style.display = 'none';
        if (addrBlock) addrBlock.style.display = 'none';
        if (confirmBtn) confirmBtn.style.display = 'none';
        return;
    }
    calcBlock.style.display = 'block';
    if (addrBlock) {
        addrBlock.style.display = 'block';
        const nm = document.getElementById('qc-addr-name');
        const mb = document.getElementById('qc-addr-mobile');
        if (nm && !nm.value) nm.value = document.getElementById('qc-farmer-name')?.value || '';
        if (mb && !mb.value) mb.value = document.getElementById('de-phone')?.value || '';
        if (document.getElementById('qc-district-list')?.children.length === 0) {
            qcInitLocationStates();
        }
    }
    if (confirmBtn) confirmBtn.style.display = 'inline-flex';

    itemsBox.innerHTML = ids.map(id => {
        const item = qcLineItems[id];
        const lineTotal = Math.max(0, (item.qty * item.price) - item.discount);
        return `
            <div style="background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:0.65rem 0.75rem;">
                <div style="font-size:0.82rem; font-weight:700; color:#0f172a; margin-bottom:0.45rem;">${item.name}</div>
                <div style="display:grid; grid-template-columns:1fr 1fr 1fr 1fr; gap:0.5rem; align-items:center;">
                    <div><label style="font-size:0.7rem; color:#64748b;">Qty</label><input type="number" min="1" value="${item.qty}" oninput="qcUpdateLineItem('${id}', 'qty', this.value)" class="form-control-premium" style="padding:0.3rem 0.5rem; color:#000;"></div>
                    <div><label style="font-size:0.7rem; color:#64748b;">Price (₹)</label><input type="number" min="0" step="0.01" value="${item.price}" oninput="qcUpdateLineItem('${id}', 'price', this.value)" class="form-control-premium" style="padding:0.3rem 0.5rem; color:#000;"></div>
                    <div><label style="font-size:0.7rem; color:#64748b;">Discount (₹)</label><input type="number" min="0" step="0.01" value="${item.discount}" oninput="qcUpdateLineItem('${id}', 'discount', this.value)" class="form-control-premium" style="padding:0.3rem 0.5rem; color:#000;"></div>
                    <div style="text-align:right;"><div style="font-size:0.7rem; color:#64748b;">Total</div><strong id="qc-line-total-${id}" style="font-size:0.85rem; color:#16a34a;">₹${lineTotal.toFixed(2)}</strong></div>
                </div>
            </div>
        `;
    }).join('');
    qcRecalcTotals();
}

function qcUpdateLineItem(id, field, val) {
    if (!qcLineItems[id]) return;
    qcLineItems[id][field] = Math.max(0, parseFloat(val) || 0);
    if (field === 'qty' && qcLineItems[id].qty < 1) qcLineItems[id].qty = 1;
    const item = qcLineItems[id];
    const lineTotal = Math.max(0, (item.qty * item.price) - item.discount);
    const el = document.getElementById(`qc-line-total-${id}`);
    if (el) el.innerText = `₹${lineTotal.toFixed(2)}`;
    qcRecalcTotals();
}

function qcRecalcTotals() {
    let subtotal = 0;
    let totalDiscount = 0;
    Object.values(qcLineItems).forEach(item => {
        subtotal += item.qty * item.price;
        totalDiscount += item.discount;
    });
    const grandTotal = Math.max(0, subtotal - totalDiscount);
    const advance = parseFloat(document.getElementById('qc-advance-amt')?.value) || 0;
    const balance = Math.max(0, grandTotal - advance);

    const subEl = document.getElementById('qc-subtotal'); if (subEl) subEl.innerText = `₹${subtotal.toFixed(2)}`;
    const discEl = document.getElementById('qc-total-discount'); if (discEl) discEl.innerText = `-₹${totalDiscount.toFixed(2)}`;
    const grandEl = document.getElementById('qc-grand-total'); if (grandEl) grandEl.innerText = `₹${grandTotal.toFixed(2)}`;
    const balEl = document.getElementById('qc-balance-amt'); if (balEl) balEl.innerText = `₹${balance.toFixed(2)}`;
}

let qcWaProofUrl = '';
function qcOpenWhatsAppVerify() {
    const panel = document.getElementById('qcWaSplitPanel');
    const iframe = document.getElementById('qcWaIframe');
    const phone = document.getElementById('de-phone')?.value || '';
    if (panel && iframe) {
        iframe.onload = () => {
            try {
                const doc = iframe.contentDocument || iframe.contentWindow?.document;
                if (doc && doc.head) {
                    const style = doc.createElement('style');
                    style.textContent = '#sidebar-container, .sidebar, .topbar, .sidebar-toggle-btn, .hamburger { display: none !important; } .main-content { margin-left: 0 !important; width: 100% !important; padding: 0 !important; }';
                    doc.head.appendChild(style);
                }
            } catch (e) { /* ignore cross-origin */ }
        };
        iframe.src = `../whatsapp/whatsapp.html?phone=${encodeURIComponent(phone)}&embed=1`;
        panel.style.display = 'flex';
    }
}

function qcCloseWhatsAppVerify() {
    const panel = document.getElementById('qcWaSplitPanel');
    const iframe = document.getElementById('qcWaIframe');
    if (panel) panel.style.display = 'none';
    if (iframe) iframe.src = '';
    qcFetchVerifiedPayment();
}

window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'QC_PAYMENT_VERIFIED') {
        qcFetchVerifiedPayment();
    }
});

async function qcFetchVerifiedPayment() {
    const leadId = window.currentLeadData?.lead_id || window.currentLeadId;
    if (!leadId) return;
    try {
        let data = { success: true, verified: false };
        const proofs = window.currentLeadData?.payment_proofs;
        if (Array.isArray(proofs) && proofs.length > 0) {
            const p = proofs[0];
            data = {
                success: true,
                verified: true,
                amount: parseFloat(p.amount || p.paid_amount || 0),
                utr: p.utr || p.utr_number || p.transaction_id || 'Verified',
                screenshot_url: p.screenshot_url || p.proof_url || p.media_url || ''
            };
        } else {
            const res = await fetch(`${API_URL}/leads/${leadId}/conversion-payment`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
            });
            data = await res.json();
        }
        const badge = document.getElementById('qc-wa-status-badge');
        const unvBox = document.getElementById('qc-wa-unverified-box');
        const verBox = document.getElementById('qc-wa-verified-box');
        const advInp = document.getElementById('qc-advance-amt');

        if (data.success && data.verified) {
            if (badge) {
                badge.innerText = '✓ Verified';
                badge.style.background = '#dcfce7';
                badge.style.color = '#166534';
            }
            if (unvBox) unvBox.style.display = 'none';
            if (verBox) verBox.style.display = 'block';
            const paidEl = document.getElementById('qc-wa-paid-amt');
            if (paidEl) paidEl.innerText = `₹${parseFloat(data.amount || 0).toLocaleString('en-IN')}`;
            const utrEl = document.getElementById('qc-wa-utr');
            if (utrEl) utrEl.innerText = data.utr || 'Verified';
            const dateEl = document.getElementById('qc-wa-date');
            if (dateEl) {
                const rawDate = data.date || (window.currentLeadData?.payment_proofs?.[0]?.created_at) || new Date().toISOString();
                dateEl.innerText = new Date(rawDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
            }
            const rawUrl = data.screenshot_url || '';
            const baseUrl = (window.API_URL || '').replace(/\/api\/?$/, '');
            qcWaProofUrl = rawUrl
                ? (rawUrl.startsWith('http') ? rawUrl : `${baseUrl}/api/media/${encodeURIComponent(rawUrl)}`)
                : '';
            const thumbEl = document.getElementById('qc-wa-thumb');
            if (thumbEl) {
                thumbEl.src = qcWaProofUrl;
                thumbEl.style.display = qcWaProofUrl ? 'block' : 'none';
            }
            if (advInp) advInp.value = parseFloat(data.amount || 0);
        } else {
            if (badge) {
                badge.innerText = 'Not Verified';
                badge.style.background = '#fef3c7';
                badge.style.color = '#92400e';
            }
            if (unvBox) unvBox.style.display = 'flex';
            if (verBox) verBox.style.display = 'none';
            if (advInp) advInp.value = 0;
        }
        qcRecalcTotals();
    } catch (e) { /* silent */ }
}

function qcSelectDeliveryType(val, btn) {
    const inp = document.getElementById('qc-delivery-type');
    if (inp) inp.value = val;
    document.querySelectorAll('#qc-delivery-wrapper .status-pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');
}

function qcViewWaScreenshot() {
    if (!qcWaProofUrl) return;
    if (typeof window.openPaymentProofLightbox === 'function') {
        window.openPaymentProofLightbox(qcWaProofUrl);
    } else {
        window.open(qcWaProofUrl, '_blank');
    }
}

function qcSwitchAddressMode(mode) {
    const isWa = mode === 'whatsapp';
    document.getElementById('qc-addr-tab-manual')?.classList.toggle('active', !isWa);
    document.getElementById('qc-addr-tab-wa')?.classList.toggle('active', isWa);
    const waBox = document.getElementById('qc-addr-wa-box');
    const manBox = document.getElementById('qc-addr-manual-box');
    if (waBox) waBox.style.display = isWa ? 'block' : 'none';
    if (manBox) manBox.style.display = isWa ? 'none' : 'grid';
}

async function qcSendAddressWhatsApp() {
    const statusEl = document.getElementById('qc-addr-wa-status');
    const leadId = window.currentLeadData?.lead_id || window.currentLeadId;
    const phone = document.getElementById('qc-addr-mobile')?.value || document.getElementById('de-phone')?.value || '';
    if (!leadId) return;
    if (statusEl) { statusEl.innerText = 'Sending...'; statusEl.style.color = '#64748b'; }
    try {
        const res = await fetch(`${API_URL}/leads/${leadId}/send-address-whatsapp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({ phone })
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        if (statusEl) { statusEl.innerText = '✓ Address form sent on WhatsApp!'; statusEl.style.color = '#16a34a'; }
        if (typeof qcShowSuccessToast === 'function') qcShowSuccessToast('WhatsApp Address Form Sent Successfully!');
    } catch (e) {
        if (statusEl) { statusEl.innerText = 'Failed: ' + e.message; statusEl.style.color = '#dc2626'; }
    }
}

function qcConfirmOrderPreview() {
    const items = Object.entries(qcLineItems).map(([pid, item]) => ({
        product_id: pid,
        name: item.name,
        qty: item.qty,
        price: item.price,
        discount: item.discount
    }));
    if (items.length === 0) return alert('Please select at least one product.');

    let subtotal = 0, totalDiscount = 0;
    items.forEach(i => { subtotal += i.qty * i.price; totalDiscount += i.discount; });
    const grandTotal = Math.max(0, subtotal - totalDiscount);
    const advance = parseFloat(document.getElementById('qc-advance-amt')?.value) || 0;
    const balance = Math.max(0, grandTotal - advance);

    const custName = document.getElementById('qc-addr-name')?.value || document.getElementById('qc-farmer-name')?.value || '-';
    const phone = document.getElementById('qc-addr-mobile')?.value || document.getElementById('de-phone')?.value || '-';
    const addrParts = [
        document.getElementById('qc-addr-street')?.value,
        document.getElementById('qc-addr-area')?.value,
        document.getElementById('qc-addr-landmark')?.value,
        document.getElementById('qc-addr-taluk')?.value,
        document.getElementById('qc-addr-district')?.value,
        document.getElementById('qc-addr-state')?.value,
        document.getElementById('qc-addr-pincode')?.value
    ].filter(Boolean).join(', ');
    const delType = document.getElementById('qc-delivery-type')?.value || 'Post';

    const revBox = document.getElementById('qc-review-content');
    if (revBox) {
        revBox.innerHTML = `
            <div style="background:#f8fafc; padding:0.65rem 0.85rem; border-radius:8px;">
                <div><strong>Customer:</strong> ${custName} (${phone})</div>
                <div><strong>Address:</strong> ${addrParts || '-'}</div>
                <div><strong>Delivery Type:</strong> ${delType}</div>
            </div>
            <div style="background:#f8fafc; padding:0.65rem 0.85rem; border-radius:8px;">
                <strong>Products:</strong>
                ${items.map(i => `<div style="display:flex; justify-content:space-between; margin-top:3px;"><span>${i.name} × ${i.qty}</span><b>₹${((i.qty * i.price) - i.discount).toFixed(2)}</b></div>`).join('')}
            </div>
            <div style="background:#f0fdf4; padding:0.65rem 0.85rem; border-radius:8px; border:1px solid #bbf7d0;">
                <div style="display:flex; justify-content:space-between;"><span>Grand Total:</span><b>₹${grandTotal.toFixed(2)}</b></div>
                <div style="display:flex; justify-content:space-between;"><span>Advance Paid:</span><b style="color:#16a34a;">₹${advance.toFixed(2)}</b></div>
                <div style="display:flex; justify-content:space-between; border-top:1px dashed #86efac; margin-top:4px; padding-top:4px;"><span>Balance Due:</span><b>₹${balance.toFixed(2)}</b></div>
            </div>
        `;
    }

    const revBlock = document.getElementById('qc-block-review');
    const footerBtn = document.getElementById('qc-btn-confirm-order');
    if (footerBtn) footerBtn.style.display = 'none';
    if (revBlock) {
        revBlock.style.display = 'block';
        revBlock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

function qcEditOrderFromReview() {
    const revBlock = document.getElementById('qc-block-review');
    const footerBtn = document.getElementById('qc-btn-confirm-order');
    if (revBlock) revBlock.style.display = 'none';
    if (footerBtn) footerBtn.style.display = 'inline-flex';
    document.getElementById('qc-block-products')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

let _qcSubmittingOrder = false;
async function qcFinalSubmitOrder() {
    if (_qcSubmittingOrder) return;
    const leadId = window.currentLeadData?.lead_id || window.currentLeadId;
    const items = Object.entries(qcLineItems).map(([pid, item]) => ({
        product_id: pid,
        qty: item.qty,
        price: item.price,
        discount: item.discount
    }));
    if (items.length === 0) return alert('Please select at least one product.');
    _qcSubmittingOrder = true;
    const submitBtn = document.querySelector('#qc-review-block button[onclick*="qcFinalSubmitOrder"]');
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating Order...';
    }
    try {

    let subtotal = 0, totalDiscount = 0;
    items.forEach(i => { subtotal += i.qty * i.price; totalDiscount += i.discount; });
    const grandTotal = Math.max(0, subtotal - totalDiscount);
    const advance = parseFloat(document.getElementById('qc-advance-amt')?.value) || 0;

    const payload = {
        customer_name: document.getElementById('qc-addr-name')?.value || document.getElementById('qc-farmer-name')?.value || '',
        phone: document.getElementById('qc-addr-mobile')?.value || document.getElementById('de-phone')?.value || '',
        street: document.getElementById('qc-addr-street')?.value || '',
        area: document.getElementById('qc-addr-area')?.value || '',
        landmark: document.getElementById('qc-addr-landmark')?.value || '',
        taluk: document.getElementById('qc-addr-taluk')?.value || '',
        district: document.getElementById('qc-addr-district')?.value || '',
        state: document.getElementById('qc-addr-state')?.value || 'Karnataka',
        pincode: document.getElementById('qc-addr-pincode')?.value || '',
        delivery_type: document.getElementById('qc-delivery-type')?.value || 'Post',
        items,
        total_amount: grandTotal,
        discount: totalDiscount,
        advance_amount: advance,
        balance_amount: Math.max(0, grandTotal - advance),
        interested_product: document.getElementById('qc-prod-type')?.value || '',
        requirement_details: document.getElementById('qc-prod-detail')?.value || '',
        decision_engine_state: qcCollectState()
    };

    try {
        const res = await fetch(`${API_URL}/leads/${leadId}/conversion-order`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.message);
        qcShowSuccessToast(`Order #${data.order_id} created successfully!`);
        if (typeof closeDecisionEngine === 'function') closeDecisionEngine();
        if (typeof loadLeads === 'function') loadLeads();
    } catch (e) {
        alert('Error creating order: ' + e.message);
    }
    } finally {
        _qcSubmittingOrder = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = origBtnHtml;
        }
    }
}

const QC_LOCATION_DATA = {
    'Karnataka': {
        'Bengaluru Urban': ['Bengaluru North', 'Bengaluru South', 'Bengaluru East', 'Yelahanka', 'Anekal'],
        'Bengaluru Rural': ['Devanahalli', 'Doddaballapura', 'Hosakote', 'Nelamangala'],
        'Mysuru': ['Mysuru', 'Nanjangud', 'T. Narasipura', 'Hunsur', 'Periyapatna', 'K.R. Nagar', 'H.D. Kote'],
        'Belagavi': ['Belagavi', 'Gokak', 'Athani', 'Chikkodi', 'Bailhongal', 'Saundatti', 'Ramdurg'],
        'Hubballi-Dharwad': ['Hubballi', 'Dharwad', 'Kalghatgi', 'Kundgol', 'Navalgund'],
        'Shivamogga': ['Shivamogga', 'Bhadravati', 'Sagar', 'Shikaripura', 'Sorab', 'Thirthahalli', 'Hosanagara'],
        'Tumakuru': ['Tumakuru', 'Tiptur', 'Sira', 'Madhugiri', 'Gubbi', 'Kunigal', 'Pavagada'],
        'Mandya': ['Mandya', 'Maddur', 'Malavalli', 'Pandavapura', 'Srirangapatna', 'Nagamangala', 'K.R. Pet'],
        'Hassan': ['Hassan', 'Arsikere', 'Channarayapatna', 'Holenarasipura', 'Belur', 'Sakleshpur', 'Alur'],
        'Dakshina Kannada': ['Mangaluru', 'Bantwal', 'Belthangady', 'Puttur', 'Sullia'],
        'Udupi': ['Udupi', 'Kundapura', 'Karkala', 'Brahmavar', 'Byndoor'],
        'Ballari': ['Ballari', 'Sandur', 'Siruguppa', 'Kampli', 'Kurugodu'],
        'Kalaburagi': ['Kalaburagi', 'Aland', 'Afzalpur', 'Chincholi', 'Chittapur', 'Jevargi', 'Sedam'],
        'Vijayapura': ['Vijayapura', 'Indi', 'Sindagi', 'Basavana Bagewadi', 'Muddebihal']
    },
    'Telangana': {
        'Hyderabad': ['Amberpet', 'Ameerpet', 'Charminar', 'Khairatabad', 'Secunderabad'],
        'Rangareddy': ['Chevella', 'Ibrahimpatnam', 'Maheshwaram', 'Rajendranagar', 'Shamshabad'],
        'Warangal': ['Warangal', 'Hanamkonda', 'Narsampet', 'Wardhannapet'],
        'Nizamabad': ['Nizamabad', 'Armoor', 'Bodhan', 'Balkonda'],
        'Karimnagar': ['Karimnagar', 'Huzurabad', 'Manakondur']
    },
    'Andhra Pradesh': {
        'Guntur': ['Guntur', 'Tenali', 'Mangalagiri', 'Ponnur'],
        'Krishna': ['Vijayawada', 'Machilipatnam', 'Gudivada', 'Nuzvid'],
        'Chittoor': ['Chittoor', 'Tirupati', 'Madanapalle', 'Srikalahasti'],
        'Anantapur': ['Anantapur', 'Dharmavaram', 'Hindupur', 'Kadiri', 'Tadipatri']
    },
    'Tamil Nadu': {
        'Chennai': ['Egmore', 'Mylapore', 'Guindy', 'Velachery'],
        'Coimbatore': ['Coimbatore North', 'Coimbatore South', 'Pollachi', 'Mettupalayam'],
        'Salem': ['Salem', 'Attur', 'Mettur', 'Omalur']
    },
    'Maharashtra': {
        'Pune': ['Pune City', 'Haveli', 'Baramati', 'Maval', 'Shirur'],
        'Kolhapur': ['Karvir', 'Hatkanangale', 'Shirol', 'Kagal'],
        'Solapur': ['Solapur North', 'Barshi', 'Pandharpur', 'Sangola']
    },
    'Kerala': {
        'Ernakulam': ['Kanayannur', 'Kochi', 'Aluva', 'Muvattupuzha'],
        'Thrissur': ['Thrissur', 'Chalakudy', 'Chavakkad', 'Kodungallur'],
        'Palakkad': ['Palakkad', 'Alathur', 'Chittur', 'Ottapalam']
    }
};

function qcInitLocationStates() {
    const stateList = document.getElementById('qc-state-list');
    const stateInp = document.getElementById('qc-addr-state');
    if (stateList && window.LocationService) {
        const states = window.LocationService.getStates();
        if (states && states.length > 0) {
            stateList.innerHTML = states.map(s => `<option value="${s}">`).join('');
        }
    }
    qcOnStateChange(stateInp?.value || 'Karnataka');
}

async function qcCopyLastAddress() {
    const phone = document.getElementById('qc-addr-mobile')?.value || document.getElementById('de-phone')?.value || '';
    if (!phone) return alert('Customer phone number is missing.');
    try {
        const res = await fetch(`${API_URL}/orders?search=${encodeURIComponent(phone)}`, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        const data = await res.json();
        const orders = Array.isArray(data) ? data : (data.orders || []);
        if (orders.length === 0) {
            return alert('No previous order address found for this customer.');
        }
        const o = orders[0];
        const setVal = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
        setVal('qc-addr-name', o.customer_name);
        setVal('qc-addr-mobile', o.phone);
        setVal('qc-addr-street', o.street || o.address);
        setVal('qc-addr-area', o.area);
        setVal('qc-addr-landmark', o.landmark);
        setVal('qc-addr-state', o.state || 'Karnataka');
        qcOnStateChange(o.state || 'Karnataka');
        setVal('qc-addr-district', o.district);
        qcOnDistrictChange(o.district || '');
        setVal('qc-addr-taluk', o.taluk);
        setVal('qc-addr-pincode', o.pincode);
        if (typeof qcShowSuccessToast === 'function') qcShowSuccessToast('Copied address from last order!');
    } catch (e) {
        alert('Could not fetch last order address.');
    }
}

function qcOnStateChange(stateVal) {
    const distList = document.getElementById('qc-district-list');
    const distInput = document.getElementById('qc-addr-district');
    const talukInput = document.getElementById('qc-addr-taluk');
    const talukList = document.getElementById('qc-taluk-list');
    if (distInput) distInput.value = '';
    if (talukInput) talukInput.value = '';
    if (talukList) talukList.innerHTML = '';
    if (!distList) return;
    const districts = window.LocationService
        ? window.LocationService.getDistricts(stateVal)
        : Object.keys(QC_LOCATION_DATA[stateVal] || {});
    distList.innerHTML = districts.map(d => `<option value="${d}">`).join('');
}

function qcOnDistrictChange(distVal) {
    const stateVal = document.getElementById('qc-addr-state')?.value || 'Karnataka';
    const talukList = document.getElementById('qc-taluk-list');
    const talukInput = document.getElementById('qc-addr-taluk');
    if (talukInput) talukInput.value = '';
    if (!talukList) return;
    const taluks = window.LocationService
        ? window.LocationService.getTaluks(stateVal, distVal)
        : ((QC_LOCATION_DATA[stateVal] && QC_LOCATION_DATA[stateVal][distVal]) || []);
    talukList.innerHTML = taluks.map(t => `<option value="${t}">`).join('');
}

async function qcOnPincodeInput(pin) {
    const clean = String(pin || '').replace(/\D/g, '');
    if (clean.length !== 6) return;
    try {
        const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
        const data = await res.json();
        const po = data?.[0]?.PostOffice?.[0];
        if (po) {
            const stEl = document.getElementById('qc-addr-state');
            const distEl = document.getElementById('qc-addr-district');
            if (stEl && po.State) {
                stEl.value = po.State;
                qcOnStateChange(po.State);
            }
            if (distEl && po.District) {
                distEl.value = po.District;
                qcOnDistrictChange(po.District);
            }
        }
    } catch (e) { /* silent */ }
}

if (typeof window !== 'undefined' && window.socket && typeof window.socket.on === 'function') {
    window.socket.on('lead_address_updated', (payload) => {
        const curId = window.currentLeadData?.lead_id || window.currentLeadId;
        if (!payload || String(payload.lead_id) !== String(curId) || !payload.address) return;
        const a = payload.address;
        const setVal = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
        setVal('qc-addr-name', a.name);
        setVal('qc-addr-mobile', a.mobile_number);
        setVal('qc-addr-street', a.street);
        setVal('qc-addr-area', a.area);
        setVal('qc-addr-landmark', a.landmark);
        setVal('qc-addr-state', a.state);
        setVal('qc-addr-district', a.district);
        setVal('qc-addr-taluk', a.taluk);
        setVal('qc-addr-pincode', a.pincode);
        if (typeof qcShowSuccessToast === 'function') qcShowSuccessToast('Customer submitted address on WhatsApp!');
    });
}

function qcShowSuccessToast(message) {
    const existing = document.getElementById('qc-success-toast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.id = 'qc-success-toast';
    toast.style.cssText = 'position:fixed; top:24px; right:24px; z-index:999999; background:linear-gradient(135deg,#16a34a,#15803d); color:#fff; padding:0.9rem 1.35rem; border-radius:12px; box-shadow:0 12px 30px rgba(22,163,74,0.35); display:flex; align-items:center; gap:0.65rem; font-family:Inter,sans-serif; font-size:0.9rem; font-weight:600; animation:fadeIn 0.2s ease;';
    toast.innerHTML = `<i class="fa-solid fa-circle-check" style="font-size:1.15rem;"></i><span>${message}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.transition = 'opacity 0.3s ease';
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

window.closeDecisionEngine = function () {
    sessionStorage.removeItem('qc_open_lead_id');
    try {
        const u = new URL(window.location.href);
        if (u.searchParams.has('modal')) {
            u.searchParams.delete('modal');
            window.history.replaceState({}, '', u.toString());
        }
    } catch (_) {}
    const modal = document.getElementById('decisionEngineModal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('open');
    }
    if (typeof qcCloseWhatsAppVerify === 'function') qcCloseWhatsAppVerify();
    document.body.style.overflow = '';
};

function qcHandleProofUpload(input) {
    const file = input.files?.[0];
    const box = document.getElementById('qc-proof-preview-box');
    if (!file || !box) return;
    document.getElementById('qc-proof-filename').innerText = file.name;
    const thumb = document.getElementById('qc-proof-thumb');
    if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (e) => { thumb.src = e.target.result; };
        reader.readAsDataURL(file);
    } else {
        thumb.src = '';
    }
    box.style.display = 'flex';
}

let qcDraftTimer = null;
function qcCollectState() {
    return {
        call_status: document.getElementById('de-call-status')?.value || '',
        interest: document.getElementById('qc-interest')?.value || '',
        farmer_name: document.getElementById('qc-farmer-name')?.value || '',
        village: document.getElementById('qc-village')?.value || '',
        prod_type: document.getElementById('qc-prod-type')?.value || '',
        prod_detail: document.getElementById('qc-prod-detail')?.value || '',
        decision: document.getElementById('qc-decision')?.value || '',
        selected_products: Array.from(qcSelectedProductIds),
        line_items: qcLineItems,
        delivery_type: document.getElementById('qc-delivery-type')?.value || ''
    };
}

function qcAutoSaveDraft() {
    const leadId = window.currentLeadData?.lead_id || window.currentLeadId;
    if (!leadId) return;
    const ind = document.getElementById('qc-draft-indicator');
    if (ind) {
        ind.innerText = 'Saving draft...';
        ind.style.color = '#64748b';
    }
    clearTimeout(qcDraftTimer);
    qcDraftTimer = setTimeout(async () => {
        try {
            const state = qcCollectState();
            if (window.currentLeadData) window.currentLeadData.decision_engine_state = state;
            await fetch(`${API_URL}/leads/${leadId}/conversion-draft`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({
                    decision_engine_state: state,
                    score: state.interest,
                    customer_name: state.farmer_name,
                    village: state.village,
                    interested_product: state.prod_type,
                    requirement_details: state.prod_detail
                })
            });
            if (ind) {
                ind.innerText = '✓ Draft saved';
                ind.style.color = '#16a34a';
            }
        } catch (e) { /* silent auto-save */ }
    }, 400);
}

function qcSaveDraft() {
    qcAutoSaveDraft();
    if (typeof closeDecisionEngine === 'function') closeDecisionEngine();
}

// Clean override for Quick Order Conversion Progressive Timeline
window.handleLeadConversionModal = function () {
    const modal = document.getElementById('decisionEngineModal');
    if (!modal) return;
    const phone = document.getElementById('leadDetailPhone')?.textContent?.trim() || window.currentLeadData?.phone || '-';
    const name = document.getElementById('leadDetailName')?.textContent?.trim() || '';
    const village = window.currentLeadData?.village || '';

    const phoneDisp = document.getElementById('qc-phone-display');
    if (phoneDisp) phoneDisp.innerText = phone;
    const phoneInp = document.getElementById('de-phone');
    if (phoneInp) phoneInp.value = phone;

    const nameInp = document.getElementById('qc-farmer-name');
    if (nameInp) nameInp.value = (name && name !== '-') ? name : '';
    const vilInp = document.getElementById('qc-village');
    if (vilInp) vilInp.value = (village && village !== '-') ? village : '';

    // Reset progressive blocks & pills
    const csEl = document.getElementById('de-call-status'); if (csEl) csEl.value = '';
    const qiEl = document.getElementById('qc-interest'); if (qiEl) qiEl.value = '';
    const qpEl = document.getElementById('qc-prod-type'); if (qpEl) qpEl.value = '';
    document.querySelectorAll('#qcWizardBody .status-pill').forEach(p => p.classList.remove('active'));
    const ib = document.getElementById('qc-block-interest'); if (ib) ib.style.display = 'none';
    const cb = document.getElementById('qc-block-customer'); if (cb) cb.style.display = 'none';
    const db = document.getElementById('qc-prod-detail-box'); if (db) db.style.display = 'none';
    const dec = document.getElementById('qc-block-decision'); if (dec) dec.style.display = 'none';
    const decInp = document.getElementById('qc-decision'); if (decInp) decInp.value = '';
    const pb = document.getElementById('qc-block-products'); if (pb) pb.style.display = 'none';
    qcSelectedProductIds.clear();

    if (modal.parentElement !== document.body) {
        document.body.appendChild(modal);
    }
    document.body.style.overflow = 'hidden';
    modal.style.display = 'flex';
    modal.classList.add('open');
    const lid = window.currentLeadData?.lead_id || window.currentLeadId;
    if (lid) sessionStorage.setItem('qc_open_lead_id', String(lid));
    try {
        const u = new URL(window.location.href);
        u.searchParams.set('modal', 'quick-order');
        window.history.replaceState({}, '', u.toString());
    } catch (_) {}

    // Fetch verified WhatsApp OCR payment proof immediately
    if (typeof qcFetchVerifiedPayment === 'function') qcFetchVerifiedPayment();

    // Restore saved draft state directly from DB (leads.decision_engine_state)
    try {
        const lid = window.currentLeadData?.lead_id || window.currentLeadId;
        let rawState = window.currentLeadData?.decision_engine_state;
        if (!rawState && lid) {
            fetch(`${API_URL}/leads/${lid}`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
            })
            .then(r => r.json())
            .then(d => {
                const l = d.lead || d;
                if (l && l.decision_engine_state) {
                    if (window.currentLeadData) window.currentLeadData.decision_engine_state = l.decision_engine_state;
                }
            }).catch(() => {});
        }
        const st = typeof rawState === 'string' ? JSON.parse(rawState) : rawState;
        if (st && typeof st === 'object') {
            if (st.call_status) {
                const btn = document.querySelector(`#de-call-status-wrapper .status-pill[data-value="${st.call_status}"]`);
                if (btn) qcSelectCallStatus(st.call_status, btn);
            }
            if (st.interest) {
                const btn = document.querySelector(`#qc-interest-wrapper .status-pill[data-value="${st.interest}"]`);
                if (btn) qcSelectInterest(st.interest, btn);
            }
            if (st.farmer_name && nameInp) nameInp.value = st.farmer_name;
            if (st.village && vilInp) vilInp.value = st.village;
            if (st.prod_type) {
                const btn = document.querySelector(`#qc-prod-wrapper .status-pill[data-value="${st.prod_type}"]`);
                if (btn) qcSelectProductType(st.prod_type, btn);
            }
            if (st.prod_detail) {
                const det = document.getElementById('qc-prod-detail');
                if (det) det.value = st.prod_detail;
            }
            if (st.decision) {
                const btn = document.querySelector(`#qc-decision-wrapper .status-pill[data-value="${st.decision}"]`);
                if (btn) qcSelectDecision(st.decision, btn);
            }
            if (Array.isArray(st.selected_products) && st.selected_products.length > 0) {
                qcSelectedProductIds = new Set(st.selected_products.map(String));
                qcLineItems = st.line_items || {};
                qcRenderCalcSection();
            }
            if (st.delivery_type) {
                const btn = document.querySelector(`#qc-delivery-wrapper .status-pill[data-value="${st.delivery_type}"]`);
                if (btn) qcSelectDeliveryType(st.delivery_type, btn);
            }
            if (st.address && typeof st.address === 'object') {
                const setVal = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
                setVal('qc-addr-name', st.address.name);
                setVal('qc-addr-mobile', st.address.mobile_number);
                setVal('qc-addr-street', st.address.street);
                setVal('qc-addr-area', st.address.area);
                setVal('qc-addr-landmark', st.address.landmark);
                setVal('qc-addr-state', st.address.state);
                setVal('qc-addr-district', st.address.district);
                setVal('qc-addr-taluk', st.address.taluk);
                setVal('qc-addr-pincode', st.address.pincode);
            }
        }
    } catch (e) { /* ignore invalid draft JSON */ }
};

function deShowWizardPane(paneId, stepNum) {
    document.querySelectorAll('#decisionEngineModal .wizard-step').forEach(el => {
        el.style.display = 'none';
    });
    const target = document.getElementById(paneId);
    if (target) target.style.display = 'block';

    for (let i = 1; i <= 5; i++) {
        const ind = document.getElementById(`step${i}-ind`);
        if (ind) {
            const isAct = i === stepNum;
            ind.classList.toggle('active', isAct);
            ind.style.background = isAct ? '#dcfce7' : 'transparent';
            ind.style.color = isAct ? '#166534' : (i < stepNum ? '#0f172a' : '#64748b');
        }
    }
}

function deHandleStep1Next() {
    const callStatus = document.getElementById('de-call-status')?.value;
    if (!callStatus) return alert('Please select a Call Status.');

    if (callStatus === 'Received' || callStatus === 'Booked' || callStatus === 'WhatsApp') {
        deShowWizardPane('wizard-step-interest', 2);
    } else if (callStatus === 'Not Interested') {
        deShowWizardPane('wizard-step-close', 2);
    } else {
        // Not Received, Switched Off, Busy, Not Reachable -> Schedule Follow-up
        deShowWizardPane('wizard-step-followup', 2);
    }
}

function deSelectInterest(val, btn) {
    document.getElementById('de-customer-interest').value = val;
    document.querySelectorAll('#de-interest-wrapper .status-pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');
}

function deHandleInterestNext() {
    const interest = document.getElementById('de-customer-interest')?.value;
    if (!interest) return alert('Please select Customer Interest.');

    if (interest === 'Hot / Interested') {
        deShowWizardPane('wizard-step-2', 3);
    } else if (interest === 'Mid / Later') {
        deShowWizardPane('wizard-step-followup', 3);
    } else {
        deShowWizardPane('wizard-step-close', 3);
    }
}

function deSelectProdReq(type, btn) {
    document.getElementById('de-prod-req-type').value = type;
    document.querySelectorAll('#de-prod-req-wrapper .status-pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');

    document.getElementById('de-req-trolley-box').style.display = type === 'Trolley' ? 'block' : 'none';
    document.getElementById('de-req-dumper-box').style.display = type === 'Dumper' ? 'block' : 'none';
    document.getElementById('de-req-other-box').style.display = type === 'Other Products' ? 'block' : 'none';
}

function deHandleCustomerReqNext() {
    const reqType = document.getElementById('de-prod-req-type')?.value;
    if (!reqType) return alert('Please select a Product Requirement (Trolley, Dumper, or Other Products).');
    deShowWizardPane('wizard-step-3', 4);
}

function deSaveFollowUpPreview() {
    const dt = document.getElementById('de-followup-datetime')?.value;
    if (!dt) return alert('Please select a Follow-up Date & Time.');
    alert('Follow-up scheduled (UI Preview). Ready for backend wiring once approved!');
    if (typeof closeDecisionEngine === 'function') closeDecisionEngine();
}

function deCloseLeadPreview() {
    const rem = document.getElementById('de-close-remarks')?.value?.trim();
    if (!rem) return alert('Please enter Closing Remarks.');
    alert('Lead marked as Not Interested & Closed (UI Preview). Ready for backend wiring once approved!');
    if (typeof closeDecisionEngine === 'function') closeDecisionEngine();
}

function deSelectSalesStatus(val, btn) {
    const input = document.getElementById('de-sales-status');
    if (input) input.value = val;
    document.querySelectorAll('#de-sales-status-wrapper .status-pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');
    if (val === 'followup') {
        deShowWizardPane('wizard-step-followup', 4);
    } else if (val === 'converted') {
        deShowWizardPane('wizard-step-4', 5);
    }
}

function deNextStep(targetStep) {
    const callStatus = document.getElementById('de-call-status').value;

    if (currentStep === 1) {
        if (!callStatus) {
            window.showAlert("Selection Required", "Please select a Call Status", "info");
            return;
        }

        // Routing logic based on Call Status
        const currentAttemptInput = document.getElementById('de-call-attempt');
        const currentAttempt = currentAttemptInput ? currentAttemptInput.value : '1';
        const unsuccessfulStatuses = ['Not Received', 'Switched Off', 'Busy', 'Not Reachable', 'Not Interested'];

        if (currentAttempt == '3' && unsuccessfulStatuses.includes(callStatus)) {
            // Force Lost Status
            hideAllSubforms();
            targetStep = 3;
            document.getElementById('de-sales-status-container').style.display = 'block';
            const salesStatusSelect = document.getElementById('de-sales-status');
            if (salesStatusSelect) {
                salesStatusSelect.value = 'lost';
                handleSalesStatusChange('lost');
            }
            window.showAlert("Max Attempts Reached", "This is the 3rd unsuccessful attempt. Lead is being marked as Lost.", "warning");
        } else if (leadPath === 'quick_order') {
            // Booked -> Skip to Decision
            hideAllSubforms();
            targetStep = 3;
            document.getElementById('de-sales-status-container').style.display = 'block';
            document.getElementById('de-sales-status').value = 'Ordered';
            handleSalesStatusChange('Ordered');
        } else if (leadPath === 'not_interested') {
            // Not Interested -> Skip Customer, go to Decision and auto-select
            hideAllSubforms();
            targetStep = 3;
            document.getElementById('de-sales-status-container').style.display = 'block';
            const salesStatusSelect = document.getElementById('de-sales-status');
            if (salesStatusSelect) {
                salesStatusSelect.value = 'not_interested';
                handleSalesStatusChange('not_interested');
            }
        } else if (leadPath === 'not_connected') {
            // Not connected -> Skip to Form directly
            hideAllSubforms();
            targetStep = 3; // Decision step now houses the not connected log
            // Hide standard sales status, show not connected log immediately
            document.getElementById('de-sales-status-container').style.display = 'none';
            document.getElementById('de-form-notconnected').style.display = 'block';
            document.getElementById('de-nc-date').setAttribute('required', 'true');
            // Auto-set tomorrow's date
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            tomorrow.setHours(10, 0, 0, 0);
            const offset = tomorrow.getTimezoneOffset() * 60000;
            const localISOTime = (new Date(tomorrow - offset)).toISOString().slice(0, 16);
            document.getElementById('de-nc-date').value = localISOTime;
            const currentCount = (window.currentLeadData ? window.currentLeadData.call_count : 0) || 0;
            const nextAttempt = Math.min(currentCount + 1, 3);
            const attemptSelect = document.getElementById('de-nc-attempt');
            if (attemptSelect) {
                if (nextAttempt === 1) attemptSelect.value = "1st Attempt";
                else if (nextAttempt === 2) attemptSelect.value = "2nd Attempt";
                else if (nextAttempt === 3) attemptSelect.value = "3rd Attempt";
            }

            // In not_connected path, Step 3 should show Save button
            if (document.getElementById('de-next-3')) document.getElementById('de-next-3').style.display = 'none';
            if (document.getElementById('de-save-3')) document.getElementById('de-save-3').style.display = 'block';
        } else {
            // Normal flow -> go to Step 2
            targetStep = 2;
            document.getElementById('de-sales-status-container').style.display = 'block';
            
            // Intelligent Step Jump
            if (window.currentLeadData && window.currentLeadData.decision_engine_state) {
                let stateObj = window.currentLeadData.decision_engine_state;
                if (typeof stateObj === 'string') {
                    try { stateObj = JSON.parse(stateObj); } catch(e) {}
                }
                if (stateObj && stateObj.lastStep && stateObj.lastStep > 2) {
                    targetStep = stateObj.lastStep;
                }
            }
        }
    } else if (currentStep === 2) {
        targetStep = 3;
    } else if (currentStep === 3) {
        targetStep = 4;
    }

    goToStep(targetStep);
}

function dePrevStep(targetStep) {
    // Reverse routing logic
    if (currentStep === 3) {
        if (leadPath === 'quick_order' || leadPath === 'not_connected') {
            targetStep = 1;
        } else {
            targetStep = 2;
        }
    } else if (currentStep === 4) {
        targetStep = 3;
    }

    goToStep(targetStep);
}

function goToStep(step) {
    // Hide all steps
    for (let i = 1; i <= 4; i++) {
        const el = document.getElementById(`wizard-step-${i}`);
        if (el) el.style.display = 'none';

        const ind = document.getElementById(`step${i}-ind`);
        if (ind) ind.classList.remove('active');
    }

    // Show target step
    document.getElementById(`wizard-step-${step}`).style.display = 'block';

    // Update indicator up to this step
    for (let i = 1; i <= step; i++) {
        const ind = document.getElementById(`step${i}-ind`);
        if (ind) ind.classList.add('active');
    }

    currentStep = step;

    // Fix: If we reach Step 4 and it's an Order path, ensure amounts are calculated
    if (step === 4) {
        const salesStatus = document.getElementById('de-sales-status').value;
        if (salesStatus === 'Ordered') {
            calculateOrderAmounts();
        }
    }

    // Save state whenever step changes
    if (step > 1) {
        saveDecisionEngineState();
    }
}

let deSaveTimeout = null;
async function saveDecisionEngineState() {
    if (deSaveTimeout) clearTimeout(deSaveTimeout);
    deSaveTimeout = setTimeout(async () => {
        const leadId = window.currentViewingLeadId;
        if (!leadId) return;

        const state = {
            lastStep: currentStep,
            fields: {
                'de-customer-name': document.getElementById('de-customer-name')?.value,
                'de-village': document.getElementById('de-village')?.value,
                'de-taluk': document.getElementById('de-taluk')?.value,
                'de-district': document.getElementById('de-district')?.value,
                'de-pincode': document.getElementById('de-pincode')?.value,
                'de-state': document.getElementById('de-state')?.value,
                'de-language': document.getElementById('de-language')?.value,
                'de-sales-status': document.getElementById('de-sales-status')?.value,
                'de-nc-date': document.getElementById('de-nc-date')?.value,
                'de-nc-attempt': document.getElementById('de-nc-attempt')?.value,
                'de-lost-reason': document.getElementById('de-lost-reason')?.value,
                'de-followup-date': document.getElementById('de-followup-date')?.value,
                'de-feedback-satisfaction': document.getElementById('de-feedback-satisfaction')?.value,
                'de-current-crop': document.getElementById('de-current-crop')?.value,
                'de-acreage': document.getElementById('de-acreage')?.value
            }
        };

        try {
            const token = localStorage.getItem('token');
            await fetch(`${window.API_URL}/leads/${leadId}/de-state`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ decision_engine_state: state })
            });
            if (window.currentLeadData) {
                window.currentLeadData.decision_engine_state = state;
            }
        } catch (e) {
            console.error('Failed to save state:', e);
        }
    }, 1000);
}

function restoreDecisionEngineState(state) {
    if (!state || !state.fields) return false;
    
    for (const [id, value] of Object.entries(state.fields)) {
        const el = document.getElementById(id);
        if (el && value !== undefined && value !== null && value !== '') {
            el.value = value;
            
            // Re-trigger visual updates for pill grids
            if (id === 'de-sales-status') {
                 const pills = document.querySelectorAll('#de-sales-status-wrapper .status-pill');
                 pills.forEach(p => p.classList.remove('active'));
                 const target = Array.from(pills).find(p => p.dataset.value === value);
                 if (target) target.classList.add('active');
            }
        }
    }
    
    // We explicitly do not restore de-call-status because they MUST click it fresh on step 1.
    const restoredState = document.getElementById('de-state')?.value || 'Karnataka';
    const restoredDistrict = document.getElementById('de-district')?.value || '';
    const restoredTaluk = document.getElementById('de-taluk')?.value || '';
    if (typeof window.initDecisionEngineLocationComboboxes === 'function') {
        window.initDecisionEngineLocationComboboxes(restoredState, restoredDistrict, restoredTaluk);
    }
    return state.lastStep;
}

function resetDecisionEngine() {
    currentStep = 1;
    leadPath = 'normal';

    hideAllSubforms();

    // Clear status
    document.getElementById('de-call-status').value = '';
    document.querySelectorAll('.status-pill').forEach(btn => btn.classList.remove('active'));

    // Clear Customer Details
    document.getElementById('de-customer-name').value = '';
    document.getElementById('de-village').value = '';
    if (document.getElementById('de-taluk')) document.getElementById('de-taluk').value = '';
    document.getElementById('de-district').value = '';
    document.getElementById('de-pincode').value = '';
    document.getElementById('de-state').value = 'Karnataka'; // default
    if (typeof window.initDecisionEngineLocationComboboxes === 'function') {
        window.initDecisionEngineLocationComboboxes('Karnataka', '', '');
    }

    // Clear product selections
    const productSelect = document.getElementById('de-products');
    if (productSelect) {
        Array.from(productSelect.options).forEach(opt => opt.selected = false);
    }

    // Clear amounts
    document.getElementById('de-order-discount').value = 0;
    document.getElementById('de-order-advance').value = 0;
    document.getElementById('de-order-total').value = 0;
    document.getElementById('de-order-final').value = 0;
    document.getElementById('de-order-due').value = 0;

    // Reset Delivery Type
    if (document.getElementById('de-delivery-type')) document.getElementById('de-delivery-type').value = 'Post office COD';
    if (document.getElementById('de-delivery-other')) document.getElementById('de-delivery-other').value = '';
    if (document.getElementById('de-delivery-other-wrapper')) document.getElementById('de-delivery-other-wrapper').style.display = 'none';

    document.getElementById('de-sales-status-container').style.display = 'block';
    document.getElementById('de-sales-status').value = '';

    if (document.getElementById('de-next-3')) document.getElementById('de-next-3').style.display = 'block';
    if (document.getElementById('de-save-3')) document.getElementById('de-save-3').style.display = 'none';

    handleSalesStatusChange('');
    goToStep(1);
}

// ─── Auto Calculations ────────────────────────────────────────

// calculateOrderAmounts moved to line 84 to support prefix handling

// ─── Submission ───────────────────────────────────────────────

async function submitDecisionEngine() {
    const callStatus = document.getElementById('de-call-status').value;
    const submitBtn = document.getElementById('de-submit-btn');
    const token = localStorage.getItem('token');

    // --- Validation ---
    if (leadPath === 'not_connected') {
        const dateStr = document.getElementById('de-nc-date').value;
        if (!dateStr) return window.showAlert("Required", "Please provide a Next Call Date.", "error");
    } else {
        const salesStatus = document.getElementById('de-sales-status').value;
        if (salesStatus === 'Ordered') {
            const adv = parseFloat(document.getElementById('de-order-advance').value) || 0;
            const file = document.getElementById('de-order-screenshot').files[0];
            if (adv > 0 && !file) {
                return window.showAlert("Payment Record", "Payment screenshot is required when advance is recorded.", "error");
            }
        } else if (['Hot/Very Interested', 'Mild/Later'].includes(salesStatus)) {
            if (!document.getElementById('de-followup-date').value) {
                if (submitBtn) { submitBtn.innerHTML = 'Save Changes <i class="fas fa-check ml-2"></i>'; submitBtn.disabled = false; }
                return window.showAlert("Required", "Please provide a Next Follow-up Date.", "error");
            }
        } else if (salesStatus === 'dealer' || salesStatus === 'Dealer') {
            const mgrId = document.getElementById('de-dealer-manager-select')?.value;
            if (!mgrId) {
                if (submitBtn) { submitBtn.innerHTML = 'Save Changes <i class="fas fa-check ml-2"></i>'; submitBtn.disabled = false; }
                return window.showAlert("Dealer Manager Required", "Please select a Dealer Manager from the list.", "error");
            }
        } else if (salesStatus === 'Cold/Not Interested') {
            if (!document.getElementById('de-lost-reason').value) {
                if (submitBtn) { submitBtn.innerHTML = 'Save Changes <i class="fas fa-check ml-2"></i>'; submitBtn.disabled = false; }
                return window.showAlert("Required", "Please provide a Reason.", "error");
            }
        } else if (salesStatus === 'Old Purchased') {
            if (!document.getElementById('de-feedback-satisfaction').value) {
                if (submitBtn) { submitBtn.innerHTML = 'Save Changes <i class="fas fa-check ml-2"></i>'; submitBtn.disabled = false; }
                return window.showAlert("Required", "Please provide Satisfaction level.", "error");
            }
        }
    }

    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    submitBtn.disabled = true;

    try {
        const leadId = window.currentViewingLeadId;
        const salesStatus = document.getElementById('de-sales-status').value;
        const customerName = document.getElementById('de-customer-name').value;
        const phone = document.getElementById('de-phone').value;
        const village = (document.getElementById('de-village')?.value || '').trim();
        const taluk = (document.getElementById('de-taluk')?.value || '').trim();
        const district = (document.getElementById('de-district')?.value || '').trim();
        const pincode = (document.getElementById('de-pincode')?.value || '').trim();
        const state = (document.getElementById('de-state')?.value || '').trim();

        if ((salesStatus === 'Ordered' || salesStatus === 'converted') && leadPath !== 'not_connected') {
            const items = getSelectedProducts('');

            // Frontend Validation
            if (!leadId || leadId === 'undefined') return window.showAlert("Error", "Lead ID is missing. Please refresh.", "error");
            if (!customerName || customerName === '-') return window.showAlert("Required Field", "Customer Name is required for order conversion.", "error");
            if (!phone || phone === '-') return window.showAlert("Required Field", "Phone Number is required for order conversion.", "error");
            if (items.length === 0) return window.showAlert("Selection Error", "Please select at least one product in Step 3.", "error");
        }

        // 2. Log Interaction / Update Lead Info
        let summaryNote = `[Decision Engine] Call: ${callStatus}. Path: ${leadPath}. `;
        let finalStatus = 'contacted';

        let currentCallCount = (window.currentLeadData ? window.currentLeadData.call_count : 0) || 0;

        if (leadPath === 'not_connected') {
            const ncDate = document.getElementById('de-nc-date').value;
            const attemptLabel = document.getElementById('de-nc-attempt').value;

            const unreachedStatuses = ['Not Received', 'Switched Off', 'Busy', 'Not Reachable', 'Not Interested'];
            if (unreachedStatuses.includes(callStatus)) {
                currentCallCount++;
                if (currentCallCount >= 3) {
                    finalStatus = 'lost';
                    summaryNote += `Attempt ${currentCallCount} (${callStatus}). Lead automatically marked as LOST after 3 attempts.`;
                } else {
                    finalStatus = 'callback';
                    summaryNote += `Attempt ${currentCallCount} (${callStatus}). Callback scheduled for: ${ncDate}.`;
                }
            } else {
                finalStatus = 'callback';
                summaryNote += `Status: ${callStatus}. Callback scheduled for: ${ncDate}.`;
            }
        } else {
            summaryNote += `Decision: ${salesStatus}. `;
            if (salesStatus === 'interested' || salesStatus === 'Hot/Very Interested') {
                finalStatus = 'interested';
                summaryNote += `Hot lead. Next Followup: ${document.getElementById('de-followup-date').value}`;
            } else if (salesStatus === 'followup' || salesStatus === 'Mild/Later') {
                finalStatus = 'followup';
                summaryNote += `Next Followup: ${document.getElementById('de-followup-date').value}`;
            } else if (salesStatus === 'not_interested' || salesStatus === 'Cold/Not Interested') {
                finalStatus = 'not_interested';
                summaryNote += `Reason: ${document.getElementById('de-lost-reason').value}. Notes: ${document.getElementById('de-lost-notes').value}`;
            } else if (salesStatus === 'converted' || salesStatus === 'Ordered') {
                finalStatus = 'converted';
            } else if (salesStatus === 'lost' || salesStatus === 'Old Purchased') {
                finalStatus = 'lost';
                summaryNote += `Satisfaction: ${document.getElementById('de-feedback-satisfaction').value}. Feedback: ${document.getElementById('de-feedback-notes').value}`;
            } else if (salesStatus === 'dealer' || salesStatus === 'Dealer') {
                finalStatus = 'dealer';
                const mgrSelect = document.getElementById('de-dealer-manager-select');
                const selectedOpt = (mgrSelect && mgrSelect.selectedIndex >= 0) ? mgrSelect.options[mgrSelect.selectedIndex] : null;
                const mgrName = selectedOpt ? selectedOpt.text : 'Dealer Manager';
                const dealerNotes = document.getElementById('de-dealer-notes')?.value || '';
                summaryNote += `Assigned to Dealer Manager: ${mgrName}. Notes: ${dealerNotes}`;
            }
        }

        // Add Note
        const noteRes = await fetch(`${window.API_URL}/leads/${leadId}/notes`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ note: summaryNote })
        });
        if (!noteRes.ok) throw new Error('Failed to save interaction note');

        // Update Lead Details (Name, city, state, status, language)
        let finalScore = 'cold';
        if (finalStatus === 'converted' || finalStatus === 'interested') finalScore = 'hot';
        else if (finalStatus === 'followup' || finalStatus === 'callback' || finalStatus === 'dealer') finalScore = 'warm';
        else if (finalStatus === 'not_interested' || finalStatus === 'lost') finalScore = 'cold';

        const deLanguageEl = document.getElementById('de-language');
        const langVal = deLanguageEl ? deLanguageEl.value : (window.currentLeadData ? window.currentLeadData.language : 'EN');

        const updatePayload = {
            customer_name: customerName || (window.currentLeadData ? window.currentLeadData.customer_name : ''),
            village: village || (window.currentLeadData ? window.currentLeadData.village : ''),
            taluk: taluk || (window.currentLeadData ? window.currentLeadData.taluk : ''),
            sub_district: taluk || (window.currentLeadData ? window.currentLeadData.sub_district : ''),
            city: village || taluk || (window.currentLeadData ? window.currentLeadData.city : ''),
            district: district || (window.currentLeadData ? window.currentLeadData.district : ''),
            pincode: pincode || (window.currentLeadData ? window.currentLeadData.pincode : ''),
            state: state || (window.currentLeadData ? window.currentLeadData.state : ''),
            status: finalStatus,
            score: finalScore,
            phone_number: phone || (window.currentLeadData ? window.currentLeadData.phone_number : ''),
            language: langVal,
            assigned_to: document.getElementById('leadDetailAssignedId')?.value || (window.currentLeadData ? window.currentLeadData.assigned_to : null),
            first_message: document.getElementById('leadDetailAmount')?.textContent || '',
            call_count: currentCallCount
        };

        if (salesStatus === 'dealer' || salesStatus === 'Dealer') {
            const selectedMgrId = document.getElementById('de-dealer-manager-select')?.value;
            if (selectedMgrId) updatePayload.assigned_to = selectedMgrId;
            updatePayload.status = 'dealer';
            const dealerNotesVal = document.getElementById('de-dealer-notes')?.value;
            if (dealerNotesVal) {
                updatePayload.notes = `Notes for Dealer Manager: ${dealerNotesVal}`;
            }
        }

        if (leadPath === 'not_connected') {
            updatePayload.next_followup_date = document.getElementById('de-nc-date')?.value || null;
        } else if (['interested', 'followup', 'Hot/Very Interested', 'Mild/Later'].includes(salesStatus)) {
            updatePayload.next_followup_date = document.getElementById('de-followup-date')?.value || null;
        }
        const updateRes = await fetch(`${window.API_URL}/leads/${leadId}`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(updatePayload)
        });
        if (!updateRes.ok) {
            let errText = 'Failed to update lead status';
            try {
                const errData = await updateRes.json();
                errText = errData.message || errText;
            } catch(e){}
            throw new Error(errText);
        }

        // 🔥 ACTUALLY CREATE THE ORDER 🔥
        if (finalStatus === 'converted') {
            // Helper to clean currency strings (e.g., "₹ 5,000" -> 5000)
            const cleanNum = (id) => {
                const el = document.getElementById(id);
                if (!el) return 0;
                const val = el.value || el.textContent || "0";
                return parseFloat(val.replace(/[^0-9.-]/g, '')) || 0;
            };

            // Unified amount collection (Checks both possible IDs)
            const totalAmt = cleanNum('de-order-total') || cleanNum('de-order-final') || cleanNum('de-final-amount');
            const advAmt = cleanNum('de-order-advance') || cleanNum('de-advance-amount');

            // Collect items from Step 3
            const items = getSelectedProducts('');

            const deliveryTypeVal = document.getElementById('de-delivery-type').value;
            const deliveryType = deliveryTypeVal === 'other' ? document.getElementById('de-delivery-other').value : deliveryTypeVal;
            
            const formData = new FormData();
            formData.append('lead_id', leadId);
            formData.append('customer_name', customerName);
            formData.append('phone', phone);
            formData.append('village', village || '');
            formData.append('taluk', taluk || '');
            formData.append('sub_district', taluk || '');
            formData.append('district', district || '');
            formData.append('pincode', pincode || '');
            formData.append('state', state || '');
            formData.append('delivery_type', deliveryType);
            formData.append('total_amount', totalAmt);
            formData.append('advance_amount', advAmt);
            formData.append('discount', document.getElementById('de-order-discount')?.value || 0);
            formData.append('items', JSON.stringify(items));
            
            const fileInput = document.getElementById('de-order-screenshot');
            if (fileInput && fileInput.files[0]) {
                formData.append('screenshot', fileInput.files[0]);
            }

            const orderRes = await fetch(`${window.API_URL}/orders/convert`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });

            if (!orderRes.ok) {
                const errData = await orderRes.json();
                throw new Error("ORDER SAVE FAILED: " + (errData.error || errData.message));
            }

            const oData = await orderRes.json();
            const formattedId = window.formatOrderId(oData.orderId);
            window.showAlert("Success", "ORDER " + formattedId + " SAVED WITH ₹" + totalAmt + "!", "success");
        } else {
            window.showAlert("Success", "Interaction Saved Successfully!", "success");
        }

        // Refresh the underlying Lead Details UI
        if (typeof populateLeadDetails === 'function') {
            populateLeadDetails(leadId);
        } else if (typeof window.populateLeadDetails === 'function') {
            window.populateLeadDetails(leadId);
        }

        // Refresh Lead List/Dashboard if function exists
        if (typeof initLeadList === 'function') {
            initLeadList(window.currentFilters || {});
        } else if (typeof window.initLeadList === 'function') {
            window.initLeadList(window.currentFilters || {});
        }

        // Clear the decision engine state from DB and locally upon successful submission
        if (leadId) {
            fetch(`${window.API_URL}/leads/${leadId}/de-state`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ decision_engine_state: null })
            }).catch(e => console.error('Failed to clear state', e));
            
            if (window.currentLeadData) {
                window.currentLeadData.decision_engine_state = null;
            }
        }

        closeDecisionEngine();

    } catch (err) {
        console.error(err);
        window.showAlert("Error", "An error occurred: " + err.message, "error");
    } finally {
        submitBtn.innerHTML = 'Save & Convert <i class="fas fa-check ml-2"></i>';
        submitBtn.disabled = false;
    }
}

// ============================================================
// ─── Manual Lead Wizard Logic (M-Prefix) ─────────────────────
// ============================================================

let mCurrentStep = 1;
let mLeadPath = 'normal';

function initManualLeadForm() {
    console.log("Initializing Manual Lead Wizard...");
    mCurrentStep = 1;
    mLeadPath = 'normal';

    // Reset indicators
    for (let i = 1; i <= 4; i++) {
        const ind = document.getElementById(`mstep-${i}`);
        if (ind) ind.classList.remove('active', 'completed');
    }
    const step1Ind = document.getElementById('mstep-1');
    if (step1Ind) step1Ind.classList.add('active');

    // Load products
    loadProductsForEngine('m-');

    mGoToStep(1);
    mHideAllSubforms();

    // Reset Delivery Type
    if (document.getElementById('m-de-delivery-type')) document.getElementById('m-de-delivery-type').value = 'Post office COD';
    if (document.getElementById('m-de-delivery-other')) document.getElementById('m-de-delivery-other').value = '';
    if (document.getElementById('m-de-delivery-other-wrapper')) document.getElementById('m-de-delivery-other-wrapper').classList.add('hidden');
}

function mHandleCallStatusChange(status) {
    if (status === 'Received') {
        mLeadPath = 'normal';
    } else if (status === 'Booked') {
        mLeadPath = 'quick_order';
    } else if (status === 'Not Interested') {
        mLeadPath = 'not_interested';
    } else {
        mLeadPath = 'not_connected';
    }
}

function mHideAllSubforms() {
    const ids = ['m-de-form-order', 'm-de-form-followup', 'm-de-form-lost', 'm-de-form-feedback', 'm-de-form-notconnected', 'm-de-sales-status-container'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });
}

function mHandleSalesStatusChange(status) {
    // Keep container visible but hide specific subforms
    ['m-de-form-order', 'm-de-form-followup', 'm-de-form-lost', 'm-de-form-feedback'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });

    const nextBtn = document.getElementById('m-de-next-3');
    const saveBtn = document.getElementById('m-de-save-3');

    if (status === 'Ordered') {
        const orderForm = document.getElementById('m-de-form-order');
        if (orderForm) orderForm.classList.remove('hidden');
        if (nextBtn) nextBtn.style.display = 'block';
        if (saveBtn) saveBtn.style.display = 'none';
        calculateOrderAmounts('m-');
    } else if (['Hot/Very Interested', 'Mild/Later', 'Dealer'].includes(status)) {
        const followupForm = document.getElementById('m-de-form-followup');
        if (followupForm) followupForm.classList.remove('hidden');
        if (nextBtn) nextBtn.style.display = 'block';
        if (saveBtn) saveBtn.style.display = 'block';
    } else if (status === 'Cold/Not Interested') {
        const lostForm = document.getElementById('m-de-form-lost');
        if (lostForm) lostForm.classList.remove('hidden');
        if (nextBtn) nextBtn.style.display = 'none';
        if (saveBtn) saveBtn.style.display = 'block';
    } else if (status === 'Old Purchased') {
        const feedbackForm = document.getElementById('m-de-form-feedback');
        if (feedbackForm) feedbackForm.classList.remove('hidden');
        if (nextBtn) nextBtn.style.display = 'none';
        if (saveBtn) saveBtn.style.display = 'block';
    } else {
        if (nextBtn) nextBtn.style.display = 'block';
        if (saveBtn) saveBtn.style.display = 'none';
    }
}

function mDeNextStep(targetStep) {
    if (mCurrentStep === 1) {
        const phone = document.getElementById('m-de-phone').value;
        const status = document.getElementById('m-de-call-status').value;
        if (!phone || phone.length < 10) return window.showAlert("Validation", "Please enter a valid 10-digit phone number", "error");
        if (!status) return window.showAlert("Required", "Please select a call status", "error");

        if (mLeadPath === 'quick_order') {
            mHideAllSubforms();
            const statusContainer = document.getElementById('m-de-sales-status-container');
            if (statusContainer) statusContainer.classList.remove('hidden');
            const salesStatusInput = document.getElementById('m-de-sales-status');
            if (salesStatusInput) {
                salesStatusInput.value = 'Ordered';
                mHandleSalesStatusChange('Ordered');
            }
            targetStep = 3; // Decision
        } else if (mLeadPath === 'not_interested') {
            mHideAllSubforms();
            const statusContainer = document.getElementById('m-de-sales-status-container');
            if (statusContainer) statusContainer.classList.remove('hidden');
            const salesStatusInput = document.getElementById('m-de-sales-status');
            if (salesStatusInput) {
                salesStatusInput.value = 'Cold/Not Interested';
                mHandleSalesStatusChange('Cold/Not Interested');
            }
            targetStep = 3; // Decision
        } else if (mLeadPath === 'not_connected') {
            mHideAllSubforms();
            const ncForm = document.getElementById('m-de-form-notconnected');
            if (ncForm) ncForm.classList.remove('hidden');

            if (document.getElementById('m-de-next-3')) document.getElementById('m-de-next-3').style.display = 'none';
            if (document.getElementById('m-de-save-3')) document.getElementById('m-de-save-3').style.display = 'block';

            targetStep = 3; // Decision (Not Connected)
        } else {
            targetStep = 2;
        }
    } else if (mCurrentStep === 2) {
        targetStep = 3;
    } else if (mCurrentStep === 3) {
        targetStep = 4;
        // In Step 4 (Products), we should always show the save button at the end
        // If it was an order, the m-de-form-order will be visible because mHandleSalesStatusChange was called
    }
    mGoToStep(targetStep);
}

function mGoToStep(step) {
    for (let i = 1; i <= 4; i++) {
        const stepEl = document.getElementById(`m-wizard-step-${i}`);
        if (stepEl) stepEl.classList.remove('active');

        const ind = document.getElementById(`mstep-${i}`);
        if (ind) {
            ind.classList.remove('active', 'completed');
            if (i < step) ind.classList.add('completed');
        }
    }

    const targetStepEl = document.getElementById(`m-wizard-step-${step}`);
    if (targetStepEl) targetStepEl.classList.add('active');

    const targetInd = document.getElementById(`mstep-${step}`);
    if (targetInd) targetInd.classList.add('active');

    mCurrentStep = step;

    // Auto-calculate for manual wizard
    if (step === 2) {
        if (typeof window.initSearchableCombobox === 'function') {
            const mState = document.getElementById('m-de-state');
            const mDist = document.getElementById('m-de-district');
            const mTaluk = document.getElementById('m-de-taluk');
            if (mState && !mState.value) mState.value = 'Karnataka';
            if (mState && mDist && mTaluk) {
                window.initSearchableCombobox('m-de-state', 'list-m-de-state', () => {
                    return window.LocationService ? window.LocationService.getStates() : ['Karnataka'];
                }, (s) => {
                    mDist.value = '';
                    mTaluk.value = '';
                });
                window.initSearchableCombobox('m-de-district', 'list-m-de-district', () => {
                    return window.LocationService ? window.LocationService.getDistricts(mState.value || 'Karnataka') : [];
                }, (d) => {
                    mTaluk.value = '';
                });
                window.initSearchableCombobox('m-de-taluk', 'list-m-de-taluk', () => {
                    return window.LocationService ? window.LocationService.getTaluks(mState.value || 'Karnataka', mDist.value || '') : [];
                });
            }
        }
    } else if (step === 4) {
        const salesStatus = document.getElementById('m-de-sales-status')?.value;
        if (salesStatus === 'Ordered') {
            calculateOrderAmounts('m-');
        }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function submitManualLeadWizard() {
    const submitBtn = document.getElementById('mSubmitBtn');
    const token = localStorage.getItem('token');

    if (mLeadPath === 'not_connected') {
        const ncDate = document.getElementById('m-de-nc-date').value;
        if (!ncDate) return window.showAlert("Required", "Please select callback date", "error");
    }

    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    submitBtn.disabled = true;

    try {
        const phone = document.getElementById('m-de-phone').value;
        const name = document.getElementById('m-de-customer-name').value;
        const village = (document.getElementById('m-de-village')?.value || '').trim();
        const taluk = (document.getElementById('m-de-taluk')?.value || '').trim();
        const district = (document.getElementById('m-de-district')?.value || '').trim();
        const pincode = (document.getElementById('m-de-pincode')?.value || '').trim();
        const state = (document.getElementById('m-de-state')?.value || '').trim();
        const lang = document.getElementById('m-de-language')?.value || 'EN';
        const callStatus = document.getElementById('m-de-call-status').value;
        const salesStatus = document.getElementById('m-de-sales-status').value;

        let finalLeadStatus = 'contacted';
        if (mLeadPath === 'not_connected') finalLeadStatus = 'callback';
        else if (salesStatus === 'Ordered') finalLeadStatus = 'converted';
        else if (salesStatus === 'Hot/Very Interested') finalLeadStatus = 'interested';
        else if (salesStatus === 'Mild/Later') finalLeadStatus = 'followup';
        else if (salesStatus === 'Cold/Not Interested') finalLeadStatus = 'not_interested';
        else if (salesStatus === 'Dealer') finalLeadStatus = 'dealer';

        // 1. Create Lead
        const createPayload = {
            phone_number: phone,
            customer_name: name,
            village: village,
            taluk: taluk,
            sub_district: taluk,
            city: village || taluk,
            district: district,
            pincode: pincode,
            state: state,
            language: lang,
            status: finalLeadStatus,
            source: 'manual',
            delivery_type: (document.getElementById('m-de-sales-status').value === 'Ordered') ?
                (document.getElementById('m-de-delivery-type').value === 'other' ? document.getElementById('m-de-delivery-other').value : document.getElementById('m-de-delivery-type').value) : null
        };

        if (mLeadPath === 'not_connected') {
            createPayload.next_followup_date = document.getElementById('m-de-nc-date').value;
        } else if (['Hot/Very Interested', 'Mild/Later', 'Dealer'].includes(salesStatus)) {
            const fDate = document.getElementById('m-de-followup-date');
            if (fDate) createPayload.next_followup_date = fDate.value;
        }

        const leadRes = await fetch(`${window.API_URL}/leads`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(createPayload)
        });

        if (!leadRes.ok) {
            const errData = await leadRes.json();
            throw new Error(errData.message || "Failed to create lead");
        }

        const leadData = await leadRes.json();
        const leadId = leadData.lead_id;

        // 2. Add interaction note
        let note = `[Manual Wizard] Call: ${callStatus}. Path: ${mLeadPath}. `;
        if (mLeadPath === 'not_connected') {
            note += `Callback: ${document.getElementById('m-de-nc-date').value}`;
        } else {
            note += `Decision: ${salesStatus}.`;
        }

        await fetch(`${window.API_URL}/leads/${leadId}/notes`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ note })
        });

        if (salesStatus === 'Ordered' && mLeadPath !== 'not_connected') {
            const items = getSelectedProducts('m-');

            const deliveryTypeVal = document.getElementById('m-de-delivery-type').value;
            const deliveryType = deliveryTypeVal === 'other' ? document.getElementById('m-de-delivery-other').value : deliveryTypeVal;

            const formData = new FormData();
            formData.append('lead_id', leadId);
            formData.append('customer_name', name);
            formData.append('phone', phone);
            formData.append('village', village || '');
            formData.append('taluk', taluk || '');
            formData.append('sub_district', taluk || '');
            formData.append('district', district || '');
            formData.append('pincode', pincode || '');
            formData.append('state', state || '');
            formData.append('delivery_type', deliveryType);
            formData.append('total_amount', document.getElementById('m-de-order-total').value);
            formData.append('advance_amount', document.getElementById('m-de-order-advance').value);
            formData.append('discount', document.getElementById('m-de-order-discount').value || 0);
            formData.append('items', JSON.stringify(items));
            formData.append('delivery_type', deliveryType);
            formData.append('total_amount', document.getElementById('m-de-order-total').value);
            formData.append('advance_amount', document.getElementById('m-de-order-advance').value);
            formData.append('discount', document.getElementById('m-de-order-discount').value || 0);
            formData.append('items', JSON.stringify(items));

            const orderRes = await fetch(`${window.API_URL}/orders/convert`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });

            if (!orderRes.ok) throw new Error('Order creation failed but lead was saved');
        }

        window.showAlert("Lead Created", "Manual Lead Registered Successfully!", "success");
        // We'll trust the user to manually refresh or we can trigger a navigation
        if (typeof initLeadNav === 'function') initLeadNav();

    } catch (err) {
        console.error(err);
        window.showAlert("Failed", err.message, "error");
    } finally {
        submitBtn.innerHTML = 'Save Lead Record <i class="fas fa-cloud-arrow-up ml-2"></i>';
        submitBtn.disabled = false;
    }
}

// Auto-restore Quick Order Conversion modal after page refresh if it was left open
(function restoreOpenQuickOrderModal() {
    const savedLeadId = sessionStorage.getItem('qc_open_lead_id');
    if (!savedLeadId) return;

    let triggeredLeadLoad = false;
    let attempts = 0;
    const maxAttempts = 50; // ~7.5 seconds
    const timer = setInterval(() => {
        attempts++;
        const currentId = window.currentLeadData?.lead_id || window.currentLeadData?.id;
        if (!currentId && !triggeredLeadLoad && typeof window.viewLeadDetails === 'function') {
            triggeredLeadLoad = true;
            window.viewLeadDetails(savedLeadId);
        }
        const modal = document.getElementById('decisionEngineModal');
        if (modal && currentId && String(currentId) === String(savedLeadId)) {
            clearInterval(timer);
            if (typeof window.handleLeadConversionModal === 'function') {
                window.handleLeadConversionModal();
            }
        } else if (attempts >= maxAttempts) {
            clearInterval(timer);
        }
    }, 150);
})();
