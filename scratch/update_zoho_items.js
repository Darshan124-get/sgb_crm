const db = require('../backend/src/config/db');

async function updateIds() {
    const mappings = [
        { id: 14, zoho: '3580403000000064541' }, // SGB Side pack Brush Cutter trolley
        { id: 16, zoho: '3580403000000059435' }, // SGB Back Pack Brush Cutter Trolley
        { id: 28, zoho: '3580403000000064749' }, // SGB Normal Wheel Barrow
        { id: 30, zoho: '3580403000000064810' }, // SGB Dumper Wheel Barrow
        { id: 59, zoho: '3580403000000060102' }, // SGB Blade Protection
        { id: 66, zoho: '3580403000002760142' }, // Varsha Brush cutter 52 cc
        { id: 68, zoho: '3580403000001123833' }, // Orezon Brush cutter 43 cc
        { id: 70, zoho: '3580403000000162024' }, // 0071 Aluminium Tap & Go Big
        { id: 71, zoho: '3580403000000208385' }, // 1305 BC 28mm Tiller Attachment
        { id: 72, zoho: '3580403000001418833' }, // 1003 BC 2T BLADE (2.5MM)
        { id: 73, zoho: '3580403000000095099' }, // Glass Rope 3.5mm
        { id: 74, zoho: '3580403000000064387' }  // 20 inch rim Fitted with Eva Tyre
    ];

    for (const m of mappings) {
        await db.query('UPDATE products SET zoho_item_id = ? WHERE product_id = ?', [m.zoho, m.id]);
    }
    const [rows] = await db.query('SELECT product_id, name, zoho_item_id FROM products');
    console.log(rows);
    process.exit(0);
}

updateIds();
