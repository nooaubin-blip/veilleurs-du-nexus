import { UNITS_BY_ID, ITEMS_BY_ID, ITEM_SLOTS_PER_UNIT } from '@shared';

// Multiplicateur de statistiques par étoile (identique à la règle serveur).
const starMult = (star) => Math.pow(1.8, Math.max(0, star - 1));

// Valeur de revente d'une unité (remboursement en or).
const sellValue = (unitId, star) => {
  const base = UNITS_BY_ID[unitId]?.cost || 1;
  const count = star === 1 ? 1 : star === 2 ? 3 : 9;
  return base * count;
};

const STAT_ROWS = [
  { key: 'hp', label: 'Points de vie', suffix: '' },
  { key: 'ad', label: "Puissance d'attaque", suffix: '' },
  { key: 'range', label: 'Portée', suffix: '' },
  { key: 'attackSpeed', label: "Vitesse d'attaque", suffix: ' /s', decimals: 2 },
  { key: 'armor', label: 'Armure', suffix: '' },
];

// Fiche détaillée d'une unité (statistiques mises à l'échelle selon les étoiles,
// capacité et valeur de revente). Affichée quand une unité est sélectionnée.
export default function UnitDetail({ unit, def, onSell, onBench, onUnequip, canBench = false, sellable = true }) {
  if (!unit || !def) return null;

  const mult = starMult(unit.star || 1);
  const stats = def.stats || {};
  const equipped = Array.isArray(unit.items) ? unit.items : [];

  return (
    <section className="unit-detail glass" aria-label="Détail de l'unité">
      <header className="unit-detail__head">
        <span className="unit-detail__swatch" style={{ background: def.color }} aria-hidden="true">
          {def.name[0]}
        </span>
        <div className="unit-detail__title">
          <span className="unit-detail__name">{def.name}</span>
          <span className="unit-detail__epithet">{def.title}</span>
          <div className="unit-detail__tags">
            <span className="unit-detail__tag">{def.faction}</span>
            <span className="unit-detail__tag">{def.role}</span>
            {(unit.star || 1) > 1 && (
              <span className="unit-detail__stars" title={`${unit.star} étoiles`}>
                {'★'.repeat(unit.star)}
              </span>
            )}
          </div>
        </div>
        <span className="unit-detail__cost" title={`Valeur en or : ${def.cost}`}>{def.cost} or</span>
      </header>

      <dl className="unit-detail__stats">
        {STAT_ROWS.map((row) => {
          const raw = stats[row.key];
          if (raw == null) return null;
          const scaled = row.key === 'range' ? raw : Math.round(raw * mult);
          const value = row.decimals ? scaled.toFixed(row.decimals) : scaled;
          return (
            <div className="unit-detail__stat" key={row.key}>
              <dt>{row.label}</dt>
              <dd>
                {value}
                {row.suffix}
              </dd>
            </div>
          );
        })}
      </dl>

      {def.ability && (
        <div className="unit-detail__ability">
          <span className="unit-detail__ability-name">{def.ability.name}</span>
          <p className="unit-detail__ability-desc">{def.ability.description}</p>
          {def.ability.cooldown ? (
            <span className="unit-detail__ability-cd">Recharge : {def.ability.cooldown}s</span>
          ) : null}
        </div>
      )}

      <div className="unit-detail__items">
        <span className="unit-detail__items-title">
          Objets équipés ({equipped.length}/{ITEM_SLOTS_PER_UNIT})
        </span>
        <div className="unit-detail__items-grid">
          {Array.from({ length: ITEM_SLOTS_PER_UNIT }, (_, i) => {
            const entry = equipped[i];
            const item = entry ? ITEMS_BY_ID[entry.itemId] : null;
            if (!item) {
              return <span key={`slot-${i}`} className="item-slot item-slot--empty" aria-hidden="true" />;
            }
            return (
              <button
                key={entry.instanceId}
                type="button"
                className={`item-slot item-chip--t${item.tier}`}
                onClick={() => onUnequip?.(entry.instanceId)}
                title={`${item.name} — ${item.description} (cliquer pour retirer)`}
              >
                <span className="item-slot__icon" style={{ background: item.color }} aria-hidden="true" />
                <span className="item-slot__name">{item.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <footer className="unit-detail__actions">
        <span className="unit-detail__sell" title="Or récupéré en vendant cette unité">
          Revente : {sellValue(unit.unitId, unit.star || 1)} or
        </span>
        {canBench && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onBench}>
            Renvoyer en réserve
          </button>
        )}
        {sellable && (
          <button type="button" className="btn btn--danger btn--sm" onClick={onSell}>
            Vendre
          </button>
        )}
      </footer>
    </section>
  );
}
