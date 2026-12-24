import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { COLLAB_URL } from '../api';
import type { UserInfo } from '../types';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export interface CollabSession {
  doc: Y.Doc;
  provider: WebsocketProvider;
}

// Opens a live connection for one document and closes it when the page is left
export function useCollabDoc(
  docId: string,
  user: UserInfo,
): {
  session: CollabSession | null;
  status: ConnectionStatus;
  synced: boolean;
} {
  const [session, setSession] = useState<CollabSession | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    const doc = new Y.Doc();
    const provider = new WebsocketProvider(COLLAB_URL, docId, doc);

    // tell everyone who I am and that I am not editing anything yet
    provider.awareness.setLocalState({ user, editingBlockId: null, editingSince: 0 });

    const onStatus = (event: { status: ConnectionStatus }): void => setStatus(event.status);
    const onSync = (isSynced: boolean): void => setSynced(isSynced);

    provider.on('status', onStatus);
    provider.on('sync', onSync);
    setSession({ doc, provider });

    return () => {
      provider.off('status', onStatus);
      provider.off('sync', onSync);
      provider.destroy();
      doc.destroy();
      setSession(null);
      setSynced(false);
    };
  }, [docId, user]);

  return { session, status, synced };
}