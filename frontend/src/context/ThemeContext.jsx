import React, { createContext, useContext, useEffect, useLayoutEffect, useState, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { supabase } from '../api/supabaseClient';
import {
  DEFAULT_THEME,
  getSystemPreference,
  getThemeStorageKey,
  resolveUserTheme,
  resolveEffectiveDocumentTheme,
  applyThemeToDocument,
} from './themeUtils';

export { getThemeStorageKey, resolveUserTheme, resolveEffectiveDocumentTheme };

const ThemeContext = createContext({
  theme: 'dark',
  toggleTheme: () => {},
  setTheme: () => {},
});

function useOptionalPathname() {
  try {
    const location = useLocation();
    return location?.pathname || '/';
  } catch {
    return typeof window !== 'undefined' ? window.location.pathname : '/';
  }
}

export function ThemeProvider({ children }) {
  let authContext = null;
  try {
    authContext = useAuth();
  } catch {
    // ThemeProvider used outside AuthProvider (e.g. isolated unit testing)
    authContext = null;
  }

  const pathname = useOptionalPathname();
  const user = authContext?.user || null;
  const userId = user?.id || null;
  const metadataTheme = user?.user_metadata?.theme || user?.metadata?.theme || null;

  // Initialize theme based on current user / anonymous state
  const [theme, setThemeState] = useState(() => {
    const initialTheme = resolveUserTheme(userId, metadataTheme);
    applyThemeToDocument(resolveEffectiveDocumentTheme(initialTheme, pathname));
    return initialTheme;
  });

  const activeUserIdRef = useRef(userId);
  const activePathnameRef = useRef(pathname);
  activePathnameRef.current = pathname;

  // Synchronize when authenticated user changes (Login, Logout, Switch User)
  useEffect(() => {
    activeUserIdRef.current = userId;
    const targetTheme = resolveUserTheme(userId, metadataTheme);
    setThemeState(targetTheme);
    applyThemeToDocument(resolveEffectiveDocumentTheme(targetTheme, activePathnameRef.current));
  }, [userId, metadataTheme]);

  // Synchronously enforce route-level theme rules (e.g. Login page always light) without mutating saved user theme
  useLayoutEffect(() => {
    applyThemeToDocument(resolveEffectiveDocumentTheme(theme, pathname));
  }, [theme, pathname]);

  // Listen to OS preference changes only when neither user nor anon has an explicit stored preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => {
      const currentKey = getThemeStorageKey(activeUserIdRef.current);
      try {
        if (!localStorage.getItem(currentKey)) {
          const sysTheme = e.matches ? 'dark' : 'light';
          setThemeState(sysTheme);
          applyThemeToDocument(resolveEffectiveDocumentTheme(sysTheme, activePathnameRef.current));
        }
      } catch {
        // Ignore
      }
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const setTheme = useCallback((newTheme) => {
    if (newTheme !== 'dark' && newTheme !== 'light') return;

    setThemeState(newTheme);
    applyThemeToDocument(resolveEffectiveDocumentTheme(newTheme, activePathnameRef.current));

    const currentUserId = activeUserIdRef.current;
    const storageKey = getThemeStorageKey(currentUserId);

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(storageKey, newTheme);
      }
    } catch {
      // Ignore storage errors
    }

    // Persist per-user preference to cloud metadata if user is logged in
    if (currentUserId && supabase?.auth?.updateUser) {
      supabase.auth.updateUser({
        data: { theme: newTheme }
      }).catch((err) => {
        console.warn('Could not persist theme preference to Supabase user metadata:', err);
      });
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const nextTheme = prev === 'dark' ? 'light' : 'dark';
      setTheme(nextTheme);
      return nextTheme;
    });
  }, [setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

