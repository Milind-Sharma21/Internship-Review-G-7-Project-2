import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getDocument } from '../api';
import { AstView } from '../components/AstView';
import type { DocumentDetail } from '../types';

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    getDocument(id)
      .then(setDoc)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : 'Failed to load the document'),
      );
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!doc) return <p>Loading...</p>;

  return (
    <article className="page">
      <Link to="/">&larr; All documents</Link>
      <h2>{doc.title}</h2>
      <AstView nodes={doc.blocks} />
    </article>
  );
}