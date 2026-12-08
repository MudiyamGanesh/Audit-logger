import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { apiClient } from '../api/client';
import { DemoContext } from '../features/demo/DemoContext';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user, role, authState } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Fetch actual notifications from the backend API
  const fetchNotifications = useCallback(async () => {
    if (authState !== 'AUTHENTICATED' || !user?.id) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    try {
      setIsLoading(true);
      const res = await apiClient.get('/api/v1/notifications?limit=30');
      const data = res?.data || res;
      if (data?.notifications) {
        setNotifications(data.notifications);
        setUnreadCount(data.pagination?.unreadCount ?? data.notifications.filter((n) => !n.read).length);
      }
    } catch (err) {
      // Retain existing state on transient network failures
      console.warn('Failed to fetch real-time notifications', err);
    } finally {
      setIsLoading(false);
    }
  }, [authState, user?.id]);

  // Initial load and periodic refresh (30s)
  useEffect(() => {
    fetchNotifications();

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    }, 30000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchNotifications]);

  // Mark an individual notification as read
  const markAsRead = useCallback(async (notificationId) => {
    if (!notificationId) return;

    // Optimistically update UI
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await apiClient.patch(`/api/v1/notifications/${encodeURIComponent(notificationId)}/read`);
    } catch (err) {
      console.warn('Failed to mark notification as read on server', err);
      // Re-fetch to reconcile state
      fetchNotifications();
    }
  }, [fetchNotifications]);

  // Mark all notifications as read
  const markAllAsRead = useCallback(async () => {
    // Optimistically mark all as read in UI
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);

    try {
      await apiClient.post('/api/v1/notifications/read-all');
    } catch (err) {
      console.warn('Failed to mark all notifications as read on server', err);
      fetchNotifications();
    }
  }, [fetchNotifications]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      isLoading,
      markAsRead,
      markAllAsRead,
      refreshNotifications: fetchNotifications,
    }),
    [notifications, unreadCount, isLoading, markAsRead, markAllAsRead, fetchNotifications]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const demo = useContext(DemoContext);
  const ctx = useContext(NotificationContext);
  if (demo?.isDemoMode) {
    const unreadCount = demo.notifications.filter((n) => !n.read).length;
    return {
      notifications: demo.notifications,
      unreadCount,
      isLoading: false,
      markAsRead: demo.markDemoNotificationRead,
      markAllAsRead: demo.markAllDemoNotificationsRead,
      refreshNotifications: () => {},
    };
  }
  if (!ctx) {
    return {
      notifications: [],
      unreadCount: 0,
      isLoading: false,
      markAsRead: () => {},
      markAllAsRead: () => {},
      refreshNotifications: () => {},
    };
  }
  return ctx;
}
