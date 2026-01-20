type Listener = (state: StoreState) => void;

export interface StoreState {
  selectedButton: number | null;
  lastInteraction: number;
  isStarted: boolean;
  videoStartTime: number; // Timestamp when current video started for sync
}

// Use a global variable to persist across HMR
declare global {
  interface Window {
    __websocketStore?: WebSocketStore;
  }
}

class WebSocketStore {
  private state: StoreState = {
    selectedButton: null,
    lastInteraction: 0,
    isStarted: false,
    videoStartTime: Date.now(),
  };

  private listeners: Set<Listener> = new Set();
  private ws: WebSocket | null = null;
  private reconnectTimeout: number | null = null;
  private wsUrl: string;
  private isConnecting: boolean = false;

  constructor() {
    // Get WebSocket URL from environment or use default
    const host = window.location.hostname;
    this.wsUrl = `ws://${host}:3001`;

    this.connect();
  }

  private connect() {
    // Don't reconnect if already connected or connecting
    if (this.isConnecting) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) return;

    this.isConnecting = true;

    // Clean up old connection properly
    if (this.ws) {
      // Remove event handlers to prevent callbacks
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      try {
        this.ws.close();
      } catch (e) {
        // ignore
      }
      this.ws = null;
    }

    try {
      console.log('Connecting to WebSocket:', this.wsUrl);
      this.ws = new WebSocket(this.wsUrl);

      this.ws.onopen = () => {
        console.log('WebSocket connected!');
        this.isConnecting = false;
        // Clear any reconnect timeout
        if (this.reconnectTimeout) {
          clearTimeout(this.reconnectTimeout);
          this.reconnectTimeout = null;
        }
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'STATE_UPDATE') {
            this.state = {
              ...this.state,
              ...data.state,
            };
            this.notifyListeners();
          }
          // PONG responses are just ignored - they confirm connection is alive
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      this.ws.onclose = () => {
        console.log('WebSocket disconnected');
        this.isConnecting = false;
        this.ws = null;
        this.scheduleReconnect();
      };

      this.ws.onerror = () => {
        // Error will be followed by onclose, so just mark as not connecting
        this.isConnecting = false;
      };
    } catch (error) {
      console.error('Failed to create WebSocket:', error);
      this.isConnecting = false;
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimeout) return;
    if (this.isConnecting) return;

    this.reconnectTimeout = window.setTimeout(() => {
      this.reconnectTimeout = null;
      this.connect();
    }, 2000); // Reconnect after 2 seconds
  }

  private notifyListeners() {
    this.listeners.forEach((listener) => {
      listener({ ...this.state });
    });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    // Immediately call with current state
    listener({ ...this.state });

    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): StoreState {
    return { ...this.state };
  }

  setSelectedButton(buttonId: number | null) {
    // Update local state immediately for instant feedback
    this.state = {
      ...this.state,
      selectedButton: buttonId,
      lastInteraction: Date.now(),
    };
    this.notifyListeners();

    // Send to server (which broadcasts to all clients)
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({
          type: 'SET_BUTTON',
          buttonId,
        }));
      } catch (e) {
        console.error('Failed to send button selection');
        // Don't aggressively reconnect - let the normal reconnect handle it
      }
    } else {
      // Not connected - schedule reconnect if not already scheduled
      this.scheduleReconnect();
    }
  }

  clearSelection() {
    this.setSelectedButton(null);
  }

  setStarted(started: boolean) {
    this.state = {
      ...this.state,
      isStarted: started,
    };
    this.notifyListeners();

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({
          type: 'SET_STARTED',
          started,
        }));
      } catch (e) {
        console.error('Failed to send started state');
      }
    }
  }

  destroy() {
    if (this.ws) {
      this.ws.onclose = null; // Prevent reconnect on intentional close
      this.ws.close();
      this.ws = null;
    }
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    this.listeners.clear();
  }
}

// Singleton instance - persist across HMR reloads
function getWebSocketStore(): WebSocketStore {
  if (typeof window !== 'undefined') {
    if (!window.__websocketStore) {
      window.__websocketStore = new WebSocketStore();
    }
    return window.__websocketStore;
  }
  return new WebSocketStore();
}

export const websocketStore = getWebSocketStore();
