import * as Y from 'yjs';

/**
 * Turns "the text box changed from old to new" into a small Yjs edit.
 * It keeps the start and end that did not change, and only deletes and
 * inserts the middle part. Example: "hello world" -> "hello brave world"
 * becomes: insert "brave " at position 6.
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