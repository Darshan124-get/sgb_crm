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

    // Collect all tokens from rawAddr, street2, and city
    let combined = [rawAddr, street2].filter(Boolean).join(', ');
    let tokens = combined.split(/[\r\n,;|]+/).map(t => t.trim()).filter(Boolean);

    // Remove state and pin code from tokens so they do not repeat in address lines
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
        tokens = uniqueTokens.filter(tok => tok.toLowerCase() !== cleanCity.toLowerCase() && tok.toLowerCase() !== ('dist ' + cleanCity.toLowerCase()));
        if (tokens.length > 0) uniqueTokens = tokens;
    }

    let line1 = uniqueTokens[0] || rawAddr || 'Main Road';
    let line2 = uniqueTokens.slice(1).join(', ');

    return {
        attention,
        address: line1.substring(0, 95),
        street2: line2.substring(0, 95),
        city: (cleanCity || 'Koppa').substring(0, 50),
        state: state || 'Karnataka',
        zip: pin,
        country: 'India',
        phone
    };
}

const res = sanitizeZohoAddress({
  address: "3rd cross  sgb Koppa, Hosadurga, Chitradurga, Karnataka, 577126",
  street2: "3rd cross  sgb Koppa, Hosadurga",
  city: "3rd cross  sgb Koppa",
  state: "Karnataka",
  zip: "577126",
  phone: "8867724616",
  attention: "Veerendra SGB test"
});

console.log('Sanitized Veerendra output:', JSON.stringify(res, null, 2));
