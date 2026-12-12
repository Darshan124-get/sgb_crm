const axios = require('axios');
const pool = require('../../config/db');

class ZohoAuthService {
    constructor() {
        this.accountsUrl = process.env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in';
        this.apiDomain = process.env.ZOHO_API_DOMAIN || 'https://www.zohoapis.in/books/v3';
        this.clientId = process.env.ZOHO_CLIENT_ID || '';
        this.clientSecret = process.env.ZOHO_CLIENT_SECRET || '';
        this.redirectUri = process.env.ZOHO_REDIRECT_URI || '';
        this.refreshToken = process.env.ZOHO_REFRESH_TOKEN || '';
        this.organizationId = process.env.ZOHO_ORGANIZATION_ID || '';

        // In-memory token cache
        this.cachedAccessToken = null;
        this.tokenExpiresAt = null;
        this.userTokenCache = new Map();
    }

    /**
     * Generate the Zoho OAuth Authorization URL
     */
    getAuthorizationUrl(state = 'sgb_zoho_auth') {
        const scopes = [
            'ZohoBooks.salesorders.ALL',
            'ZohoBooks.invoices.ALL',
            'ZohoBooks.customerpayments.ALL',
            'ZohoBooks.contacts.ALL',
            'ZohoBooks.settings.READ',
            'ZohoBooks.reports.READ'
        ].join(',');

        const redirectUri = encodeURIComponent(this.redirectUri || 'http://localhost:5000/api/integrations/zoho/callback');
        return `${this.accountsUrl}/oauth/v2/auth?scope=${scopes}&client_id=${this.clientId}&response_type=code&access_type=offline&redirect_uri=${redirectUri}&prompt=consent&state=${state}`;
    }

    /**
     * Exchange Authorization Code for Access & Refresh Tokens
     */
    async exchangeCodeForToken(code, redirectUri = null) {
        const uri = redirectUri || this.redirectUri || 'http://localhost:5000/api/integrations/zoho/callback';
        const params = new URLSearchParams({
            code,
            client_id: this.clientId || process.env.ZOHO_CLIENT_ID,
            client_secret: this.clientSecret || process.env.ZOHO_CLIENT_SECRET,
            redirect_uri: uri,
            grant_type: 'authorization_code'
        });

        const response = await axios.post(`${this.accountsUrl}/oauth/v2/token`, params.toString(), {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });

        if (response.data.error) {
            throw new Error(`Zoho Token Exchange Error: ${response.data.error}`);
        }

        const { access_token, refresh_token, expires_in, api_domain } = response.data;

        // Cache in memory
        this.cachedAccessToken = access_token;
        this.tokenExpiresAt = Date.now() + ((expires_in || 3600) - 300) * 1000; // 5 min safety buffer

        if (refresh_token) {
            this.refreshToken = refresh_token;
        }

        return response.data;
    }

    /**
     * Get a valid Access Token (auto-refreshes using Refresh Token if expired)
     */
    async getAccessToken() {
        const now = Date.now();
        if (this.cachedAccessToken && this.tokenExpiresAt && this.tokenExpiresAt > now) {
            return this.cachedAccessToken;
        }

        try {
            const [dbTokens] = await pool.query('SELECT access_token, expires_at FROM zoho_oauth_tokens ORDER BY id DESC LIMIT 1');
            if (dbTokens && dbTokens.length > 0 && Number(dbTokens[0].expires_at) > now + 60000) {
                this.cachedAccessToken = dbTokens[0].access_token;
                this.tokenExpiresAt = Number(dbTokens[0].expires_at);
                return this.cachedAccessToken;
            }
        } catch(e) {}

        const refreshToken = this.refreshToken || process.env.ZOHO_REFRESH_TOKEN;
        const clientId = this.clientId || process.env.ZOHO_CLIENT_ID;
        const clientSecret = this.clientSecret || process.env.ZOHO_CLIENT_SECRET;

        if (!refreshToken || !clientId || !clientSecret) {
            throw new Error('Zoho credentials missing: ZOHO_REFRESH_TOKEN, ZOHO_CLIENT_ID, or ZOHO_CLIENT_SECRET');
        }

        const params = new URLSearchParams({
            refresh_token: refreshToken,
            client_id: clientId,
            client_secret: clientSecret,
            grant_type: 'refresh_token'
        });

        const response = await axios.post(`${this.accountsUrl}/oauth/v2/token`, params.toString(), {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });

        if (response.data.error) {
            throw new Error(`Zoho Token Refresh Error: ${response.data.error}`);
        }

        const { access_token, expires_in } = response.data;
        this.cachedAccessToken = access_token;
        this.tokenExpiresAt = Date.now() + ((expires_in || 3600) - 300) * 1000;

        try {
            await pool.query('CREATE TABLE IF NOT EXISTS zoho_oauth_tokens (id INT PRIMARY KEY AUTO_INCREMENT, access_token TEXT, expires_at BIGINT)');
            await pool.query('INSERT INTO zoho_oauth_tokens (access_token, expires_at) VALUES (?, ?)', [this.cachedAccessToken, this.tokenExpiresAt]);
        } catch(e) {}

        return access_token;
    }

    /**
     * Get access token for a specific CRM user if they connected their Zoho account,
     * otherwise fall back to the organization default token.
     */
    async getAccessTokenForUser(crmUserId) {
        if (!crmUserId) return this.getAccessToken();
        const cached = this.userTokenCache.get(String(crmUserId));
        if (cached && cached.expiresAt && Date.now() < cached.expiresAt) {
            return cached.accessToken;
        }
        try {
            const [rows] = await pool.query(
                'SELECT zoho_refresh_token FROM zoho_user_mapping WHERE crm_user_id = ? LIMIT 1',
                [crmUserId]
            );
            const userRefresh = rows[0]?.zoho_refresh_token;
            if (!userRefresh) return this.getAccessToken();

            const params = new URLSearchParams({
                refresh_token: userRefresh,
                client_id: this.clientId || process.env.ZOHO_CLIENT_ID,
                client_secret: this.clientSecret || process.env.ZOHO_CLIENT_SECRET,
                grant_type: 'refresh_token'
            });
            const response = await axios.post(`${this.accountsUrl}/oauth/v2/token`, params.toString(), {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            });
            if (response.data && response.data.access_token) {
                const accessToken = response.data.access_token;
                const expiresAt = Date.now() + ((response.data.expires_in || 3600) - 300) * 1000;
                this.userTokenCache.set(String(crmUserId), { accessToken, expiresAt });
                return accessToken;
            }
        } catch (err) {
            console.warn(`Per-user Zoho token refresh failed for user ${crmUserId}:`, err.message);
        }
        return this.getAccessToken();
    }

    /**
     * Get authorized headers for Zoho Books API calls
     */
    async getAuthHeaders(crmUserId = null) {
        const token = crmUserId
            ? await this.getAccessTokenForUser(crmUserId)
            : await this.getAccessToken();
        const orgId = this.organizationId || process.env.ZOHO_ORGANIZATION_ID;

        return {
            Authorization: `Zoho-oauthtoken ${token}`,
            'X-com-zoho-books-organizationid': orgId,
            'Content-Type': 'application/json;charset=UTF-8'
        };
    }
}

module.exports = new ZohoAuthService();
