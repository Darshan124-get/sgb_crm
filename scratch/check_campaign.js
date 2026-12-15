const db = require('../backend/src/config/db');

async function check() {
  const [c1] = await db.query('SELECT id, campaign_id, tag_line, status FROM campaigns WHERE campaign_id = ? OR tag_line LIKE ?', ['ag test chart 001', '%test%']);
  console.log('Campaigns matching ag test chart 001 or test:', c1);

  const [all] = await db.query('SELECT id, campaign_id, tag_line, status FROM campaigns');
  console.log('All campaigns in DB:', all);

  // Check chatbot_settings or webhook simulation
  const [activeSessions] = await db.query('SELECT session_id, phone, status, current_node_key, flow_version_id, updated_at FROM chatbot_sessions WHERE status IN ("active", "paused_for_human") ORDER BY session_id DESC LIMIT 5');
  console.log('Recent active/paused sessions:', activeSessions);

  process.exit(0);
}
check().catch(e => { console.error(e); process.exit(1); });
