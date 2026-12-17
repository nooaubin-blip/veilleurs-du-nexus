import { useEffect, useRef, useState } from 'react';
import { createBattlefield } from '../game/scene.js';

// Intègre le rendu Three.js (plateau + unités) dans React.
// La scène est créée une seule fois ; les données la pilotent via une API impérative.
export default function Board3D({
  board = [],
  combat = null,
  settings,
  selected,
  onTileClick,
  onUnitClick,
  onUnitContext,
}) {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const [error, setError] = useState(null);

  // Création / destruction de la scène 3D.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let api = null;
    try {
      api = createBattlefield(canvas, {
        quality: settings?.quality || 'high',
        reducedMotion: Boolean(settings?.reducedMotion),
        autoRotate: settings?.autoRotate !== false,
      });
      apiRef.current = api;
    } catch (err) {
      setError("Impossible d'initialiser le rendu 3D sur cet appareil.");
      return undefined;
    }
    return () => {
      api?.dispose();
      apiRef.current = null;
    };
    // La scène n'est créée qu'une fois au montage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Relie les callbacks d'interaction.
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    api.onTileClick(onTileClick);
    api.onUnitClick(onUnitClick);
    api.onUnitContext(onUnitContext);
  }, [onTileClick, onUnitClick, onUnitContext]);

  // Applique les réglages (qualité, animations, rotation).
  useEffect(() => {
    apiRef.current?.setOptions?.({
      quality: settings?.quality || 'high',
      reducedMotion: Boolean(settings?.reducedMotion),
      autoRotate: settings?.autoRotate !== false,
    });
  }, [settings]);

  // Met à jour le placement hors combat.
  useEffect(() => {
    if (combat) return;
    apiRef.current?.setBoard(board);
  }, [board, combat]);

  // Joue ou stoppe l'animation de combat.
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    if (combat) api.playCombat(combat);
    else api.clearCombat();
  }, [combat]);

  // Surbrillance de la sélection et des cases de déploiement valides.
  useEffect(() => {
    apiRef.current?.setSelected(selected || {});
  }, [selected]);

  const combatLabel = combat ? 'Combat en cours' : 'Plateau de déploiement';

  return (
    <div className="board3d-wrap">
      <canvas ref={canvasRef} className="board3d" aria-label={`Plateau 3D — ${combatLabel}`} />
      {error && (
        <div className="board3d__error glass" role="alert">
          <p>{error}</p>
          <p className="board3d__error-hint">
            Le jeu reste jouable : utilisez la réserve ci-dessous pour placer vos combattants.
          </p>
        </div>
      )}
    </div>
  );
}
