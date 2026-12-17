import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UNITS } from '@shared';

function slug(name) {
  return String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
}

function Portrait({ unit }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="unit-card__swatch" style={{ background: unit.color }} aria-hidden="true">
        {unit.name[0]}
      </span>
    );
  }
  return (
    <img
      className="unit-card__portrait"
      src={`/assets/illustrations/portraits/${unit.id}.svg`}
      alt={`Portrait de ${unit.name}`}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function Tag({ kind, name }) {
  const [failed, setFailed] = useState(false);
  const label = name;
  if (failed) {
    return <span className={`tag tag--${kind}`}>{label}</span>;
  }
  return (
    <span className={`tag tag--${kind}`}>
      <img
        src={`/assets/icons/${kind}-${slug(name)}.svg`}
        alt=""
        aria-hidden="true"
        onError={() => setFailed(true)}
      />
      {label}
    </span>
  );
}

export default function Collection() {
  const navigate = useNavigate();

  return (
    <main className="screen screen--collection">
      <header className="collection__header">
        <button type="button" className="btn btn--ghost" onClick={() => navigate('/menu')}>
          ← Menu
        </button>
        <div className="collection__banner" aria-hidden="true">
          <img
            src="/assets/illustrations/collection-banner.svg"
            alt=""
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        </div>
        <h1 className="collection__title">Collection des Veilleurs</h1>
        <p className="collection__count">{UNITS.length} combattants</p>
      </header>

      <ul className="collection__grid">
        {UNITS.map((unit) => (
          <li key={unit.id} className="unit-card glass">
            <div className="unit-card__head">
              <Portrait unit={unit} />
              <div className="unit-card__title">
                <h2 className="unit-card__name">{unit.name}</h2>
                <p className="unit-card__epithet">{unit.title}</p>
                <span className="unit-card__cost">{unit.cost} or</span>
              </div>
            </div>

            <div className="unit-card__tags">
              <Tag kind="faction" name={unit.faction} />
              <Tag kind="role" name={unit.role} />
            </div>

            <dl className="unit-card__stats">
              <div><dt>PV</dt><dd>{unit.stats.hp}</dd></div>
              <div><dt>Dégâts</dt><dd>{unit.stats.ad}</dd></div>
              <div><dt>Portée</dt><dd>{unit.stats.range}</dd></div>
              <div><dt>Vit. att.</dt><dd>{unit.stats.attackSpeed}</dd></div>
              <div><dt>Armure</dt><dd>{unit.stats.armor}</dd></div>
            </dl>

            <div className="unit-card__ability">
              <h3 className="unit-card__ability-name">{unit.ability.name}</h3>
              <p className="unit-card__ability-desc">{unit.ability.description}</p>
              <p className="unit-card__ability-meta">
                Recharge : {unit.ability.cooldown}s · Valeur : {unit.ability.value}
                {unit.ability.ratio ? ` (×${unit.ability.ratio})` : ''}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
