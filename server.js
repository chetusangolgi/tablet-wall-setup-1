import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { networkInterfaces } from 'os';

const PORT = 3001;

// Get local IP address
function getLocalIP() {
  const nets = networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

// Create HTTP server
const server = createServer();

// Create WebSocket server
const wss = new WebSocketServer({ server });

// Store current state
let currentState = {
  selectedButton: null,
  lastInteraction: Date.now(),
  isStarted: false,
  videoStartTime: Date.now() // Track when current video started for sync
};

console.log(`WebSocket server starting on port ${PORT}...`);

wss.on('connection', (ws) => {
  console.log('Client connected. Total clients:', wss.clients.size);

  // Send current state to newly connected client
  ws.send(JSON.stringify({
    type: 'STATE_UPDATE',
    state: currentState
  }));

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message.toString());

      if (data.type === 'PING') {
        // Respond to heartbeat
        ws.send(JSON.stringify({ type: 'PONG' }));
      } else if (data.type === 'SET_BUTTON') {
        // Update state - reset videoStartTime when button changes
        currentState = {
          ...currentState,
          selectedButton: data.buttonId,
          lastInteraction: Date.now(),
          videoStartTime: Date.now() // Reset video start time for sync
        };

        // Broadcast to ALL connected clients immediately
        const broadcastMessage = JSON.stringify({
          type: 'STATE_UPDATE',
          state: currentState
        });

        wss.clients.forEach((client) => {
          if (client.readyState === 1) { // WebSocket.OPEN
            client.send(broadcastMessage);
          }
        });

        console.log('Button selected:', data.buttonId, '- Broadcasted to', wss.clients.size, 'clients');
      } else if (data.type === 'SET_STARTED') {
        // Update started state - reset videoStartTime when started
        currentState = {
          ...currentState,
          isStarted: data.started,
          videoStartTime: Date.now() // Reset video start time for sync
        };

        // Broadcast to ALL connected clients
        const broadcastMessage = JSON.stringify({
          type: 'STATE_UPDATE',
          state: currentState
        });

        wss.clients.forEach((client) => {
          if (client.readyState === 1) {
            client.send(broadcastMessage);
          }
        });

        console.log('Started state:', data.started, '- Broadcasted to', wss.clients.size, 'clients');
      }
    } catch (error) {
      console.error('Error parsing message:', error);
    }
  });

  ws.on('close', () => {
    console.log('Client disconnected. Remaining clients:', wss.clients.size);
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const localIP = getLocalIP();
  console.log(`\n========================================`);
  console.log(`WebSocket server running!`);
  console.log(`========================================`);
  console.log(`Local:   ws://localhost:${PORT}`);
  console.log(`Network: ws://${localIP}:${PORT}`);
  console.log(`========================================`);
  console.log(`\nFor TABLET, open in browser:`);
  console.log(`  http://${localIP}:5173/tablet`);
  console.log(`\nFor DISPLAYS, open:`);
  console.log(`  http://${localIP}:5173/display1`);
  console.log(`  http://${localIP}:5173/display2`);
  console.log(`========================================\n`);
});
