const assert = require('assert');
const http = require('http');
const app = require('./src/app');

function request(server, { method = 'GET', path = '/', headers = {} }) {
    return new Promise((resolve, reject) => {
        const addr = server.address();
        const req = http.request(
            { hostname: '127.0.0.1', port: addr.port, path, method, headers },
            (res) => {
                let data = '';
                res.on('data', chunk => { data += chunk; });
                res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
            }
        );
        req.on('error', reject);
        req.end();
    });
}

(async () => {
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    try {
        // 1. Security headers (Helmet)
        const r1 = await request(server, { path: '/api/health' });
        assert.strictEqual(r1.headers['x-content-type-options'], 'nosniff', 'Missing X-Content-Type-Options: nosniff');
        assert.ok(r1.headers['x-frame-options'], 'Missing X-Frame-Options header');

        // 2. Unauthenticated access to protected routes returns 401
        const r2 = await request(server, { path: '/api/orders' });
        assert.strictEqual(r2.status, 401, `Expected 401 on /api/orders without token, got ${r2.status}`);

        const r3 = await request(server, { path: '/api/billing/zoho-sync-status' });
        assert.strictEqual(r3.status, 401, `Expected 401 on /api/billing/zoho-sync-status without token, got ${r3.status}`);

        // 3. CORS: allowed origin gets Access-Control-Allow-Origin
        const r4 = await request(server, {
            path: '/api/health',
            headers: { Origin: 'https://crm.sgbagroindustries.com' }
        });
        assert.strictEqual(
            r4.headers['access-control-allow-origin'],
            'https://crm.sgbagroindustries.com',
            'Allowed origin should receive Access-Control-Allow-Origin'
        );

        // 4. CORS: disallowed origin does NOT get Access-Control-Allow-Origin
        const r5 = await request(server, {
            path: '/api/health',
            headers: { Origin: 'https://evil.example.com' }
        });
        assert.ok(
            !r5.headers['access-control-allow-origin'],
            'Disallowed origin must not receive Access-Control-Allow-Origin'
        );

        console.log('ALL SECURITY TESTS PASSED');
    } finally {
        server.close();
    }
})().catch((err) => {
    console.error('SECURITY TEST FAILED:', err);
    process.exit(1);
});
