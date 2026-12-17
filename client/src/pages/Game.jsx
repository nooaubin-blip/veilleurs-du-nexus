import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PLAYER_ROWS, MAX_LEVEL, UNITS_BY_ID } from '@shared';
import Board3D from '../components/Board3D.jsx';
import GameHud from '../components/GameHud.jsx';
import SynergyPanel from '../components/SynergyPanel.jsx';
import Shop from '../components/Shop.jsx';
import Lobby from '../components/Lobby.jsx';
import UnitDetail from '../components/UnitDetail.jsx';
import InventoryPanel from '../components/InventoryPanel.jsx';
import DraftModal from '../components/DraftModal.jsx';
import { useToast } from '../components/Toast.jsx';
import { connectSocket, disconnectSocket, getSocket, emit, C2S, S2C } from '../services/socket.js';
import { startMusic, setMood, stopMusic, setMusicVolume, setSfxVolume, unlockAudio, playSfx } from '../game/audio.js';

const SETTINGS_KEY = 'nexus:settings';
const DEFAULT_SETTINGS = { musicVolume: 0.6, sfxVolume: 0.9, quality: 'high', reducedMotion: false, autoRotate: true };

function loadSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

const isPlayerRow = (row) => PLAYER_ROWS.includes(row);

export default function Game() {
  const navigate = useNavigate();
  const toast = useToast();

  const [settings] = useState(() => loadSettings());
  const [connected, setConnected] = useState(false);
  const [lobby, setLobby] = useState(null);
  const [match, setMatch] = useState(null); // { roomId, youId, players, round }
  const [view, setView] = useState(null); // payload state:update
  const [phaseInfo, setPhaseInfo] = useState({ phase: 'waiting', round: null, endsAt: null });
  const [combat, setCombat] = useState(null);
  const [combatEnd, setCombatEnd] = useState(null);
  const [matchEnd, setMatchEnd] = useState(null);
  const [selected, setSelected] = useState(null); // { source, instanceId }
  const [locked, setLocked] = useState(false);

  const youIdRef = useRef(null);

  // --- Connexion et écoute des événements serveur ---
  useEffect(() => {
    const socket = connectSocket();

    const handleConnect = () => setConnected(true);
    const handleDisconnect = () => setConnected(false);

    const handleLobby = (payload) => setLobby(payload);
    const handleMatchStart = (payload) => {
      youIdRef.current = payload.youId;
      setMatch(payload);
      setLobby(null);
      setPhaseInfo({ phase: 'recruit', round: payload.round, endsAt: null });
      playSfx('matchStart');
    };
    const handleState = (payload) => setView(payload);
    const handlePhase = (payload) => {
      setPhaseInfo({ phase: payload.phase, round: payload.round, endsAt: payload.endsAt ?? null });
      if (payload.phase === 'recruit') setLocked(false);
      if (payload.phase !== 'combat') setCombat(null);
      setMood(payload.phase === 'combat' ? 'combat' : 'calm');
    };
    const handleCombatStart = (payload) => {
      setCombatEnd(null);
      setCombat(payload);
    };
    const handleCombatEnd = (payload) => {
      setCombat(null);
      setCombatEnd(payload);
      playSfx(payload.won ? 'victory' : 'defeat');
    };
    const handleNexus = (payload) => {
      if (payload.players) setMatch((m) => (m ? { ...m, players: payload.players } : m));
    };
    const handleEliminated = (payload) => {
      toast.info(`${payload.name} a été éliminé.`);
      playSfx('eliminated');
    };
    const handleMatchEnd = (payload) => {
      setMatchEnd(payload);
      setPhaseInfo((p) => ({ ...p, phase: 'ended' }));
    };
    const handleError = (payload) => {
      toast.error(payload?.message || 'Une erreur est survenue côté serveur.');
      playSfx('error');
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on(S2C.LOBBY_UPDATE, handleLobby);
    socket.on(S2C.MATCH_START, handleMatchStart);
    socket.on(S2C.STATE, handleState);
    socket.on(S2C.PHASE, handlePhase);
    socket.on(S2C.COMBAT_START, handleCombatStart);
    socket.on(S2C.COMBAT_END, handleCombatEnd);
    socket.on(S2C.NEXUS_UPDATE, handleNexus);
    socket.on(S2C.PLAYER_ELIMINATED, handleEliminated);
    socket.on(S2C.MATCH_END, handleMatchEnd);
    socket.on(S2C.ERROR, handleError);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off(S2C.LOBBY_UPDATE, handleLobby);
      socket.off(S2C.MATCH_START, handleMatchStart);
      socket.off(S2C.STATE, handleState);
      socket.off(S2C.PHASE, handlePhase);
      socket.off(S2C.COMBAT_START, handleCombatStart);
      socket.off(S2C.COMBAT_END, handleCombatEnd);
      socket.off(S2C.NEXUS_UPDATE, handleNexus);
      socket.off(S2C.PLAYER_ELIMINATED, handleEliminated);
      socket.off(S2C.MATCH_END, handleMatchEnd);
      socket.off(S2C.ERROR, handleError);
    };
  }, [toast]);

  // Audio d'ambiance : démarre la musique et débloque le contexte au premier geste.
  useEffect(() => {
    setMusicVolume(settings.musicVolume);
    setSfxVolume(settings.sfxVolume);
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    startMusic('calm');
    return () => {
      window.removeEventListener('pointerdown', unlock);
      stopMusic();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Applique les volumes quand les réglages changent.
  useEffect(() => {
    setMusicVolume(settings.musicVolume);
  }, [settings.musicVolume]);

  useEffect(() => {
    setSfxVolume(settings.sfxVolume);
  }, [settings.sfxVolume]);

  // Quitte proprement le matchmaking si l'on sort de l'écran de partie.
  useEffect(() => {
    return () => {
      const socket = getSocket();
      if (socket && socket.connected) {
        socket.emit(C2S.QUEUE_LEAVE);
      }
      disconnectSocket();
    };
  }, []);

  // --- Données dérivées ---
  const board = view?.board || [];
  const bench = view?.bench || [];
  const shop = view?.shop || [];
  const synergies = view?.synergies || [];
  const items = view?.items || [];
  const draft = view?.draft || null;
  const you = view?.you || null;
  const players = view?.players || match?.players || [];
  const youId = match?.youId ?? youIdRef.current;
  const phase = phaseInfo.phase;
  const inRecruit = phase === 'recruit';

  const occupied = useMemo(() => {
    const set = new Set();
    for (const u of board) set.add(`${u.row},${u.col}`);
    return set;
  }, [board]);

  const selectedUnit = useMemo(() => {
    if (!selected) return null;
    const list = selected.source === 'bench' ? bench : board;
    const found = list.find((u) => u && u.instanceId === selected.instanceId);
    if (!found) return null;
    return { ...found, def: UNITS_BY_ID[found.unitId] || null };
  }, [selected, bench, board]);

  // Cases de déploiement valides et case surlignée selon la sélection.
  const boardSelection = useMemo(() => {
    if (!selected || !inRecruit) return { instanceId: null, deployKeys: null, tile: null };
    const deployKeys = new Set();
    for (const row of PLAYER_ROWS) {
      for (let col = 0; col < 7; col += 1) {
        if (!occupied.has(`${row},${col}`)) deployKeys.add(`${row},${col}`);
      }
    }
    if (selected.source === 'board' && selectedUnit) {
      deployKeys.add(`${selectedUnit.row},${selectedUnit.col}`);
      return { instanceId: selected.instanceId, deployKeys, tile: { row: selectedUnit.row, col: selectedUnit.col } };
    }
    return { instanceId: selected.instanceId, deployKeys, tile: null };
  }, [selected, selectedUnit, occupied, inRecruit]);

  // --- Actions ---
  const handleTileClick = useCallback(
    ({ row, col }) => {
      if (!inRecruit || !selected || !selectedUnit) return;
      if (!isPlayerRow(row)) {
        toast.error('Les rangées du haut sont réservées aux ennemis.');
        return;
      }
      if (occupied.has(`${row},${col}`)) {
        return;
      }
      if (selected.source === 'bench') {
        const max = you?.maxUnits ?? 99;
        if (board.length >= max) {
          toast.error(`Limite de ${max} combattants sur le plateau atteinte.`);
          return;
        }
        emit(C2S.UNIT_PLACE, { instanceId: selected.instanceId, row, col });
      } else {
        emit(C2S.UNIT_MOVE, { instanceId: selected.instanceId, row, col });
      }
      playSfx('place');
      setSelected(null);
    },
    [inRecruit, selected, selectedUnit, occupied, board.length, you, toast]
  );

  const handleUnitClick = useCallback(
    (instanceId) => {
      if (!inRecruit) return;
      setSelected((cur) => {
        if (cur && cur.instanceId === instanceId) return null;
        const inBench = bench.some((u) => u && u.instanceId === instanceId);
        const inBoard = board.some((u) => u && u.instanceId === instanceId);
        if (!inBench && !inBoard) return cur;
        return { source: inBench ? 'bench' : 'board', instanceId };
      });
    },
    [inRecruit, bench, board]
  );

  const handleUnitContext = useCallback(
    (instanceId) => {
      if (!inRecruit) return;
      const inBoard = board.some((u) => u && u.instanceId === instanceId);
      const inBench = bench.some((u) => u && u.instanceId === instanceId);
      if (inBoard) {
        emit(C2S.UNIT_BENCH, { instanceId });
        playSfx('place');
      } else if (inBench) {
        emit(C2S.UNIT_SELL, { instanceId });
        playSfx('sell');
      }
      setSelected(null);
    },
    [inRecruit, board, bench]
  );

  const buyFromShop = useCallback(
    (slot) => {
      if (!inRecruit) return;
      emit(C2S.SHOP_BUY, { slot });
      playSfx('buy');
    },
    [inRecruit]
  );

  const reroll = useCallback(() => {
    if (!inRecruit) return;
    emit(C2S.SHOP_REROLL);
    playSfx('reroll');
  }, [inRecruit]);

  const buyXp = useCallback(() => {
    if (!inRecruit) return;
    emit(C2S.BUY_XP);
    playSfx('levelup');
  }, [inRecruit]);

  const toggleShopLock = useCallback(
    (nextLocked) => {
      if (!inRecruit) return;
      emit(C2S.SHOP_LOCK, { locked: nextLocked });
      playSfx('lock');
    },
    [inRecruit]
  );

  const readyForCombat = useCallback(() => {
    if (!inRecruit || locked) return;
    emit(C2S.COMBAT_READY);
    playSfx('click');
    setLocked(true);
  }, [inRecruit, locked]);

  const sellSelected = useCallback(() => {
    if (!selectedUnit) return;
    emit(C2S.UNIT_SELL, { instanceId: selectedUnit.instanceId });
    playSfx('sell');
    setSelected(null);
  }, [selectedUnit]);

  const benchSelected = useCallback(() => {
    if (!selectedUnit || selected.source !== 'board') return;
    emit(C2S.UNIT_BENCH, { instanceId: selectedUnit.instanceId });
    playSfx('place');
    setSelected(null);
  }, [selectedUnit, selected]);

  // Équipe un objet de l'inventaire sur l'unité sélectionnée.
  const equipOnSelected = useCallback(
    (itemInstanceId) => {
      if (!inRecruit || !selectedUnit) return;
      emit(C2S.ITEM_EQUIP, { instanceId: selectedUnit.instanceId, itemInstanceId });
      playSfx('buy');
    },
    [inRecruit, selectedUnit]
  );

  // Retire un objet porté par l'unité sélectionnée (retour à l'inventaire).
  const unequipFromSelected = useCallback(
    (itemInstanceId) => {
      if (!inRecruit || !selectedUnit) return;
      emit(C2S.ITEM_UNEQUIP, { instanceId: selectedUnit.instanceId, itemInstanceId });
      playSfx('click');
    },
    [inRecruit, selectedUnit]
  );

  // Choix d'une unité au carrousel de draft.
  const pickDraftUnit = useCallback(
    (slot) => {
      if (!inRecruit) return;
      emit(C2S.DRAFT_PICK, { slot });
      playSfx('buy');
    },
    [inRecruit]
  );

  const cancelQueue = useCallback(() => {
    emit(C2S.QUEUE_LEAVE);
    disconnectSocket();
    navigate('/menu');
  }, [navigate]);

  // --- Rendu : salon d'attente ---
  if (phase === 'waiting' && !match) {
    return (
      <main className="screen screen--game screen--lobby">
        <div className="game-topbar">
          <button type="button" className="btn btn--ghost btn--sm" onClick={cancelQueue}>
            ← Quitter
          </button>
          <span className={`conn-dot ${connected ? 'conn-dot--on' : 'conn-dot--off'}`} title={connected ? 'Connecté' : 'Déconnecté'} />
        </div>
        <Lobby lobby={lobby} onCancel={cancelQueue} onReady={() => emit(C2S.ROOM_READY)} busy={!connected} youId={youId} />
      </main>
    );
  }

  // --- Rendu : partie en cours ---
  const showResult = phase === 'result' && combatEnd;

  return (
    <main className="screen screen--game">
      <div className="game-topbar">
        <button type="button" className="btn btn--ghost btn--sm" onClick={cancelQueue}>
          ← Quitter
        </button>
        <span className={`conn-dot ${connected ? 'conn-dot--on' : 'conn-dot--off'}`} title={connected ? 'Connecté' : 'Déconnecté'} />
      </div>

      <GameHud you={you} phase={phase} endsAt={phaseInfo.endsAt} round={phaseInfo.round ?? match?.round} />

      <div className="game-layout">
        <div className="game-main">
          <Board3D
            board={board}
            combat={combat}
            settings={settings}
            selected={boardSelection}
            onTileClick={handleTileClick}
            onUnitClick={handleUnitClick}
            onUnitContext={handleUnitContext}
          />

          {/* Réserve : 9 emplacements */}
          <section className="bench glass" aria-label="Réserve">
            <h3 className="bench__title">Réserve</h3>
            <div className="bench__slots">
              {Array.from({ length: 9 }, (_, i) => bench[i] ?? null).map((u, i) => {
                const def = u ? UNITS_BY_ID[u.unitId] : null;
                const isSel = selected && u && selected.instanceId === u.instanceId;
                return (
                  <button
                    key={u ? u.instanceId : `empty-${i}`}
                    type="button"
                    className={`bench-slot ${u ? '' : 'bench-slot--empty'} ${isSel ? 'is-selected' : ''}`}
                    disabled={!u || !inRecruit}
                    onClick={() => u && handleUnitClick(u.instanceId)}
                    onContextMenu={(e) => {
                      if (!u) return;
                      e.preventDefault();
                      handleUnitContext(u.instanceId);
                    }}
                    title={u ? `${def?.name || u.unitId} — clic gauche : sélectionner, clic droit : vendre` : 'Emplacement vide'}
                  >
                    {u && def ? (
                      <>
                        <span className="bench-slot__dot" style={{ background: def.color }} aria-hidden="true" />
                        <span className="bench-slot__name">{def.name}</span>
                        {u.star > 1 && <span className="bench-slot__star">{'★'.repeat(u.star)}</span>}
                      </>
                    ) : (
                      <span className="bench-slot__empty-label" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="game-side">
          {selectedUnit && inRecruit && (
            <UnitDetail
              unit={selectedUnit}
              def={selectedUnit.def}
              canBench={selected.source === 'board'}
              onBench={benchSelected}
              onSell={sellSelected}
              onUnequip={unequipFromSelected}
            />
          )}

          <SynergyPanel synergies={synergies} />

          <InventoryPanel
            items={items}
            selectedName={selectedUnit ? selectedUnit.def?.name : null}
            onEquip={equipOnSelected}
            busy={!inRecruit}
          />

          <section className="players glass" aria-label="Joueurs">
            <h3 className="players__title">Joueurs</h3>
            <ul className="players__list">
              {players.map((p) => (
                <li key={p.id} className={`players__item ${p.alive === false ? 'is-dead' : ''} ${p.id === youId ? 'is-you' : ''}`}>
                  <span className="players__name">{p.name}</span>
                  <span className="players__nexus">Nexus {p.nexus}</span>
                  {p.alive === false && <span className="players__tag">Éliminé</span>}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {/* Barre inférieure : boutique + préparation */}
      <footer className="game-bottom">
        <Shop
          shop={shop}
          gold={you?.gold ?? 0}
          onBuy={buyFromShop}
          onReroll={reroll}
          onBuyXp={buyXp}
          onToggleLock={toggleShopLock}
          locked={Boolean(you?.shopLocked)}
          busy={!inRecruit}
        />
        <div className="game-ready">
          <span className="game-ready__level">
            Niveau {you?.level ?? '—'}/{MAX_LEVEL}
          </span>
          <button
            type="button"
            className="btn btn--primary btn--lg"
            onClick={readyForCombat}
            disabled={!inRecruit || locked}
            title={locked ? 'En attente des autres joueurs…' : 'Valider votre plateau'}
          >
            {locked ? 'En attente…' : 'Verrouiller / Prêt'}
          </button>
        </div>
      </footer>

      {/* Carrousel de draft : choix gratuit d'une unité */}
      {inRecruit && draft && !showResult && (
        <DraftModal options={draft} onPick={pickDraftUnit} busy={!inRecruit} />
      )}

      {/* Superposition de résultat de manche */}
      {showResult && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Résultat de la manche">
          <div className={`overlay__card glass ${combatEnd.won ? 'overlay__card--win' : 'overlay__card--lose'}`}>
            <h2 className="overlay__title">{combatEnd.won ? 'Victoire !' : 'Défaite'}</h2>
            <p className="overlay__detail">
              {combatEnd.won
                ? 'Vos Veilleurs ont tenu la ligne.'
                : 'Votre Nexus a subi une attaque.'}
            </p>
            <p className="overlay__damage">
              Dégâts au Nexus : <strong>{combatEnd.damageToNexus ?? 0}</strong>
            </p>
            <p className="overlay__hint">La manche suivante va bientôt commencer…</p>
          </div>
        </div>
      )}

      {/* Superposition de fin de partie */}
      {matchEnd && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Fin de partie">
          <div className="overlay__card glass">
            <h2 className="overlay__title">
              {matchEnd.placement === 1 ? 'Victoire finale !' : `Placement : ${matchEnd.placement}`}
            </h2>
            <ol className="standings">
              {(matchEnd.standings || []).map((s) => (
                <li key={s.id} className={`standings__item ${s.id === youId ? 'is-you' : ''}`}>
                  <span className="standings__place">#{s.placement}</span>
                  <span className="standings__name">{s.name}</span>
                  <span className="standings__nexus">Nexus {s.nexus}</span>
                </li>
              ))}
            </ol>
            <button type="button" className="btn btn--primary btn--block" onClick={() => navigate('/menu')}>
              Retour au menu
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
