const fs = require('fs');
const path = require('path');
const { getServiceRoleClient } = require('../config/supabase');
const { InternalServerError, NotFoundError, ForbiddenError } = require('../utils/errors');
const { logger } = require('../utils/logger');

// Event priority scale (lower number = higher priority)
const PRIORITY_LEVELS = {
  CRITICAL_SECURITY: 1,
  INVESTIGATION_FAILURE: 2,
  INVESTIGATION_COMPLETED: 3,
  INCIDENT_STATUS_CHANGE: 4,
  HIGH_ANOMALY: 5,
  INCIDENT_MANAGEMENT: 6,
  SYSTEM_INFO: 7
};

class NotificationService {
  constructor({
    serviceClientFactory = getServiceRoleClient,
    storagePath = path.resolve(__dirname, '../../data/notification_reads.json')
  } = {}) {
    this.serviceClientFactory = serviceClientFactory;
    this.storagePath = storagePath;
    this.systemEvents = []; // Memory buffer for explicit system alerts
    this.userReadState = new Map(); // userId -> { readIds: Set<string>, allReadBefore: string | null }
    this._loadReadStateFromDisk();
  }

  _loadReadStateFromDisk() {
    try {
      if (fs.existsSync(this.storagePath)) {
        const raw = fs.readFileSync(this.storagePath, 'utf8');
        const parsed = JSON.parse(raw);
        for (const [userId, state] of Object.entries(parsed)) {
          this.userReadState.set(userId, {
            readIds: new Set(state.readIds || []),
            allReadBefore: state.allReadBefore || null
          });
        }
      }
    } catch (err) {
      logger.warn('Could not read notification read state file, using in-memory store', { error: err.message });
    }
  }

