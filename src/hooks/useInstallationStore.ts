import { useEffect, useState, useCallback } from 'react';
import { websocketStore, StoreState } from '../lib/websocket-store';

export function useInstallationStore() {
  const [state, setState] = useState<StoreState>(websocketStore.getState());

  useEffect(() => {
    // Subscribe to store changes
    const unsubscribe = websocketStore.subscribe((newState) => {
      setState(newState);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const setSelectedButton = useCallback((buttonId: number | null) => {
    websocketStore.setSelectedButton(buttonId);
  }, []);

  const clearSelection = useCallback(() => {
    websocketStore.clearSelection();
  }, []);

  const setStarted = useCallback((started: boolean) => {
    websocketStore.setStarted(started);
  }, []);

  return {
    selectedButton: state.selectedButton,
    lastInteraction: state.lastInteraction,
    isStarted: state.isStarted ?? false,
    videoStartTime: state.videoStartTime ?? Date.now(),
    setSelectedButton,
    clearSelection,
    setStarted,
  };
}

// Hook for display screens that only care about specific buttons
export function useDisplayStore(myButtons: number[]) {
  const { selectedButton, lastInteraction, clearSelection } = useInstallationStore();

  const isMyButton = selectedButton !== null && myButtons.includes(selectedButton);

  return {
    selectedButton: isMyButton ? selectedButton : null,
    lastInteraction,
    clearSelection,
  };
}
