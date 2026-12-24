import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { applyTextChange, transformIndex } from './textDelta';

describe('transformIndex', () => {
  it('moves the cursor when text is inserted before it', () => {
    expect(transformIndex(5, [{ retain: 2 }, { insert: 'XY' }])).toBe(7);
  });

  it('keeps the cursor when text is inserted after it', () => {
    expect(transformIndex(1, [{ retain: 2 }, { insert: 'XY' }])).toBe(1);
  });

  it('keeps the cursor when text is inserted exactly at it', () => {
    expect(transformIndex(3, [{ retain: 3 }, { insert: 'Z' }])).toBe(3);
  });

  it('moves the cursor back when text before it is deleted', () => {
    expect(transformIndex(5, [{ retain: 1 }, { delete: 2 }])).toBe(3);
  });

  it('puts the cursor at the cut when it was inside the deleted part', () => {
    expect(transformIndex(2, [{ retain: 1 }, { delete: 2 }])).toBe(1);
  });

  it('handles an insert and a delete together', () => {
    expect(transformIndex(5, [{ insert: 'AB' }, { retain: 3 }, { delete: 1 }])).toBe(6);
  });
});

describe('applyTextChange', () => {
  it('inserts in the middle', () => {
    const doc = new Y.Doc();
    const text = doc.getText('t');
    text.insert(0, 'hello world');
    applyTextChange(text, 'hello world', 'hello brave world');
    expect(text.toString()).toBe('hello brave world');
  });

  it('replaces and deletes', () => {
    const doc = new Y.Doc();
    const text = doc.getText('t');
    text.insert(0, 'abcdef');
    applyTextChange(text, 'abcdef', 'abXef');
    expect(text.toString()).toBe('abXef');
    applyTextChange(text, 'abXef', 'af');
    expect(text.toString()).toBe('af');
  });
});