const db = require('../backend/src/config/db');

async function check() {
  const [flow73] = await db.query('SELECT * FROM chatbot_flows WHERE flow_id = 73');
  console.log('Flow 73:', flow73[0]);

  const [versions] = await db.query('SELECT * FROM chatbot_flow_versions WHERE flow_id = 73 ORDER BY version_id DESC');
  console.log('Versions of Flow 73:', versions);

  // Check nodes in latest version (204) and active version (203)
  for (const v of versions) {
    const [nodes] = await db.query('SELECT id, version_id, node_key, node_type, name, config FROM chatbot_nodes WHERE version_id = ?', [v.version_id]);
    console.log(`Version #${v.version_id} (v${v.version_number}, status: ${v.status}) has ${nodes.length} nodes`);
    for (const n of nodes) {
      if (n.node_type === 'trigger' || n.node_type === 'start' || (n.name && n.name.toLowerCase().includes('trigger'))) {
        console.log(`  -> Trigger node:`, n);
      }
    }
  }

  // How are flows triggered in other active flows?
  const [activeFlows] = await db.query('SELECT flow_id, name, status, trigger_type, trigger_keywords FROM chatbot_flows WHERE status = "active"');
  console.log('\nAll Active Flows:', activeFlows);

  process.exit(0);
}
check().catch(e => { console.error(e); process.exit(1); });
