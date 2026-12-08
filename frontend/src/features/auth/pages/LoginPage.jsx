import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { applyThemeToDocument } from '../../../context/themeUtils';
import { Eye, EyeOff, AlertCircle, CheckCircle2, ArrowRight, User, Mail, Lock, Play } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';
import { CardTitle } from '../../../components/common/Card';
import { CardFlip } from '@/components/kokonutui/card-flip';
import { DrapeBackground } from '@/components/kokonutui/drape-background';

export function LoginPage() {
  const { user, authState, login, signup, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [isFlipped, setIsFlipped] = useState(false);

  // Enforce light mode while LoginPage is active
  useLayoutEffect(() => {
    applyThemeToDocument('light');
  }, []);

  // If user arrives with invitation tokens or is already in INVITED state, redirect to accept-invitation
  useEffect(() => {
    const hasInviteHash = window.location.hash && window.location.hash.includes('type=invite');
    const hasInviteQuery = location.search && location.search.includes('type=invite');
    if (hasInviteHash || hasInviteQuery || user?.status === 'INVITED' || authState === 'INVITED') {
      navigate('/auth/accept-invitation' + location.search + window.location.hash, { replace: true });
    }
  }, [user?.status, authState, location.search, navigate]);

  // If already authenticated and active, redirect to dashboard or documents
  useEffect(() => {
    if (authState === 'ACTIVE' && user) {
      navigate('/documents', { replace: true });
    }
  }, [authState, user, navigate]);

  // --- Log In Form State ---
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState(() => {
    const params = new URLSearchParams(location.search);
    const errDesc = params.get('error_description');
    const errCode = params.get('error');
    if (errDesc) return decodeURIComponent(errDesc);
    if (errCode) return `Authentication failed: ${errCode}`;
    return '';
  });

  // --- Sign In Form State ---
  const [signinDisplayName, setSigninDisplayName] = useState('');
  const [signinEmail, setSigninEmail] = useState('');
  const [signinPassword, setSigninPassword] = useState('');
  const [signinConfirmPassword, setSigninConfirmPassword] = useState('');
  const [showSigninPassword, setShowSigninPassword] = useState(false);
  const [showSigninConfirmPassword, setShowSigninConfirmPassword] = useState(false);
  const [isSigninLoading, setIsSigninLoading] = useState(false);
  const [signinError, setSigninError] = useState('');
  const [signinSuccess, setSigninSuccess] = useState('');
  const [isRegisteredPendingVerification, setIsRegisteredPendingVerification] = useState(false);

  // --- Shared OAuth State ---
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const from = location.state?.from?.pathname || '/documents';

  const handleGoogleLogin = async () => {
    setLoginError('');
    setSigninError('');
    try {
      setIsGoogleLoading(true);
      if (from && from !== '/login') {
        sessionStorage.setItem('oauth_redirect_path', from);
      }
      await loginWithGoogle();
    } catch (err) {
      console.error('Google OAuth error:', err);
      const msg = err.message || 'Failed to initialize Google authentication.';
      if (isFlipped) {
        setSigninError(msg);
      } else {
        setLoginError(msg);
      }
      setIsGoogleLoading(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');

    const trimmedEmail = loginEmail.trim();
    if (!trimmedEmail || !loginPassword) {
      setLoginError('Please enter both email and password.');
      return;
    }

    try {
      setIsLoginLoading(true);
      const profile = await login(trimmedEmail, loginPassword);
      if (profile?.status === 'INVITED') {
        navigate('/auth/accept-invitation', { replace: true });
      } else if (profile?.status === 'SUSPENDED') {
        navigate('/suspended', { replace: true });
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      console.error('Login error:', err);
      setLoginError(err.message || 'Invalid email or password. Please verify your credentials.');
    } finally {
      setIsLoginLoading(false);
    }
  };

  const handleSigninSubmit = async (e) => {
    e.preventDefault();
    setSigninError('');
    setSigninSuccess('');

    const trimmedEmail = signinEmail.trim();
    if (!trimmedEmail) {
      setSigninError('Please enter a valid email address.');
      return;
    }

    const trimmedDisplayName = signinDisplayName.trim();
    if (!trimmedDisplayName) {
      setSigninError('Please enter your user name.');
      return;
    }

    if (!signinPassword) {
      setSigninError('Please enter a password.');
      return;
    }

    if (signinPassword.length < 6) {
      setSigninError('Password must be at least 6 characters long.');
      return;
    }

    if (signinPassword !== signinConfirmPassword) {
      setSigninError('Passwords do not match. Please re-enter your password.');
      return;
    }

    try {
      setIsSigninLoading(true);
      const res = await signup(trimmedEmail, signinPassword, trimmedDisplayName);
      if (res?.requiresEmailConfirmation) {
        setIsRegisteredPendingVerification(true);
        setSigninSuccess('Account registered successfully. If your organization requires email verification, please check your inbox before logging in.');
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      console.error('Registration error:', err);
      setSigninError(err.message || 'Failed to register account. Please check your credentials and try again.');
    } finally {
      setIsSigninLoading(false);
    }
  };

  // Shared Google OAuth Button
  const renderGoogleButton = () => (
    <div className="space-y-2 pt-1">
      <div className="relative my-1">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-light-border dark:border-dark-border" />
        </div>
        <div className="relative flex justify-center text-[10px] uppercase">
          <span className="bg-light-surface-1 dark:bg-dark-surface-2 px-2.5 text-light-text-muted dark:text-dark-text-muted font-mono tracking-wider">
            Or continue with
          </span>
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="default"
        onClick={handleGoogleLogin}
        isLoading={isGoogleLoading}
        disabled={isLoginLoading || isSigninLoading || isGoogleLoading}
        className="w-full h-9 flex items-center justify-center gap-2.5 border-light-border dark:border-dark-border bg-white dark:bg-dark-surface-2 text-light-text-primary dark:text-dark-text-primary hover:bg-slate-50 dark:hover:bg-dark-surface-3 transition-colors shadow-sm font-medium text-xs"
      >
        {!isGoogleLoading && (
          <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
        )}
        <span>Continue with Google</span>
      </Button>
    </div>
  );

  // Front Face: Log In
  const loginFace = (
    <div className="flex flex-col justify-center h-full p-6 sm:p-7 overflow-hidden" data-no-flip>
      <div className="mb-3">
        <CardTitle className="text-base font-semibold">Log in</CardTitle>
      </div>

      {loginError && (
        <div
          role="alert"
          className="mb-2.5 p-2 rounded-btn border border-slate-400 dark:border-dark-border bg-light-surface-2 dark:bg-dark-surface-3 flex items-start gap-2 text-xs text-light-text-primary dark:text-dark-text-primary animate-in fade-in"
        >
          <AlertCircle className="w-4 h-4 text-brand-accent shrink-0 mt-0.5" />
          <span className="leading-relaxed">{loginError}</span>
        </div>
      )}

      <form onSubmit={handleLoginSubmit} className="space-y-3">
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          required
          value={loginEmail}
          onChange={(e) => setLoginEmail(e.target.value)}
          placeholder="Email address"
          aria-label="Email address"
          leftElement={<Mail className="w-4 h-4" />}
          disabled={isLoginLoading}
        />

        <Input
          id="login-password"
          type={showLoginPassword ? 'text' : 'password'}
          autoComplete="current-password"
          required
          value={loginPassword}
          onChange={(e) => setLoginPassword(e.target.value)}
          placeholder="Password"
          aria-label="Password"
          leftElement={<Lock className="w-4 h-4" />}
          disabled={isLoginLoading}
          rightElement={
            <button
              type="button"
              onClick={() => setShowLoginPassword(!showLoginPassword)}
              aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
              className="p-1 text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary focus:outline-none"
            >
              {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
        />

        <Button
          type="submit"
          variant="primary"
          size="default"
          isLoading={isLoginLoading}
          className="w-full h-9 mt-1 text-xs font-medium"
        >
          Log In
        </Button>
      </form>

      {/* Continue with Google at bottom */}
      {renderGoogleButton()}

      {/* Card bottom flip trigger */}
      <div className="pt-3 mt-3 border-t border-light-border dark:border-dark-border text-center">
        <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary">
          Don't have an account?{' '}
          <button
            type="button"
            onClick={() => setIsFlipped(true)}
            className="font-medium text-brand-accent hover:underline focus:outline-none cursor-pointer"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );

  // Back Face: Sign In
  const signinFace = (
    <div className="flex flex-col justify-center h-full p-6 sm:p-7 overflow-hidden" data-no-flip>
      <div className="mb-2.5">
        <CardTitle className="text-base font-semibold">Sign in</CardTitle>
      </div>

      {signinError && (
        <div
          role="alert"
          className="mb-2 p-2 rounded-btn border border-slate-400 dark:border-dark-border bg-light-surface-2 dark:bg-dark-surface-3 flex items-start gap-2 text-xs text-light-text-primary dark:text-dark-text-primary animate-in fade-in"
        >
          <AlertCircle className="w-4 h-4 text-brand-accent shrink-0 mt-0.5" />
          <span className="leading-relaxed">{signinError}</span>
        </div>
      )}

      {isRegisteredPendingVerification ? (
        <div className="space-y-4 my-4">
          <div
            role="status"
            className="p-3.5 rounded-btn border border-brand-accent/40 bg-light-accent-subtle flex items-start gap-3 text-xs text-light-text-primary animate-in fade-in"
          >
            <CheckCircle2 className="w-5 h-5 text-brand-accent shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-semibold block">Account Created</span>
              <span className="leading-relaxed block text-light-text-secondary dark:text-dark-text-secondary">
                {signinSuccess}
              </span>
            </div>
          </div>

          <Button
            variant="primary"
            size="default"
            onClick={() => setIsFlipped(false)}
            className="w-full flex items-center justify-center gap-2 text-xs font-medium"
          >
            <span>Proceed to Log In</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      ) : (
        <>
          <form onSubmit={handleSigninSubmit} className="space-y-2.5">
            <Input
              id="signin-username"
              type="text"
              autoComplete="name"
              required
              value={signinDisplayName}
              onChange={(e) => setSigninDisplayName(e.target.value)}
              placeholder="User name"
              aria-label="User name"
              leftElement={<User className="w-4 h-4" />}
              disabled={isSigninLoading}
            />

            <Input
              id="signin-email"
              type="email"
              autoComplete="email"
              required
              value={signinEmail}
              onChange={(e) => setSigninEmail(e.target.value)}
              placeholder="Email address"
              aria-label="Email address"
              leftElement={<Mail className="w-4 h-4" />}
              disabled={isSigninLoading}
            />

            <Input
              id="signin-password"
              type={showSigninPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={signinPassword}
              onChange={(e) => setSigninPassword(e.target.value)}
              placeholder="Password"
              aria-label="Password"
              leftElement={<Lock className="w-4 h-4" />}
              disabled={isSigninLoading}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowSigninPassword(!showSigninPassword)}
                  aria-label={showSigninPassword ? 'Hide password' : 'Show password'}
                  className="p-1 text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary focus:outline-none"
                >
                  {showSigninPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
            />

            <Input
              id="signin-confirm-password"
              type={showSigninConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={signinConfirmPassword}
              onChange={(e) => setSigninConfirmPassword(e.target.value)}
              placeholder="Confirm password"
              aria-label="Confirm password"
              leftElement={<Lock className="w-4 h-4" />}
              disabled={isSigninLoading}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowSigninConfirmPassword(!showSigninConfirmPassword)}
                  aria-label={showSigninConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="p-1 text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary focus:outline-none"
                >
                  {showSigninConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
            />

            <Button
              type="submit"
              variant="primary"
              size="default"
              isLoading={isSigninLoading}
              className="w-full h-9 mt-1 text-xs font-medium"
            >
              Sign In
            </Button>
          </form>

          {/* Continue with Google at bottom */}
          {renderGoogleButton()}
        </>
      )}

      {/* Card bottom flip trigger */}
      <div className="pt-3 mt-3 border-t border-light-border dark:border-dark-border text-center">
        <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => setIsFlipped(false)}
            className="font-medium text-brand-accent hover:underline focus:outline-none cursor-pointer"
          >
            Log in
          </button>
        </p>
      </div>
    </div>
  );

  return (
    <DrapeBackground
      className="h-screen w-full flex flex-col justify-center items-center p-4 sm:p-6 overflow-hidden"
      wind={0.5}
      pleat={30}
      interactive={true}
    >
      <div className="relative z-10 w-full max-w-md">
        {/* Brand Header with actual Audit Logger Logo */}
        <div className="text-center mb-5">
          <img
            src="/logo.png"
            alt="Audit Logger Logo"
            className="w-14 h-14 object-contain mx-auto mb-2 drop-shadow-sm"
          />
          <h1 className="text-2xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Audit Logger
          </h1>
          <p className="text-xs text-light-text-muted dark:text-dark-text-muted mt-1 font-mono">
            Security & Compliance Management System
          </p>
        </div>

        {/* Kokonut UI CardFlip Component - perfectly sized with no scrollbar */}
        <CardFlip
          flipped={isFlipped}
          onFlippedChange={(next) => setIsFlipped(next)}
          axis="y"
          disableDrag={true}
          label="Audit Logger Authentication Card"
          className="w-full max-w-md h-[430px] sm:h-[440px]"
          front={loginFace}
          back={signinFace}
        />

        {/* Interactive Project Demo Entry */}
        <div className="mt-3.5 px-4 py-2.5 rounded-card border border-light-border bg-light-surface-1/85 backdrop-blur-md shadow-light-elevation-1 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-light-text-primary">
              Explore without an account
            </p>
            <p className="text-[10px] font-mono text-light-text-muted truncate">
              Act as Admin · Auditor · User
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate('/demo/dashboard')}
            className="shrink-0 h-8 px-3.5 border-brand-accent/40 bg-brand-accent/10 text-brand-accent hover:bg-brand-accent hover:text-white transition-colors font-medium text-xs gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Demo</span>
          </Button>
        </div>
      </div>
    </DrapeBackground>
  );
}

export default LoginPage;
