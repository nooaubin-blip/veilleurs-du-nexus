import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../App.jsx';

// Garde de route : redirige vers /login si l'utilisateur n'est pas connecté.
export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" aria-hidden="true" />
        <p>Vérification de votre session…</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}
