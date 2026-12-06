import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import {
  getThemeStorageKey,
  resolveUserTheme,
  isForceLightRoute,
  resolveEffectiveDocumentTheme,
} from './themeUtils.js';

describe('Theme Context: User-Scoped Isolation & Persistence', () => {
  // Mock localStorage in Node.js test environment
  const mockStorage = new Map();
  global.localStorage = {
    getItem: (key) => mockStorage.get(key) || null,
    setItem: (key, val) => mockStorage.set(key, String(val)),
    removeItem: (key) => mockStorage.delete(key),
    clear: () => mockStorage.clear(),
  };

  beforeEach(() => {
    mockStorage.clear();
  });

  describe('Storage Key Resolution', () => {
    it('scopes storage key to user ID when user is authenticated', () => {
      const key = getThemeStorageKey('user-uuid-1234');
      assert.strictEqual(key, 'auditlogger_theme_user-uuid-1234');
    });

    it('uses anonymous storage key when no user ID is provided', () => {
      assert.strictEqual(getThemeStorageKey(null), 'auditlogger_theme_anon');
      assert.strictEqual(getThemeStorageKey(undefined), 'auditlogger_theme_anon');
      assert.strictEqual(getThemeStorageKey(''), 'auditlogger_theme_anon');
    });
  });

  describe('User-Scoped Theme Resolution', () => {
    it('prioritizes cloud user metadata theme over local storage', () => {
      mockStorage.set('auditlogger_theme_user-1', 'dark');
      const resolved = resolveUserTheme('user-1', 'light');
      assert.strictEqual(resolved, 'light');
    });

    it('falls back to user-scoped localStorage when metadata theme is absent', () => {
      mockStorage.set('auditlogger_theme_user-1', 'light');
      const resolved = resolveUserTheme('user-1', null);
      assert.strictEqual(resolved, 'light');
    });

    it('strictly isolates User A theme from User B theme', () => {
      // User A prefers light mode
      mockStorage.set('auditlogger_theme_user-A', 'light');
      // User B prefers dark mode
      mockStorage.set('auditlogger_theme_user-B', 'dark');

      const userATheme = resolveUserTheme('user-A', null);
      const userBTheme = resolveUserTheme('user-B', null);

      assert.strictEqual(userATheme, 'light');
      assert.strictEqual(userBTheme, 'dark');

      // Modifying User A does NOT affect User B
      mockStorage.set('auditlogger_theme_user-A', 'dark');
      mockStorage.set('auditlogger_theme_user-B', 'light');

      assert.strictEqual(resolveUserTheme('user-A', null), 'dark');
      assert.strictEqual(resolveUserTheme('user-B', null), 'light');
    });

    it('ensures logging out does not leak User A theme to anonymous session', () => {
      mockStorage.set('auditlogger_theme_user-A', 'light');
      mockStorage.set('auditlogger_theme_anon', 'dark');

      const loggedInTheme = resolveUserTheme('user-A', null);
      const loggedOutTheme = resolveUserTheme(null, null);

      assert.strictEqual(loggedInTheme, 'light');
      assert.strictEqual(loggedOutTheme, 'dark');
    });

    it('defaults safely to dark theme when no preference is saved', () => {
      const resolved = resolveUserTheme('new-user-no-pref', null);
      assert.strictEqual(resolved, 'dark');
    });
  });

  describe('Force-Light Route Enforcement (Login Page)', () => {
    it('identifies login routes requiring forced light mode', () => {
      assert.strictEqual(isForceLightRoute('/login'), true);
      assert.strictEqual(isForceLightRoute('/login/'), true);
      assert.strictEqual(isForceLightRoute('/signin'), true);
      assert.strictEqual(isForceLightRoute('/signup'), true);
      assert.strictEqual(isForceLightRoute('/register'), true);
      assert.strictEqual(isForceLightRoute('/dashboard'), false);
      assert.strictEqual(isForceLightRoute('/documents'), false);
    });

    it('forces light mode on /login even when active or anonymous theme is dark', () => {
      assert.strictEqual(resolveEffectiveDocumentTheme('dark', '/login'), 'light');
      assert.strictEqual(resolveEffectiveDocumentTheme('dark', '/signin'), 'light');
      assert.strictEqual(resolveEffectiveDocumentTheme('light', '/login'), 'light');
    });

    it('preserves user dark preference on non-login routes', () => {
      assert.strictEqual(resolveEffectiveDocumentTheme('dark', '/dashboard'), 'dark');
      assert.strictEqual(resolveEffectiveDocumentTheme('dark', '/documents'), 'dark');
      assert.strictEqual(resolveEffectiveDocumentTheme('light', '/dashboard'), 'light');
    });
  });
});
