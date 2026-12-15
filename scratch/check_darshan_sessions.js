const db = require('../backend/src/config/db');

async function check() {
  const [active] = await db.query('SELECT * FROM chatbot_sessions WHERE phone LIKE "%6364594854%" AND status = "active"');
  console.log('Active sessions for 6364594854:', active);

  const [paused] = await db.query('SELECT * FROM chatbot_sessions WHERE phone LIKE "%6364594854%" AND status = "paused_for_human"');
  console.log('Paused sessions for 6364594854:', paused);

  const [last5] = await db.query('SELECT session_id, flow_id, status, current_node_key, started_at, last_activity_at, completed_at, paused_at FROM chatbot_sessions WHERE phone LIKE "%6364594854%" ORDER BY session_id DESC LIMIT 5');
  console.log('Last 5 sessions for 6364594854:', last5);

  process.exit(0);
}
check().catch(e => { console.error(e); process.exit(1); });
