const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let FLOW_LOCATIONS = {};
try {
    const locPath = path.resolve(__dirname, '../../../frontend/js/location-data.js');
    const code = fs.readFileSync(locPath, 'utf8');
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox);
    if (sandbox.window.LocationService && typeof sandbox.window.LocationService.getStates === 'function') {
        const ls = sandbox.window.LocationService;
        ls.getStates().forEach(st => {
            FLOW_LOCATIONS[st] = {};
            (ls.getDistricts(st) || []).forEach(dist => {
                FLOW_LOCATIONS[st][dist] = ls.getTaluks(st, dist) || [];
            });
        });
    }
} catch (e) {
    console.warn('[WHATSAPP FLOW] Could not load location-data.js:', e.message);
}

const ALL_INDIA_STATES = Object.keys(FLOW_LOCATIONS).length > 0
    ? Object.keys(FLOW_LOCATIONS)
    : ['Karnataka', 'Telangana', 'Andhra Pradesh', 'Tamil Nadu', 'Maharashtra', 'Kerala'];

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
            let districts = Object.keys(FLOW_LOCATIONS[state] || {});
            if (districts.length === 0) districts = [state, 'Other'];
            let taluks = (FLOW_LOCATIONS[state] && FLOW_LOCATIONS[state][district]) || [];
            if (taluks.length === 0) taluks = [district || state, 'Other'];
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
