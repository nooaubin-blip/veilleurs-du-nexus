import { useState } from 'react';
import { UNITS_BY_ID, REROLL_COST, XP_PRICE, SHOP_SLOTS } from '@shared';

function slug(name) {
  return String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
}

function Portrait({ unit, size = 56 }) {
  const [failed, setFailed] = useState(false);
  const drop = (
    <span
      className="shop-slot__swatch"
      style={{ background: unit.color, width: size, height: size }}
      aria-hidden="true"
    >
      {unit.name[0]}
    </span>
  );
  if (failed) return drop;
  return (
    <img
      className="shop-slot__portrait"
      src={`/assets/illustrations/portraits/${unit.id}.svg`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      onError={() => setFailed(true)}
    />
  );
}

export default function Shop({ shop = [], gold = 0, onBuy, onReroll, onBuyXp, onToggleLock, locked = false, busy }) {
  const slots = Array.from({ length: SHOP_SLOTS }, (_, i) => shop[i] ?? null);

  return (
    <section className="shop glass" aria-label="Boutique">
      <div className="shop__header">
        <h3 className="shop__title">Recrutement</h3>
        <div className="shop__actions">
          <button
            type="button"
            className={`btn btn--sm ${locked ? 'btn--primary' : 'btn--ghost'}`}
            onClick={() => onToggleLock?.(!locked)}
            disabled={busy}
            aria-pressed={locked}
            title={locked ? 'Boutique verrouillée : elle sera conservée à la prochaine manche' : 'Verrouiller la boutique pour la garder à la prochaine manche'}
          >
            {locked ? '🔒 Verrouillée' : 'Verrouiller'}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onReroll}
            disabled={busy || gold < REROLL_COST}
            title={gold < REROLL_COST ? `Il vous faut ${REROLL_COST} or pour relancer` : 'Relancer la boutique'}
          >
            Relancer ({REROLL_COST} or)
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onBuyXp}
            disabled={busy || gold < XP_PRICE}
            title={gold < XP_PRICE ? `Il vous faut ${XP_PRICE} or pour acheter de l'XP` : "Acheter de l'expérience"}
          >
            Acheter XP ({XP_PRICE} or)
          </button>
        </div>
      </div>

      <div className="shop__slots">
        {slots.map((unitId, slot) => {
          const unit = unitId ? UNITS_BY_ID[unitId] : null;
          const affordable = unit ? gold >= unit.cost : false;
          return (
            <div
              key={slot}
              className={`shop-slot ${unit ? '' : 'shop-slot--empty'} ${affordable ? '' : 'shop-slot--expensive'}`}
            >
              {unit ? (
                <>
                  <Portrait unit={unit} />
                  <div className="shop-slot__info">
                    <span className="shop-slot__name">{unit.name}</span>
                    <span className="shop-slot__sub">{unit.faction} · {unit.role}</span>
                    <span className="shop-slot__cost">{unit.cost} or</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => onBuy(slot)}
                    disabled={busy || !affordable}
                    title={!affordable ? 'Or insuffisant' : `Acheter ${unit.name}`}
                  >
                    Acheter
                  </button>
                </>
              ) : (
                <span className="shop-slot__empty-label">Vide</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