  _saveReadStateToDisk() {
    try {
      const dir = path.dirname(this.storagePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const serializable = {};
      for (const [userId, state] of this.userReadState.entries()) {
        serializable[userId] = {
          readIds: Array.from(state.readIds),
          allReadBefore: state.allReadBefore
        };
      }
      fs.writeFileSync(this.storagePath, JSON.stringify(serializable, null, 2), 'utf8');
    } catch (err) {
      logger.warn('Could not persist notification read state to disk', { error: err.message });
    }
  }

  _getUserState(userId) {
    if (!this.userReadState.has(userId)) {
      this.userReadState.set(userId, {
        readIds: new Set(),
        allReadBefore: null
      });
    }
    return this.userReadState.get(userId);
  }

  /**
   * Formats relative time (e.g., "2m ago", "1h ago")
   */
  _formatRelativeTime(isoString) {
    if (!isoString) return 'Just now';
    try {
      const d = new Date(isoString);
      const now = new Date();
      const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
      if (diffSec < 60) return 'Just now';
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
      if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
      return `${Math.floor(diffSec / 86400)}d ago`;
    } catch {
      return 'Just now';
    }
  }

  /**
   * Gathers all authoritative security and system events from live database tables.
   */
  async _gatherAuthoritativeEvents(client) {
    const events = [];

    try {
      // 1. Incidents
      const { data: incidents, error: incErr } = await client
        .from('incidents')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (incErr) {
        logger.warn('Failed to query incidents for notifications', { error: incErr.message });
      } else if (incidents && incidents.length > 0) {
        for (const inc of incidents) {
          if (inc.severity === 'CRITICAL') {
            events.push({
              id: `notif:incident:critical:${inc.id}`,
              title: 'Critical incident detected',
              message: inc.title || 'A new critical security incident requires review.',
              category: 'CRITICAL_SECURITY',
              severity: 'CRITICAL',
              timestamp: inc.created_at,
              actionPath: '/incidents',
              resourceType: 'INCIDENT',
              resourceId: inc.id,
              priority: PRIORITY_LEVELS.CRITICAL_SECURITY,
              user: 'Security System',
              avatarUrl: null,
              assignedTo: inc.assigned_to
            });
          } else {
            events.push({
              id: `notif:incident:created:${inc.id}`,
              title: 'Security incident reported',
              message: inc.title || 'A new security incident requires review.',
              category: 'INCIDENT_MANAGEMENT',
              severity: inc.severity || 'HIGH',
              timestamp: inc.created_at,
              actionPath: '/incidents',
              resourceType: 'INCIDENT',
              resourceId: inc.id,
              priority: PRIORITY_LEVELS.INCIDENT_MANAGEMENT,
              user: 'Security System',
              avatarUrl: null,
              assignedTo: inc.assigned_to
            });
          }
        }
      }

      // 2. Incident Status History (escalations & meaningful status changes)
      const { data: statusHistory, error: statErr } = await client
        .from('incident_status_history')
        .select('*')
        .order('changed_at', { ascending: false })
        .limit(30);

      if (statErr) {
        logger.warn('Failed to query incident status history for notifications', { error: statErr.message });
      } else if (statusHistory && statusHistory.length > 0) {
        for (const stat of statusHistory) {
          if (['IN_INVESTIGATION', 'CONTAINED', 'RESOLVED', 'CLOSED'].includes(stat.new_status)) {
            const isResolved = stat.new_status === 'RESOLVED' || stat.new_status === 'CLOSED';
            events.push({
              id: `notif:incident:status:${stat.id}`,
              title: `Incident ${stat.new_status.replace('_', ' ').toLowerCase()}`,
              message: stat.reason || `Incident status transitioned from ${stat.previous_status || 'OPEN'} to ${stat.new_status}.`,
              category: 'INCIDENT_MANAGEMENT',
              severity: isResolved ? 'INFO' : 'MEDIUM',
              timestamp: stat.changed_at,
              actionPath: '/incidents',
              resourceType: 'INCIDENT',
              resourceId: stat.incident_id,
              priority: PRIORITY_LEVELS.INCIDENT_STATUS_CHANGE,
              user: 'Incident Manager',
              avatarUrl: null,
              assignedTo: null
            });
          }
        }
      }

      // 3. Investigation Runs
      const { data: runs, error: runErr } = await client
        .from('investigation_runs')
        .select('*')
        .order('started_at', { ascending: false })
        .limit(30);

      if (runErr) {
        logger.warn('Failed to query investigation runs for notifications', { error: runErr.message });
      } else if (runs && runs.length > 0) {
        for (const run of runs) {
          if (run.status === 'FAILED') {
            events.push({
              id: `notif:investigation:failed:${run.id}`,
              title: 'Investigation failed',
              message: run.error_details?.message || 'Investigation workflow failed. Attention required.',
              category: 'INVESTIGATION',
              severity: 'HIGH',
              timestamp: run.ended_at || run.started_at,
              actionPath: '/incidents',
              resourceType: 'INVESTIGATION',
              resourceId: run.id,
              priority: PRIORITY_LEVELS.INVESTIGATION_FAILURE,
              user: 'AI Forensics',
              avatarUrl: null,
              assignedTo: null
            });
          } else if (run.status === 'COMPLETED') {
            events.push({
              id: `notif:investigation:completed:${run.id}`,
              title: 'Investigation completed',
              message: 'Multi-stage LangGraph investigation report is ready for review.',
              category: 'INVESTIGATION',
              severity: 'INFO',
              timestamp: run.ended_at || run.started_at,
              actionPath: '/incidents',
              resourceType: 'INVESTIGATION',
              resourceId: run.id,
              priority: PRIORITY_LEVELS.INVESTIGATION_COMPLETED,
              user: 'AI Forensics',
              avatarUrl: null,
              assignedTo: null
            });
          }
        }
      }

      // 4. Anomaly Detections (High-confidence or high severity)
      const { data: anomalies, error: anomErr } = await client
        .from('anomaly_detections')
        .select('*')
        .order('detected_at', { ascending: false })
        .limit(30);

      if (anomErr) {
        logger.warn('Failed to query anomaly detections for notifications', { error: anomErr.message });
      } else if (anomalies && anomalies.length > 0) {
        for (const anom of anomalies) {
          const score = typeof anom.anomaly_score === 'number' ? anom.anomaly_score : 0;
          if (anom.severity === 'CRITICAL' || anom.severity === 'HIGH' || score >= 0.8) {
            events.push({
              id: `notif:anomaly:detected:${anom.id}`,
              title: 'High-confidence anomaly',
              message: `Anomaly score: ${score.toFixed(3)} (${anom.severity || 'HIGH'}). Investigation recommended.`,
              category: 'CRITICAL_SECURITY',
              severity: anom.severity || 'HIGH',
              timestamp: anom.detected_at,
              actionPath: '/incidents',
              resourceType: 'ANOMALY',
              resourceId: anom.id,
              priority: anom.severity === 'CRITICAL' ? PRIORITY_LEVELS.CRITICAL_SECURITY : PRIORITY_LEVELS.HIGH_ANOMALY,
              user: 'Anomaly Detector',
              avatarUrl: null,
              assignedTo: null
            });
          }
        }
      }

      // 5. System Events buffer
      for (const sysEv of this.systemEvents) {
        events.push(sysEv);
      }
    } catch (err) {
      logger.error('Unexpected error gathering authoritative notification events', { error: err.message });
    }

    return events;
  }

  /**
   * Retrieves notifications tailored to the user's role, with read state, prioritization, and pagination.
   */
  async getNotifications({
    user,
    role,
    page = 1,
    limit = 20,
    unreadOnly = false,
    category = null,
    client: callerClient
  }) {
    if (!user || !user.id) {
      throw new ForbiddenError('Authenticated user context required');
    }

    const client = callerClient || this.serviceClientFactory();
    const rawEvents = await this._gatherAuthoritativeEvents(client);

    // 1. Deduplication using Map by ID
    const dedupMap = new Map();
    for (const ev of rawEvents) {
      if (!dedupMap.has(ev.id)) {
        dedupMap.set(ev.id, ev);
      }
    }
    const allEvents = Array.from(dedupMap.values());

    // 2. Role-based Access Control (RBAC) filtering
    // ADMIN & AUDITOR see all security alerts.
    // Standard USER only sees items assigned to them or targeted to them.
    const userRole = (role || 'USER').toUpperCase();
    const authorizedEvents = allEvents.filter((ev) => {
      if (userRole === 'ADMIN' || userRole === 'AUDITOR') {
        return true;
      }
      // Standard USER: only see if directly assigned
      return ev.assignedTo === user.id;
    });

    // 3. Resolve Read State per user
    const userState = this._getUserState(user.id);
    const enrichedEvents = authorizedEvents.map((ev) => {
      const isExplicitlyRead = userState.readIds.has(ev.id);
      const isReadBeforeAll = userState.allReadBefore && new Date(ev.timestamp) <= new Date(userState.allReadBefore);
      const read = Boolean(isExplicitlyRead || isReadBeforeAll);
      return {
        ...ev,
        read,
        readAt: read ? (userState.allReadBefore || ev.timestamp) : null,
        time: this._formatRelativeTime(ev.timestamp)
      };
    });

    // 4. Optional filtering by category and unreadOnly
    let filtered = enrichedEvents;
    if (category) {
      filtered = filtered.filter((ev) => ev.category === category);
    }
    if (unreadOnly) {
      filtered = filtered.filter((ev) => !ev.read);
    }

    // 5. Prioritization Sorting
    // Priority: unread first, then priority asc (1 is most critical), then timestamp desc
    filtered.sort((a, b) => {
      if (a.read !== b.read) {
        return a.read ? 1 : -1; // unread first
      }
      if (a.priority !== b.priority) {
        return a.priority - b.priority; // higher priority first
      }
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });

    // 6. Pagination
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const total = filtered.length;
    const startIndex = (pageNum - 1) * limitNum;
    const paginated = filtered.slice(startIndex, startIndex + limitNum);

    // Compute total unread count for user across all authorized events
    const unreadCount = enrichedEvents.filter((ev) => !ev.read).length;

    return {
      notifications: paginated,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        unreadCount
      }
    };
  }

