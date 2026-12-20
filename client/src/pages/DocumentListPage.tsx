import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createDocument, deleteDocument, listDocuments } from '../api';
import type { DocumentSummary } from '../types';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

export function DocumentListPage() {
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    listDocuments()
      .then(setDocs)
      .catch((e: unknown) => setError(messageOf(e)));
  }, []);

  const onCreate = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    createDocument(trimmed)
      .then((doc) => navigate(`/doc/${doc.id}`))
      .catch((e: unknown) => setError(messageOf(e)));
  };

  const onDelete = (id: string): void => {
    if (!window.confirm('Delete this document?')) return;
    deleteDocument(id)
      .then(() => setDocs((previous) => previous.filter((d) => d.id !== id)))
      .catch((e: unknown) => setError(messageOf(e)));
  };

  return (
    <section>
      <h1>Documents</h1>

      <form onSubmit={onCreate} className="row">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New document title"
        />
        <button type="submit">Create</button>
      </form>

      {error && <p className="error">{error}</p>}

      <ul className="doclist">
        {docs.map((d) => (
          <li key={d.id}>
            <Link to={`/doc/${d.id}`}>{d.title}</Link>
            <span>
              <small>{new Date(d.updatedAt).toLocaleString()}</small>
              <button type="button" className="ghost" onClick={() => onDelete(d.id)}>
                Delete
              </button>
            </span>
          </li>
        ))}
      </ul>

      {docs.length === 0 && !error && <p>No documents yet. Create your first one above.</p>}
    </section>
  );
}