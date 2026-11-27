export const DEFAULT_THEME = 'dark';
export const FORCE_LIGHT_PATHS = ['/login', '/signin', '/signup', '/register'];

/**
 * Checks whether the given route path must always render in light mode
 */
export function isForceLightRoute(pathname) {
  if (!pathname || typeof pathname !== 'string') return false;
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return FORCE_LIGHT_PATHS.includes(normalized);
}

/**
 * Resolves the effective theme applied to the document root without mutating the user's saved preference
 */
export function resolveEffectiveDocumentTheme(userTheme, pathname) {
  if (isForceLightRoute(pathname)) {
    return 'light';
  }
  return userTheme === 'light' ? 'light' : DEFAULT_THEME;
}

/**
 * Resolves system color scheme preference
 */
export function getSystemPreference() {
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return DEFAULT_THEME;
}

export function getStorage() {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  if (typeof localStorage !== 'undefined') {
    return localStorage;
  }
  return null;
}

/**
 * Resolves storage key scoped by user ID
 */
export function getThemeStorageKey(userId) {
  return userId ? `auditlogger_theme_${userId}` : 'auditlogger_theme_anon';
}

/**
 * Safely resolves saved theme preference for a specific user ID or metadata
 */
export function resolveUserTheme(userId, metadataTheme) {
  if (metadataTheme === 'dark' || metadataTheme === 'light') {
    return metadataTheme;
  }
  const key = getThemeStorageKey(userId);
  const storage = getStorage();
  try {
    if (storage) {
      const saved = storage.getItem(key);
      if (saved === 'dark' || saved === 'light') {
        return saved;
      }
      // Backward compatibility check for legacy global key if user has no scoped key
      if (!userId) {
        const legacy = storage.getItem('auditlogger_theme');
        if (legacy === 'dark' || legacy === 'light') {
          return legacy;
        }
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return getSystemPreference();
}

/**
 * Applies dark/light class to root document element
 */
export function applyThemeToDocument(targetTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (targetTheme === 'dark') {
    root.classList.add('dark');
    root.classList.remove('light');
  } else {
    root.classList.add('light');
    root.classList.remove('dark');
  }
}
