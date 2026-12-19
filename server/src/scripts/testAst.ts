import assert from 'node:assert/strict';
import { validateAndLink } from '../models/ast';
import type { AstNode } from '../models/ast';

// Test 1: a correct tree has no problems, and parentId/order are filled in
const valid: AstNode[] = [
  { nodeId: 'a', kind: 'heading', level: 1, text: 'Title', children: [] },
  {
    nodeId: 'b',
    kind: 'bulletList',
    text: '',
    children: [
      { nodeId: 'b1', kind: 'listItem', text: 'one', children: [] },
      { nodeId: 'b2', kind: 'listItem', text: 'two', children: [] },
    ],
  },
];
assert.equal(validateAndLink(valid).length, 0);
assert.equal(valid[0].parentId, null);
assert.equal(valid[1].order, 1);
assert.equal(valid[1].children[1].parentId, 'b');
assert.equal(valid[1].children[1].order, 1);
console.log('Test 1 passed: valid tree accepted, parentId and order filled');

// Test 2: a list item is not allowed at the top level
const listItemAtRoot: AstNode[] = [
  { nodeId: 'x', kind: 'listItem', text: '', children: [] },
];
assert.equal(validateAndLink(listItemAtRoot).length, 1);
console.log('Test 2 passed: listItem at root rejected');

// Test 3: two blocks with the same id are rejected
const duplicate: AstNode[] = [
  { nodeId: 'same', kind: 'paragraph', text: '', children: [] },
  { nodeId: 'same', kind: 'paragraph', text: '', children: [] },
];
assert.equal(validateAndLink(duplicate).length, 1);
console.log('Test 3 passed: duplicate nodeId rejected');

// Test 4: a heading without a level is rejected
const badHeading: AstNode[] = [
  { nodeId: 'h', kind: 'heading', text: '', children: [] },
];
assert.equal(validateAndLink(badHeading).length, 1);
console.log('Test 4 passed: heading without level rejected');

// Test 5: a paragraph cannot contain children
const paragraphWithChild: AstNode[] = [
  {
    nodeId: 'p',
    kind: 'paragraph',
    text: '',
    children: [{ nodeId: 'c', kind: 'paragraph', text: '', children: [] }],
  },
];
assert.equal(validateAndLink(paragraphWithChild).length, 1);
console.log('Test 5 passed: paragraph with a child rejected');

console.log('\nAll AST validation tests passed');