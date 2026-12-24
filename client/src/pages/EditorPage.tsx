import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getDocument } from '../api';
import { BlockEditor } from '../components/BlockEditor';
import { useCollabDoc } from '../collab/useCollabDoc';
import { loadUser } from '../collab/user';

function LiveEditor({ docId }: { docId: string }) {
  const [title, setTitle] = useState('');
  const [user] = useState(() => loadUser());
  const { session, status, synced } = useCollabDoc(docId, user);

  useEffect(() => {
    getDocument(docId)
      .then((doc) => setTitle(doc.title))
      .catch(() => setTitle('Document'));
  }, [docId]);

  return (
    <article className="page">
      <Link to="/">&larr; All documents</Link>
      <h2>{title}</h2>
      {!session || !synced ? (
        <p className="status">Connecting and loading the document...</p>
      ) : (
        <BlockEditor session={session} status={status} />
      )}
    </article>
  );
}

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) return <p className="error">Missing document id</p>;
  return <LiveEditor docId={id} />;
}