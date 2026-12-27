import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useAuth from '../context/useAuth';
import { getErrorMessage, request } from '../util/api';

function AuthPage({ mode }) {
  const isSignup = mode === 'signup';
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const signupMessage = location.state?.message;
  const redirectLocation = location.state?.from;
  const destination = typeof redirectLocation === 'string'
    ? redirectLocation
    : redirectLocation
      ? `${redirectLocation.pathname ?? '/'}${redirectLocation.search ?? ''}${redirectLocation.hash ?? ''}`
      : '/';

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const endpoint = isSignup ? '/api/auth/signup' : '/api/auth/login';
      const body = isSignup
        ? { name: name, email: email, password: password }
        : { email: email, password: password };
      const response = await request(endpoint, {
        method: 'POST',
        body: JSON.stringify(body)
      });

      if (isSignup) {
        navigate('/login', {
          replace: true,
          state: { message: 'Your account is ready. Log in to continue.' }
        });
      } else {
        login(response);
        navigate(destination, { replace: true });
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="auth-layout">
      <div className="auth-copy">
        <span className="eyebrow">Make room for more</span>
        <h1>{isSignup ? 'Your next great plan starts here.' : 'Good things happen together.'}</h1>
        <p>
          Find your next favorite gathering, or bring people together around something you love.
        </p>
        <div className="auth-decoration" aria-hidden="true">
          <span>✳</span>
          <span>✦</span>
          <span>✳</span>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-tabs" aria-label="Account">
          <Link
            className={!isSignup ? 'selected' : ''}
            to="/login"
            state={redirectLocation ? { from: redirectLocation } : undefined}
          >
            Log in
          </Link>
          <Link
            className={isSignup ? 'selected' : ''}
            to="/signup"
            state={redirectLocation ? { from: redirectLocation } : undefined}
          >
            Sign up
          </Link>
        </div>
        <h2>{isSignup ? 'Create your account' : 'Welcome back'}</h2>
        <p className="muted">
          {isSignup ? 'A few details and you’re in.' : 'Log in to create and manage your events.'}
        </p>
        {signupMessage && <div className="notice">{signupMessage}</div>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <form className="form-stack" onSubmit={handleSubmit}>
          {isSignup && (
            <label>
              Name
              <input
                autoComplete="name"
                minLength="2"
                onChange={(event) => setName(event.target.value)}
                required
                value={name}
              />
            </label>
          )}
          <label>
            Email
            <input
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label>
            Password
            <input
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={isSignup ? 8 : undefined}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
            {isSignup && <span className="field-hint">Use at least 8 characters.</span>}
          </label>
          <button className="button button-wide" disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Please wait…' : isSignup ? 'Create account' : 'Log in'}
          </button>
        </form>
      </div>
    </section>
  );
}

export default AuthPage;
