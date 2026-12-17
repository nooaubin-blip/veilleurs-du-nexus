import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../App.jsx';
import { useToast } from '../components/Toast.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const { user, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate('/menu', { replace: true });
  }, [user, navigate]);

  function validate() {
    const next = {};
    const name = username.trim();
    if (name.length < 3 || name.length > 20) {
      next.username = 'Le nom de joueur doit contenir entre 3 et 20 caractères.';
    }
    if (!email.trim()) next.email = "L'email est requis.";
    else if (!EMAIL_RE.test(email.trim())) next.email = "Format d'email invalide.";
    if (password.length < 8) {
      next.password = 'Le mot de passe doit contenir au moins 8 caractères.';
    }
    return next;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await register({ username: username.trim(), email: email.trim(), password });
      toast.success('Compte créé. Bienvenue parmi les Veilleurs !');
      navigate('/menu', { replace: true });
    } catch (err) {
      const message = err?.message || "Échec de l'inscription.";
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="screen screen--auth">
      <div className="auth-card glass">
        <h1 className="auth-card__title">Créer un compte</h1>
        <p className="auth-card__subtitle">Rejoignez les Veilleurs du Nexus.</p>

        {errors.form && (
          <p className="form-error" role="alert">
            {errors.form}
          </p>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="reg-username">Nom de joueur</label>
            <input
              id="reg-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              aria-invalid={Boolean(errors.username)}
              aria-describedby={errors.username ? 'reg-username-error' : 'reg-username-hint'}
              disabled={submitting}
            />
            <span id="reg-username-hint" className="field__hint">
              3 à 20 caractères.
            </span>
            {errors.username && (
              <span id="reg-username-error" className="field__error">
                {errors.username}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'reg-email-error' : undefined}
              disabled={submitting}
            />
            {errors.email && (
              <span id="reg-email-error" className="field__error">
                {errors.email}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="reg-password">Mot de passe</label>
            <input
              id="reg-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'reg-password-error' : 'reg-password-hint'}
              disabled={submitting}
            />
            <span id="reg-password-hint" className="field__hint">
              Au moins 8 caractères.
            </span>
            {errors.password && (
              <span id="reg-password-error" className="field__error">
                {errors.password}
              </span>
            )}
          </div>

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Création…' : 'Créer mon compte'}
          </button>
        </form>

        <p className="auth-card__switch">
          Déjà un compte ? <Link to="/login">Se connecter</Link>
        </p>
        <p className="auth-card__switch">
          <Link to="/">Retour à l'accueil</Link>
        </p>
      </div>
    </main>
  );
}
