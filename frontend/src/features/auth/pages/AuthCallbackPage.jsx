import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../../api/supabaseClient';
import { useAuth } from '../../../context/AuthContext';
import { Shield, AlertCircle, RefreshCw, ArrowRight } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { Card, CardContent } from '../../../components/common/Card';

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const { authState, user, authError, loadCallerProfile, refreshProfile } = useAuth();
  const [errorMessage, setErrorMessage] = useState(null);
  const [statusText, setStatusText] = useState('Verifying credentials with identity provider...');

  const hasNavigatedRef = useRef(false);
  const isResolvingRef = useRef(false);

  // 1. Check for OAuth provider errors in URL query or hash fragment on initial mount
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(
        window.location.hash.startsWith('#')
          ? window.location.hash.substring(1)
          : window.location.hash
      );

      const errorDesc =
        hashParams.get('error_description') ||
        urlParams.get('error_description') ||
        hashParams.get('error') ||
        urlParams.get('error');

      if (errorDesc) {
        setErrorMessage(decodeURIComponent(errorDesc.replace(/\+/g, ' ')));
      }
    } catch (err) {
      console.error('Failed to parse callback URL parameters:', err);
    }
  }, []);

  // 2. Reactive navigation based on authoritative profile state from AuthContext
  useEffect(() => {
    if (hasNavigatedRef.current || errorMessage) return;

    if (authError) {
      setErrorMessage(authError);
      return;
    }

    const currentStatus = user?.status || (authState !== 'INITIALIZING' && authState !== 'ANONYMOUS' && authState !== 'AUTH_ERROR' ? authState : null);

    if (currentStatus) {
      hasNavigatedRef.current = true;

      if (currentStatus === 'INVITED') {
        navigate('/auth/accept-invitation', { replace: true });
      } else if (currentStatus === 'SUSPENDED') {
        navigate('/suspended', { replace: true });
      } else if (currentStatus === 'ACTIVE') {
        const redirectPath = sessionStorage.getItem('oauth_redirect_path') || '/documents';
        sessionStorage.removeItem('oauth_redirect_path');
        navigate(redirectPath, { replace: true });
      }
    }
  }, [authState, user, authError, errorMessage, navigate]);

  // 3. Proactive session resolution fallback & timeout guard
  useEffect(() => {
    if (hasNavigatedRef.current || errorMessage) return;

    let mounted = true;

    async function ensureSessionResolved() {
      if (isResolvingRef.current || user) return;
      isResolvingRef.current = true;

      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (data?.session && !user) {
          if (mounted) {
            setStatusText('Resolving authoritative operator profile...');
          }
          const profileResolver = typeof loadCallerProfile === 'function' ? loadCallerProfile : refreshProfile;
          if (typeof profileResolver === 'function') {
            await profileResolver(data.session);
          }
        }
      } catch (err) {
        if (mounted && !hasNavigatedRef.current) {
          setErrorMessage(err.message || 'Failed to resolve authenticated operator profile.');
        }
      } finally {
        isResolvingRef.current = false;
      }
    }

    // Small delay to let AuthContext's onAuthStateChange initialize without contention
    const timer = setTimeout(ensureSessionResolved, 250);

    // Timeout guard: 10 seconds
    const timeout = setTimeout(() => {
      if (mounted && !hasNavigatedRef.current && !user && (authState === 'INITIALIZING' || authState === 'ANONYMOUS')) {
        setErrorMessage('Authentication verification timed out. Please return to sign in.');
      }
    }, 10000);

    return () => {
      mounted = false;
      clearTimeout(timer);
      clearTimeout(timeout);
    };
  }, [authState, user, loadCallerProfile, refreshProfile, errorMessage]);

  return (
    <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 bg-light-canvas dark:bg-dark-canvas transition-colors">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex p-3 rounded-card bg-brand-midnight text-white shadow-dark-elevation-1 mb-3 border border-dark-border">
            <Shield className="w-7 h-7 text-brand-accent" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Security Verification
          </h1>
          <p className="text-xs text-light-text-muted dark:text-dark-text-muted mt-1 font-mono">
            Audit Logger Authentication Service
          </p>
        </div>

        <Card className="shadow-dark-elevation-2">
          <CardContent className="pt-6 pb-6">
            {errorMessage ? (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="p-3.5 rounded-btn border border-slate-400 dark:border-dark-border bg-light-surface-2 dark:bg-dark-surface-3 flex items-start gap-3 text-xs text-light-text-primary dark:text-dark-text-primary animate-in fade-in"
                >
                  <AlertCircle className="w-5 h-5 text-brand-accent shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-semibold block">Authentication Failure</span>
                    <span className="leading-relaxed block text-light-text-secondary dark:text-dark-text-secondary">
                      {errorMessage}
                    </span>
                  </div>
                </div>

                <Button
                  variant="primary"
                  onClick={() => navigate('/login', { replace: true })}
                  className="w-full"
                >
                  <span>Return to Sign In</span>
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-6 text-center space-y-4">
                <RefreshCw className="w-8 h-8 text-brand-accent animate-spin" />
                <div className="space-y-1">
                  <span className="font-mono text-xs uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    OAuth Handshake in Progress
                  </span>
                  <p className="text-xs text-light-text-primary dark:text-dark-text-primary font-medium">
                    {statusText}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}