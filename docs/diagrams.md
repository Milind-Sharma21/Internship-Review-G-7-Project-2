# SyncDoc diagrams

## 1. Markdown to JSON mapping

```mermaid
flowchart LR
  MD["Markdown text"] --> P["parseMarkdown()"]
  P --> H["# Heading becomes heading with level"]
  P --> PA["plain lines become paragraph"]
  P --> C["fenced code becomes code with language"]
  P --> Q["> text becomes quote"]
  P --> L["- items become bulletList with listItem children"]
  H --> AST["Block tree JSON"]
  PA --> AST
  C --> AST
  Q --> AST
  L --> AST
  AST --> V["Pre-save hook: validate and set parentId and order"]
  V --> DB[("MongoDB Atlas: documents")]
```

## 2. System architecture

```mermaid
flowchart LR
  A["Browser A: React and Yjs copy"] <-->|"WebSocket: edits and presence"| S["Node server: one room per document"]
  B["Browser B: React and Yjs copy"] <-->|"WebSocket: edits and presence"| S
  S -->|"after 1.5 s without edits"| Y[("MongoDB: yjsstates")]
  S -->|"convert to block tree and validate"| D[("MongoDB: documents")]
  R["REST API: Express"] --> D
  A -->|"list, create, delete"| R
```

## 3. Two people editing at the same time

```mermaid
sequenceDiagram
  participant A as Sneha
  participant S as Server
  participant B as Asha
  A->>S: insert " world" at the end
  B->>S: insert ">> " at the start
  S->>B: Sneha's edit
  S->>A: Asha's edit
  Note over A,B: Both copies now show ">> Hello world"
```