import * as Y from 'yjs';

export interface DeltaOp {
  insert?: unknown;
  retain?: number;
  delete?: number;
}

/**
 * Moves a cursor position from the text BEFORE a remote change
 * to the matching position in the text AFTER it.
 * Positions inside the change list are in "old text" coordinates.
 */
export function transformIndex(index: number, delta: readonly DeltaOp[]): number {
  let position = 0;
  let result = index;

  for (const op of delta) {
    if (op.retain !== undefined) {
      position += op.retain;
    } else if (op.insert !== undefined) {
      const length = typeof op.insert === 'string' ? op.insert.length : 1;
      if (position < index) result += length;
    } else if (op.delete !== undefined) {
      if (index > position) result -= Math.min(op.delete, index - position);
      position += op.delete;
    }
  }

  return result;
}

/**
 * Turns "the text box changed from old to new" into a small Yjs edit.
 * Example: "hello world" -> "hello brave world" becomes: insert "brave " at 6.
 */
export function applyTextChange(ytext: Y.Text, oldValue: string, newValue: string): void {
  if (oldValue === newValue) return;

  let start = 0;
  const shortest = Math.min(oldValue.length, newValue.length);
  while (start < shortest && oldValue[start] === newValue[start]) {
    start += 1;
  }

  let oldEnd = oldValue.length;
  let newEnd = newValue.length;
  while (oldEnd > start && newEnd > start && oldValue[oldEnd - 1] === newValue[newEnd - 1]) {
    oldEnd -= 1;
    newEnd -= 1;
  }

  const apply = (): void => {
    if (oldEnd > start) ytext.delete(start, oldEnd - start);
    if (newEnd > start) ytext.insert(start, newValue.slice(start, newEnd));
  };

  const doc = ytext.doc;
  if (doc) doc.transact(apply);
  else apply();
}