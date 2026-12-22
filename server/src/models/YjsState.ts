import { Schema, model } from 'mongoose';

export interface YjsStateAttrs {
  docId: string;
  state: Buffer;
}

// One row per document: the saved live state of the Yjs document
const YjsStateSchema = new Schema<YjsStateAttrs>(
  {
    docId: { type: String, required: true, unique: true },
    state: { type: Buffer, required: true },
  },
  { timestamps: true },
);

export const YjsStateModel = model<YjsStateAttrs>('YjsState', YjsStateSchema);