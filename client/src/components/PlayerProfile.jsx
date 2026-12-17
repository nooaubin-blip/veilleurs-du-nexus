// Carte de profil du joueur : bannière, avatar (avec repli sur les initiales),
// nom et niveau de compte.

function initials(name) {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function PlayerProfile({ user, profile, compact = false }) {
  const name = user?.username || user?.name || 'Veilleur';
  const level = profile?.level ?? user?.level ?? null;

  return (
    <section className={`player-profile glass ${compact ? 'player-profile--compact' : ''}`}>
      <div className="player-profile__banner" aria-hidden="true">
        <img
          src="/assets/illustrations/profile-banner.svg"
          alt=""
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      </div>
      <div className="player-profile__body">
        <div className="player-profile__avatar" aria-hidden="true">
          {user?.avatar ? (
            <img
              src={user.avatar}
              alt=""
              onError={(e) => {
                e.currentTarget.replaceWith(document.createTextNode(initials(name)));
              }}
            />
          ) : (
            <span>{initials(name)}</span>
          )}
        </div>
        <div className="player-profile__meta">
          <h2 className="player-profile__name">{name}</h2>
          <p className="player-profile__level">
            {level != null ? `Niveau de compte ${level}` : 'Nouveau Veilleur'}
          </p>
        </div>
      </div>
    </section>
  );
}
