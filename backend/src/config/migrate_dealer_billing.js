const path = require('path');
const pool = require('./db');

async function migrateDealerBilling() {
    console.log('--- Starting Dealer Billing Migration ---');
    try {
        // 1. Check current order_status definition
        const [cols] = await pool.query("SHOW COLUMNS FROM orders LIKE 'order_status'");
        console.log('Current order_status column definition:', cols[0]?.Type);

        // 2. Modify order_status ENUM to include 'ordered'
        console.log('Updating order_status ENUM to include "ordered"...');
        await pool.query(`
            ALTER TABLE orders 
            MODIFY COLUMN order_status ENUM(
                'draft',
                'ordered',
                'in_review',
                'approved',
                'so_created',
                'billed',
                'packed',
                'shipped',
                'delivered',
                'cancelled'
            ) DEFAULT 'draft'
        `);
        console.log('Successfully updated order_status ENUM.');

        // 3. Backfill dealer orders that have empty or NULL order_status to 'ordered'
        const [blankOrders] = await pool.query(`
            SELECT COUNT(*) as count 
            FROM orders 
            WHERE order_source = 'dealer' AND (order_status = '' OR order_status IS NULL)
        `);
        console.log(`Found ${blankOrders[0].count} dealer orders with blank/null status.`);

        if (blankOrders[0].count > 0) {
            const [updateResult] = await pool.query(`
                UPDATE orders 
                SET order_status = 'ordered' 
                WHERE order_source = 'dealer' AND (order_status = '' OR order_status IS NULL)
            `);
            console.log(`Updated ${updateResult.affectedRows} dealer orders to 'ordered'.`);
        }

        // 4. Update customer_type and company_name for dealer orders
        const [custTypeResult] = await pool.query(`
            UPDATE orders o 
            JOIN dealers d ON o.dealer_id = d.dealer_id 
            SET o.customer_type = 'business', 
                o.company_name = COALESCE(o.company_name, d.dealer_name) 
            WHERE o.order_source = 'dealer' AND (o.customer_type IS NULL OR o.customer_type = 'individual')
        `);
        console.log(`Updated ${custTypeResult.affectedRows} dealer orders with customer_type = 'business'.`);

        // 5. Verification summary
        const [summary] = await pool.query(`
            SELECT order_source, order_status, COUNT(*) as count 
            FROM orders 
            GROUP BY order_source, order_status
            ORDER BY order_source, order_status
        `);
        console.log('\n--- Current Orders Breakdown ---');
        console.table(summary);

        console.log('\nMigration completed successfully!');
        process.exit(0);
    } catch (err) {
        console.error('Migration failed:', err);
        process.exit(1);
    }
}

migrateDealerBilling();
