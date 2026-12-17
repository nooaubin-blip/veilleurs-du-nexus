import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../App.jsx';
import { useToast } from '../components/Toast.jsx';
import PlayerProfile from '../components/PlayerProfile.jsx';
import { getProfile } from '../services/api.js';
import { connectSocket, emit, C2S } from '../services/socket.js';

export default function Menu() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Charge le profil de jeu (facultatif : n'empêche pas de jouer).
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const p = await getProfile();
        if (active) setProfile(p);
      } catch {
        if (active) setProfile(null);
      } finally {
        if (active) setProfileLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function startQueue() {
    setBusy(true);
    try {
      connectSocket();
      emit(C2S.QUEUE_JOIN);
      navigate('/game');
    } catch {
      toast.error('Impossible de rejoindre le matchmaking. Réessayez.');
      setBusy(false);
    }
  }

  function startPractice() {
    setBusy(true);
    try {
      connectSocket();
      emit(C2S.PRACTICE_START);
      navigate('/game');
    } catch {
      toast.error("Impossible de lancer l'entraînement. Réessayez.");
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    await logout();
    toast.info('Vous êtes déconnecté.');
    navigate('/', { replace: true });
  }

  return (
    <main className="screen screen--menu">
      <div className="menu">
        <PlayerProfile user={user} profile={profile} />

        {profileLoading && <p className="menu__hint">Chargement du profil…</p>}

        <nav className="menu__actions" aria-label="Menu principal">
          <button
            type="button"
            className="btn btn--primary btn--lg btn--block"
            onClick={startQueue}
            disabled={busy}
          >
            Jouer
            <span className="btn__sub">Matchmaking en ligne</span>
          </button>

          <button
            type="button"
            className="btn btn--accent btn--lg btn--block"
            onClick={startPractice}
            disabled={busy}
          >
            Entraînement
            <span className="btn__sub">Partie solo contre des bots</span>
          </button>

          <div className="menu__grid">
            <button
              type="button"
              className="btn btn--ghost btn--block"
              onClick={() => navigate('/collection')}
              disabled={busy}
            >
              Collection
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--block"
              onClick={() => navigate('/settings')}
              disabled={busy}
            >
              Paramètres
            </button>
          </div>

          <button
            type="button"
            className="btn btn--danger btn--block"
            onClick={handleLogout}
            disabled={busy}
          >
            Déconnexion
          </button>
        </nav>
      </div>
    </main>
  );
}
