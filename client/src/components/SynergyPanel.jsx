import { useState } from 'react';
import { SYNERGIES } from '@shared';

function slug(name) {
  return String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
}

// Calcule le prochain palier atteignable pour une synergie donnée.
function nextThreshold(name, count) {
  const syn = SYNERGIES[name];
  if (!syn) return null;
  const next = syn.thresholds.find((t) => t.count > count);
  return next ? next.count : null;
}

function SynergyIcon({ name, kind }) {
  const [failed, setFailed] = useState(false);
  const src = `/assets/icons/${kind === 'role' ? 'role' : 'faction'}-${slug(name)}.svg`;
  if (failed) return <span className="synergy__icon-fallback" aria-hidden="true">{name[0]}</span>;
  return (
    <img
      className="synergy__icon"
      src={src}
      alt=""
      aria-hidden="true"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export default function SynergyPanel({ synergies = [] }) {
  const list = Array.isArray(synergies) ? synergies : [];

  return (
    <aside className="synergy-panel glass" aria-label="Synergies actives">
      <h3 className="synergy-panel__title">Synergies</h3>
      {list.length === 0 ? (
        <p className="synergy-panel__empty">
          Placez des combattants partageant une faction ou un rôle pour activer des synergies.
        </p>
      ) : (
        <ul className="synergy-panel__list">
          {list.map((s) => {
            const isActive = Boolean(s.active);
            const next = nextThreshold(s.name, s.count);
            return (
              <li
                key={`${s.kind}-${s.name}`}
                className={`synergy ${isActive ? 'synergy--active' : 'synergy--inactive'}`}
              >
                <SynergyIcon name={s.name} kind={s.kind} />
                <div className="synergy__info">
                  <span className="synergy__name">
                    {s.name}
                    <span className="synergy__count">{s.count}</span>
                  </span>
                  {isActive ? (
                    <span className="synergy__effect">{s.active}</span>
                  ) : next ? (
                    <span className="synergy__hint">Encore {next - s.count} pour le palier ({next})</span>
                  ) : (
                    <span className="synergy__hint">Aucun palier atteint</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
