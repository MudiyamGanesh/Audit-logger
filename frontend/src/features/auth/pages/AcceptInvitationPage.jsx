import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { supabase } from '../../../api/supabaseClient';
import { useToast } from '../../../context/ToastContext';
import {
  Shield,
  AlertCircle,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  Lock,
  ArrowRight,
  XCircle,
  Mail,
} from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { StatusBadge } from '../../../components/common/Badge';

export function AcceptInvitationPage() {
  const navigate = useNavigate();
  const { user, activateAccount, loadCallerProfile, logout } = useAuth();
  const { addToast } = useToast();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Authoritative identity context
  const [invitedEmail, setInvitedEmail] = useState('');
  const [assignedRole, setAssignedRole] = useState('USER');

  // 'VERIFYING' | 'FORM' | 'EXPIRED' | 'REVOKED' | 'ALREADY_ACTIVE' | 'SUSPENDED' | 'INVALID' | 'NO_SESSION'
  const [pageState, setPageState] = useState('VERIFYING');

  const activeSessionRef = useRef(null);

  // Sync state if AuthContext user becomes available with authoritative values
  useEffect(() => {
    if (!user) return;
    if (user.email) {
      setInvitedEmail(user.email);
    }
    if (user.role) {
      setAssignedRole(user.role);
    }
    if (user.displayName) {
      setDisplayName((prev) => prev || user.displayName);
    }
    if (user.status === 'ACTIVE') {
      setPageState('ALREADY_ACTIVE');
    } else if (user.status === 'INVITED') {
      setPageState('FORM');
    } else if (user.status === 'SUSPENDED') {
      setPageState('SUSPENDED');
      setErrorMsg('This account is currently suspended. Please contact your system administrator.');
    } else if (user.status === 'DEACTIVATED') {
      setPageState('REVOKED');
      setErrorMsg('This invitation has been revoked by an administrator. Please request a new invitation.');
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;

    async function initInvitation() {
      try {
        // 1. Inspect URL parameters and hash for Supabase error indicators
        const searchParams = new URLSearchParams(window.location.search);
        const hashStr = window.location.hash.startsWith('#')
          ? window.location.hash.substring(1)
          : window.location.hash;
        const hashParams = new URLSearchParams(hashStr);

        const errorCode = hashParams.get('error_code') || searchParams.get('error_code');
        const errorDesc =
          hashParams.get('error_description') ||
          searchParams.get('error_description') ||
          hashParams.get('error') ||
          searchParams.get('error');

        if (errorCode === 'otp_expired' || (errorDesc && errorDesc.toLowerCase().includes('expired'))) {
          if (!cancelled) {
            setPageState('EXPIRED');
            setErrorMsg('This invitation link has expired. Please contact your system administrator to request a new invitation.');
          }
          return;
        }

        if (errorDesc) {
          if (!cancelled) {
            setPageState('INVALID');
            setErrorMsg(decodeURIComponent(errorDesc.replace(/\+/g, ' ')));
          }
          return;
        }

        // 2. Check for explicit invitation access token & refresh token in URL
        const accessToken = hashParams.get('access_token') || searchParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token');

        let activeSession = null;

        if (accessToken && refreshToken) {
          // Explicitly establish the verified session in Supabase Auth client
          const { data: sessionData, error: setSessionErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (setSessionErr) {
            console.error('Failed to set Supabase session from URL tokens:', setSessionErr);
            if (setSessionErr.message && setSessionErr.message.toLowerCase().includes('expired')) {
              if (!cancelled) {
                setPageState('EXPIRED');
                setErrorMsg('Your invitation token has expired. Please ask your administrator to resend the invitation.');
              }
              return;
            }
          } else if (sessionData?.session) {
            activeSession = sessionData.session;
            activeSessionRef.current = sessionData.session;
            // Clean hash fragment from browser address bar without causing a reload
            if (window.history && window.history.replaceState) {
              window.history.replaceState(
                {},
                document.title,
                window.location.pathname + (window.location.search ? window.location.search : '')
              );
            }
          }
        }

        // 3. Fallback: Check existing session in Supabase Auth client
        if (!activeSession) {
          const { data: sessionData, error: getSessionErr } = await supabase.auth.getSession();
          if (!getSessionErr && sessionData?.session) {
            activeSession = sessionData.session;
            activeSessionRef.current = sessionData.session;
          }
        }

        // 4. Guard against unauthenticated direct visits without an invitation session
        if (!activeSession) {
          if (!cancelled) {
            setPageState('NO_SESSION');
            setErrorMsg('No active invitation session found. Please click the invitation link received in your email to accept your invitation.');
          }
          return;
        }

        // 5. Populate initial email from verified session
        const sessionEmail = activeSession.user?.email || '';
        if (sessionEmail && !cancelled) {
          setInvitedEmail(sessionEmail);
        }

        // 6. Resolve authoritative profile and role from PostgreSQL backend
        try {
          const profile = await loadCallerProfile(activeSession);
          if (cancelled) return;

          const resolvedEmail = profile?.email || sessionEmail;
          const resolvedRole = profile?.role || 'USER';
          const resolvedDisplayName = profile?.displayName || profile?.display_name || '';

          setInvitedEmail(resolvedEmail);
          setAssignedRole(resolvedRole);
          if (resolvedDisplayName) {
            setDisplayName((prev) => prev || resolvedDisplayName);
          }

          if (profile?.status === 'ACTIVE') {
            setPageState('ALREADY_ACTIVE');
          } else if (profile?.status === 'SUSPENDED') {
            setPageState('SUSPENDED');
            setErrorMsg('This account is currently suspended. Please contact your system administrator.');
          } else if (profile?.status === 'DEACTIVATED') {
            setPageState('REVOKED');
            setErrorMsg('This invitation has been revoked by an administrator. Please request a new invitation.');
          } else {
            // Status is INVITED — display credential establishment form
            setPageState('FORM');
          }
        } catch (profileErr) {
          if (cancelled) return;
          console.warn('Profile resolution context on accept-invitation:', profileErr);

          if (profileErr.status === 403 && profileErr.details?.status === 'SUSPENDED') {
            setPageState('SUSPENDED');
            setErrorMsg('This account is suspended. Contact your system administrator.');
          } else if (profileErr.status === 403 && profileErr.details?.status === 'DEACTIVATED') {
            setPageState('REVOKED');
            setErrorMsg('This invitation has been revoked. Contact your system administrator.');
          } else {
            // Fallback: If session is valid, allow establishing credentials
            setPageState('FORM');
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Unexpected error initializing accept-invitation:', err);
          if (activeSessionRef.current) {
            setPageState('FORM');
          } else {
            setPageState('INVALID');
            setErrorMsg(err.message || 'Failed to verify invitation session.');
          }
        }
      }
    }

    initInvitation();

    // Safety fallback: if after 2.5s pageState is still VERIFYING, force resolve to FORM or NO_SESSION
    const fallbackTimer = setTimeout(() => {
      if (cancelled) return;
      setPageState((current) => {
        if (current === 'VERIFYING') {
          return activeSessionRef.current ? 'FORM' : 'NO_SESSION';
        }
        return current;
      });
    }, 2500);

    // Listen for Auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (cancelled) return;
      if (newSession && (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'INITIAL_SESSION')) {
        activeSessionRef.current = newSession;
        if (newSession.user?.email) {
          setInvitedEmail(newSession.user.email);
        }
        setPageState((curr) => (curr === 'VERIFYING' || curr === 'NO_SESSION' ? 'FORM' : curr));
      }
    });

    return () => {
      cancelled = true;
      clearTimeout(fallbackTimer);
      subscription?.unsubscribe();
    };
  }, [loadCallerProfile]);

  // Password Submission & Account Activation
  const handleEstablishCredentials = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter your confirmation password.');
      return;
    }

    try {
      setIsLoading(true);

      // Ensure active session is present before updating password
      let { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!currentSession && activeSessionRef.current) {
        const { data: restored, error: restoreErr } = await supabase.auth.setSession({
          access_token: activeSessionRef.current.access_token,
          refresh_token: activeSessionRef.current.refresh_token,
        });
        if (!restoreErr && restored?.session) {
          currentSession = restored.session;
          activeSessionRef.current = restored.session;
        }
      }

      if (!currentSession) {
        throw new Error('Your invitation verification session is missing or expired. Please click the invitation link received in your email again to proceed.');
      }

      // 1. Establish password and preferred display name with Supabase Auth
      const updateData = { password };
      if (displayName && displayName.trim()) {
        updateData.data = { display_name: displayName.trim() };
      }
      const { error: pwdErr } = await supabase.auth.updateUser(updateData);
      if (pwdErr) {
        throw pwdErr;
      }

      // 2. Perform atomic backend account activation (transitions INVITED -> ACTIVE)
      await activateAccount({ displayName: displayName.trim() });

      addToast({
        title: 'Account Activated',
        message: 'Your credentials have been established and your account is now ACTIVE. Welcome to Audit Logger!',
        variant: 'success',
      });

      // 3. Navigate directly to application dashboard
      navigate('/documents', { replace: true });
    } catch (err) {
      console.error('Account activation failed:', err);
      setErrorMsg(err.message || 'Failed to activate account. Please ensure your invitation link is valid.');
    } finally {
      setIsLoading(false);
    }
  };

  // Render: Verifying State
  if (pageState === 'VERIFYING') {
    return (
      <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 bg-light-canvas dark:bg-dark-canvas transition-colors">
        <div className="w-full max-w-md text-center space-y-4">
          <div className="inline-flex p-3 rounded-card bg-brand-midnight text-brand-accent shadow-dark-elevation-1 border border-dark-border">
            <Clock className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-bold text-light-text-primary dark:text-dark-text-primary">
            Verifying Invitation...
          </h2>
          <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary">
            Resolving your security credentials and assigned role context.
          </p>
        </div>
      </div>
    );
  }

  // Render: No Active Session / Direct Navigation without Tokens
  if (pageState === 'NO_SESSION') {
    return (
      <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 bg-light-canvas dark:bg-dark-canvas transition-colors">
        <div className="w-full max-w-md">
          <Card className="shadow-dark-elevation-2">
            <CardHeader className="text-center pb-2">
              <div className="inline-flex p-3 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 text-brand-accent border border-light-border dark:border-dark-border mx-auto mb-2">
                <Mail className="w-7 h-7" />
              </div>
              <CardTitle className="text-xl font-bold text-light-text-primary dark:text-dark-text-primary">
                Invitation Session Required
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-2">
              <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary text-center leading-relaxed">
                To accept an invitation and establish your password, you must access this page by clicking the secure link received in your invitation email.
              </p>
              <div className="p-3 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border text-xs text-light-text-muted dark:text-dark-text-muted">
                If you have not received an invitation email, or if your link has expired, please contact your system administrator.
              </div>
              <Button
                variant="primary"
                onClick={() => navigate('/login', { replace: true })}
                className="w-full"
              >
                Return to Sign In
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Render: Expired Link
  if (pageState === 'EXPIRED') {
    return (
      <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 bg-light-canvas dark:bg-dark-canvas transition-colors">
        <div className="w-full max-w-md">
          <Card className="shadow-dark-elevation-2">
            <CardHeader className="text-center pb-2">
              <div className="inline-flex p-3 rounded-card bg-red-950/40 text-red-400 border border-red-800/50 mx-auto mb-2">
                <Clock className="w-7 h-7" />
              </div>
              <CardTitle className="text-xl font-bold text-light-text-primary dark:text-dark-text-primary">
                Invitation Expired
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-2">
              <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary text-center leading-relaxed">
                {errorMsg || 'This invitation link has expired. Invitation links are valid for a limited period for security purposes.'}
              </p>
              <div className="p-3 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border text-xs text-light-text-muted dark:text-dark-text-muted">
                Please contact your system administrator and request that they resend an invitation email to your address.
              </div>
              <Button
                variant="primary"
                onClick={() => navigate('/login', { replace: true })}
                className="w-full"
              >
                Return to Sign In
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Render: Revoked Invitation
  if (pageState === 'REVOKED') {
    return (
      <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 bg-light-canvas dark:bg-dark-canvas transition-colors">
        <div className="w-full max-w-md">
          <Card className="shadow-dark-elevation-2">
            <CardHeader className="text-center pb-2">
              <div className="inline-flex p-3 rounded-card bg-red-950/40 text-red-400 border border-red-800/50 mx-auto mb-2">
                <XCircle className="w-7 h-7" />
              </div>
              <CardTitle className="text-xl font-bold text-light-text-primary dark:text-dark-text-primary">
                Invitation Revoked
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-2">
              <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary text-center leading-relaxed">
                {errorMsg || 'This invitation has been revoked or deactivated by a system administrator.'}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  logout();
                  navigate('/login', { replace: true });
                }}
                className="w-full"
              >
                Return to Sign In
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Render: Already Active Account
  if (pageState === 'ALREADY_ACTIVE') {
    return (
      <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 bg-light-canvas dark:bg-dark-canvas transition-colors">
        <div className="w-full max-w-md">
          <Card className="shadow-dark-elevation-2">
            <CardHeader className="text-center pb-2">
              <div className="inline-flex p-3 rounded-card bg-emerald-950/40 text-emerald-400 border border-emerald-800/50 mx-auto mb-2">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <CardTitle className="text-xl font-bold text-light-text-primary dark:text-dark-text-primary">
                Account Already Active
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-2">
              <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary text-center leading-relaxed">
                Your account is already active and credentials have been established. You do not need to accept this invitation again.
              </p>
              <Button
                variant="primary"
                onClick={() => navigate('/documents', { replace: true })}
                className="w-full"
              >
                <span>Go to Documents</span>
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Render: Invalid Link
  if (pageState === 'INVALID') {
    return (
      <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 bg-light-canvas dark:bg-dark-canvas transition-colors">
        <div className="w-full max-w-md">
          <Card className="shadow-dark-elevation-2">
            <CardHeader className="text-center pb-2">
              <div className="inline-flex p-3 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 text-brand-accent border border-light-border dark:border-dark-border mx-auto mb-2">
                <AlertCircle className="w-7 h-7" />
              </div>
              <CardTitle className="text-xl font-bold text-light-text-primary dark:text-dark-text-primary">
                Invalid Invitation Link
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-2">
              <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary text-center leading-relaxed">
                {errorMsg || 'The invitation link is invalid or may have already been used.'}
              </p>
              <Button
                variant="primary"
                onClick={() => {
                  logout();
                  navigate('/login', { replace: true });
                }}
                className="w-full"
              >
                Return to Sign In
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Render: Suspended Account
  if (pageState === 'SUSPENDED') {
    return (
      <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 bg-light-canvas dark:bg-dark-canvas transition-colors">
        <div className="w-full max-w-md">
          <Card className="shadow-dark-elevation-2">
            <CardHeader className="text-center pb-2">
              <div className="inline-flex p-3 rounded-card bg-red-950/40 text-red-400 border border-red-800/50 mx-auto mb-2">
                <AlertCircle className="w-7 h-7" />
              </div>
              <CardTitle className="text-xl font-bold text-light-text-primary dark:text-dark-text-primary">
                Account Suspended
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-2">
              <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary text-center leading-relaxed">
                {errorMsg || 'Your account access has been suspended by an administrator.'}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  logout();
                  navigate('/login', { replace: true });
                }}
                className="w-full"
              >
                Return to Sign In
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Render: Acceptance Form (Password Establishment Only — Google sign-in removed)
  return (
    <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 sm:p-6 bg-light-canvas dark:bg-dark-canvas transition-colors">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="inline-flex p-3 rounded-card bg-brand-midnight text-white shadow-dark-elevation-1 mb-3 border border-dark-border">
            <Shield className="w-7 h-7 text-brand-accent" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Welcome to Audit Logger
          </h1>
          <p className="text-xs text-light-text-muted dark:text-dark-text-muted mt-1">
            Your account has been invited. Accept the invitation to complete account setup.
          </p>
        </div>

        {/* Card Form */}
        <Card className="shadow-dark-elevation-2">
          <CardHeader className="pb-3 border-b border-light-border dark:border-dark-border">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-medium text-light-text-primary dark:text-dark-text-primary">
                {invitedEmail || 'operator@organization.com'}
              </span>
              <StatusBadge status={assignedRole} />
            </div>
            <p className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary mt-1">
              {assignedRole === 'AUDITOR'
                ? 'Role: AUDITOR — Access to full immutable audit logs and author-scoped compliance papers.'
                : 'Role: USER — Standard operator access for document authoring and review.'}
            </p>
          </CardHeader>

          <CardContent className="pt-4 pb-6 space-y-5">
            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-btn border border-red-500/40 bg-red-950/20 dark:bg-red-950/40 flex items-start gap-2.5 text-xs text-red-600 dark:text-red-400"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Set Password Form */}
            <form onSubmit={handleEstablishCredentials} className="space-y-4">
              {/* Read-Only Verified Email */}
              <div>
                <Input
                  label="Invited Email Address"
                  type="email"
                  value={invitedEmail}
                  readOnly
                  disabled
                  helperText="Verified recipient identity from invitation record."
                />
              </div>

              {/* Display Name / Preferred Name */}
              <div>
                <Input
                  label="Display Name / Preferred Name"
                  type="text"
                  required
                  placeholder="e.g. Ram"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={isLoading}
                  helperText="Your profile name displayed in the top bar and audit signatures."
                />
              </div>

              {/* New Password */}
              <div className="relative">
                <Input
                  label="New Password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  autoComplete="new-password"
                  helperText="Must be at least 8 characters long."
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-8 text-light-text-muted dark:text-dark-text-muted hover:text-light-text-primary dark:hover:text-dark-text-primary"
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Confirm Password */}
              <div className="relative">
                <Input
                  label="Confirm Password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isLoading}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-8 text-light-text-muted dark:text-dark-text-muted hover:text-light-text-primary dark:hover:text-dark-text-primary"
                  tabIndex={-1}
                  aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Primary Action Button */}
              <Button
                type="submit"
                variant="primary"
                className="w-full mt-2"
                isLoading={isLoading}
              >
                <Lock className="w-4 h-4" />
                <span>Accept Invitation & Create Account</span>
              </Button>
            </form>

            <div className="pt-3 border-t border-light-border dark:border-dark-border text-center">
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/login', { replace: true });
                }}
                className="text-xs text-light-text-muted dark:text-dark-text-muted hover:text-brand-accent transition-colors underline"
              >
                Sign in with a different account
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
