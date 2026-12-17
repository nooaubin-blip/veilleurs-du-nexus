// Service d'accès à l'API HTTP du serveur.
//
// En développement, le client utilise des URL RELATIVES (/api/...) : le proxy
// Vite relaie vers http://localhost:4000. En production, on préfixe par
// VITE_SERVER_URL (vide par défaut = même origine).

const BASE = import.meta.env.VITE_SERVER_URL || '';

// Traduit une erreur réseau / technique en message compréhensible en français.
function toFriendlyError(err) {
  if (err && err.name === 'AbortError') {
    return new Error('La requête a été interrompue. Réessayez.');
  }
  if (err instanceof TypeError) {
    return new Error(
      'Impossible de contacter le serveur. Vérifiez votre connexion internet.'
    );
  }
  return err instanceof Error ? err : new Error('Une erreur inattendue est survenue.');
}

// Effectue une requête JSON et renvoie le corps décodé (ou null).
async function request(path, { method = 'GET', body } = {}) {
  const options = {
    method,
    credentials: 'include',
    headers: { Accept: 'application/json' },
  };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`${BASE}${path}`, options);
  } catch (err) {
    throw toFriendlyError(err);
  }

  // 204 ou corps vide.
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const message =
      (data && (data.message || data.error)) ||
      defaultMessageForStatus(res.status);
    const error = new Error(message);
    error.status = res.status;
    error.code = (data && data.code) || null;
    throw error;
  }

  return data;
}

function defaultMessageForStatus(status) {
  switch (status) {
    case 400:
      return 'Requête invalide.';
    case 401:
      return 'Non authentifié. Veuillez vous connecter.';
    case 403:
      return "Vous n'avez pas la permission d'effectuer cette action.";
    case 404:
      return 'Ressource introuvable.';
    case 409:
      return 'Ce nom de joueur ou cet email est déjà utilisé.';
    case 429:
      return 'Trop de tentatives. Patientez un instant.';
    case 500:
      return 'Erreur interne du serveur. Réessayez plus tard.';
    default:
      return `Erreur ${status}.`;
  }
}

// Renvoie l'utilisateur connecté, ou null s'il ne l'est pas (401).
export async function getMe() {
  try {
    return await request('/api/auth/me');
  } catch (err) {
    if (err && err.status === 401) return null;
    throw err;
  }
}

// Connexion : renvoie l'utilisateur en cas de succès.
export function login({ email, password }) {
  return request('/api/auth/login', { method: 'POST', body: { email, password } });
}

// Inscription : renvoie l'utilisateur créé en cas de succès.
export function register({ username, email, password }) {
  return request('/api/auth/register', {
    method: 'POST',
    body: { username, email, password },
  });
}

// Déconnexion (invalide la session côté serveur).
export function logout() {
  return request('/api/auth/logout', { method: 'POST' });
}

// Profil de jeu (niveau de compte, statistiques, cosmétiques...).
export function getProfile() {
  return request('/api/profile');
}
