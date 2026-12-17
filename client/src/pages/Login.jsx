import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../App.jsx';
import { useToast } from '../components/Toast.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/menu';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Déjà connecté : on file au menu.
  useEffect(() => {
    if (user) navigate(redirectTo, { replace: true });
  }, [user, navigate, redirectTo]);

  function validate() {
    const next = {};
    if (!email.trim()) next.email = "L'email est requis.";
    else if (!EMAIL_RE.test(email.trim())) next.email = "Format d'email invalide.";
    if (!password) next.password = 'Le mot de passe est requis.';
    return next;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      toast.success('Connexion réussie. Bienvenue, Veilleur !');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const message = err?.message || 'Échec de la connexion.';
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="screen screen--auth">
      <div className="auth-card glass">
        <h1 className="auth-card__title">Connexion</h1>
        <p className="auth-card__subtitle">Reprenez la garde du Nexus.</p>

        {errors.form && (
          <p className="form-error" role="alert">
            {errors.form}
          </p>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              disabled={submitting}
            />
            {errors.email && (
              <span id="login-email-error" className="field__error">
                {errors.email}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="login-password">Mot de passe</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              disabled={submitting}
            />
            {errors.password && (
              <span id="login-password-error" className="field__error">
                {errors.password}
              </span>
            )}
          </div>

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>

        <p className="auth-card__switch">
          Pas encore de compte ? <Link to="/register">Créer un compte</Link>
        </p>
        <p className="auth-card__switch">
          <Link to="/">Retour à l'accueil</Link>
        </p>
      </div>
    </main>
  );
}
