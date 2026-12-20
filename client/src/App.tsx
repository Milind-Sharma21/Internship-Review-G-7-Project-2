import { Link, Route, Routes } from 'react-router-dom';
import { DocumentListPage } from './pages/DocumentListPage';
import { EditorPage } from './pages/EditorPage';

export default function App() {
  return (
    <div>
      <header className="topbar">
        <Link to="/" className="brand">
          SyncDoc
        </Link>
      </header>
      <main className="content">
        <Routes>
          <Route path="/" element={<DocumentListPage />} />
          <Route path="/doc/:id" element={<EditorPage />} />
        </Routes>
      </main>
    </div>
  );
}