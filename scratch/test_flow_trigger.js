const FlowEngine = require('../backend/src/services/FlowEngine');
const db = require('../backend/src/config/db');

async function test() {
  console.log('Testing FlowEngine with "test" for phone +919999999999...');
  
  // Clean up any existing session for this test number
  await db.query('DELETE FROM chatbot_sessions WHERE phone LIKE "%9999999999%"');

  const res = await FlowEngine.handleMessage('+919999999999', 'test');
  console.log('FlowEngine handleMessage returned:', res);

  const [sessions] = await db.query('SELECT * FROM chatbot_sessions WHERE phone LIKE "%9999999999%"');
  console.log('Created session:', sessions[0] ? {
    session_id: sessions[0].session_id,
    flow_id: sessions[0].flow_id,
    current_node_key: sessions[0].current_node_key,
    status: sessions[0].status
  } : 'No session created!');

  process.exit(0);
}
test().catch(e => { console.error(e); process.exit(1); });
