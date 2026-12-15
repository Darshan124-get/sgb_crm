const db = require('../backend/src/config/db');

async function remap() {
    const mappings = [
        { id: 67, zoho: '3580403000000208375', note: 'Brush Cutter 52 cc' },
        { id: 69, zoho: '3580403000000722020', note: '0027  143R CROP HARVESTER(WALBRO)' },
        { id: 71, zoho: '3580403000000852954', note: 'Rotor - Rotavator' },
        { id: 73, zoho: '3580403000000901110', note: 'Rope Blue 3.5 round' },
        { id: 74, zoho: '3580403000000059564', note: 'Wheel Barrow wheels' }
    ];

    for (const m of mappings) {
        await db.query('UPDATE products SET zoho_item_id = ? WHERE product_id = ?', [m.zoho, m.id]);
        console.log(`Updated product ${m.id} -> ${m.note} (${m.zoho})`);
    }

    const [rows] = await db.query('SELECT product_id, name, zoho_item_id FROM products ORDER BY product_id ASC');
    console.log('\nAll Products after remap:');
    console.log(rows);
    process.exit(0);
}

remap();
