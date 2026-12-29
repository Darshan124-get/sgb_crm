const zohoBankingService = require('../services/zoho/zohoBanking.service');

const getBankAccounts = async (req, res) => {
    try {
        const accounts = await zohoBankingService.listBankAccounts();
        res.json({ success: true, accounts });
    } catch (err) {
        console.error('[ZOHO BANK ACCOUNTS ERROR]', err.response?.data || err.message);
        res.status(500).json({ success: false, message: err.response?.data?.message || err.message });
    }
};

const getBankTransactions = async (req, res) => {
    try {
        const { accountId } = req.params;
        const { filter_by, per_page } = req.query;
        const transactions = await zohoBankingService.listBankTransactions(accountId, { filter_by, per_page });
        res.json({ success: true, transactions });
    } catch (err) {
        console.error('[ZOHO BANK TRANSACTIONS ERROR]', err.response?.data || err.message);
        res.status(500).json({ success: false, message: err.response?.data?.message || err.message });
    }
};

const getMatchingTransactions = async (req, res) => {
    try {
        const { transactionId } = req.params;
        const { account_id } = req.query;
        const matches = await zohoBankingService.getMatchingTransactions(transactionId, account_id);
        res.json({ success: true, matches });
    } catch (err) {
        console.error('[ZOHO MATCHING TRANSACTIONS ERROR]', err.response?.data || err.message);
        res.status(500).json({ success: false, message: err.response?.data?.message || err.message });
    }
};

const matchTransaction = async (req, res) => {
    try {
        const { transactionId } = req.params;
        const { account_id, transactions_to_be_matched } = req.body;
        const result = await zohoBankingService.matchTransaction(transactionId, account_id, transactions_to_be_matched);
        res.json({ success: true, result });
    } catch (err) {
        console.error('[ZOHO MATCH TRANSACTION ERROR]', err.response?.data || err.message);
        res.status(500).json({ success: false, message: err.response?.data?.message || err.message });
    }
};

const categorizeTransaction = async (req, res) => {
    try {
        const { transactionId } = req.params;
        const { account_id, ...payload } = req.body;
        const result = await zohoBankingService.categorizeTransaction(transactionId, account_id, payload);
        res.json({ success: true, result });
    } catch (err) {
        console.error('[ZOHO CATEGORIZE TRANSACTION ERROR]', err.response?.data || err.message);
        res.status(500).json({ success: false, message: err.response?.data?.message || err.message });
    }
};

module.exports = {
    getBankAccounts,
    getBankTransactions,
    getMatchingTransactions,
    matchTransaction,
    categorizeTransaction
};
