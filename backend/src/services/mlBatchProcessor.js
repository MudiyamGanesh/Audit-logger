const crypto = require('crypto');
const { z } = require('zod');
const { env } = require('../config/env');
const { getServiceRoleClient } = require('../config/supabase');
const { AppError, InternalServerError } = require('../utils/errors');
const { logger } = require('../utils/logger');

const PAGE_SIZE = 250;
const MAX_WINDOW_EVENTS = 10000;
const MAX_ML_REQUEST_BYTES = 9 * 1024 * 1024;
const MAX_ML_RESPONSE_BYTES = 9 * 1024 * 1024;
const FEATURE_DIMENSION = 12;
const FEATURE_NAMES = [
  'total_actions', 'create_ratio', 'update_ratio', 'delete_ratio', 'read_ratio',
  'security_mutation_count', 'failed_auth_count', 'off_hours_ratio', 'weekend_ratio',
  'distinct_ip_count', 'distinct_entities_count', 'inter_arrival_variance'
];
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const featureSchema = z.object({
  user_id: z.string().uuid().nullable().optional(),
  window_start: z.string().datetime({ offset: true }),
  window_end: z.string().datetime({ offset: true }),
  activity_counts: z.record(z.string(), z.number().int().nonnegative()),
  feature_vector: z.array(z.number().finite()).length(FEATURE_DIMENSION),
  metadata: z.record(z.string(), z.unknown()).default({}),
  computed_at: z.string().datetime({ offset: true }).optional()
});

const extractionResponseSchema = z.object({
  status: z.literal('success'),
  features: z.array(featureSchema),
  total_windows: z.number().int().nonnegative(),
  feature_dim: z.literal(FEATURE_DIMENSION),
  feature_names: z.array(z.string()).length(FEATURE_DIMENSION)
});

const predictionSchema = z.object({
  user_id: z.string().uuid().nullable().optional(),
  window_start: z.string().datetime({ offset: true }),
  window_end: z.string().datetime({ offset: true }),
  is_anomaly: z.boolean(),
  raw_score: z.number().finite(),
  anomaly_score: z.number().finite().min(0).max(1),
  severity: z.enum(SEVERITIES).nullable().optional(),
  model_name: z.string().min(1),
  model_version: z.string().min(1),
  feature_snapshot: z.record(z.string(), z.unknown()),
  supporting_evidence: z.array(z.string()),
  metadata: z.record(z.string(), z.unknown()).default({}),
  detected_at: z.string().datetime({ offset: true }).optional()
});

const predictionResponseSchema = z.object({
  status: z.literal('success'),
  model_name: z.string().min(1),
  model_version: z.string().min(1),
  total_evaluated: z.number().int().nonnegative(),
  anomalies_detected_count: z.number().int().nonnegative(),
  predictions: z.array(predictionSchema)
});

function asServiceError(message, code = 'ML_SERVICE_UNAVAILABLE') {
  return new AppError(message, 503, code);
}

function hourBounds(timestamp) {
  const date = new Date(timestamp);
  date.setUTCMinutes(0, 0, 0);
  const start = date.toISOString();
  date.setUTCHours(date.getUTCHours() + 1);
  return { start, end: date.toISOString() };
}

function makeWindowKey(feature) {
  const userKey = feature.user_id || 'anonymous';
  return crypto.createHash('sha256')
    .update(`${userKey}|${new Date(feature.window_start).toISOString()}|${new Date(feature.window_end).toISOString()}`)
    .digest('hex');
}

async function readBoundedJson(response) {
  if (!response.body || typeof response.body.getReader !== 'function') {
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_ML_RESPONSE_BYTES) throw asServiceError('ML service response exceeded the configured size limit');
    try {
      return JSON.parse(bytes.toString('utf8'));
    } catch {
      throw asServiceError('ML service returned an invalid response', 'ML_SERVICE_INVALID_RESPONSE');
    }
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_ML_RESPONSE_BYTES) {
        await reader.cancel();
        throw asServiceError('ML service response exceeded the configured size limit');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock?.();
  }
  try {
    return JSON.parse(Buffer.concat(chunks, total).toString('utf8'));
  } catch {
    throw asServiceError('ML service returned an invalid response', 'ML_SERVICE_INVALID_RESPONSE');
  }
}

