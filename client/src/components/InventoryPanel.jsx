import { ITEMS_BY_ID } from '@shared';

// Panneau d'inventaire : objets non équipés. Cliquer un objet l'équipe sur
// l'unité actuellement sélectionnée (l'action réelle est décidée par le serveur).
export default function InventoryPanel({ items = [], selectedName = null, onEquip, busy = false }) {
  const list = Array.isArray(items) ? items : [];
  const canEquip = Boolean(selectedName) && !busy && list.length > 0;

  return (
    <section className="inventory glass" aria-label="Inventaire">
      <h3 className="inventory__title">
        Inventaire
        <span className="inventory__count">{list.length}</span>
      </h3>

      {list.length === 0 ? (
        <p className="inventory__empty">Aucun objet. Des objets sont offerts à certaines manches.</p>
      ) : (
        <>
          <p className="inventory__hint">
            {selectedName
              ? `Cliquez un objet pour l'équiper sur ${selectedName}.`
              : 'Sélectionnez une unité pour équiper un objet.'}
          </p>
          <ul className="inventory__list">
            {list.map((entry) => {
              const item = ITEMS_BY_ID[entry.itemId];
              if (!item) return null;
              return (
                <li key={entry.instanceId}>
                  <button
                    type="button"
                    className={`item-chip item-chip--t${item.tier}`}
                    onClick={() => canEquip && onEquip?.(entry.instanceId)}
                    disabled={!canEquip}
                    title={item.description}
                  >
                    <span className="item-chip__icon" style={{ background: item.color }} aria-hidden="true" />
                    <span className="item-chip__name">{item.name}</span>
                    <span className="item-chip__desc">{item.description}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
