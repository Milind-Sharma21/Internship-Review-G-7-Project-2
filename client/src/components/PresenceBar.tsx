import type { ConnectionStatus } from '../collab/useCollabDoc';
import type { PeerState } from '../types';

interface Props {
  peers: ReadonlyMap<number, PeerState>;
  selfId: number;
  status: ConnectionStatus;
}

// Shows the connection status and a colored chip for every person online
export function PresenceBar({ peers, selfId, status }: Props) {
  return (
    <div className="presence">
      <span className="status">{status}</span>
      {Array.from(peers.entries()).map(([clientId, peer]) => (
        <span key={clientId} className="chip" style={{ background: peer.user.color }}>
          {peer.user.name}
          {clientId === selfId ? ' (you)' : ''}
        </span>
      ))}
    </div>
  );
}