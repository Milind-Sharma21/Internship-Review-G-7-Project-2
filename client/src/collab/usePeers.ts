import { useEffect, useState } from 'react';
import type { Awareness } from 'y-protocols/awareness';
import type { PeerState, UserInfo } from '../types';

function isUser(value: unknown): value is UserInfo {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.name === 'string' && typeof record.color === 'string';
}

function isPeerState(value: unknown): value is PeerState {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    isUser(record.user) &&
    (record.editingBlockId === null || typeof record.editingBlockId === 'string') &&
    typeof record.editingSince === 'number'
  );
}

// Returns everyone who has this document open (including me), keyed by client id
export function usePeers(awareness: Awareness): ReadonlyMap<number, PeerState> {
  const [peers, setPeers] = useState<ReadonlyMap<number, PeerState>>(new Map());

  useEffect(() => {
    const update = (): void => {
      const next = new Map<number, PeerState>();
      awareness.getStates().forEach((state, clientId) => {
        if (isPeerState(state)) next.set(clientId, state);
      });
      setPeers(next);
    };

    update();
    awareness.on('change', update);
    return () => awareness.off('change', update);
  }, [awareness]);

  return peers;
}