const { app, BrowserWindow, screen } = require('electron');
const path = require('path');
const { WebSocketServer } = require('ws');
const http = require('http');
const fs = require('fs');
const os = require('os');

// Keep references to prevent garbage collection
let display1Window = null;
let display2Window = null;
let httpServer = null;
let wss = null;

const isDev = !app.isPackaged;
const HTTP_PORT = 5173;
const WS_PORT = 3001;

// Get local IP address
function getLocalIP() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

// MIME types for serving static files
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// Start WebSocket server
function startWebSocketServer() {
  const wsServer = http.createServer();
  wss = new WebSocketServer({ server: wsServer });

  let currentState = {
    selectedButton: null,
    lastInteraction: Date.now()
  };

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
          ws.send(JSON.stringify({ type: 'PONG' }));
        } else if (data.type === 'SET_BUTTON') {
          currentState = {
            selectedButton: data.buttonId,
            lastInteraction: Date.now()
          };

          const broadcastMessage = JSON.stringify({
            type: 'STATE_UPDATE',
            state: currentState
          });

          wss.clients.forEach((client) => {
            if (client.readyState === 1) {
              client.send(broadcastMessage);
            }
          });

          console.log('Button selected:', data.buttonId);
        }
      } catch (error) {
        console.error('Error parsing message:', error);
      }
    });

    ws.on('close', () => {
      console.log('Client disconnected. Remaining clients:', wss.clients.size);
    });
  });

  wsServer.listen(WS_PORT, '0.0.0.0', () => {
    console.log(`WebSocket server running on port ${WS_PORT}`);
  });
}

// Start HTTP server to serve built files (production only)
function startHttpServer() {
  const distPath = path.join(__dirname, '..', 'dist');
  const videosPath = path.join(process.resourcesPath, 'videos');

  httpServer = http.createServer((req, res) => {
    let filePath = req.url === '/' ? '/index.html' : req.url;

    // Handle SPA routing - serve index.html for routes
    if (filePath.startsWith('/display1') || filePath.startsWith('/display2') || filePath.startsWith('/tablet')) {
      filePath = '/index.html';
    }

    // Remove query strings
    filePath = filePath.split('?')[0];

    // Check if it's a video request
    let fullPath;
    if (filePath.startsWith('/videos/')) {
      fullPath = path.join(videosPath, filePath.replace('/videos/', ''));
    } else {
      fullPath = path.join(distPath, filePath);
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';

    // For video files, use streaming
    if (ext === '.mp4' || ext === '.webm') {
      fs.stat(fullPath, (err, stats) => {
        if (err) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }

        const range = req.headers.range;
        if (range) {
          const parts = range.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? parseInt(parts[1], 10) : stats.size - 1;
          const chunkSize = end - start + 1;

          const stream = fs.createReadStream(fullPath, { start, end });
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stats.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunkSize,
            'Content-Type': contentType,
          });
          stream.pipe(res);
        } else {
          res.writeHead(200, {
            'Content-Length': stats.size,
            'Content-Type': contentType,
          });
          fs.createReadStream(fullPath).pipe(res);
        }
      });
      return;
    }

    fs.readFile(fullPath, (err, content) => {
      if (err) {
        if (err.code === 'ENOENT') {
          // File not found - try serving index.html for SPA
          fs.readFile(path.join(distPath, 'index.html'), (err2, content2) => {
            if (err2) {
              res.writeHead(404);
              res.end('Not Found');
            } else {
              res.writeHead(200, { 'Content-Type': 'text/html' });
              res.end(content2, 'utf-8');
            }
          });
        } else {
          res.writeHead(500);
          res.end('Server Error');
        }
      } else {
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content, 'utf-8');
      }
    });
  });

  httpServer.listen(HTTP_PORT, '0.0.0.0', () => {
    const localIP = getLocalIP();
    console.log(`\n========================================`);
    console.log(`HTTP server running!`);
    console.log(`========================================`);
    console.log(`Local:   http://localhost:${HTTP_PORT}`);
    console.log(`Network: http://${localIP}:${HTTP_PORT}`);
    console.log(`========================================`);
    console.log(`\nFor TABLET, open in browser:`);
    console.log(`  http://${localIP}:${HTTP_PORT}/tablet`);
    console.log(`========================================\n`);
  });
}

function createWindows() {
  const displays = screen.getAllDisplays();
  const BASE_URL = isDev ? 'http://localhost:5173' : `http://localhost:${HTTP_PORT}`;

  console.log(`Found ${displays.length} display(s)`);
  displays.forEach((display, index) => {
    console.log(`Display ${index + 1}: ${display.bounds.width}x${display.bounds.height} at (${display.bounds.x}, ${display.bounds.y})`);
  });

  // Common window options
  const commonOptions = {
    fullscreen: true,
    autoHideMenuBar: true,
    frame: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  };

  if (displays.length >= 2) {
    const primaryDisplay = displays[0];
    const secondaryDisplay = displays[1];

    display1Window = new BrowserWindow({
      ...commonOptions,
      x: primaryDisplay.bounds.x,
      y: primaryDisplay.bounds.y,
      width: primaryDisplay.bounds.width,
      height: primaryDisplay.bounds.height,
    });
    display1Window.loadURL(`${BASE_URL}/display1`);
    display1Window.on('closed', () => { display1Window = null; });

    display2Window = new BrowserWindow({
      ...commonOptions,
      x: secondaryDisplay.bounds.x,
      y: secondaryDisplay.bounds.y,
      width: secondaryDisplay.bounds.width,
      height: secondaryDisplay.bounds.height,
    });
    display2Window.loadURL(`${BASE_URL}/display2`);
    display2Window.on('closed', () => { display2Window = null; });

    console.log('Opened Display 1 on primary monitor');
    console.log('Opened Display 2 on secondary monitor');
  } else {
    console.log('Only one display detected. Opening both windows on the same screen.');

    const primaryDisplay = displays[0];

    display1Window = new BrowserWindow({
      ...commonOptions,
      x: primaryDisplay.bounds.x,
      y: primaryDisplay.bounds.y,
      width: primaryDisplay.bounds.width,
      height: primaryDisplay.bounds.height,
    });
    display1Window.loadURL(`${BASE_URL}/display1`);
    display1Window.on('closed', () => { display1Window = null; });

    display2Window = new BrowserWindow({
      ...commonOptions,
      x: primaryDisplay.bounds.x,
      y: primaryDisplay.bounds.y,
      width: primaryDisplay.bounds.width,
      height: primaryDisplay.bounds.height,
    });
    display2Window.loadURL(`${BASE_URL}/display2`);
    display2Window.on('closed', () => { display2Window = null; });
  }

  // Exit on Escape key
  [display1Window, display2Window].forEach((win) => {
    if (win) {
      win.webContents.on('before-input-event', (event, input) => {
        if (input.key === 'Escape') {
          app.quit();
        }
      });
    }
  });
}

app.whenReady().then(() => {
  // Always start WebSocket server
  startWebSocketServer();

  // In production, start HTTP server to serve built files
  if (!isDev) {
    startHttpServer();
  }

  // Small delay to ensure servers are ready
  setTimeout(() => {
    createWindows();
  }, isDev ? 0 : 500);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindows();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('quit', () => {
  if (httpServer) httpServer.close();
  if (wss) wss.close();
});
