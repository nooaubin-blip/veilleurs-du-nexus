import { useEffect, useState } from 'react';

function formatSeconds(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

// Salon d'attente du matchmaking.
export default function Lobby({ lobby, onCancel, onReady, busy, youId }) {
  const players = lobby?.players || [];
  const [remaining, setRemaining] = useState(lobby?.countdownMs ?? null);

  // Décompte local à partir de la valeur fournie par le serveur.
  useEffect(() => {
    if (lobby?.countdownMs == null) {
      setRemaining(null);
      return undefined;
    }
    setRemaining(lobby.countdownMs);
    const id = window.setInterval(() => {
      setRemaining((r) => (r == null ? null : Math.max(0, r - 250)));
    }, 250);
    return () => window.clearInterval(id);
    // On relance le décompte à chaque nouvelle valeur serveur.
  }, [lobby?.countdownMs]);

  const me = youId ? players.find((p) => p.id === youId) : null;

  return (
    <section className="lobby glass" aria-label="Salon d'attente">
      <h2 className="lobby__title">Recherche de partie</h2>
      <p className="lobby__subtitle">
        {players.length} joueur{players.length > 1 ? 's' : ''} dans le salon
        {remaining != null ? ` — départ dans ${formatSeconds(remaining)}` : ''}
      </p>

      {remaining != null && (
        <div className="lobby__countdown" aria-live="polite">
          <span className="lobby__countdown-value">{formatSeconds(remaining)}</span>
        </div>
      )}

      <ul className="lobby__players">
        {players.length === 0 && <li className="lobby__empty">Aucun joueur pour le moment…</li>}
        {players.map((p) => (
          <li key={p.id} className={`lobby__player ${p.ready ? 'is-ready' : ''}`}>
            <span className="lobby__player-name">
              {p.name}
              {p.isBot && <span className="lobby__tag">Bot</span>}
            </span>
            <span className="lobby__player-level">Niv. {p.level}</span>
            <span className="lobby__player-nexus">Nexus {p.nexus}</span>
            <span className={`lobby__status ${p.ready ? 'is-ready' : ''}`}>
              {p.ready ? 'Prêt' : 'En attente'}
            </span>
          </li>
        ))}
      </ul>

      <div className="lobby__actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={onReady}
          disabled={busy || (me && me.ready)}
        >
          {me && me.ready ? 'Prêt ✓' : 'Je suis prêt'}
        </button>
        <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={busy}>
          Annuler
        </button>
      </div>
    </section>
  );
}
