import { useEffect, useRef } from 'react';
import * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import { findLockOwner, setEditing } from '../collab/lock';
import { applyTextChange, transformIndex } from '../collab/textDelta';
import type { PeerState } from '../types';

interface BlockProps {
  block: Y.Map<unknown>;
  awareness: Awareness;
  peers: ReadonlyMap<number, PeerState>;
  onDelete: (block: Y.Map<unknown>) => void;
}

function autoResize(element: HTMLTextAreaElement): void {
  element.style.height = 'auto';
  element.style.height = `${element.scrollHeight}px`;
}

// Checks the block is valid, then shows it
export function Block({ block, awareness, peers, onDelete }: BlockProps) {
  const nodeId = block.get('nodeId');
  const kind = block.get('kind');
  const text = block.get('text');
  if (typeof nodeId !== 'string' || typeof kind !== 'string' || !(text instanceof Y.Text)) {
    return null;
  }
  return (
    <BlockBody
      block={block}
      nodeId={nodeId}
      kind={kind}
      text={text}
      awareness={awareness}
      peers={peers}
      onDelete={onDelete}
    />
  );
}

interface BlockBodyProps extends BlockProps {
  nodeId: string;
  kind: string;
  text: Y.Text;
}

function BlockBody({ block, nodeId, kind, text, awareness, peers, onDelete }: BlockBodyProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  // someone else is editing this block (or null)
  const lockOwner = findLockOwner(nodeId, awareness.clientID, peers);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    element.value = text.toString();
    autoResize(element);

    // when ANOTHER person changes this text, update the box and keep my cursor steady
    const observer = (event: Y.YTextEvent, transaction: Y.Transaction): void => {
      if (transaction.local) return;

      const hasFocus = document.activeElement === element;
      const start = element.selectionStart;
      const end = element.selectionEnd;

      element.value = text.toString();

      if (hasFocus) {
        element.setSelectionRange(
          transformIndex(start, event.delta),
          transformIndex(end, event.delta),
        );
      }
      autoResize(element);
    };

    text.observe(observer);
    return () => text.unobserve(observer);
  }, [text]);

  // when I type, send only the change
  const onInput = (): void => {
    const element = ref.current;
    if (!element) return;
    applyTextChange(text, text.toString(), element.value);
    autoResize(element);
  };

  const onFocus = (): void => {
    if (lockOwner === null) setEditing(awareness, nodeId);
  };

  const onBlur = (): void => {
    if (awareness.getLocalState()?.editingBlockId === nodeId) {
      setEditing(awareness, null);
    }
  };

  const placeholder = kind === 'bulletList' ? 'One item per line' : `Type ${kind} here...`;

  return (
    <div
      className={`block-wrap${lockOwner ? ' locked' : ''}`}
      style={{ borderLeftColor: lockOwner ? lockOwner.user.color : 'transparent' }}
    >
      {lockOwner && (
        <span className="badge" style={{ background: lockOwner.user.color }}>
          {lockOwner.user.name} is editing
        </span>
      )}
      <textarea
        ref={ref}
        className={`block ${kind}`}
        rows={kind === 'heading' ? 1 : 2}
        readOnly={lockOwner !== null}
        placeholder={placeholder}
        spellCheck={kind !== 'code'}
        onInput={onInput}
        onFocus={onFocus}
        onBlur={onBlur}
      />
      <button type="button" className="ghost del" onClick={() => onDelete(block)}>
        delete
      </button>
    </div>
  );
}