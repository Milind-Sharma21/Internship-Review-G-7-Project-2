import assert from 'node:assert/strict';
import { parseMarkdown } from '../markdown/parseMarkdown';
import { validateAndLink } from '../models/ast';
import type { AstNode } from '../models/ast';

const fence = '`'.repeat(3);

// Test 1: a full Markdown sample becomes the right blocks
const sample = [
  '# Title',
  '',
  'Line one',
  'line two',
  '',
  '- a',
  '- b',
  '',
  '> quoted',
  '',
  `${fence}ts`,
  'const x = 1;',
  fence,
].join('\n');

const nodes = parseMarkdown(sample);
assert.equal(nodes.length, 5);
assert.equal(nodes[0].kind, 'heading');
assert.equal(nodes[0].level, 1);
assert.equal(nodes[0].text, 'Title');
assert.equal(nodes[1].kind, 'paragraph');
assert.equal(nodes[1].text, 'Line one line two');
assert.equal(nodes[2].kind, 'bulletList');
assert.equal(nodes[2].children.length, 2);
assert.equal(nodes[2].children[0].text, 'a');
assert.equal(nodes[3].kind, 'quote');
assert.equal(nodes[3].text, 'quoted');
assert.equal(nodes[4].kind, 'code');
assert.equal(nodes[4].language, 'ts');
assert.equal(nodes[4].text, 'const x = 1;');
console.log('Test 1 passed: headings, paragraphs, lists, quotes and code are recognized');

// Test 2: the result is a valid tree for our database rules
assert.equal(validateAndLink(nodes).length, 0);
console.log('Test 2 passed: the result passes the validation hook rules');

// Test 3: heading levels, and seven # is not a heading
assert.equal(parseMarkdown('### Third')[0].level, 3);
assert.equal(parseMarkdown('####### too many')[0].kind, 'paragraph');
console.log('Test 3 passed: heading levels are correct');

// Test 4: empty text gives no blocks
assert.equal(parseMarkdown('').length, 0);
assert.equal(parseMarkdown('\n\n   \n').length, 0);
console.log('Test 4 passed: empty input gives no blocks');

// Test 5: a code block that is never closed still works
const unclosed = parseMarkdown([fence, 'abc'].join('\n'));
assert.equal(unclosed.length, 1);
assert.equal(unclosed[0].kind, 'code');
assert.equal(unclosed[0].text, 'abc');
console.log('Test 5 passed: an unclosed code block does not break the parser');

// Test 6: Windows line endings
const windows = parseMarkdown('first\r\nsecond');
assert.equal(windows.length, 1);
assert.equal(windows[0].text, 'first second');
console.log('Test 6 passed: Windows line endings are handled');

// Test 7: every block, including list items, has a unique id
function countIds(list: AstNode[], ids: Set<string>): number {
  let total = 0;
  for (const node of list) {
    ids.add(node.nodeId);
    total += 1 + countIds(node.children, ids);
  }
  return total;
}
const ids = new Set<string>();
const total = countIds(nodes, ids);
assert.equal(ids.size, total);
console.log('Test 7 passed: all block ids are unique');

console.log('\nAll Markdown parser tests passed');