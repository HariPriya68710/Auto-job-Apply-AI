/**
 * AutoApply AI — WebSocket Manager
 * Manages real-time connections for live agent log streaming.
 */

const logger = require('../utils/logger');
const connections = new Map(); // userId → WebSocket

function init(wss) {
  wss.on('connection', (ws, req) => {
    // Extract userId from query string: ws://localhost:8000/ws?userId=xxx&token=yyy
    const url = new URL(req.url, 'http://localhost');
    const userId = url.searchParams.get('userId');

    if (!userId) { ws.close(1008, 'userId required'); return; }

    connections.set(userId, ws);
    logger.info(`WebSocket connected: ${userId}`);

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data);
        if (msg.type === 'ping') ws.send(JSON.stringify({ type: 'pong' }));
      } catch { /* ignore */ }
    });

    ws.on('close', () => {
      connections.delete(userId);
      logger.info(`WebSocket disconnected: ${userId}`);
    });

    ws.on('error', (err) => logger.error('WebSocket error', { userId, error: err.message }));

    ws.send(JSON.stringify({ type: 'connected', message: 'AutoApply AI WebSocket ready' }));
  });
}

function send(userId, event, data) {
  const ws = connections.get(userId);
  if (ws?.readyState === 1) { // OPEN
    try { ws.send(JSON.stringify({ event, data, ts: new Date().toISOString() })); }
    catch (err) { logger.warn('WS send failed', { userId, error: err.message }); }
  }
}

function broadcast(event, data) {
  connections.forEach((ws) => {
    if (ws.readyState === 1) ws.send(JSON.stringify({ event, data }));
  });
}

module.exports = { init, send, broadcast };
