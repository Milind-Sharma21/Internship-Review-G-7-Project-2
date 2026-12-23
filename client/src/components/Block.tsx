import { useEffect, useRef } from 'react';
import * as Y from 'yjs';
import { applyTextChange } from '../collab/textDelta';

interface BlockProps {
  block: Y.Map<unknown>;
  onDelete: (block: Y.Map<unknown>) => void;
}

function autoResize(element: HTMLTextAreaElement): void {
  element.style.height = 'auto';
  element.style.height = `${element.scrollHeight}px`;
}

// Checks the block is valid, then shows it
export function Block({ block, onDelete }: BlockProps) {
  const kind = block.get('kind');
  const text = block.get('text');
  if (typeof kind !== 'string' || !(text instanceof Y.Text)) {
    return null;
  }
  return <BlockBody block={block} kind={kind} text={text} onDelete={onDelete} />;
}

interface BlockBodyProps extends BlockProps {
  kind: string;
  text: Y.Text;
}

function BlockBody({ block, kind, text, onDelete }: BlockBodyProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    // show the current text
    element.value = text.toString();
    autoResize(element);

    // when ANOTHER person changes this text, update the text box
    const observer = (_event: Y.YTextEvent, transaction: Y.Transaction): void => {
      if (transaction.local) return; // our own typing is already in the box
      element.value = text.toString();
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

  const placeholder = kind === 'bulletList' ? 'One item per line' : `Type ${kind} here...`;

  return (
    <div className="block-wrap">
      <textarea
        ref={ref}
        className={`block ${kind}`}
        rows={kind === 'heading' ? 1 : 2}
        placeholder={placeholder}
        spellCheck={kind !== 'code'}
        onInput={onInput}
      />
      <button type="button" className="ghost del" onClick={() => onDelete(block)}>
        delete
      </button>
    </div>
  );
}