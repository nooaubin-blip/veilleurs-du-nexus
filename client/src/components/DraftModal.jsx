import { UNITS_BY_ID } from '@shared';

// Carrousel de draft : le joueur choisit gratuitement une unité parmi plusieurs.
export default function DraftModal({ options = [], onPick, busy = false }) {
  const list = Array.isArray(options) ? options : [];
  if (!list.length) return null;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Carrousel de recrutement">
      <div className="overlay__card overlay__card--draft glass">
        <h2 className="overlay__title">Carrousel de recrutement</h2>
        <p className="overlay__detail">Choisissez un Veilleur : il rejoint votre réserve gratuitement.</p>
        <div className="draft__grid">
          {list.map((unitId, slot) => {
            const unit = UNITS_BY_ID[unitId];
            if (!unit) return null;
            return (
              <button
                key={`${unitId}-${slot}`}
                type="button"
                className="draft__card"
                onClick={() => !busy && onPick?.(slot)}
                disabled={busy}
                style={{ '--unit-color': unit.color }}
              >
                <span className="draft__swatch" style={{ background: unit.color }} aria-hidden="true">
                  {unit.name[0]}
                </span>
                <span className="draft__name">{unit.name}</span>
                <span className="draft__tags">
                  {unit.faction} · {unit.role}
                </span>
                <span className="draft__cost">{unit.cost} or</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
