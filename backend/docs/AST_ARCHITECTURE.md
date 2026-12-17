# SyncDoc – AST Structure & Markdown-to-JSON Mapping

This document defines how SyncDoc represents technical documents as an **Abstract Syntax Tree (AST)** in MongoDB and how Markdown maps to AST JSON blocks.

---

## 1. Why an AST Instead of Plain Text?

If two engineers edit a plain-text document at the same time (e.g., User A adds a paragraph at the top while User B adds a code block at the bottom), naive text replacement can overwrite one user's work.

By representing the document as a tree of **independent blocks** (each with a unique `id`), SyncDoc can:
- Track and lock individual blocks without blocking the entire document.
- Synchronize block-level changes cleanly via Yjs CRDTs.
- Validate document structure recursively before saving to MongoDB.
- Transform the same AST cleanly into HTML or PDF.

---

## 2. AST Layout Diagram

```text
Document
├── _id: ObjectId
├── title: "API Architecture"
├── version: 1
└── content (Root ASTNode: type = "document")
    ├── id: "root"
    ├── type: "document"
    └── children: [
        ├── Block 1 (type: "heading", attributes: { level: 1 })
        │   └── id: "blk-1", content: "SyncDoc Overview"
        ├── Block 2 (type: "paragraph")
        │   └── id: "blk-2", content: "Real-time collaborative editing with CRDTs."
        ├── Block 3 (type: "list", attributes: { ordered: false })
        │   ├── id: "blk-3"
        │   └── children: [
        │       ├── ListItem (id: "blk-3a", type: "list_item", content: "AST Storage")
        │       └── ListItem (id: "blk-3b", type: "list_item", content: "Yjs Sync")
        │   ]
        └── Block 4 (type: "code", attributes: { language: "javascript" })
            └── id: "blk-4", content: "console.log('Hello SyncDoc');"
    ]
```

```mermaid
flowchart TD
    Doc["Document (_id, title, version)"] --> Root["ASTNode (id: root, type: document)"]
    Root --> H1["ASTNode (type: heading, level: 1)"]
    Root --> P1["ASTNode (type: paragraph)"]
    Root --> L1["ASTNode (type: list, ordered: false)"]
    Root --> C1["ASTNode (type: code, language: js)"]
    L1 --> LI1["ASTNode (type: list_item)"]
    L1 --> LI2["ASTNode (type: list_item)"]
```

---

## 3. AST Node Schema Fields

Every node in the AST shares one uniform structure:

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `id` | `String` | Yes | Unique node/block identifier (e.g., UUID or `blk-1`) |
| `type` | `String` | Yes | One of: `document`, `heading`, `paragraph`, `list`, `list_item`, `code`, `blockquote` |
| `content` | `String` | No | Text content for leaf/text-bearing nodes (default `""`) |
| `attributes` | `Object` | No | Optional metadata such as `{ level: 1..6 }`, `{ ordered: true/false }`, `{ language: "js" }` |
| `children` | `ASTNode[]` | No | Nested child nodes (used by `document`, `list`, etc.) |

---

## 4. Markdown-to-JSON AST Mapping

| Markdown Syntax | AST `type` | `attributes` | Example `content` / `children` |
| :--- | :--- | :--- | :--- |
| `# Heading 1` .. `###### Heading 6` | `heading` | `{ "level": 1 }` .. `{ "level": 6 }` | `"Heading 1"` |
| Plain text paragraph | `paragraph` | `{}` | `"This is a paragraph."` |
| `- item` or `* item` | `list` + `list_item` | `{ "ordered": false }` | `children: [{ type: "list_item", content: "item" }]` |
| `1. item` | `list` + `list_item` | `{ "ordered": true }` | `children: [{ type: "list_item", content: "item" }]` |
| ```` ```js ... ``` ```` | `code` | `{ "language": "js" }` | `"const x = 1;"` |
| `> quote text` | `blockquote` | `{}` | `"quote text"` |

### Example Mapping

**Input Markdown:**

```markdown
# SyncDoc Overview

Collaborative editing with ASTs.

- Fast sync
- Safe merges

```js
console.log("SyncDoc");
```
```

**Mapped AST JSON:**

```json
{
  "id": "root",
  "type": "document",
  "attributes": {},
  "content": "",
  "children": [
    {
      "id": "blk-1",
      "type": "heading",
      "attributes": { "level": 1 },
      "content": "SyncDoc Overview",
      "children": []
    },
    {
      "id": "blk-2",
      "type": "paragraph",
      "attributes": {},
      "content": "Collaborative editing with ASTs.",
      "children": []
    },
    {
      "id": "blk-3",
      "type": "list",
      "attributes": { "ordered": false },
      "content": "",
      "children": [
        {
          "id": "blk-3a",
          "type": "list_item",
          "attributes": {},
          "content": "Fast sync",
          "children": []
        },
        {
          "id": "blk-3b",
          "type": "list_item",
          "attributes": {},
          "content": "Safe merges",
          "children": []
        }
      ]
    },
    {
      "id": "blk-4",
      "type": "code",
      "attributes": { "language": "js" },
      "content": "console.log(\"SyncDoc\");",
      "children": []
    }
  ]
}
```
