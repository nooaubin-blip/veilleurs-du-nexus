import { useEffect, useState } from 'react';

const PHASE_LABELS = {
  waiting: 'En attente',
  recruit: 'Recrutement',
  combat: 'Combat',
  result: 'Résultat',
  ended: 'Partie terminée',
};

// Petite icône avec repli textuel si l'asset est absent.
function Icon({ src, label, className = '' }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={`hud__icon-fallback ${className}`}>{label[0]}</span>;
  return (
    <img
      className={`hud__icon ${className}`}
      src={src}
      alt={label}
      title={label}
      onError={() => setFailed(true)}
    />
  );
}

// Compte à rebours vivant basé sur un timestamp de fin (ms).
function useCountdown(endsAt) {
  const [remaining, setRemaining] = useState(() =>
    endsAt ? Math.max(0, Math.round((endsAt - Date.now()) / 1000)) : null
  );

  useEffect(() => {
    if (!endsAt) {
      setRemaining(null);
      return undefined;
    }
    const update = () => setRemaining(Math.max(0, Math.round((endsAt - Date.now()) / 1000)));
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return remaining;
}

export default function GameHud({ you, phase, endsAt, round }) {
  const seconds = useCountdown(endsAt);

  if (!you) {
    return (
      <header className="hud glass">
        <p className="hud__loading">En attente des données de partie…</p>
      </header>
    );
  }

  const xpRatio = you.xpToNext > 0 ? Math.min(1, you.xp / you.xpToNext) : 0;

  return (
    <header className="hud glass">
      <div className="hud__stats">
        <div className="hud__stat" title="Or disponible">
          <Icon src="/assets/icons/gold.svg" label="Or" />
          <span className="hud__value">{you.gold}</span>
        </div>
        {you.income && (
          <div
            className="hud__stat"
            title={`Revenus de la prochaine manche : ${you.income.base} de base + ${you.income.interest} d'intérêts + ${you.income.streakBonus} de série`}
          >
            <Icon src="/assets/icons/income.svg" label="Revenus" />
            <span className="hud__value">+{you.income.total}</span>
            <span className="hud__sub">/manche</span>
          </div>
        )}
        <div className="hud__stat" title="Niveau">
          <span className="hud__badge">Niv.</span>
          <span className="hud__value">{you.level}</span>
          <div className="hud__xpbar" title={`XP ${you.xp}/${you.xpToNext}`}>
            <div className="hud__xpbar-fill" style={{ width: `${xpRatio * 100}%` }} />
            <span className="hud__xpbar-label">
              {you.xp}/{you.xpToNext}
            </span>
          </div>
        </div>
        <div className="hud__stat" title="Points de Nexus">
          <Icon src="/assets/icons/nexus.svg" label="Nexus" />
          <span className="hud__value hud__value--nexus">{you.nexus}</span>
        </div>
        {typeof you.streak === 'number' && you.streak !== 0 && (
          <div
            className={`hud__stat hud__streak ${you.streak > 0 ? 'hud__streak--win' : 'hud__streak--loss'}`}
            title={
              you.streak > 0
                ? `${you.streak} victoire(s) consécutive(s) — bonus de série en cours`
                : `${Math.abs(you.streak)} défaite(s) consécutive(s) — bonus de série en cours`
            }
          >
            <span className="hud__streak-icon" aria-hidden="true">{you.streak > 0 ? '🔥' : '❄️'}</span>
            <span className="hud__value">{Math.abs(you.streak)}</span>
          </div>
        )}
      </div>

      <div className="hud__center">
        <span className="hud__round">Manche {round ?? you.round}</span>
        <span className={`hud__phase hud__phase--${phase}`}>{PHASE_LABELS[phase] || phase}</span>
        <span className="hud__timer" aria-live="polite">
          {seconds != null ? `${seconds}s` : '—'}
        </span>
      </div>
    </header>
  );
}
