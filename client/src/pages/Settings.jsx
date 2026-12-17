import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../components/Toast.jsx';
import { setMusicVolume, setSfxVolume, startMusic, stopMusic, unlockAudio } from '../game/audio.js';

// Réglages persistés localement. Influencent la scène 3D et les animations.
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

export default function Settings() {
  const toast = useToast();
  const navigate = useNavigate();
  const [settings, setSettings] = useState(() => loadSettings());

  // Persiste à chaque modification.
  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* stockage indisponible : on ignore */
    }
  }, [settings]);

  // Musique d'ambiance pendant les réglages : les deux volumes sont donc audibles en direct.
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

  useEffect(() => {
    setMusicVolume(settings.musicVolume);
  }, [settings.musicVolume]);

  useEffect(() => {
    setSfxVolume(settings.sfxVolume);
  }, [settings.sfxVolume]);

  const update = (patch) => setSettings((s) => ({ ...s, ...patch }));

  function reset() {
    setSettings({ ...DEFAULT_SETTINGS });
    toast.info('Réglages réinitialisés.');
  }

  return (
    <main className="screen screen--settings">
      <div className="settings glass">
        <header className="settings__header">
          <button type="button" className="btn btn--ghost" onClick={() => navigate('/menu')}>
            ← Menu
          </button>
          <h1 className="settings__title">Paramètres</h1>
        </header>

        <section className="settings__group">
          <h2 className="settings__group-title">Audio</h2>
          <label className="settings__row" htmlFor="set-music">
            <span>Musique</span>
            <input
              id="set-music"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.musicVolume}
              onChange={(e) => update({ musicVolume: Number(e.target.value) })}
              aria-valuetext={`${Math.round(settings.musicVolume * 100)} pour cent`}
            />
            <span className="settings__value">{Math.round(settings.musicVolume * 100)}%</span>
          </label>
          <label className="settings__row" htmlFor="set-sfx">
            <span>Effets sonores</span>
            <input
              id="set-sfx"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.sfxVolume}
              onChange={(e) => update({ sfxVolume: Number(e.target.value) })}
              aria-valuetext={`${Math.round(settings.sfxVolume * 100)} pour cent`}
            />
            <span className="settings__value">{Math.round(settings.sfxVolume * 100)}%</span>
          </label>
        </section>

        <section className="settings__group">
          <h2 className="settings__group-title">Graphismes</h2>
          <div className="settings__row">
            <span id="quality-label">Qualité graphique</span>
            <div
              className="segmented"
              role="radiogroup"
              aria-labelledby="quality-label"
            >
              {[
                { value: 'low', label: 'Basse' },
                { value: 'medium', label: 'Moyenne' },
                { value: 'high', label: 'Haute' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={settings.quality === opt.value}
                  className={`segmented__btn ${settings.quality === opt.value ? 'is-active' : ''}`}
                  onClick={() => update({ quality: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <p className="settings__hint">
            La qualité « Basse » désactive les ombres et réduit la résolution de rendu pour les
            appareils modestes.
          </p>

          <label className="settings__row settings__row--check" htmlFor="set-autorotate">
            <input
              id="set-autorotate"
              type="checkbox"
              checked={settings.autoRotate}
              onChange={(e) => update({ autoRotate: e.target.checked })}
            />
            <span>Rotation automatique de la caméra</span>
          </label>
        </section>

        <section className="settings__group">
          <h2 className="settings__group-title">Accessibilité</h2>
          <label className="settings__row settings__row--check" htmlFor="set-motion">
            <input
              id="set-motion"
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => update({ reducedMotion: e.target.checked })}
            />
            <span>Réduire les animations</span>
          </label>
          <p className="settings__hint">
            Désactive les mouvements de caméra et les animations non essentielles.
          </p>
        </section>

        <div className="settings__actions">
          <button type="button" className="btn btn--ghost" onClick={reset}>
            Réinitialiser
          </button>
        </div>
      </div>
    </main>
  );
}
