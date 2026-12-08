import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '../api/supabaseClient';
import { apiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { DemoContext } from '../features/demo/DemoContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [authState, setAuthState] = useState('INITIALIZING'); // 'INITIALIZING' | 'ANONYMOUS' | 'AUTHENTICATED' | 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'AUTH_ERROR'
  const [user, setUser] = useState(null); // { id, email, displayName, role, status }
  const [session, setSession] = useState(null);
  const [authError, setAuthError] = useState(null);

  // In-flight promise tracker to de-duplicate concurrent profile loading requests
  const inFlightProfilePromiseRef = useRef(null);
  // Authoritative cached user profile ref to prevent redundant sequential requests
  const loadedUserRef = useRef(null);

  /**
   * Resolves the authoritative caller profile from the Express backend
   * Single-flight architecture: concurrent calls share the pending request.
   * Sequential calls for the same user reuse the verified profile unless force: true is specified.
   */
  const loadCallerProfile = useCallback(async (currentSession, options = {}) => {
    const { force = false } = options;
    const targetUserId = currentSession?.user?.id;

    if (!targetUserId) {
      setUser(null);
      loadedUserRef.current = null;
      setAuthState('ANONYMOUS');
      return null;
    }

    // 1. If not forcing a refresh, return the existing authoritative profile if already loaded
    if (!force && loadedUserRef.current && loadedUserRef.current.id === targetUserId) {
      return loadedUserRef.current;
    }

    // 2. If an identical profile resolution is currently in progress, return the existing promise
    if (inFlightProfilePromiseRef.current) {
      return inFlightProfilePromiseRef.current;
    }

    // 3. Dispatch single-flight HTTP request
    const fetchPromise = (async () => {
      try {
        setAuthError(null);
        const res = await apiClient.get('/auth/me');
        if (res && res.user) {
          loadedUserRef.current = res.user;
          setUser(res.user);
          setAuthState(res.user.status === 'ACTIVE' ? 'ACTIVE' : res.user.status);
          return res.user;
        }
        throw new Error('User profile could not be resolved');
      } catch (err) {
        loadedUserRef.current = null;
        if (err instanceof ApiError && err.status === 403) {
          // Handle unactivated or suspended account states
          const isInvited =
            err.details?.status === 'INVITED' ||
            (typeof err.message === 'string' && err.message.toLowerCase().includes('invitation pending activation')) ||
            (typeof err.details?.message === 'string' && err.details.message.toLowerCase().includes('invitation pending activation'));

          if (isInvited) {
            const resolvedEmail = err.details?.email || currentSession?.user?.email || null;
            const partialUser = {
              id: currentSession?.user?.id,
              email: resolvedEmail,
              status: 'INVITED',
              role: err.details?.role || 'USER',
              displayName: err.details?.displayName || currentSession?.user?.user_metadata?.display_name || resolvedEmail?.split('@')[0],
            };
            loadedUserRef.current = partialUser;
            setUser(partialUser);
            setAuthState('INVITED');
            return partialUser;
          }

          const status = err.details?.status;
          if (status === 'DEACTIVATED') {
            const partialUser = {
              id: currentSession?.user?.id,
              email: currentSession?.user?.email,
              status: 'DEACTIVATED',
              role: err.details?.role || 'USER',
            };
            loadedUserRef.current = partialUser;
            setUser(partialUser);
            setAuthState('DEACTIVATED');
            return partialUser;
          }
          if (status === 'SUSPENDED') {
            const partialUser = { id: currentSession?.user?.id, status: 'SUSPENDED' };
            loadedUserRef.current = partialUser;
            setUser(partialUser);
            setAuthState('SUSPENDED');
            return partialUser;
          }
        }

        console.error('Failed to load user profile context:', err);
        setAuthError(err.message || 'Failed to verify account authorization');
        setAuthState('AUTH_ERROR');
        throw err;
      } finally {
        inFlightProfilePromiseRef.current = null;
      }
    })();

    inFlightProfilePromiseRef.current = fetchPromise;
    return await fetchPromise;
  }, []);

  // Initialize session and listen to Supabase Auth state events
  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (mounted) {
          if (data?.session) {
            setSession(data.session);
            await loadCallerProfile(data.session).catch(() => {});
          } else {
            setAuthState('ANONYMOUS');
            setUser(null);
          }
        }
      } catch (err) {
        if (mounted) {
          console.error('Session initialization error:', err);
          setAuthState('ANONYMOUS');
        }
      }
    }

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (!mounted) return;

      setSession(newSession);

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        if (newSession) {
          await loadCallerProfile(newSession).catch(() => {});
        }
      } else if (event === 'SIGNED_OUT') {
        loadedUserRef.current = null;
        inFlightProfilePromiseRef.current = null;
        setUser(null);
        setAuthState('ANONYMOUS');
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadCallerProfile]);

  /**
   * Sign in with email and password, with optional preferred display name update
   */
  const login = async (email, password, preferredDisplayName = null) => {
    setAuthError(null);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw error;
    }

    setSession(data.session);

    // If preferredDisplayName was provided, update profile display name
    if (preferredDisplayName && preferredDisplayName.trim()) {
      try {
        await apiClient.patch('/auth/me', { displayName: preferredDisplayName.trim() });
      } catch (profileErr) {
        console.warn('Could not update preferred display name on login:', profileErr);
      }
    }

    return await loadCallerProfile(data.session, { force: true });
  };

  /**
   * Register a new user with email and password, assigning default USER role
   */
  const signup = async (email, password, preferredDisplayName = null) => {
    setAuthError(null);
    const trimmedEmail = email ? email.toLowerCase().trim() : '';
    const resolvedDisplayName =
      preferredDisplayName && preferredDisplayName.trim()
        ? preferredDisplayName.trim()
        : trimmedEmail.split('@')[0];

    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: {
        data: {
          display_name: resolvedDisplayName,
        },
      },
    });

    if (error) {
      setAuthError(error.message);
      throw error;
    }

    // In Supabase Auth, when email confirmation is active and the email is already registered,
    // signUp returns a user with empty identities instead of an explicit error
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      const existsErr = new Error('An account with this email already exists. Please log in instead.');
      setAuthError(existsErr.message);
      throw existsErr;
    }

    if (data?.session) {
      setSession(data.session);
      if (resolvedDisplayName) {
        try {
          await apiClient.patch('/auth/me', { displayName: resolvedDisplayName });
        } catch (profileErr) {
          console.warn('Could not update profile display name on signup:', profileErr);
        }
      }
      return await loadCallerProfile(data.session, { force: true });
    }

    return {
      user: data?.user || null,
      session: null,
      requiresEmailConfirmation: true,
    };
  };

  /**
   * Initiate Google OAuth flow via Supabase Auth
   */
  const loginWithGoogle = async (customRedirect) => {
    setAuthError(null);
    const redirectUri = customRedirect || `${window.location.origin}/auth/callback`;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUri,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (error) {
      setAuthError(error.message);
      throw error;
    }

    return data;
  };

  /**
   * Activate invited account upon email confirmation with optional display name
   */
  const activateAccount = async (options = {}) => {
    const { displayName } = options;
    const res = await apiClient.post('/auth/activate', {
      displayName: displayName && displayName.trim() ? displayName.trim() : undefined,
    });
    if (res?.status === 'ACTIVE' || res?.success) {
      const { data } = await supabase.auth.getSession();
      return await loadCallerProfile(data.session, { force: true });
    }
    return res;
  };

  /**
   * Update current user's display name
   */
  const updateDisplayName = async (newDisplayName) => {
    const res = await apiClient.patch('/auth/me', { displayName: newDisplayName });
    if (res && res.user) {
      loadedUserRef.current = res.user;
      setUser(res.user);
    }
    return res?.user;
  };

  /**
   * Sign out and clear active session
   */
  const logout = async () => {
    try {
      await supabase.auth.signOut();
    } finally {
      loadedUserRef.current = null;
      inFlightProfilePromiseRef.current = null;
      setUser(null);
      setSession(null);
      setAuthState('ANONYMOUS');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        authState,
        user,
        session,
        authError,
        isAuthenticated: authState === 'ACTIVE',
        isInvited: authState === 'INVITED',
        isSuspended: authState === 'SUSPENDED',
        isLoading: authState === 'INITIALIZING',
        role: user?.role || null,
        login,
        signup,
        register: signup,
        loginWithGoogle,
        logout,
        activateAccount,
        updateDisplayName,
        loadCallerProfile: (currentSession, options) => loadCallerProfile(currentSession || session, options),
        refreshProfile: () => loadCallerProfile(session, { force: true }),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const demo = useContext(DemoContext);
  const context = useContext(AuthContext);

  if (demo?.isDemoMode) {
    return {
      authState: 'ACTIVE',
      user: demo.demoUser,
      session: { access_token: 'demo-token' },
      authError: null,
      isAuthenticated: true,
      isInvited: false,
      isSuspended: false,
      isLoading: false,
      role: demo.demoRole,
      login: async () => demo.demoUser,
      signup: async () => ({ user: demo.demoUser }),
      register: async () => ({ user: demo.demoUser }),
      loginWithGoogle: async () => {},
      logout: demo.exitDemo,
      activateAccount: async () => demo.demoUser,
      updateDisplayName: async () => demo.demoUser,
      loadCallerProfile: async () => demo.demoUser,
      refreshProfile: async () => demo.demoUser,
    };
  }

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
