import { Link } from 'react-router-dom';

// Logo de repli inline (data URI) si l'asset SVG est absent.
const LOGO_FALLBACK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140">' +
      '<circle cx="70" cy="70" r="52" fill="none" stroke="#22d3ee" stroke-width="6"/>' +
      '<circle cx="70" cy="70" r="26" fill="#e0b34b"/>' +
      '</svg>'
  );

export default function Landing() {
  return (
    <main className="screen screen--landing">
      <div className="landing__bg" aria-hidden="true">
        <img
          src="/assets/illustrations/menu-bg.svg"
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      </div>

      <div className="landing__card glass">
        <img
          className="landing__logo"
          src="/assets/illustrations/logo.svg"
          alt="Les Veilleurs du Nexus"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = LOGO_FALLBACK;
          }}
        />
        <h1 className="landing__title">Les Veilleurs du Nexus</h1>
        <p className="landing__tagline">
          Un auto-battler fantastique : recrutez des Veilleurs, forgez des synergies et
          protégez votre Nexus.
        </p>

        <div className="landing__actions">
          <Link className="btn btn--primary btn--lg" to="/login">
            Se connecter
          </Link>
          <Link className="btn btn--ghost btn--lg" to="/register">
            Créer un compte
          </Link>
        </div>
      </div>
    </main>
  );
}
