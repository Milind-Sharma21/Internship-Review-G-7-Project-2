import assert from 'node:assert/strict';
import * as Y from 'yjs';
import { getBlocks, seedYDoc, yDocToAst } from '../collab/convert';
import { validateAndLink } from '../models/ast';
import type { AstNode } from '../models/ast';

// A sample document, like the ones stored in MongoDB
const source: AstNode[] = [
  { nodeId: 'h1', kind: 'heading', level: 2, text: 'Spec', children: [] },
  { nodeId: 'p1', kind: 'paragraph', text: 'Hello', children: [] },
  {
    nodeId: 'l1',
    kind: 'bulletList',
    text: '',
    children: [
      { nodeId: 'l1-item-0', kind: 'listItem', text: 'a', children: [] },
      { nodeId: 'l1-item-1', kind: 'listItem', text: 'b', children: [] },
    ],
  },
];

// Test 1: AST -> Yjs -> AST gives the same content back
const doc = new Y.Doc();
seedYDoc(doc, source);

const back = yDocToAst(doc);
assert.equal(back.length, 3);
assert.equal(back[0].kind, 'heading');
assert.equal(back[0].level, 2);
assert.equal(back[1].text, 'Hello');
assert.equal(back[2].children.length, 2);
assert.equal(back[2].children[1].text, 'b');
assert.equal(validateAndLink(back).length, 0);
console.log('Test 1 passed: AST -> Yjs -> AST round trip works');

// Test 2: editing a block's text changes what we get back
const paragraph = getBlocks(doc).get(1).get('text');
assert.ok(paragraph instanceof Y.Text);
paragraph.insert(5, ' world');
assert.equal(yDocToAst(doc)[1].text, 'Hello world');
console.log('Test 2 passed: an edit in Yjs shows up in the AST');

// Test 3: two people edit the SAME paragraph at the same time and both edits survive
const sneha = new Y.Doc();
seedYDoc(sneha, source);

const asha = new Y.Doc();
Y.applyUpdate(asha, Y.encodeStateAsUpdate(sneha)); // Asha gets a copy

const snehaText = getBlocks(sneha).get(1).get('text');
const ashaText = getBlocks(asha).get(1).get('text');
assert.ok(snehaText instanceof Y.Text);
assert.ok(ashaText instanceof Y.Text);

snehaText.insert(snehaText.length, ' world'); // Sneha types at the end
ashaText.insert(0, '>> '); // Asha types at the start, at the same time

// now they exchange their updates (in real life the server does this)
Y.applyUpdate(sneha, Y.encodeStateAsUpdate(asha));
Y.applyUpdate(asha, Y.encodeStateAsUpdate(sneha));

const snehaFinal = yDocToAst(sneha)[1].text;
const ashaFinal = yDocToAst(asha)[1].text;
console.log('Sneha sees:', snehaFinal);
console.log('Asha sees: ', ashaFinal);
assert.equal(snehaFinal, ashaFinal);
assert.equal(snehaFinal, '>> Hello world');
console.log('Test 3 passed: both edits merged, both copies are identical');

console.log('\nAll AST <-> Yjs tests passed');