  /**
   * Retrieves the count of unread notifications for a user.
   */
  async getUnreadCount({ user, role, client: callerClient }) {
    if (!user || !user.id) {
      throw new ForbiddenError('Authenticated user context required');
    }
    const result = await this.getNotifications({
      user,
      role,
      page: 1,
      limit: 1,
      client: callerClient
    });
    return {
      unreadCount: result.pagination.unreadCount
    };
  }

  /**
   * Marks a specific notification as read by the user.
   */
  async markAsRead({ user, notificationId }) {
    if (!user || !user.id) {
      throw new ForbiddenError('Authenticated user context required');
    }
    if (!notificationId) {
      throw new InternalServerError('Notification ID required');
    }

    const state = this._getUserState(user.id);
    state.readIds.add(notificationId);
    this._saveReadStateToDisk();

    return {
      id: notificationId,
      read: true,
      readAt: new Date().toISOString()
    };
  }

  /**
   * Marks all current notifications as read for the user.
   */
  async markAllAsRead({ user, role, client: callerClient }) {
    if (!user || !user.id) {
      throw new ForbiddenError('Authenticated user context required');
    }

    // Retrieve all authorized notification IDs for this user
    const { notifications, pagination } = await this.getNotifications({
      user,
      role,
      limit: 100,
      client: callerClient
    });

    const state = this._getUserState(user.id);
    state.allReadBefore = new Date().toISOString();
    for (const notif of notifications) {
      state.readIds.add(notif.id);
    }
    this._saveReadStateToDisk();

    return {
      markedCount: pagination.unreadCount,
      allReadBefore: state.allReadBefore
    };
  }

  /**
   * Allows other internal services to record an explicit system or integration event.
   */
  recordSystemEvent({
    title,
    message,
    severity = 'HIGH',
    category = 'SYSTEM',
    actionPath = '/dashboard',
    priority = PRIORITY_LEVELS.SYSTEM_INFO,
    metadata = {}
  }) {
    const event = {
      id: `notif:system:${Date.now()}:${Math.random().toString(36).substring(2, 8)}`,
      title,
      message,
      category,
      severity,
      timestamp: new Date().toISOString(),
      actionPath,
      resourceType: 'SYSTEM',
      resourceId: null,
      priority,
      user: 'System Monitor',
      avatarUrl: null,
      metadata,
      assignedTo: null
    };

    this.systemEvents.unshift(event);
    if (this.systemEvents.length > 50) {
      this.systemEvents.pop(); // keep bounded
    }
    return event;
  }
}

const notificationService = new NotificationService();

module.exports = {
  NotificationService,
  notificationService,
  PRIORITY_LEVELS
};
