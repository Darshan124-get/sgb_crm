const db = require('../backend/src/config/db');

async function check() {
  const [msgs] = await db.query('SELECT chat_id, session_id, sender_type, message, timestamp FROM chat_messages WHERE sender_type = "user" ORDER BY chat_id DESC LIMIT 25');
  console.log('Recent 25 incoming user messages:');
  for (const m of msgs) {
    console.log(`[${m.chat_id}] (${m.timestamp.toISOString()}) session:${m.session_id} -> "${m.message}"`);
  }

  // Check recent chatbot_sessions
  const [botSessions] = await db.query('SELECT * FROM chatbot_sessions ORDER BY session_id DESC LIMIT 10');
  console.log('\nRecent chatbot_sessions:', botSessions.map(s => ({
    session_id: s.session_id,
    phone: s.phone,
    flow_id: s.flow_id,
    status: s.status,
    current_node_key: s.current_node_key,
    created_at: s.created_at,
    updated_at: s.updated_at
  })));

  process.exit(0);
}
check().catch(e => { console.error(e); process.exit(1); });
