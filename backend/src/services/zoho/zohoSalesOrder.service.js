const axios = require('axios');
const zohoAuth = require('./zohoAuth.service');
const pool = require('../../config/db');

const INDIAN_STATES = [
    { code: 'AP', name: 'Andhra Pradesh' }, { code: 'AR', name: 'Arunachal Pradesh' }, { code: 'AS', name: 'Assam' },
    { code: 'BR', name: 'Bihar' }, { code: 'CT', name: 'Chhattisgarh' }, { code: 'GA', name: 'Goa' },
    { code: 'GJ', name: 'Gujarat' }, { code: 'HR', name: 'Haryana' }, { code: 'HP', name: 'Himachal Pradesh' },
    { code: 'JH', name: 'Jharkhand' }, { code: 'KA', name: 'Karnataka' }, { code: 'KL', name: 'Kerala' },
    { code: 'MP', name: 'Madhya Pradesh' }, { code: 'MH', name: 'Maharashtra' }, { code: 'MN', name: 'Manipur' },
    { code: 'ML', name: 'Meghalaya' }, { code: 'MZ', name: 'Mizoram' }, { code: 'NL', name: 'Nagaland' },
    { code: 'OR', name: 'Odisha' }, { code: 'PB', name: 'Punjab' }, { code: 'RJ', name: 'Rajasthan' },
    { code: 'SK', name: 'Sikkim' }, { code: 'TN', name: 'Tamil Nadu' }, { code: 'TG', name: 'Telangana' },
    { code: 'TR', name: 'Tripura' }, { code: 'UP', name: 'Uttar Pradesh' }, { code: 'UT', name: 'Uttarakhand' },
    { code: 'WB', name: 'West Bengal' }, { code: 'DL', name: 'Delhi' }
];

/**
 * Sanitize and enforce Zoho Books character limits and field separation:
 * Cleanly separates Street 1 (House/Road/Village), Street 2 (Taluk/Landmark), City, State, PIN
 * Strictly eliminates repetitive duplications across address lines.
 */
function sanitizeZohoAddress(addr) {
    if (!addr || typeof addr !== 'object') return {};

    let rawAddr = String(addr.address || '').trim();
    let street2 = String(addr.street2 || '').trim();
    let city = String(addr.city || '').trim();
    let state = String(addr.state || '').trim();
    let pin = String(addr.zip || addr.pincode || '').replace(/\D/g, '').substring(0, 6);
    let attention = String(addr.attention || '').trim().substring(0, 95);
    let phone = String(addr.phone || '').trim().substring(0, 20);

    if (state) {
        const matchState = INDIAN_STATES.find(s => s.name.toLowerCase() === state.toLowerCase() || s.code.toLowerCase() === state.toLowerCase());
        if (matchState) state = matchState.name;
    }

    // Collect all tokens from rawAddr and street2
    let combined = [rawAddr, street2].filter(Boolean).join(', ');
    let tokens = combined.split(/[\r\n,;|]+/).map(t => t.trim()).filter(Boolean);

    // Filter out state and PIN code so they do not duplicate in street lines
    tokens = tokens.filter(tok => {
        const lower = tok.toLowerCase();
        if (pin && (tok === pin || tok.includes(pin))) return false;
        if (state && lower === state.toLowerCase()) return false;
        return true;
    });

    // Deduplicate tokens
    let uniqueTokens = [];
    tokens.forEach(tok => {
        const clean = tok.replace(/^(?:post|po|village|vill|dist|district)\s*[:.-]?\s*/i, '').trim();
        if (!uniqueTokens.some(u => u.toLowerCase() === clean.toLowerCase() || u.toLowerCase() === tok.toLowerCase())) {
            uniqueTokens.push(tok);
        }
    });

    let cleanCity = city;
    if (cleanCity && cleanCity.toLowerCase() === uniqueTokens[0]?.toLowerCase() && uniqueTokens.length > 1) {
        cleanCity = uniqueTokens[uniqueTokens.length - 1];
        uniqueTokens = uniqueTokens.slice(0, uniqueTokens.length - 1);
    } else if (cleanCity) {
        const filtered = uniqueTokens.filter(tok => tok.toLowerCase() !== cleanCity.toLowerCase() && tok.toLowerCase() !== ('dist ' + cleanCity.toLowerCase()));
        if (filtered.length > 0) uniqueTokens = filtered;
    }

    let line1 = uniqueTokens[0] || rawAddr || 'Main Road';
    let line2 = uniqueTokens.slice(1).join(', ');

    if (line1.length > 95) {
        const splitIdx = line1.lastIndexOf(' ', 95);
        const cut = splitIdx > 40 ? splitIdx : 95;
        const overflow = line1.slice(cut).trim();
        line1 = line1.slice(0, cut).trim();
        line2 = [overflow, line2].filter(Boolean).join(', ');
    }

    return {
        attention,
        address: line1.substring(0, 95),
        street2: line2.substring(0, 95),
        city: (cleanCity || 'City').substring(0, 50),
        state: state || 'Karnataka',
        zip: pin,
        country: String(addr.country || 'India').substring(0, 40),
        phone
    };
}

class ZohoSalesOrderService {
    /**
     * Get next suggested Sales Order number from Zoho Books or DB
     */
    async getNextSalesOrderNumber() {
        try {
            const orgId = process.env.ZOHO_ORGANIZATION_ID;
            if (orgId) {
                const headers = await zohoAuth.getAuthHeaders();
                // Sort by salesorder_number descending to find the highest number in the sequence
                const res = await axios.get(
                    `${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}&sort_column=salesorder_number&sort_order=D&per_page=1`,
                    { headers }
                );
                const latest = res.data.salesorders?.[0]?.salesorder_number;
                if (latest && latest.includes('SO-')) {
                    const numPart = parseInt(latest.replace(/\D/g, ''), 10);
                    if (!isNaN(numPart)) {
                        const nextNum = String(numPart + 1).padStart(5, '0');
                        return `SO-${nextNum}`;
                    }
                }
            }
        } catch (err) {
            console.warn('[ZOHO SO] Failed to fetch latest SO number from Zoho:', err.message);
        }

        // Fallback to internal DB sequence
        const [rows] = await pool.query(`
            SELECT sales_order_number FROM orders 
            WHERE sales_order_number IS NOT NULL AND sales_order_number LIKE 'SO-%'
            ORDER BY order_id DESC LIMIT 1
        `);
        if (rows.length && rows[0].sales_order_number) {
            const numPart = parseInt(rows[0].sales_order_number.replace(/\D/g, ''), 10);
            if (!isNaN(numPart)) {
                return `SO-${String(numPart + 1).padStart(5, '0')}`;
            }
        }

        return `SO-01840`;
    }

