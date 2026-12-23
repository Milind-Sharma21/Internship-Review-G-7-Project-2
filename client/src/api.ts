import type { DocumentDetail, DocumentSummary } from './types';

export const API_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000';

// Address of the live-editing server, for example ws://localhost:4000/collab
export const COLLAB_URL: string = `${API_URL.replace(/^http/, 'ws')}/collab`;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!response.ok) {
    throw new Error(`Request failed (HTTP ${response.status})`);
  }
  return (await response.json()) as T;
}

export function listDocuments(): Promise<DocumentSummary[]> {
  return request<DocumentSummary[]>('/api/documents');
}

export function createDocument(title: string): Promise<DocumentDetail> {
  return request<DocumentDetail>('/api/documents', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export function getDocument(id: string): Promise<DocumentDetail> {
  return request<DocumentDetail>(`/api/documents/${id}`);
}

export async function deleteDocument(id: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/documents/${id}`, { method: 'DELETE' });
  if (!response.ok) {
    throw new Error(`Delete failed (HTTP ${response.status})`);
  }
}