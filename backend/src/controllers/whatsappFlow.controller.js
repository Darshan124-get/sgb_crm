const crypto = require('crypto');

const FLOW_LOCATIONS = {
    'Karnataka': {
        'Bengaluru Urban': ['Bengaluru North', 'Bengaluru South', 'Bengaluru East', 'Yelahanka', 'Anekal'],
        'Bengaluru Rural': ['Devanahalli', 'Doddaballapura', 'Hosakote', 'Nelamangala'],
        'Mysuru': ['Mysuru', 'Nanjangud', 'T. Narasipura', 'Hunsur', 'Periyapatna', 'K.R. Nagar', 'H.D. Kote'],
        'Belagavi': ['Belagavi', 'Gokak', 'Athani', 'Chikkodi', 'Bailhongal', 'Saundatti', 'Ramdurg'],
        'Chikkamagaluru': ['Chikkamagaluru', 'Kadur', 'Koppa', 'Mudigere', 'Narasimharajapura', 'Sringeri', 'Tarikere', 'Kalasa'],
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

const ALL_INDIA_STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

function toOptions(arr) {
    return (arr || []).map(v => ({ id: v, title: v }));
}

function decryptRequest(body, privateKeyPem) {
    const { encrypted_aes_key, encrypted_flow_data, initial_vector } = body;
    const decryptedAesKey = crypto.privateDecrypt(
        { key: privateKeyPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
        Buffer.from(encrypted_aes_key, 'base64')
    );
    const flowDataBuf = Buffer.from(encrypted_flow_data, 'base64');
    const ivBuf = Buffer.from(initial_vector, 'base64');
    const authTag = flowDataBuf.subarray(flowDataBuf.length - 16);
    const cipherText = flowDataBuf.subarray(0, flowDataBuf.length - 16);

    const decipher = crypto.createDecipheriv('aes-128-gcm', decryptedAesKey, ivBuf);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(cipherText), decipher.final()]).toString('utf8');
    return { decryptedBody: JSON.parse(decrypted), aesKeyBuffer: decryptedAesKey, initialVectorBuffer: ivBuf };
}

function encryptResponse(response, aesKeyBuffer, initialVectorBuffer) {
    const flippedIv = Buffer.from(initialVectorBuffer.map(b => ~b));
    const cipher = crypto.createCipheriv('aes-128-gcm', aesKeyBuffer, flippedIv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(response), 'utf8'), cipher.final(), cipher.getAuthTag()]);
    return encrypted.toString('base64');
}

const handleFlowDataExchange = async (req, res) => {
    try {
        const privateKey = (process.env.WHATSAPP_FLOW_PRIVATE_KEY || '').replace(/\\n/g, '\n');
        if (!privateKey) {
            return res.status(500).json({ error: 'WHATSAPP_FLOW_PRIVATE_KEY not configured' });
        }

        const { decryptedBody, aesKeyBuffer, initialVectorBuffer } = decryptRequest(req.body, privateKey);
        const { action, data } = decryptedBody;

        let responsePayload = { screen: 'DELIVERY_DETAILS', data: {} };

        if (action === 'ping') {
            responsePayload = { data: { status: 'active' } };
        } else if (action === 'INIT') {
            responsePayload = {
                screen: 'DELIVERY_DETAILS',
                data: {
                    states: toOptions(ALL_INDIA_STATES),
                    districts: toOptions(Object.keys(FLOW_LOCATIONS['Karnataka'])),
                    taluks: []
                }
            };
        } else if (action === 'data_exchange') {
            const state = data?.state || 'Karnataka';
            const district = data?.district || '';
            const districts = Object.keys(FLOW_LOCATIONS[state] || {});
            const taluks = (FLOW_LOCATIONS[state] && FLOW_LOCATIONS[state][district]) || [];
            responsePayload = {
                screen: 'DELIVERY_DETAILS',
                data: {
                    states: toOptions(ALL_INDIA_STATES),
                    districts: toOptions(districts),
                    taluks: toOptions(taluks)
                }
            };
        }

        const encrypted = encryptResponse(responsePayload, aesKeyBuffer, initialVectorBuffer);
        res.set('Content-Type', 'text/plain');
        res.send(encrypted);
    } catch (err) {
        console.error('[WHATSAPP FLOW ENDPOINT ERROR]', err.message);
        res.status(500).send(err.message);
    }
};

module.exports = { handleFlowDataExchange };