    /**
     * Get available Sales Order metadata (Taxes, Salespersons, Delivery Methods)
     */
    async getSalesOrderMetadata() {
        let taxes = [
            { name: 'GST0', rate: 0, id: '3580403000000032424' },
            { name: 'GST5', rate: 5, id: '3580403000000032428' },
            { name: 'GST12', rate: 12, id: '3580403000000032432' },
            { name: 'GST18', rate: 18, id: '3580403000000032436' },
            { name: 'GST28', rate: 28, id: '3580403000000032444' },
            { name: 'IGST0', rate: 0, id: '3580403000000032352' },
            { name: 'IGST5', rate: 5, id: '3580403000000032354' },
            { name: 'IGST12', rate: 12, id: '3580403000000032356' },
            { name: 'IGST18', rate: 18, id: '3580403000000032360' },
            { name: 'IGST28', rate: 28, id: '3580403000000032362' }
        ];

        try {
            const orgId = process.env.ZOHO_ORGANIZATION_ID;
            if (orgId) {
                const headers = await zohoAuth.getAuthHeaders();
                const taxRes = await axios.get(`${zohoAuth.apiDomain}/settings/taxes?organization_id=${orgId}`, { headers });
                if (taxRes.data && taxRes.data.taxes && taxRes.data.taxes.length > 0) {
                    taxes = taxRes.data.taxes.map(t => ({
                        id: t.tax_id,
                        name: t.tax_name,
                        rate: t.tax_percentage
                    }));
                }
            }
        } catch (err) {
            console.warn('[ZOHO SO] Using cached taxes list:', err.message);
        }

        // Active CRM Users as Salespersons
        const [crmUsers] = await pool.query(`
            SELECT user_id, name, email FROM users 
            WHERE status = 'active' OR status IS NULL
            ORDER BY name ASC
        `);

        // Standard Salespersons seen in Zoho
        const standardSalespersons = [
            'Mandara', 'Madan', 'Kavya', 'Preetham', 'Amaresh',
            'Sujith', 'Toolsvilla', 'Abhijith', 'Vinith', 'Shashi', 'Shaila', 'Sameer', 'darshan'
        ];

        const userNames = new Set(crmUsers.map(u => u.name));
        standardSalespersons.forEach(sp => {
            if (!userNames.has(sp)) {
                crmUsers.push({ user_id: 0, name: sp, email: '' });
            }
        });

        // Delivery methods
        const deliveryMethods = ['Post', 'VRL', 'Offline', 'ST Courier', 'DTDC', 'Direct Handover'];

        // Payment terms options
        const paymentTerms = [
            { label: 'Due on Receipt', value: 0 },
            { label: 'Net 15', value: 15 },
            { label: 'Net 30', value: 30 },
            { label: 'Net 45', value: 45 },
            { label: 'Net 60', value: 60 }
        ];

        return {
            taxes,
            salespersons: crmUsers,
            deliveryMethods,
            paymentTerms
        };
    }

