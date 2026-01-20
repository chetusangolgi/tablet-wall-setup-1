import { supabase, InstallationState } from './supabase';

type Listener = (state: StoreState) => void;

export interface StoreState {
  selectedButton: number | null;
  lastInteraction: number;
}

class InstallationStore {
  private state: StoreState = {
    selectedButton: null,
    lastInteraction: 0,
  };

  private listeners: Set<Listener> = new Set();
  private broadcastChannel: BroadcastChannel | null = null;
  private supabaseChannel: ReturnType<typeof supabase.channel> | null = null;
  private pollingInterval: number | null = null;
  private lastKnownUpdate: string | null = null;

  constructor() {
    // Initialize BroadcastChannel for cross-tab communication (same device)
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      this.broadcastChannel = new BroadcastChannel('installation_store');
      this.broadcastChannel.onmessage = (event) => {
        if (event.data.type === 'STATE_UPDATE') {
          this.state = event.data.state;
          this.notifyListeners();
        }
      };
    }

    // Initialize Supabase real-time subscription (cross-device)
    this.initSupabaseSubscription();

    // Fetch initial state
    this.fetchInitialState();

    // Start polling as fallback for cross-device sync
    this.startPolling();
  }

  private async fetchInitialState() {
    try {
      const { data } = await supabase
        .from('installation_state')
        .select('*')
        .maybeSingle();

      if (data) {
        this.lastKnownUpdate = data.updated_at;
        this.state = {
          selectedButton: data.selected_button,
          lastInteraction: new Date(data.last_interaction).getTime(),
        };
        this.notifyListeners();
      }
    } catch (error) {
      console.error('Error fetching initial state:', error);
    }
  }

  private initSupabaseSubscription() {
    this.supabaseChannel = supabase
      .channel('installation_store_realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'installation_state',
        },
        (payload) => {
          console.log('Supabase realtime update received:', payload);
          const newState = payload.new as InstallationState;
          if (newState) {
            this.lastKnownUpdate = newState.updated_at;
            this.state = {
              selectedButton: newState.selected_button,
              lastInteraction: new Date(newState.last_interaction).getTime(),
            };
            this.notifyListeners();
            this.broadcastToOtherTabs();
          }
        }
      )
      .subscribe((status) => {
        console.log('Supabase subscription status:', status);
      });
  }

  // Polling fallback for cross-device sync (runs every 100ms for faster response)
  private startPolling() {
    this.pollingInterval = window.setInterval(async () => {
      try {
        const { data } = await supabase
          .from('installation_state')
          .select('*')
          .maybeSingle();

        if (data && data.updated_at !== this.lastKnownUpdate) {
          console.log('Polling detected update:', data);
          this.lastKnownUpdate = data.updated_at;
          this.state = {
            selectedButton: data.selected_button,
            lastInteraction: new Date(data.last_interaction).getTime(),
          };
          this.notifyListeners();
          this.broadcastToOtherTabs();
        }
      } catch (error) {
        console.error('Polling error:', error);
      }
    }, 100); // Poll every 100ms for faster cross-device sync
  }

  private notifyListeners() {
    this.listeners.forEach((listener) => {
      listener({ ...this.state });
    });
  }

  private broadcastToOtherTabs() {
    if (this.broadcastChannel) {
      this.broadcastChannel.postMessage({
        type: 'STATE_UPDATE',
        state: this.state,
      });
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    // Immediately call with current state
    listener({ ...this.state });

    // Return unsubscribe function
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): StoreState {
    return { ...this.state };
  }

  async setSelectedButton(buttonId: number | null) {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    // Update local state immediately
    this.state = {
      selectedButton: buttonId,
      lastInteraction: now,
    };
    this.lastKnownUpdate = nowIso;

    // Notify all local listeners immediately
    this.notifyListeners();

    // Broadcast to other tabs on same device
    this.broadcastToOtherTabs();

    // Persist to Supabase (for cross-device sync) - use upsert for faster single operation
    try {
      await supabase
        .from('installation_state')
        .upsert({
          id: 1, // Single row for installation state
          selected_button: buttonId,
          last_interaction: nowIso,
          updated_at: nowIso,
        });
    } catch (error) {
      console.error('Error updating Supabase:', error);
    }
  }

  async clearSelection() {
    await this.setSelectedButton(null);
  }

  destroy() {
    if (this.broadcastChannel) {
      this.broadcastChannel.close();
    }
    if (this.supabaseChannel) {
      supabase.removeChannel(this.supabaseChannel);
    }
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
    }
    this.listeners.clear();
  }
}

// Singleton instance
export const installationStore = new InstallationStore();
