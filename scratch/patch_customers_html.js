const fs = require('fs');
let content = fs.readFileSync('frontend/modules/billing/customers.html', 'utf8');

const target = `                // Addresses
                const b = c.billing_address || {};
                const s = c.shipping_address || {};
                document.getElementById('modalBillingAddress').innerHTML = \`
                    <div style="font-weight: 700; color: #0f172a;">\${b.attention || c.contact_name || ''}</div>
                    <div>\${[b.address, b.street2, b.city, b.state, b.zip].filter(Boolean).join(', ') || 'No billing address provided'}</div>
                    \${b.phone ? \`<div style="color: #64748b; font-size: 0.8rem; margin-top: 4px;"><i class="fa-solid fa-phone"></i> \${b.phone}</div>\` : ''}
                \`;
                document.getElementById('modalShippingAddress').innerHTML = \`
                    <div style="font-weight: 700; color: #0f172a;">\${s.attention || c.contact_name || ''}</div>
                    <div>\${[s.address, s.street2, s.city, s.state, s.zip].filter(Boolean).join(', ') || 'No shipping address provided'}</div>
                    \${s.phone ? \`<div style="color: #64748b; font-size: 0.8rem; margin-top: 4px;"><i class="fa-solid fa-phone"></i> \${s.phone}</div>\` : ''}
                \`;`;

const replacement = `                // Addresses
                const b = c.billing_address || {};
                const s = c.shipping_address || {};

                function formatAddressClean(addr) {
                    if (!addr || typeof addr !== 'object') return 'No address provided';
                    let rawList = [addr.address, addr.street2, addr.city, addr.state].map(p => (p || '').trim()).filter(Boolean);
                    let pin = (addr.zip || addr.pincode || '').toString().trim();
                    let allTokens = [];
                    rawList.forEach(item => {
                        item.split(/[\\r\\n,]+/).map(t => t.trim()).filter(Boolean).forEach(tok => {
                            if (pin && (tok === pin || tok.includes(pin))) return;
                            allTokens.push(tok);
                        });
                    });
                    let unique = [];
                    allTokens.forEach(tok => {
                        if (!unique.some(u => u.toLowerCase() === tok.toLowerCase())) {
                            unique.push(tok);
                        }
                    });
                    if (pin) unique.push(pin);
                    return unique.join(', ') || 'No address provided';
                }

                document.getElementById('modalBillingAddress').innerHTML = \`
                    <div style="font-weight: 700; color: #0f172a;">\${b.attention || c.contact_name || ''}</div>
                    <div>\${formatAddressClean(b)}</div>
                    \${b.phone ? \`<div style="color: #64748b; font-size: 0.8rem; margin-top: 4px;"><i class="fa-solid fa-phone"></i> \${b.phone}</div>\` : ''}
                \`;
                document.getElementById('modalShippingAddress').innerHTML = \`
                    <div style="font-weight: 700; color: #0f172a;">\${s.attention || c.contact_name || ''}</div>
                    <div>\${formatAddressClean(s)}</div>
                    \${s.phone ? \`<div style="color: #64748b; font-size: 0.8rem; margin-top: 4px;"><i class="fa-solid fa-phone"></i> \${s.phone}</div>\` : ''}
                \`;`;

// Normalize line endings for replacement
const normalizedContent = content.replace(/\r\n/g, '\n');
const normalizedTarget = target.replace(/\r\n/g, '\n');

if (normalizedContent.includes(normalizedTarget)) {
    const updated = normalizedContent.replace(normalizedTarget, replacement.replace(/\r\n/g, '\n'));
    fs.writeFileSync('frontend/modules/billing/customers.html', updated, 'utf8');
    console.log('SUCCESS: customers.html patched');
} else {
    console.log('Target still not matched');
}