    /**
     * Create or Sync Sales Order to Zoho Books
     * @param {number} orderId 
     * @param {object} soData 
     * @param {number} userId 
     */
    async createOrSyncSalesOrder(orderId, soData, userId = 1) {
        const orgId = process.env.ZOHO_ORGANIZATION_ID;
        const [orders] = await pool.query('SELECT * FROM orders WHERE order_id = ?', [orderId]);
            if (!orders.length) throw new Error('Order not found');
            const order = orders[0];

            const existingZohoSoId = order.zoho_salesorder_id || soData.zoho_salesorder_id || null;
        const customerId = soData.customer_id || order.zoho_contact_id;
            if (!customerId) {
                throw new Error('Customer is not yet registered in Zoho Books. Please complete Step 1 first.');
            }

            const salesOrderNumber = (soData.salesorder_number || order.sales_order_number || await this.getNextSalesOrderNumber()).trim();
            const date = soData.date || new Date().toISOString().split('T')[0];
            const shipmentDate = soData.shipment_date || null;
            const referenceNumber = soData.reference_number || `ORD-${orderId}`;
            const deliveryMethod = soData.delivery_method || order.delivery_type || 'Post';
            const salespersonName = soData.salesperson_name || '';
            const paymentTerms = parseInt(soData.payment_terms, 10) || 0;
            const contactPhone = (soData.contact_phone || order.phone || '').trim();

            // Pre-fetch product zoho_item_id mapping
            const [crmProducts] = await pool.query('SELECT product_id, name, zoho_item_id FROM products');
            const productMap = {};
            crmProducts.forEach(p => {
                if (p.product_id) productMap[p.product_id] = p.zoho_item_id;
                if (p.name) productMap[p.name.trim().toLowerCase()] = p.zoho_item_id;
            });

            const lineItems = (soData.items || [])
                .filter(item => (item.name || item.product_name || item.description || '').trim().length > 0)
                .map(item => {
                    const itemName = (item.name || item.product_name || item.description).trim();
                    const zohoItemId = item.item_id || item.zoho_item_id || productMap[item.product_id] || productMap[itemName.toLowerCase()] || undefined;
                    const resItem = {
                        name: itemName,
                        description: item.description || '',
                        rate: parseFloat(item.rate || item.price) || 0,
                        quantity: parseFloat(item.quantity) || 1,
                        tax_id: item.tax_id || undefined
                    };
                    if (zohoItemId) {
                        resItem.item_id = zohoItemId;
                    }
                    return resItem;
                });

            if (lineItems.length === 0) {
                throw new Error('Sales Order must contain at least one line item with a valid product name or description.');
            }

            const discount = parseFloat(soData.discount) || 0;
            const shippingCharge = parseFloat(soData.shipping_charge || soData.shipping_charges) || 0;
            const adjustment = parseFloat(soData.adjustment || soData.round_off) || 0;
            const notes = soData.notes || 'Thank you for doing business with us.';
            const terms = soData.terms || `1. Goods once sold will not be taken back or exchanged.\n2. Payment must be made within the due date mentioned on the invoice.\n3. Any dispute regarding this invoice must be raised within 7 days from the invoice date.\n4. Subject to Koppa Jurisdiction.`;

            // Construct Zoho Books payload
            const zohoPayload = {
                customer_id: customerId,
                salesorder_number: salesOrderNumber,
                reference_number: referenceNumber,
                date: date,
                delivery_method: deliveryMethod,
                notes: notes,
                terms: terms,
                is_inclusive_tax: false,
                line_items: lineItems,
                payment_terms: paymentTerms,
                discount: discount,
                is_discount_before_tax: true,
                shipping_charge: shippingCharge,
                adjustment: adjustment
            };

            if (soData.shipping_charge_tax_id) {
                zohoPayload.shipping_charge_tax_id = soData.shipping_charge_tax_id;
                zohoPayload.shipping_charge_sac_code = soData.shipping_charge_sac_code || '996811';
            }

            if (shipmentDate) {
                zohoPayload.shipment_date = shipmentDate;
            }
            if (salespersonName) {
                zohoPayload.salesperson_name = salespersonName;
            }
            if (contactPhone) {
                zohoPayload.custom_fields = [
                    {
                        label: 'Contact',
                        value: contactPhone
                    }
                ];
            }

            // Zoho Contact already stores the customer's billing & shipping addresses;
            // omitting them here lets Zoho Books use the Contact's saved address directly
            // and avoids Zoho's 100-character inline billing_address validation error.

            console.log(`[ZOHO SO] Posting Sales Order ${salesOrderNumber} for Order #${orderId}...`);
            console.log(`[ZOHO SO] billing_address payload:`, JSON.stringify(zohoPayload.billing_address));

            let zohoSalesOrder = null;
            let zohoSyncError = null;
            let finalSalesOrderNumber = salesOrderNumber;

            if (orgId && !soData.is_draft_only) {
                const headers = await zohoAuth.getAuthHeaders();

                // If Sales Order already exists in Zoho, update it via PUT
                if (existingZohoSoId) {
                    try {
                        console.log('[ZOHO SO] Updating existing Zoho SO ID: ' + existingZohoSoId + '...');
                        const putRes = await axios.put(
                            zohoAuth.apiDomain + '/salesorders/' + existingZohoSoId + '?organization_id=' + orgId + '&ignore_auto_number_generation=true',
                            zohoPayload,
                            { headers }
                        );
                        if (putRes.data && putRes.data.code === 0 && putRes.data.salesorder) {
                            zohoSalesOrder = putRes.data.salesorder;
                            finalSalesOrderNumber = zohoSalesOrder.salesorder_number || finalSalesOrderNumber;
                            console.log('[ZOHO SO] Successfully updated existing SO in Zoho! Number: ' + finalSalesOrderNumber);
                        }
                    } catch (putErr) {
                        const putErrMsg = putErr.response?.data?.message || putErr.message;
                        console.warn('[ZOHO SO] Update attempt failed: ' + putErrMsg);
                        zohoSyncError = putErrMsg;
                    }
                }

                // 1. First attempt (if not updated via PUT): create with provided or suggested salesorder_number
                if (!zohoSalesOrder && !zohoSyncError)
                try {
                    const response = await axios.post(
                        `${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}&ignore_auto_number_generation=true`,
                        zohoPayload,
                        { headers }
                    );

                    if (response.data && response.data.code === 0 && response.data.salesorder) {
                        zohoSalesOrder = response.data.salesorder;
                        finalSalesOrderNumber = zohoSalesOrder.salesorder_number || finalSalesOrderNumber;
                        console.log(`[ZOHO SO] Successfully created in Zoho! ID: ${zohoSalesOrder.salesorder_id}, Number: ${finalSalesOrderNumber}`);
                    }
                } catch (apiErr) {
                    const errMsg = apiErr.response?.data?.message || apiErr.message;
                    console.warn(`[ZOHO SO] First attempt failed (${finalSalesOrderNumber}): ${errMsg}`);

                    // 2. If billing_address > 100 chars, update the Zoho Contact's address (<= 95 chars) and retry
                    if (errMsg.toLowerCase().includes('billing_address') && errMsg.includes('100')) {
                        console.log(`[ZOHO SO] Updating Zoho Contact ${zohoPayload.customer_id} address (<= 95 chars) and retrying ${finalSalesOrderNumber}...`);
                        try {
                            if (zohoPayload.billing_address && zohoPayload.customer_id) {
                                await axios.put(
                                    `${zohoAuth.apiDomain}/contacts/${zohoPayload.customer_id}?organization_id=${orgId}`,
                                    {
                                        billing_address: zohoPayload.billing_address,
                                        shipping_address: zohoPayload.shipping_address || zohoPayload.billing_address
                                    },
                                    { headers }
                                );
                            }
                            const retryPayload = { ...zohoPayload };
                            delete retryPayload.billing_address;
                            delete retryPayload.shipping_address;

                            const retryRes = await axios.post(
                                `${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}&ignore_auto_number_generation=true`,
                                retryPayload,
                                { headers }
                            );
                            if (retryRes.data && retryRes.data.code === 0 && retryRes.data.salesorder) {
                                zohoSalesOrder = retryRes.data.salesorder;
                                finalSalesOrderNumber = zohoSalesOrder.salesorder_number || finalSalesOrderNumber;
                                console.log(`[ZOHO SO] Retry succeeded! ID: ${zohoSalesOrder.salesorder_id}, Number: ${finalSalesOrderNumber}`);
                            }
                        } catch (retryAddrErr) {
                            console.warn(`[ZOHO SO] Contact-update + SO retry failed: ${retryAddrErr.response?.data?.message || retryAddrErr.message}`);
                        }
                    }

                    // 2b. If the Zoho Contact was deleted in Zoho Books, clear zoho_contact_id in CRM DB
                    if (errMsg.toLowerCase().includes('contact') && (errMsg.toLowerCase().includes('not exist') || errMsg.toLowerCase().includes('not found') || errMsg.toLowerCase().includes('invalid'))) {
                        console.warn(`[ZOHO SO] Zoho Contact ${zohoPayload.customer_id} no longer exists in Zoho Books. Clearing zoho_contact_id for Order #${orderId}...`);
                        await pool.query('UPDATE orders SET zoho_contact_id = NULL WHERE order_id = ?', [orderId]);
                        const deletedErr = new Error('Zoho Customer was deleted in Zoho Books. Please re-create the customer in Step 1.');
                        deletedErr.statusCode = 400;
                        throw deletedErr;
                    }

                    // 3. If number already exists, automatically fallback to Zoho's native auto-sequencing
                    if (!zohoSalesOrder && (errMsg.toLowerCase().includes('already exists') || errMsg.toLowerCase().includes('duplicate'))) {
                        console.log(`[ZOHO SO] "${finalSalesOrderNumber}" already exists in Zoho. Re-trying with Zoho native auto-sequence...`);
                        try {
                            const retryPayload = { ...zohoPayload };
                            delete retryPayload.salesorder_number; // Let Zoho assign the next available unique series number

                            const retryRes = await axios.post(
                                `${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}&ignore_auto_number_generation=true`,
                                retryPayload,
                                { headers }
                            );

                            if (retryRes.data && retryRes.data.code === 0 && retryRes.data.salesorder) {
                                zohoSalesOrder = retryRes.data.salesorder;
                                finalSalesOrderNumber = zohoSalesOrder.salesorder_number;
                                console.log(`[ZOHO SO] Retry success! Auto-assigned next series number: ${finalSalesOrderNumber} (ID: ${zohoSalesOrder.salesorder_id})`);
                            } else {
                                throw new Error(retryRes.data?.message || 'Failed during auto-sequence fallback');
                            }
                        } catch (retryErr) {
                            const retryErrMsg = retryErr.response?.data?.message || retryErr.message;
                            console.error(`[ZOHO SO ERROR] Auto-sequence fallback failed: ${retryErrMsg}`);
                            zohoSyncError = retryErrMsg;
                        }
                    } else {
                        zohoSyncError = errMsg;
                    }
                }
            }

            if (orgId && !soData.is_draft_only && zohoSyncError && !zohoSalesOrder) {
                const err = new Error(`Zoho Sales Order Error: ${zohoSyncError}`);
                err.statusCode = 400;
                throw err;
            }

            // Calculate total in CRM
            const subtotal = lineItems.reduce((acc, it) => acc + (it.rate * it.quantity), 0);
            const calculatedTotal = Math.max(0, subtotal - discount + shippingCharge + adjustment);
            const totalAmount = zohoSalesOrder ? parseFloat(zohoSalesOrder.total || calculatedTotal) : calculatedTotal;
            const verifiedAdvance = parseFloat(order.advance_amount || 0);
            const balanceAmount = Math.max(0, totalAmount - verifiedAdvance);

            const newStatus = zohoSalesOrder ? 'so_created' : (soData.is_draft_only ? 'draft' : 'so_created');

            const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();

            // Update CRM orders table
            await connection.query(`
                UPDATE orders SET 
                    sales_order_number = ?,
                    zoho_salesorder_id = COALESCE(?, zoho_salesorder_id),
                    order_status = ?,
                    approved_at = NOW(),
                    approved_by = ?,
                    total_amount = ?,
                    discount = ?,
                    shipping_charges = ?,
                    extra_charges = ?,
                    balance_amount = ?,
                    delivery_type = ?
                WHERE order_id = ?
            `, [
                finalSalesOrderNumber,
                zohoSalesOrder?.salesorder_id || null,
                newStatus,
                userId,
                totalAmount,
                discount,
                shippingCharge,
                adjustment,
                balanceAmount,
                deliveryMethod,
                orderId
            ]);

            // Update or replace order_items
            if (soData.items && soData.items.length > 0) {
                await connection.query('DELETE FROM order_items WHERE order_id = ?', [orderId]);
                for (const it of soData.items) {
                    const prodId = it.product_id || 14; // fallback to valid product id
                    const qty = parseInt(it.quantity, 10) || 1;
                    const price = parseFloat(it.rate || it.price) || 0;
                    const tot = qty * price;

                    await connection.query(`
                        INSERT INTO order_items (order_id, product_id, quantity, price, total_price)
                        VALUES (?, ?, ?, ?, ?)
                    `, [orderId, prodId, qty, price, tot]);
                }
            }

            // If Sales Order was created in Zoho, append an attribution comment identifying the actual CRM billing operator
            if (zohoSalesOrder && customerId) {
                try {
                    const [uRows] = await pool.query('SELECT name, email FROM users WHERE user_id = ?', [userId]);
                    const operatorName = uRows[0]?.name || 'Staff';
                    const headers = await zohoAuth.getAuthHeaders();
                    await axios.post(
                        `${zohoAuth.apiDomain}/contacts/${customerId}/comments?organization_id=${orgId}`,
                        { description: `Sales Order ${finalSalesOrderNumber} generated by billing operator: ${operatorName}` },
                        { headers }
                    );
                } catch (cErr) {
                    console.warn('[ZOHO SO COMMENT WARNING]:', cErr.message);
                }
            }

            // Log action in invoice_logs
            try {
                await connection.query(`
                    INSERT INTO invoice_logs (order_id, action, new_value, changed_by)
                    VALUES (?, 'ORDER_APPROVED_TO_SALES_ORDER', ?, ?)
                `, [
                    orderId,
                    JSON.stringify({
                        sales_order_number: finalSalesOrderNumber,
                        zoho_salesorder_id: zohoSalesOrder?.salesorder_id || null,
                        total_amount: totalAmount,
                        zoho_status: zohoSalesOrder ? 'synced' : (zohoSyncError ? `failed: ${zohoSyncError}` : 'local')
                    }),
                    userId
                ]);
            } catch (lErr) { }

            await connection.commit();

            return {
                success: true,
                sales_order_number: finalSalesOrderNumber,
                zoho_salesorder_id: zohoSalesOrder?.salesorder_id || null,
                zoho_salesorder: zohoSalesOrder,
                zoho_sync_error: zohoSyncError,
                total_amount: totalAmount,
                message: zohoSalesOrder 
                    ? `Sales Order ${finalSalesOrderNumber} created and synced to Zoho Books!`
                    : (zohoSyncError ? `Sales Order saved locally (${finalSalesOrderNumber}), but Zoho reported: ${zohoSyncError}` : `Sales Order saved as draft (${finalSalesOrderNumber})`)
            };
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    /**
     * Create Direct / Manual Sales Order (without prior order_id)
     * @param {object} soData 
     * @param {number} userId 
     */
    async createDirectSalesOrder(soData, userId = 1) {
        const orgId = process.env.ZOHO_ORGANIZATION_ID;

            const customerName = (soData.customer_name || 'Customer').trim();
            const customerPhone = (soData.contact_phone || soData.phone || '').trim();
            const customerId = soData.customer_id || null; // Zoho contact id
            const deliveryMethod = soData.delivery_method || 'Post';
            const placeOfSupply = (soData.place_of_supply || 'KA').trim();
            const gstTreatment = (soData.gst_treatment || 'consumer').trim();
            const billingAddress = soData.billing_address || {};
            const shippingAddress = soData.shipping_address || billingAddress;
            const referenceNumber = (soData.reference_number || '').trim();
            const salespersonName = soData.salesperson_name || '';
            const paymentTerms = parseInt(soData.payment_terms, 10) || 0;
            const date = soData.date || new Date().toISOString().split('T')[0];
            const shipmentDate = soData.shipment_date || null;
            const notes = soData.notes || 'Thank you for doing business with us.';
            const terms = soData.terms || `1. Goods once sold will not be taken back or exchanged.\n2. Payment must be made within the due date mentioned on the invoice.\n3. Any dispute regarding this invoice must be raised within 7 days from the invoice date.\n4. Subject to Koppa Jurisdiction.`;

            // Pre-fetch product zoho_item_id mapping
            const [crmProducts] = await pool.query('SELECT product_id, name, zoho_item_id FROM products');
            const productMap = {};
            crmProducts.forEach(p => {
                if (p.product_id) productMap[p.product_id] = p.zoho_item_id;
                if (p.name) productMap[p.name.trim().toLowerCase()] = p.zoho_item_id;
            });

            const lineItems = (soData.items || [])
                .filter(item => (item.name || item.product_name || item.description || '').trim().length > 0)
                .map(item => {
                    const itemName = (item.name || item.product_name || item.description).trim();
                    const zohoItemId = item.item_id || item.zoho_item_id || productMap[item.product_id] || productMap[itemName.toLowerCase()] || undefined;
                    const resItem = {
                        product_id: item.product_id || null,
                        name: itemName,
                        description: item.description || '',
                        rate: parseFloat(item.rate || item.price) || 0,
                        quantity: parseFloat(item.quantity) || 1,
                        tax_id: item.tax_id || undefined
                    };
                    if (zohoItemId) {
                        resItem.item_id = zohoItemId;
                    }
                    return resItem;
                });

            if (lineItems.length === 0) {
                throw new Error('Sales Order must contain at least one line item.');
            }

            const discount = parseFloat(soData.discount) || 0;
            const shippingCharge = parseFloat(soData.shipping_charge || soData.shipping_charges) || 0;
            const adjustment = parseFloat(soData.adjustment || soData.round_off) || 0;
            const subtotal = lineItems.reduce((acc, it) => acc + (it.rate * it.quantity), 0);
            const totalAmount = Math.max(0, subtotal - discount + shippingCharge + adjustment);
            const advancePaid = parseFloat(soData.advance_amount || 0);
            const balanceAmount = Math.max(0, totalAmount - advancePaid);

            const salesOrderNumber = (soData.salesorder_number || await this.getNextSalesOrderNumber()).trim();

            let zohoSalesOrder = null;
            let zohoSyncError = null;
            let finalSalesOrderNumber = salesOrderNumber;

            // Sync to Zoho if customerId exists and not draft-only
            if (orgId && customerId && !soData.is_draft_only) {
                const headers = await zohoAuth.getAuthHeaders();
                const zohoPayload = {
                    customer_id: customerId,
                    salesorder_number: salesOrderNumber,
                    reference_number: referenceNumber || undefined,
                    date: date,
                    delivery_method: deliveryMethod,
                    notes: notes,
                    terms: terms,
                    is_inclusive_tax: false,
                    line_items: lineItems.map(it => {
                        const itemObj = {
                            name: it.name,
                            description: it.description,
                            rate: it.rate,
                            quantity: it.quantity,
                            tax_id: it.tax_id
                        };
                        if (it.item_id) {
                            itemObj.item_id = it.item_id;
                        }
                        return itemObj;
                    }),
                    payment_terms: paymentTerms,
                    discount: discount,
                    is_discount_before_tax: true,
                    shipping_charge: shippingCharge,
                    adjustment: adjustment,
                    place_of_supply: placeOfSupply,
                    gst_treatment: gstTreatment
                };

                if (soData.shipping_charge_tax_id) {
                    zohoPayload.shipping_charge_tax_id = soData.shipping_charge_tax_id;
                    zohoPayload.shipping_charge_sac_code = soData.shipping_charge_sac_code || '996811';
                }

                if (billingAddress && Object.keys(billingAddress).length > 0) {
                    zohoPayload.billing_address = sanitizeZohoAddress(billingAddress);
                }
                if (shippingAddress && Object.keys(shippingAddress).length > 0) {
                    zohoPayload.shipping_address = sanitizeZohoAddress(shippingAddress);
                }

                if (shipmentDate) zohoPayload.shipment_date = shipmentDate;
                if (salespersonName) zohoPayload.salesperson_name = salespersonName;
                if (customerPhone) {
                    zohoPayload.custom_fields = [{ label: 'Contact', value: customerPhone }];
                }

                console.log(`[ZOHO SO DIRECT] Posting Sales Order ${salesOrderNumber} to Zoho Books...`);

                try {
                    const response = await axios.post(
                        `${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}&ignore_auto_number_generation=true`,
                        zohoPayload,
                        { headers }
                    );

                    if (response.data && response.data.code === 0 && response.data.salesorder) {
                        zohoSalesOrder = response.data.salesorder;
                        finalSalesOrderNumber = zohoSalesOrder.salesorder_number || finalSalesOrderNumber;
                        console.log(`[ZOHO SO DIRECT] Created! ID: ${zohoSalesOrder.salesorder_id}, Number: ${finalSalesOrderNumber}`);
                    }
                } catch (apiErr) {
                    const errMsg = apiErr.response?.data?.message || apiErr.message;
                    console.warn(`[ZOHO SO DIRECT] First attempt failed (${finalSalesOrderNumber}): ${errMsg}`);

                    if (errMsg.toLowerCase().includes('already exists') || errMsg.toLowerCase().includes('duplicate')) {
                        console.log(`[ZOHO SO DIRECT] Duplicate number. Retrying with Zoho auto-sequence...`);
                        try {
                            const retryPayload = { ...zohoPayload };
                            delete retryPayload.salesorder_number;

                            const retryRes = await axios.post(
                                `${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}`,
                                retryPayload,
                                { headers }
                            );

                            if (retryRes.data && retryRes.data.code === 0 && retryRes.data.salesorder) {
                                zohoSalesOrder = retryRes.data.salesorder;
                                finalSalesOrderNumber = retryRes.data.salesorder.salesorder_number;
                                console.log(`[ZOHO SO DIRECT] Auto-assigned: ${finalSalesOrderNumber}`);
                            }
                        } catch (retryErr) {
                            zohoSyncError = retryErr.response?.data?.message || retryErr.message;
                        }
                    } else {
                        zohoSyncError = errMsg;
                    }
                }
            }

            if (orgId && !soData.is_draft_only && zohoSyncError && !zohoSalesOrder) {
                const err = new Error(`Zoho Sales Order Error: ${zohoSyncError}`);
                err.statusCode = 400;
                throw err;
            }

            const initialStatus = soData.is_draft_only ? 'draft' : 'approved';
            const finalDirectTotal = zohoSalesOrder ? parseFloat(zohoSalesOrder.total || totalAmount) : totalAmount;
            const finalDirectBalance = Math.max(0, finalDirectTotal - advancePaid);

            const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();

            // Insert into orders table
            const [orderInsert] = await connection.query(`
                INSERT INTO orders (
                    customer_name, phone, order_source, order_status,
                    total_amount, discount, shipping_charges, extra_charges,
                    advance_amount, balance_amount, sales_order_number,
                    zoho_salesorder_id, zoho_contact_id, delivery_type,
                    address, city, state, pincode,
                    shipping_address, shipping_city, shipping_state, shipping_pincode,
                    place_of_supply, gst_treatment,
                    created_by, approved_by, approved_at, created_at, updated_at
                ) VALUES (
                    ?, ?, 'direct', ?,
                    ?, ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?, ?,
                    ?, ?, ?, ?,
                    ?, ?,
                    ?, ?, NOW(), NOW(), NOW()
                )
            `, [
                customerName,
                customerPhone,
                initialStatus,
                finalDirectTotal,
                discount,
                shippingCharge,
                adjustment,
                advancePaid,
                finalDirectBalance,
                finalSalesOrderNumber,
                zohoSalesOrder?.salesorder_id || null,
                customerId || null,
                deliveryMethod,
                billingAddress.address || '',
                billingAddress.city || '',
                billingAddress.state || '',
                billingAddress.zip || billingAddress.pincode || '',
                shippingAddress.address || '',
                shippingAddress.city || '',
                shippingAddress.state || '',
                shippingAddress.zip || shippingAddress.pincode || '',
                placeOfSupply,
                gstTreatment,
                userId,
                userId
            ]);

            const newOrderId = orderInsert.insertId;

            // Insert line items into order_items
            for (const item of lineItems) {
                const prodId = item.product_id || 14;
                const qty = item.quantity || 1;
                const rate = item.rate || 0;
                const tot = qty * rate;

                await connection.query(`
                    INSERT INTO order_items (order_id, product_id, quantity, price, total_price)
                    VALUES (?, ?, ?, ?, ?)
                `, [newOrderId, prodId, qty, rate, tot]);
            }

            // Log creation
            try {
                await connection.query(`
                    INSERT INTO invoice_logs (order_id, action, new_value, changed_by)
                    VALUES (?, 'DIRECT_SALES_ORDER_CREATED', ?, ?)
                `, [
                    newOrderId,
                    JSON.stringify({
                        sales_order_number: finalSalesOrderNumber,
                        zoho_salesorder_id: zohoSalesOrder?.salesorder_id || null,
                        total_amount: totalAmount,
                        zoho_synced: !!zohoSalesOrder
                    }),
                    userId
                ]);
            } catch (lErr) {}

            await connection.commit();

            return {
                success: true,
                order_id: newOrderId,
                sales_order_number: finalSalesOrderNumber,
                zoho_salesorder_id: zohoSalesOrder?.salesorder_id || null,
                zoho_salesorder: zohoSalesOrder,
                zoho_sync_error: zohoSyncError,
                total_amount: totalAmount,
                message: zohoSalesOrder
                    ? `Direct Sales Order ${finalSalesOrderNumber} created and synced to Zoho Books!`
                    : (zohoSyncError ? `Sales Order saved locally (${finalSalesOrderNumber}), but Zoho reported: ${zohoSyncError}` : `Sales Order saved as draft (${finalSalesOrderNumber})`)
            };

        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

        /**
     * Get Sales Order Details by Order ID or Zoho SO ID or SO Number
     * @param {number|string} orderId 
     */
    async getSalesOrderDetails(orderId) {
        const orgId = process.env.ZOHO_ORGANIZATION_ID;

        // 1. Fetch from local CRM DB
        const [orders] = await pool.query(`
            SELECT o.*, u.name as sales_person_name, l.source as lead_source,
                   inv.invoice_id, inv.invoice_number
            FROM orders o
            LEFT JOIN users u ON o.created_by = u.user_id
            LEFT JOIN leads l ON o.lead_id = l.lead_id
            LEFT JOIN invoices inv ON o.order_id = inv.order_id AND inv.invoice_status = 'finalized'
            WHERE o.order_id = ? OR o.sales_order_number = ? OR o.zoho_salesorder_id = ?
            LIMIT 1
        `, [orderId, orderId, orderId]);

        const order = orders[0] || null;

        // Fetch local order_items
        let items = [];
        if (order) {
            const [itemRows] = await pool.query(`
                SELECT oi.*, p.name as product_name, p.sku
                FROM order_items oi
                LEFT JOIN products p ON oi.product_id = p.product_id
                WHERE oi.order_id = ?
            `, [order.order_id]);
            items = itemRows;
        }

        // 2. Fetch live from Zoho Books
        let zohoSalesOrder = null;
        const targetZohoSoId = order?.zoho_salesorder_id || (String(orderId).startsWith('35804') ? String(orderId) : null);
        const targetZohoSoNumber = order?.sales_order_number || (String(orderId).startsWith('SO-') ? String(orderId) : null);

        if (orgId && (targetZohoSoId || targetZohoSoNumber)) {
            try {
                const headers = await zohoAuth.getAuthHeaders();
                if (targetZohoSoId) {
                    const res = await axios.get(`${zohoAuth.apiDomain}/salesorders/${targetZohoSoId}?organization_id=${orgId}`, { headers });
                    if (res.data && res.data.code === 0 && res.data.salesorder) {
                        zohoSalesOrder = res.data.salesorder;
                    }
                }
                
                if (!zohoSalesOrder && targetZohoSoNumber) {
                    const res = await axios.get(`${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}&search_text=${encodeURIComponent(targetZohoSoNumber)}`, { headers });
                    if (res.data && res.data.salesorders && res.data.salesorders.length > 0) {
                        const matchedSo = res.data.salesorders.find(s => s.salesorder_number === targetZohoSoNumber) || res.data.salesorders[0];
                        const fullRes = await axios.get(`${zohoAuth.apiDomain}/salesorders/${matchedSo.salesorder_id}?organization_id=${orgId}`, { headers });
                        if (fullRes.data && fullRes.data.salesorder) {
                            zohoSalesOrder = fullRes.data.salesorder;
                        }
                    }
                }
            } catch (err) {
                console.warn('[ZOHO SO DETAILS] Could not fetch live from Zoho:', err.message);
            }
        }

        if (!order && !zohoSalesOrder) {
            throw new Error(`Sales Order '${orderId}' not found in CRM database or Zoho Books.`);
        }

        return {
            order,
            items,
            zoho_salesorder: zohoSalesOrder
        };
    }

    /**
     * Get Sales Order PDF from Zoho Books
     * @param {number|string} orderId 
     */
    async getSalesOrderPdf(orderId) {
        const details = await this.getSalesOrderDetails(orderId);
        const zohoSo = details.zoho_salesorder;
        const orgId = process.env.ZOHO_ORGANIZATION_ID;

        const soId = zohoSo?.salesorder_id || details.order?.zoho_salesorder_id;
        if (!orgId || !soId) {
            throw new Error('Sales Order is not synchronized with Zoho Books or Zoho SO ID is missing.');
        }

        const headers = await zohoAuth.getAuthHeaders();
        const res = await axios.get(`${zohoAuth.apiDomain}/salesorders/${soId}?organization_id=${orgId}&accept=pdf`, {
            headers,
            responseType: 'arraybuffer'
        });

        return {
            pdfBuffer: res.data,
            salesorder_number: zohoSo?.salesorder_number || details.order?.sales_order_number || `SO-${orderId}`
        };
    }

    /**
     * Mark Shipment as Fulfilled in both CRM and Zoho Books
     * @param {number|string} orderId 
     * @param {object} payload 
     * @param {number} userId 
     */
    async fulfillSalesOrder(orderId, payload = {}, userId = 1) {
        const details = await this.getSalesOrderDetails(orderId);
        const order = details.order;
        const zohoSo = details.zoho_salesorder;
        const orgId = process.env.ZOHO_ORGANIZATION_ID;
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // 1. Update CRM order & packing status
            if (order) {
                await connection.query(`
                    UPDATE orders 
                    SET delivery_type = COALESCE(?, delivery_type),
                        updated_at = NOW()
                    WHERE order_id = ?
                `, [payload.delivery_method || null, order.order_id]);

                // Update packing status to shipped if exists, or insert
                await connection.query(`
                    INSERT INTO packing (order_id, status)
                    VALUES (?, 'shipped')
                    ON DUPLICATE KEY UPDATE status = 'shipped'
                `, [order.order_id]);

                // Log audit
                await connection.query(`
                    INSERT INTO invoice_logs (order_id, action, new_value, changed_by)
                    VALUES (?, 'SALES_ORDER_FULFILLED', ?, ?)
                `, [
                    order.order_id,
                    JSON.stringify({
                        delivery_method: payload.delivery_method || 'Post',
                        fulfilled_by: userId,
                        fulfilled_at: new Date().toISOString()
                    }),
                    userId
                ]);
            }

            // 2. Fulfill in Zoho Books if synced
            let zohoMessage = null;
            const zohoSoId = zohoSo?.salesorder_id || order?.zoho_salesorder_id;
            if (orgId && zohoSoId) {
                try {
                    const headers = await zohoAuth.getAuthHeaders();
                    const res = await axios.post(
                        `${zohoAuth.apiDomain}/salesorders/${zohoSoId}/status/fulfilled?organization_id=${orgId}`,
                        '',
                        {
                            headers: {
                                ...headers,
                                'Content-Type': 'application/x-www-form-urlencoded'
                            }
                        }
                    );
                    if (res.data && res.data.code === 0) {
                        zohoMessage = res.data.message || 'Marked as fulfilled in Zoho Books';
                    }
                } catch (zohoErr) {
                    console.warn('[ZOHO SO FULFILL] Zoho direct fulfill call note:', zohoErr.response?.data?.message || zohoErr.message);
                    zohoMessage = zohoErr.response?.data?.message || zohoErr.message;
                }
            }

            await connection.commit();

            return {
                success: true,
                message: zohoMessage
                    ? `Sales Order marked as Fulfilled in CRM & Zoho: ${zohoMessage}`
                    : `Sales Order marked as Fulfilled in CRM shipping!`
            };
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    /**
     * Cancel specific line items from Sales Order across CRM and Zoho Books
     * @param {number|string} orderId 
     * @param {Array<number|string>} itemIdsToCancel 
     * @param {string} reason 
     * @param {number} userId 
     */
    async cancelSalesOrderItems(orderId, itemIdsToCancel = [], reason = '', userId = 1) {
        if (!itemIdsToCancel || itemIdsToCancel.length === 0) {
            throw new Error('Please select at least one item to cancel.');
        }

        const details = await this.getSalesOrderDetails(orderId);
        const order = details.order;
        const zohoSo = details.zoho_salesorder;
        const orgId = process.env.ZOHO_ORGANIZATION_ID;
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const orderDbId = order?.order_id;
            let remainingItems = [];

            if (orderDbId) {
                await connection.query(`
                    DELETE FROM order_items 
                    WHERE order_id = ? AND (item_id IN (?) OR product_id IN (?))
                `, [orderDbId, itemIdsToCancel, itemIdsToCancel]);

                const [remaining] = await connection.query(`
                    SELECT oi.*, p.name as product_name
                    FROM order_items oi
                    LEFT JOIN products p ON oi.product_id = p.product_id
                    WHERE oi.order_id = ?
                `, [orderDbId]);

                remainingItems = remaining;

                const newSubtotal = remainingItems.reduce((acc, it) => acc + (parseFloat(it.price || 0) * (parseFloat(it.quantity) || 1)), 0);
                const discount = parseFloat(order.discount) || 0;
                const shipping = parseFloat(order.shipping_charges) || 0;
                const adjustment = parseFloat(order.extra_charges) || 0;
                const newTotal = Math.max(0, newSubtotal - discount + shipping + adjustment);
                const advance = parseFloat(order.advance_amount) || 0;
                const newBalance = Math.max(0, newTotal - advance);

                await connection.query(`
                    UPDATE orders 
                    SET total_amount = ?,
                        balance_amount = ?,
                        updated_at = NOW()
                    WHERE order_id = ?
                `, [newTotal, newBalance, orderDbId]);

                await connection.query(`
                    INSERT INTO invoice_logs (order_id, action, new_value, changed_by)
                    VALUES (?, 'SALES_ORDER_ITEMS_CANCELLED', ?, ?)
                `, [
                    orderDbId,
                    JSON.stringify({
                        cancelled_items: itemIdsToCancel,
                        reason: reason || 'Item cancelled by user',
                        new_total: newTotal
                    }),
                    userId
                ]);
            }

            const zohoSoId = zohoSo?.salesorder_id || order?.zoho_salesorder_id;
            let zohoSyncResult = null;

            if (orgId && zohoSoId) {
                try {
                    const headers = await zohoAuth.getAuthHeaders();
                    if (remainingItems.length === 0 || (zohoSo?.line_items && zohoSo.line_items.every(li => itemIdsToCancel.includes(li.line_item_id) || itemIdsToCancel.includes(li.item_id)))) {
                        const voidRes = await axios.post(`${zohoAuth.apiDomain}/salesorders/${zohoSoId}/status/void?organization_id=${orgId}`, {}, { headers });
                        zohoSyncResult = voidRes.data?.message || 'Sales Order marked as Void in Zoho Books';
                    } else if (zohoSo?.line_items) {
                        const updatedZohoItems = zohoSo.line_items
                            .filter(li => !itemIdsToCancel.includes(li.line_item_id) && !itemIdsToCancel.includes(li.item_id))
                            .map(li => ({
                                line_item_id: li.line_item_id,
                                item_id: li.item_id,
                                name: li.name,
                                rate: li.rate,
                                quantity: li.quantity,
                                tax_id: li.tax_id || undefined
                            }));

                        const putRes = await axios.put(`${zohoAuth.apiDomain}/salesorders/${zohoSoId}?organization_id=${orgId}`, {
                            line_items: updatedZohoItems
                        }, { headers });

                        zohoSyncResult = putRes.data?.message || 'Updated line items in Zoho Books';
                    }
                } catch (zErr) {
                    console.warn('[ZOHO CANCEL ITEMS] Zoho sync error:', zErr.response?.data?.message || zErr.message);
                    zohoSyncResult = zErr.response?.data?.message || zErr.message;
                }
            }

            await connection.commit();

            return {
                success: true,
                message: `Selected item(s) cancelled successfully! ${zohoSyncResult ? `(Zoho: ${zohoSyncResult})` : ''}`
            };
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    /**
     * Delete Sales Order permanently from both CRM DB and Zoho Books
     * @param {number|string} orderId 
     * @param {number} userId 
     */
    async deleteSalesOrder(orderId, userId = 1) {
        const details = await this.getSalesOrderDetails(orderId);
        const order = details.order;
        const zohoSo = details.zoho_salesorder;
        const orgId = process.env.ZOHO_ORGANIZATION_ID;
        const connection = await pool.getConnection();

        const soNumber = zohoSo?.salesorder_number || order?.sales_order_number || orderId;
        const zohoSoId = zohoSo?.salesorder_id || order?.zoho_salesorder_id;

        try {
            await connection.beginTransaction();

            let zohoDeleted = false;
            let zohoDeleteMsg = '';

            if (orgId && zohoSoId) {
                try {
                    const headers = await zohoAuth.getAuthHeaders();
                    const zohoRes = await axios.delete(`${zohoAuth.apiDomain}/salesorders/${zohoSoId}?organization_id=${orgId}`, { headers });
                    if (zohoRes.data && zohoRes.data.code === 0) {
                        zohoDeleted = true;
                        zohoDeleteMsg = zohoRes.data.message || 'Deleted from Zoho Books';
                        console.log(`[ZOHO SO DELETE] Successfully deleted ${soNumber} (${zohoSoId}) from Zoho Books`);
                    } else {
                        zohoDeleteMsg = zohoRes.data?.message || 'Unknown response from Zoho';
                    }
                } catch (zErr) {
                    const errMsg = zErr.response?.data?.message || zErr.message;
                    console.warn(`[ZOHO SO DELETE] Zoho delete warning for ${zohoSoId}:`, errMsg);
                    if (errMsg.toLowerCase().includes('find any resource') || errMsg.toLowerCase().includes('not found')) {
                        zohoDeleted = true;
                        zohoDeleteMsg = 'Already absent from Zoho Books';
                    } else {
                        zohoDeleteMsg = errMsg;
                    }
                }
            }

            if (order) {
                const crmOrderId = order.order_id;
                await connection.query('DELETE FROM order_items WHERE order_id = ?', [crmOrderId]);
                await connection.query('DELETE FROM packing WHERE order_id = ?', [crmOrderId]);

                await connection.query(`
                    INSERT INTO invoice_logs (order_id, action, new_value, changed_by)
                    VALUES (?, 'SALES_ORDER_DELETED', ?, ?)
                `, [
                    crmOrderId,
                    JSON.stringify({
                        sales_order_number: soNumber,
                        zoho_salesorder_id: zohoSoId,
                        zoho_result: zohoDeleteMsg,
                        deleted_by: userId,
                        timestamp: new Date().toISOString()
                    }),
                    userId
                ]);

                if (order.order_source === 'direct' || !order.lead_id) {
                    await connection.query('DELETE FROM invoice_logs WHERE order_id = ?', [crmOrderId]).catch(() => {});
                    await connection.query('DELETE FROM order_payments WHERE order_id = ?', [crmOrderId]).catch(() => {});
                    await connection.query('DELETE FROM payments WHERE order_id = ?', [crmOrderId]).catch(() => {});
                    await connection.query('DELETE FROM shipments WHERE order_id = ?', [crmOrderId]).catch(() => {});
                    await connection.query('DELETE FROM orders WHERE order_id = ?', [crmOrderId]);
                } else {
                    await connection.query(`
                        UPDATE orders 
                        SET sales_order_number = NULL,
                            zoho_salesorder_id = NULL,
                            order_status = 'pending_billing',
                            is_locked = 0,
                            billing_done_by = NULL,
                            updated_at = NOW()
                        WHERE order_id = ?
                    `, [crmOrderId]);
                }
            }

            await connection.commit();

            return {
                success: true,
                message: `Sales Order ${soNumber} permanently deleted from CRM & Zoho Books! ${zohoDeleteMsg ? `(Zoho: ${zohoDeleteMsg})` : ''}`
            };
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    /**
     * Update Sales Order details in CRM and Zoho Books
     * @param {number|string} orderId 
     * @param {object} updateData 
     * @param {number} userId 
     */
    async updateSalesOrder(orderId, updateData = {}, userId = 1) {
        const details = await this.getSalesOrderDetails(orderId);
        const order = details.order;
        const zohoSo = details.zoho_salesorder;
        const orgId = process.env.ZOHO_ORGANIZATION_ID;
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const items = updateData.items || [];
            const subtotal = items.reduce((acc, it) => acc + (parseFloat(it.rate || it.price || 0) * (parseFloat(it.quantity) || 1)), 0);
            const discount = parseFloat(updateData.discount) || 0;
            const shipping = parseFloat(updateData.shipping_charge || updateData.shipping_charges) || 0;
            const adjustment = parseFloat(updateData.adjustment || updateData.round_off) || 0;
            const grandTotal = Math.max(0, subtotal - discount + shipping + adjustment);

            if (order) {
                const crmOrderId = order.order_id;
                const advance = parseFloat(order.advance_amount) || 0;
                const newBalance = Math.max(0, grandTotal - advance);

                await connection.query(`
                    UPDATE orders 
                    SET total_amount = ?,
                        discount = ?,
                        shipping_charges = ?,
                        extra_charges = ?,
                        balance_amount = ?,
                        delivery_type = COALESCE(?, delivery_type),
                        updated_at = NOW()
                    WHERE order_id = ?
                `, [
                    grandTotal,
                    discount,
                    shipping,
                    adjustment,
                    newBalance,
                    updateData.delivery_method || null,
                    crmOrderId
                ]);

                if (items.length > 0) {
                    await connection.query('DELETE FROM order_items WHERE order_id = ?', [crmOrderId]);
                    for (const item of items) {
                        const pid = item.product_id || 14;
                        const qty = parseFloat(item.quantity) || 1;
                        const rate = parseFloat(item.rate || item.price) || 0;
                        await connection.query(`
                            INSERT INTO order_items (order_id, product_id, quantity, price, total_price)
                            VALUES (?, ?, ?, ?, ?)
                        `, [crmOrderId, pid, qty, rate, qty * rate]);
                    }
                }

                await connection.query(`
                    INSERT INTO invoice_logs (order_id, action, new_value, changed_by)
                    VALUES (?, 'SALES_ORDER_UPDATED', ?, ?)
                `, [
                    crmOrderId,
                    JSON.stringify({
                        total_amount: grandTotal,
                        delivery_method: updateData.delivery_method,
                        updated_by: userId
                    }),
                    userId
                ]);
            }

            const zohoSoId = zohoSo?.salesorder_id || order?.zoho_salesorder_id;
            let zohoSyncMessage = '';

            if (orgId && zohoSoId) {
                try {
                    const headers = await zohoAuth.getAuthHeaders();
                    const zohoPayload = {};
                    if (updateData.date) zohoPayload.date = updateData.date;
                    if (updateData.shipment_date) zohoPayload.shipment_date = updateData.shipment_date;
                    if (updateData.delivery_method) zohoPayload.delivery_method = updateData.delivery_method;
                    if (updateData.notes) zohoPayload.notes = updateData.notes;
                    if (updateData.terms) zohoPayload.terms = updateData.terms;
                    if (updateData.salesperson_name) zohoPayload.salesperson_name = updateData.salesperson_name;
                    if (updateData.discount !== undefined) zohoPayload.discount = discount;
                    if (updateData.shipping_charge !== undefined) zohoPayload.shipping_charge = shipping;
                    if (updateData.shipping_charge_tax_id) {
                        zohoPayload.shipping_charge_tax_id = updateData.shipping_charge_tax_id;
                        zohoPayload.shipping_charge_sac_code = updateData.shipping_charge_sac_code || '996811';
                    }
                    if (updateData.adjustment !== undefined) zohoPayload.adjustment = adjustment;

                    if (items.length > 0) {
                        zohoPayload.line_items = items.map(it => ({
                            line_item_id: it.line_item_id || undefined,
                            name: it.name || it.product_name,
                            rate: parseFloat(it.rate || it.price) || 0,
                            quantity: parseFloat(it.quantity) || 1,
                            tax_id: it.tax_id || undefined
                        }));
                    }

                    const putRes = await axios.put(`${zohoAuth.apiDomain}/salesorders/${zohoSoId}?organization_id=${orgId}`, zohoPayload, { headers });
                    if (putRes.data && putRes.data.code === 0) {
                        zohoSyncMessage = putRes.data.message || 'Updated in Zoho Books';
                    }
                } catch (zErr) {
                    console.warn('[ZOHO SO UPDATE] Zoho update note:', zErr.response?.data?.message || zErr.message);
                    zohoSyncMessage = zErr.response?.data?.message || zErr.message;
                }
            }

            await connection.commit();

            return {
                success: true,
                message: `Sales Order updated successfully in CRM DB! ${zohoSyncMessage ? `(Zoho: ${zohoSyncMessage})` : ''}`
            };
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }

    /**
     * Retry / Sync an existing local Sales Order with Zoho Books
     * @param {string|number} soId - Either internal order_id or sales_order_number
     */
    async retrySyncSalesOrderWithZoho(soId, userId = 1) {
        const orgId = process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');

        const [orders] = await pool.query(`
            SELECT o.*, u.name as salesperson_name_db
            FROM orders o
            LEFT JOIN users u ON o.created_by = u.user_id
            WHERE o.order_id = ? OR o.sales_order_number = ?
            LIMIT 1
        `, [isNaN(soId) ? -1 : parseInt(soId), String(soId)]);

        if (!orders.length) throw new Error('Sales Order not found in CRM');
        const order = orders[0];

        if (order.zoho_salesorder_id) {
            return {
                success: true,
                already_synced: true,
                message: `Sales Order ${order.sales_order_number} is already synced with Zoho Books (ID: ${order.zoho_salesorder_id})`,
                zoho_salesorder_id: order.zoho_salesorder_id
            };
        }

        const customerId = order.zoho_contact_id;
        if (!customerId) {
            throw new Error('Customer does not have a linked Zoho Contact ID. Please link or create the customer in Zoho first.');
        }

        // Fetch line items
        const [items] = await pool.query(`
            SELECT oi.*, p.name as product_name, p.sku, p.hsn_code, p.gst_rate
            FROM order_items oi
            LEFT JOIN products p ON oi.product_id = p.product_id
            WHERE oi.order_id = ?
        `, [order.order_id]);

        const zohoGstService = require('./zohoGst.service');
        const pos = (order.place_of_supply || 'KA').toUpperCase();
        const gstTreatment = order.gst_treatment || 'consumer';

        // Prepare line items with correct tax ID matching Place of Supply
        const lineItems = await Promise.all(items.map(async it => {
            const ratePct = parseFloat(it.gst_rate) || 5;
            const taxObj = await zohoGstService.resolveApplicableTax(ratePct, pos, gstTreatment);
            return {
                name: it.product_name || 'Agri Product',
                rate: parseFloat(it.price) || 0,
                quantity: parseFloat(it.quantity) || 1,
                tax_id: taxObj.tax_id
            };
        }));

        // Prepare shipping tax if applicable
        const shippingCharge = parseFloat(order.shipping_charges) || 0;
        let shippingTaxId = undefined;
        if (shippingCharge > 0) {
            const shipTaxObj = await zohoGstService.resolveApplicableTax(18, pos, gstTreatment);
            shippingTaxId = shipTaxObj.tax_id;
        }

        const headers = await zohoAuth.getAuthHeaders();
        const zohoPayload = {
            customer_id: customerId,
            salesorder_number: order.sales_order_number,
            reference_number: order.reference_number || `ORD-${order.order_id}`,
            date: order.order_date ? new Date(order.order_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            delivery_method: order.delivery_type || 'Post',
            notes: order.notes || 'Thank you for doing business with us.',
            terms: '1. Goods once sold will not be taken back or exchanged.\n2. Payment must be made within the due date mentioned on the invoice.',
            is_inclusive_tax: false,
            line_items: lineItems,
            payment_terms: 0,
            discount: parseFloat(order.discount) || 0,
            is_discount_before_tax: true,
            shipping_charge: shippingCharge,
            shipping_charge_tax_id: shippingTaxId,
            shipping_charge_sac_code: shippingTaxId ? '996811' : undefined,
            adjustment: parseFloat(order.extra_charges) || 0,
            place_of_supply: pos,
            gst_treatment: gstTreatment,
            salesperson_name: order.salesperson_name_db || 'darshan'
        };

        if (order.phone) {
            zohoPayload.custom_fields = [{ label: 'Contact', value: order.phone }];
        }

        // Attach sanitized billing/shipping address if available on local order
        if (order.address) {
            zohoPayload.billing_address = sanitizeZohoAddress({
                attention: order.customer_name || 'Customer',
                address: order.address,
                city: order.city || '',
                state: order.state || pos,
                zip: order.pincode || '',
                country: 'India',
                phone: order.phone || ''
            });
            zohoPayload.shipping_address = zohoPayload.billing_address;
        }

        console.log(`[ZOHO RETRY SYNC] Pushing Sales Order ${order.sales_order_number} to Zoho Books...`);
        let zohoSo = null;
        try {
            const res = await axios.post(`${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}&ignore_auto_number_generation=true`, zohoPayload, { headers });
            zohoSo = res.data?.salesorder;
        } catch (apiErr) {
            console.warn('[ZOHO RETRY SYNC] Attempt with number failed:', apiErr.response?.data?.message || apiErr.message);
            const retryPayload = { ...zohoPayload };
            delete retryPayload.salesorder_number;
            const res2 = await axios.post(`${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}`, retryPayload, { headers });
            zohoSo = res2.data?.salesorder;
        }

        if (zohoSo && zohoSo.salesorder_id) {
            await pool.query(`
                UPDATE orders 
                SET zoho_salesorder_id = ?,
                    sales_order_number = ?,
                    order_status = 'approved'
                WHERE order_id = ?
            `, [zohoSo.salesorder_id, zohoSo.salesorder_number || order.sales_order_number, order.order_id]);

            return {
                success: true,
                message: `Successfully synced Sales Order ${zohoSo.salesorder_number || order.sales_order_number} to Zoho Books!`,
                zoho_salesorder_id: zohoSo.salesorder_id,
                zoho_salesorder: zohoSo
            };
        } else {
            throw new Error(res.data?.message || 'Failed to create Sales Order in Zoho Books');
        }
    }
}

module.exports = new ZohoSalesOrderService();
