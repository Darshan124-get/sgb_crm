const axios = require('axios');
const zohoAuth = require('./zohoAuth.service');

class ZohoBankingService {
    async listBankAccounts() {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const response = await axios.get(
            `${zohoAuth.apiDomain}/bankaccounts?organization_id=${orgId}&filter_by=Status.Active`,
            { headers }
        );
        return response.data?.bankaccounts || [];
    }

    async listBankTransactions(accountId, params = {}) {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const query = new URLSearchParams({
            organization_id: orgId,
            account_id: String(accountId),
            per_page: params.per_page || 50,
            sort_column: 'date',
            sort_order: 'D'
        });
        if (params.filter_by) {
            query.append('filter_by', params.filter_by);
        }

        const response = await axios.get(
            `${zohoAuth.apiDomain}/banktransactions?${query.toString()}`,
            { headers }
        );
        return response.data?.banktransactions || [];
    }

    async getMatchingTransactions(transactionId, accountId) {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const response = await axios.get(
            `${zohoAuth.apiDomain}/banktransactions/uncategorized/${transactionId}/match?organization_id=${orgId}&account_id=${accountId}`,
            { headers }
        );
        return response.data?.matching_transactions || response.data?.transactions || [];
    }

    async matchTransaction(transactionId, accountId, transactionsToMatch) {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const response = await axios.post(
            `${zohoAuth.apiDomain}/banktransactions/uncategorized/${transactionId}/match?organization_id=${orgId}&account_id=${accountId}`,
            { transactions_to_be_matched: transactionsToMatch },
            { headers }
        );
        return response.data;
    }

    async categorizeTransaction(transactionId, accountId, payload) {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const response = await axios.post(
            `${zohoAuth.apiDomain}/banktransactions/uncategorized/${transactionId}/categorize?organization_id=${orgId}&account_id=${accountId}`,
            payload,
            { headers }
        );
        return response.data;
    }
}

module.exports = new ZohoBankingService();
