import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { supabase } from '../../../api/supabaseClient';
import { UserCheck, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { Input } from '../../../components/common/Input';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { useToast } from '../../../context/ToastContext';

export function ActivationPendingPage() {
  const { user, activateAccount, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // If account is already active, redirect immediately to documents
  React.useEffect(() => {
    if (user?.status === 'ACTIVE') {
      navigate('/documents', { replace: true });
    }
  }, [user?.status, navigate]);

  const handleActivate = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    try {
      setIsLoading(true);

      // 1. Update password in Supabase Auth
      const { error: pwdErr } = await supabase.auth.updateUser({ password });
      if (pwdErr) {
        throw pwdErr;
      }

      // 2. Dispatch atomic profile activation to backend
      await activateAccount();

      showToast({
        type: 'success',
        message: 'Account successfully activated! Welcome to Audit Logger.',
      });

      navigate('/documents', { replace: true });
    } catch (err) {
      console.error('Account activation failed:', err);
      setErrorMsg(err.message || 'Failed to activate account. Ensure your invitation link is valid.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 sm:p-6 bg-light-canvas dark:bg-dark-canvas transition-colors">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex p-3 rounded-card bg-light-surface-2 dark:bg-dark-surface-3 text-brand-accent shadow-dark-elevation-1 mb-3 border border-light-border dark:border-dark-border">
            <UserCheck className="w-7 h-7" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Complete Account Activation
          </h1>
          <p className="text-xs text-light-text-muted dark:text-dark-text-muted mt-1">
            Welcome, <span className="font-mono text-brand-accent">{user?.email || 'Operator'}</span>
          </p>
        </div>

        <Card className="shadow-dark-elevation-2">
          <CardHeader className="pb-3 border-b-0">
            <CardTitle className="text-sm font-semibold">
              Set Your Password to Activate Account
            </CardTitle>
          </CardHeader>
          <CardContent>
            {errorMsg && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-btn border border-slate-400 dark:border-dark-border bg-light-surface-2 dark:bg-dark-surface-3 flex items-start gap-2.5 text-xs text-light-text-primary dark:text-dark-text-primary"
              >
                <AlertCircle className="w-4 h-4 text-brand-accent shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleActivate} className="space-y-4">
              <Input
                label="New password"
                id="activate-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                disabled={isLoading}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="p-1 text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <Input
                label="Confirm password"
                id="activate-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                disabled={isLoading}
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                className="w-full mt-2"
              >
                Activate Account
              </Button>
            </form>

            <div className="mt-5 pt-4 border-t border-light-border dark:border-dark-border flex justify-between items-center text-xs">
              <span className="text-light-text-muted dark:text-dark-text-muted">Need a different account?</span>
              <button
                onClick={logout}
                className="font-medium text-brand-accent hover:underline focus:outline-none"
              >
                Sign Out
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
