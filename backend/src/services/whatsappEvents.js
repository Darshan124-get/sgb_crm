const EventEmitter = require('events');

const whatsappEvents = new EventEmitter();
whatsappEvents.setMaxListeners(200);

/**
 * Broadcasts a real-time WhatsApp event (status update or new message)
 * to all connected SSE clients.
 */
function emitWhatsAppEvent(payload) {
  if (!payload || typeof payload !== 'object') return;
  whatsappEvents.emit('event', payload);
}

module.exports = {
  whatsappEvents,
  emitWhatsAppEvent
};