class MlBatchProcessor {
  constructor({ fetchImpl = global.fetch, serviceClientFactory = getServiceRoleClient, serviceUrl = env.ML_SERVICE_URL, serviceSecret = env.ML_SERVICE_SECRET, timeoutMs = env.ML_SERVICE_TIMEOUT_MS } = {}) {
    this.fetchImpl = fetchImpl;
    this.serviceClientFactory = serviceClientFactory;
    this.serviceUrl = serviceUrl;
    this.serviceSecret = serviceSecret;
    this.timeoutMs = timeoutMs;
  }

  async callMl(path, payload, requestId) {
    if (!this.serviceUrl || !this.serviceSecret || this.serviceSecret.length < 32) {
      throw asServiceError('ML service integration is not configured');
    }
    const body = JSON.stringify(payload);
    if (Buffer.byteLength(body, 'utf8') > MAX_ML_REQUEST_BYTES) {
      throw new AppError('Audit window exceeds the ML request size limit', 413, 'ML_REQUEST_TOO_LARGE');
    }

    let response;
    try {
      response = await this.fetchImpl(`${this.serviceUrl.replace(/\/$/, '')}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Service-Key': this.serviceSecret,
          'X-Request-Id': requestId
        },
        body,
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error) {
      logger.warn('ML service request failed', { requestId, path, error: error.name || 'network_error' });
      throw asServiceError('ML service is unavailable or timed out');
    }

    if (!response.ok) {
      logger.warn('ML service returned a non-success status', { requestId, path, status: response.status });
      throw asServiceError('ML service rejected the batch', 'ML_SERVICE_REJECTED');
    }
    return readBoundedJson(response);
  }

  async readPendingQueue(adminDb, cutoff) {
    const { data, error } = await adminDb.from('ml_ingestion_queue')
      .select('audit_event_id, event_timestamp')
      .is('processed_at', null)
      .lt('event_timestamp', cutoff)
      .order('event_timestamp', { ascending: true })
      .order('audit_event_id', { ascending: true })
      .limit(PAGE_SIZE);
    if (error) throw new InternalServerError('Could not retrieve pending audit events for ML processing');
    return data || [];
  }

  async readQueuedAuditEvents(userDb, queueRows) {
    if (!queueRows.length) return [];
    const ids = queueRows.map(row => row.audit_event_id);
    const { data, error } = await userDb.from('audit_logs')
      .select('id, actor_id, action, entity_type, entity_id, ip_address, timestamp')
      .in('id', ids)
      .order('timestamp', { ascending: true })
      .order('id', { ascending: true })
      .range(0, ids.length - 1);
    if (error) throw new InternalServerError('Could not retrieve queued audit events through the authenticated caller context');
    if ((data || []).length !== ids.length) {
      throw new InternalServerError('A pending audit event is not visible to the authorized caller');
    }
    return data || [];
  }

  async claimWindow(adminDb, windowStart, leaseToken) {
    const { data, error } = await adminDb.rpc('claim_ml_ingestion_window', {
      p_window_start: windowStart,
      p_lease_token: leaseToken
    });
    if (error) throw new InternalServerError('Could not acquire the ML window processing lease');
    return data === true;
  }

  async releaseWindow(adminDb, windowStart, leaseToken) {
    const { error } = await adminDb.rpc('release_ml_ingestion_window', {
      p_window_start: windowStart,
      p_lease_token: leaseToken
    });
    if (error) logger.warn('Could not release ML window lease; it will expire automatically', { windowStart, code: error.code });
  }

  async completeWindow(adminDb, windowStart, leaseToken, eventIds, features, detections) {
    const { data, error } = await adminDb.rpc('complete_ml_ingestion_window', {
      p_window_start: windowStart,
      p_lease_token: leaseToken,
      p_event_ids: eventIds,
      p_features: features,
      p_detections: detections
    });
    if (error) throw new InternalServerError('Could not atomically persist ML results and acknowledge audit events');
    return data;
  }

  async readWindowEvents(userDb, bounds, cutoff) {
    const events = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      let query = userDb.from('audit_logs')
        .select('id, actor_id, action, entity_type, entity_id, ip_address, timestamp')
        .gte('timestamp', bounds.start)
        .lt('timestamp', bounds.end)
        .lt('timestamp', cutoff)
        .order('timestamp', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);
      const { data, error } = await query;
      if (error) throw new InternalServerError('Could not retrieve an audit window for ML processing');
      const page = data || [];
      events.push(...page);
      if (events.length > MAX_WINDOW_EVENTS) {
        throw new AppError('Audit window exceeds the maximum supported event count', 413, 'ML_WINDOW_TOO_LARGE');
      }
      if (page.length < PAGE_SIZE) break;
    }
    return events;
  }

  async processWindow({ events, adminDb, requestId, actorId }) {
    const normalizedEvents = events.map(event => ({
      id: event.id,
      actor_id: event.actor_id,
      action: event.action,
      entity_type: event.entity_type,
      entity_id: event.entity_id,
      ip_address: event.ip_address,
      timestamp: event.timestamp
    }));

    const extractedRaw = await this.callMl('/api/v1/features/extract', {
      events: normalizedEvents,
      window_hours: 1
    }, requestId);
    const extracted = extractionResponseSchema.safeParse(extractedRaw);
    if (!extracted.success || extracted.data.total_windows !== extracted.data.features.length ||
        JSON.stringify(extracted.data.feature_names) !== JSON.stringify(FEATURE_NAMES)) {
      throw asServiceError('ML service feature response did not match the integration contract', 'ML_SERVICE_INVALID_RESPONSE');
    }
    const expectedWindow = hourBounds(events[0].timestamp);
    if (extracted.data.features.some(f => f.feature_vector.length !== FEATURE_DIMENSION ||
        new Date(f.window_start).toISOString() !== expectedWindow.start ||
        new Date(f.window_end).toISOString() !== expectedWindow.end ||
        !Array.isArray(f.metadata.evidence_ids) ||
        f.metadata.evidence_ids.some(id => !events.some(event => event.id === id)))) {
      throw asServiceError('ML service returned an incompatible feature vector', 'ML_SERVICE_INVALID_RESPONSE');
    }
    const evidenceIds = extracted.data.features.flatMap(feature => feature.metadata.evidence_ids);
    if (evidenceIds.length !== events.length || new Set(evidenceIds).size !== events.length ||
        events.some(event => !evidenceIds.includes(event.id))) {
      throw asServiceError('ML service feature evidence did not cover the complete audit window', 'ML_SERVICE_INVALID_RESPONSE');
    }
    const eventById = new Map(events.map(event => [event.id, event]));
    if (extracted.data.features.some(feature => feature.metadata.evidence_ids.some(id =>
      (eventById.get(id)?.actor_id || null) !== (feature.user_id || null)))) {
      throw asServiceError('ML service mixed events across actor feature windows', 'ML_SERVICE_INVALID_RESPONSE');
    }

    const predictionRaw = await this.callMl('/api/v1/models/predict', {
      features: extracted.data.features
    }, requestId);
    const predictionsParsed = predictionResponseSchema.safeParse(predictionRaw);
    if (!predictionsParsed.success || predictionsParsed.data.total_evaluated !== extracted.data.features.length ||
        predictionsParsed.data.predictions.length !== extracted.data.features.length ||
        predictionsParsed.data.anomalies_detected_count !== predictionsParsed.data.predictions.filter(prediction => prediction.is_anomaly).length ||
        predictionsParsed.data.model_version !== predictionsParsed.data.predictions[0]?.model_version ||
        predictionsParsed.data.predictions.some(prediction => prediction.model_version !== predictionsParsed.data.model_version || prediction.model_name !== predictionsParsed.data.model_name)) {
      throw asServiceError('ML service prediction response did not match the integration contract', 'ML_SERVICE_INVALID_RESPONSE');
    }

    const features = extracted.data.features;
    const predictions = predictionsParsed.data.predictions;
    const featureRows = features.map(feature => ({
      idempotency_key: makeWindowKey(feature),
      user_id: feature.user_id || null,
      window_start: feature.window_start,
      window_end: feature.window_end,
      activity_counts: feature.activity_counts,
      feature_vector: feature.feature_vector,
      metadata: {
        ...feature.metadata,
        source_audit_event_ids: Array.isArray(feature.metadata.evidence_ids) ? feature.metadata.evidence_ids : []
      },
      computed_at: feature.computed_at || new Date().toISOString()
    }));
    const detectionRows = [];
    for (let index = 0; index < predictions.length; index += 1) {
      const prediction = predictions[index];
      const feature = features[index];
      if (prediction.user_id !== (feature.user_id || null) ||
          new Date(prediction.window_start).toISOString() !== new Date(feature.window_start).toISOString() ||
          new Date(prediction.window_end).toISOString() !== new Date(feature.window_end).toISOString()) {
        throw asServiceError('ML service prediction did not correspond to its feature window', 'ML_SERVICE_INVALID_RESPONSE');
      }
      if (!prediction.is_anomaly) continue;
      if (!prediction.severity || !SEVERITIES.includes(prediction.severity)) {
        throw asServiceError('ML service returned an anomalous score without a valid severity', 'ML_SERVICE_INVALID_RESPONSE');
      }
      detectionRows.push({
        idempotency_key: makeWindowKey(feature),
        user_id: feature.user_id || null,
        anomaly_score: prediction.anomaly_score,
        severity: prediction.severity,
        status: 'DETECTED',
        model_name: prediction.model_name,
        model_version: prediction.model_version,
        feature_snapshot: {
          ...prediction.feature_snapshot,
          feature_names: extracted.data.feature_names,
          feature_vector: feature.feature_vector,
          activity_counts: feature.activity_counts,
          window_start: feature.window_start,
          window_end: feature.window_end
        },
        supporting_evidence: [...new Set(prediction.supporting_evidence)],
        metadata: {
          window_start: feature.window_start,
          window_end: feature.window_end,
          correlation_id: requestId,
          initiated_by: actorId,
          score_semantics: 'continuous anomaly score; not an attack probability'
        },
        detected_at: prediction.detected_at || new Date().toISOString()
      });
    }

    return {
      featureRows: featureRows.length,
      detections: detectionRows.length,
      modelVersion: predictionsParsed.data.model_version,
      features: featureRows,
      detectionRows
    };
  }

  async process({ userDb, requestId, actorId, maxWindows = 6 }) {
    if (!Number.isInteger(maxWindows) || maxWindows < 1 || maxWindows > 24) {
      throw new AppError('maxWindows must be an integer from 1 to 24', 422, 'VALIDATION_ERROR');
    }
    if (!userDb) throw new AppError('Authenticated Supabase context is required', 500, 'DATABASE_CONTEXT_MISSING');
    const adminDb = this.serviceClientFactory();
    const now = new Date();
    now.setUTCMinutes(0, 0, 0);
    const cutoff = now.toISOString();
    const result = { windowsProcessed: 0, eventsProcessed: 0, featuresPersisted: 0, detectionsPersisted: 0, modelVersions: [] };

    while (result.windowsProcessed < maxWindows) {
      const queueRows = await this.readPendingQueue(adminDb, cutoff);
      if (!queueRows.length) break;
      const queuedEvents = await this.readQueuedAuditEvents(userDb, queueRows);
      const windows = new Map();
      for (const event of queuedEvents) {
        const bounds = hourBounds(event.timestamp);
        const windowEvents = windows.get(bounds.start) || [];
        windowEvents.push(event);
        windows.set(bounds.start, windowEvents);
      }

      let madeProgress = false;
      for (const [windowStart] of windows) {
        if (result.windowsProcessed >= maxWindows) break;
        const leaseToken = crypto.randomUUID();
        if (!await this.claimWindow(adminDb, windowStart, leaseToken)) continue;
        let completed = false;
        try {
          const bounds = hourBounds(windowStart);
          const events = await this.readWindowEvents(userDb, bounds, cutoff);
          if (!events.length) throw new InternalServerError('A pending queue window contains no visible audit events');
          const windowResult = await this.processWindow({ events, adminDb, requestId, actorId });
          await this.completeWindow(
            adminDb,
            windowStart,
            leaseToken,
            events.map(event => event.id),
            windowResult.features,
            windowResult.detectionRows
          );
          completed = true;
          madeProgress = true;
          result.windowsProcessed += 1;
          result.eventsProcessed += events.length;
          result.featuresPersisted += windowResult.featureRows;
          result.detectionsPersisted += windowResult.detections;
          if (windowResult.modelVersion) result.modelVersions.push(windowResult.modelVersion);
        } finally {
          if (!completed) await this.releaseWindow(adminDb, windowStart, leaseToken);
        }
      }
      if (!madeProgress) break;
    }

    result.modelVersions = [...new Set(result.modelVersions)];
    result.pendingEventsInNextPage = (await this.readPendingQueue(adminDb, cutoff)).length;
    result.cutoff = cutoff;
    logger.info('Manual ML audit batch completed', { requestId, actorId, ...result });
    return result;
  }
}

module.exports = {
  MlBatchProcessor,
  PAGE_SIZE,
  MAX_WINDOW_EVENTS,
  makeWindowKey,
  hourBounds,
  extractionResponseSchema,
  predictionResponseSchema
};
