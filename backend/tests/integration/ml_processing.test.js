const request = require('supertest');
const app = require('../../src/app');
const auth = require('../../src/middleware/auth');
const mlRoute = require('../../src/routes/mlProcessing');
const { MlBatchProcessor } = require('../../src/services/mlBatchProcessor');

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const AUDITOR_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const ACTOR_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const EVENT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const HOUR_START = '2026-11-21T10:00:00.000Z';
const FEATURE_NAMES = [
  'total_actions', 'create_ratio', 'update_ratio', 'delete_ratio', 'read_ratio',
  'security_mutation_count', 'failed_auth_count', 'off_hours_ratio', 'weekend_ratio',
  'distinct_ip_count', 'distinct_entities_count', 'inter_arrival_variance'
];

function makeEvent(index, hour = HOUR_START) {
  return {
    id: index === 0 ? EVENT_ID : `bbbbbbbb-bbbb-4bbb-8bbb-${String(index).padStart(12, '0')}`,
    actor_id: ACTOR_ID,
    action: 'UPDATE',
    entity_type: 'documents',
    entity_id: `doc-${index}`,
    ip_address: '192.0.2.10',
    timestamp: new Date(new Date(hour).getTime() + index * 1000).toISOString(),
    old_data: { should_not_be_sent: true },
    new_data: { sensitive: 'should_not_be_sent' }
  };
}

function makeFeature(events = [makeEvent(0)]) {
  return {
    user_id: ACTOR_ID,
    window_start: HOUR_START,
    window_end: '2026-11-21T11:00:00.000Z',
    activity_counts: { UPDATE: events.length, TOTAL: events.length },
    feature_vector: [events.length, 0, 1, 0, 0, 0, 0, 0, 0, 1, events.length, 0],
    metadata: { evidence_ids: events.map(event => event.id), window_size_hours: 1 },
    computed_at: '2026-11-22T00:00:00.000Z'
  };
}

function makePrediction(feature, isAnomaly = true) {
  return {
    user_id: feature.user_id,
    window_start: feature.window_start,
    window_end: feature.window_end,
    is_anomaly: isAnomaly,
    raw_score: -0.1,
    anomaly_score: 0.82,
    severity: isAnomaly ? 'HIGH' : null,
    model_name: 'IsolationForest',
    model_version: 'v1.0.0',
    feature_snapshot: { values: { total_actions: feature.feature_vector[0] } },
    supporting_evidence: feature.metadata.evidence_ids,
    metadata: {}
  };
}

function jsonResponse(data) {
  const bytes = Buffer.from(JSON.stringify(data));
  return { ok: true, status: 200, body: null, arrayBuffer: async () => bytes };
}

function createDatabase(events, options = {}) {
  const state = {
    features: [],
    detections: [],
    queue: events.map(event => ({ audit_event_id: event.id, event_timestamp: event.timestamp, processed_at: null })),
    leases: new Map(),
    auditMutations: 0,
    failDetectionOnce: options.failDetectionOnce || false,
    failFeatureOnce: options.failFeatureOnce || false,
    failQueueAckOnce: options.failQueueAckOnce || false
  };

  const userDb = {
    from(table) {
      if (table !== 'audit_logs') throw new Error(`Unexpected user DB table: ${table}`);
      const filters = {};
      let range = null;
      const builder = {
        select() { return builder; },
        lt(field, value) { (filters[`lt_${field}`] ||= []).push(value); return builder; },
        gte(field, value) { filters[`gte_${field}`] = value; return builder; },
        gt(field, value) { filters[`gt_${field}`] = value; return builder; },
        eq(field, value) { filters[`eq_${field}`] = value; return builder; },
        in(field, values) { filters[`in_${field}`] = values; return builder; },
        order() { return builder; },
        limit(value) { filters.limit = value; return builder; },
        range(from, to) { range = [from, to]; return Promise.resolve({ data: selectEvents(), error: null }); },
        maybeSingle() { return Promise.resolve({ data: selectEvents()[0] || null, error: null }); }
      };
      function selectEvents() {
        let result = events.filter(event => {
          if (filters.lt_timestamp && !filters.lt_timestamp.every(value => event.timestamp < value)) return false;
          if (filters.gte_timestamp && !(event.timestamp >= filters.gte_timestamp)) return false;
          if (filters.gt_timestamp && !(event.timestamp > filters.gt_timestamp)) return false;
          if (filters.eq_timestamp && event.timestamp !== filters.eq_timestamp) return false;
          if (filters.gt_id && !(event.id > filters.gt_id)) return false;
          if (filters.in_id && !filters.in_id.includes(event.id)) return false;
          return true;
        }).sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.id.localeCompare(b.id));
        if (range) result = result.slice(range[0], range[1] + 1);
        if (filters.limit) result = result.slice(0, filters.limit);
        return result;
      }
      return builder;
    }
  };

  const adminDb = {
    async rpc(name, args) {
      if (name === 'claim_ml_ingestion_window') {
        if (state.leases.has(args.p_window_start)) return { data: false, error: null };
        state.leases.set(args.p_window_start, args.p_lease_token);
        return { data: true, error: null };
      }
      if (name === 'release_ml_ingestion_window') {
        if (state.leases.get(args.p_window_start) === args.p_lease_token) state.leases.delete(args.p_window_start);
        return { data: null, error: null };
      }
      if (name === 'complete_ml_ingestion_window') {
        if (state.leases.get(args.p_window_start) !== args.p_lease_token) return { data: null, error: { code: 'TEST_STALE_LEASE' } };
        if (state.failFeatureOnce) {
          state.failFeatureOnce = false;
          return { data: null, error: { code: 'TEST_FEATURE_FAILURE' } };
        }
        if (state.failDetectionOnce) {
          state.failDetectionOnce = false;
          return { data: null, error: { code: 'TEST_DETECTION_FAILURE' } };
        }
        if (state.failQueueAckOnce) {
          state.failQueueAckOnce = false;
          return { data: null, error: { code: 'TEST_QUEUE_ACK_FAILURE' } };
        }
        const existingProfiles = options.existingProfiles !== undefined
          ? options.existingProfiles
          : [ACTOR_ID, ADMIN_ID, AUDITOR_ID, USER_ID];
        for (const row of args.p_features) {
          const persisted = { ...row, user_id: row.user_id && existingProfiles.includes(row.user_id) ? row.user_id : null };
          const existing = state.features.findIndex(value => value.idempotency_key === persisted.idempotency_key);
          if (existing >= 0) state.features[existing] = persisted;
          else state.features.push(persisted);
        }
        const keys = args.p_features.map(row => row.idempotency_key);
        const detections = args.p_detections;
        state.detections = state.detections.filter(row => !(keys.includes(row.idempotency_key) && row.status === 'DETECTED' && !detections.some(next => next.idempotency_key === row.idempotency_key)));
        for (const row of detections) {
          const existing = state.detections.findIndex(value => value.idempotency_key === row.idempotency_key);
          const persisted = { ...row, user_id: row.user_id && existingProfiles.includes(row.user_id) ? row.user_id : null };
          if (existing >= 0) state.detections[existing] = { ...persisted, status: state.detections[existing].status };
          else state.detections.push(persisted);
        }
        let marked = 0;
        for (const row of state.queue) {
          if (args.p_event_ids.includes(row.audit_event_id) && row.processed_at === null) {
            row.processed_at = 'processed';
            marked += 1;
          }
        }
        state.leases.delete(args.p_window_start);
        return { data: marked, error: null };
      }
      throw new Error(`Unexpected RPC: ${name}`);
    },
    from(table) {
      if (table === 'ml_ingestion_queue') {
        const filters = {};
        const builder = {
          select() { return builder; },
          is(field, value) { filters[`is_${field}`] = value; return builder; },
          lt(field, value) { filters[`lt_${field}`] = value; return builder; },
          order() { return builder; },
          limit(value) { filters.limit = value; return builder; },
          then(resolve, reject) {
            const selected = state.queue.filter(row =>
              (filters.is_processed_at === undefined || row.processed_at === filters.is_processed_at) &&
              (!filters.lt_event_timestamp || row.event_timestamp < filters.lt_event_timestamp))
              .sort((a, b) => a.event_timestamp.localeCompare(b.event_timestamp) || a.audit_event_id.localeCompare(b.audit_event_id))
              .slice(0, filters.limit);
            return Promise.resolve({ data: selected, error: null }).then(resolve, reject);
          }
        };
        return builder;
      }
      if (table === 'audit_logs') {
        return { insert: () => { state.auditMutations += 1; throw new Error('audit_logs must remain immutable'); } };
      }
      throw new Error(`Unexpected admin DB table: ${table}`);
    }
  };

  return { state, userDb, adminDb };
}

function makeFetch(events, { failAt = null, invalid = false } = {}) {
  const feature = makeFeature(events);
  const calls = [];
  const fetchImpl = jest.fn(async (url, options) => {
    calls.push({ url, options });
    if (failAt && url.endsWith(failAt)) throw new Error('simulated timeout');
    if (url.endsWith('/api/v1/features/extract')) {
      if (invalid) return jsonResponse({ status: 'success', features: [{ ...feature, feature_vector: [1] }], total_windows: 1, feature_dim: 12, feature_names: Array(12).fill('feature') });
      return jsonResponse({ status: 'success', features: [feature], total_windows: 1, feature_dim: 12, feature_names: FEATURE_NAMES });
    }
    return jsonResponse({ status: 'success', model_name: 'IsolationForest', model_version: 'v1.0.0', total_evaluated: 1, anomalies_detected_count: 1, predictions: [makePrediction(feature)] });
  });
  return { fetchImpl, calls };
}

function makeProcessor(fetchImpl, adminDb) {
  return new MlBatchProcessor({
    fetchImpl,
    serviceClientFactory: () => adminDb,
    serviceUrl: 'http://ml.test',
    serviceSecret: 'test-internal-secret-which-is-long-enough',
    timeoutMs: 1000
  });
}

describe('Phase 4 Stage 2 manual ML integration', () => {
  afterEach(() => {
    mlRoute.setProcessorFactory(() => new MlBatchProcessor());
    auth.setMockUserResolver(null);
  });

  test('requires authentication and blocks ordinary users', async () => {
    const unauthorized = await request(app).post('/api/v1/ml/process-batch').send({});
    expect(unauthorized.status).toBe(401);

    auth.setMockUserResolver(async token => token === 'user' ? ({
      authUser: { id: USER_ID },
      profile: { id: USER_ID, role: 'USER', status: 'ACTIVE' },
      supabase: {}
    }) : null);
    const forbidden = await request(app).post('/api/v1/ml/process-batch').set('Authorization', 'Bearer user').send({});
    expect(forbidden.status).toBe(403);
  });

  test('allows an active auditor and validates bounded batch requests', async () => {
    const process = jest.fn().mockResolvedValue({ windowsProcessed: 0 });
    mlRoute.setProcessorFactory(() => ({ process }));
    auth.setMockUserResolver(async () => ({
      authUser: { id: AUDITOR_ID },
      profile: { id: AUDITOR_ID, role: 'AUDITOR', status: 'ACTIVE' },
      supabase: {}
    }));
    const invalid = await request(app).post('/api/v1/ml/process-batch').set('Authorization', 'Bearer auditor').send({ maxWindows: 25 });
    expect(invalid.status).toBe(422);
    expect(process).not.toHaveBeenCalled();

    const accepted = await request(app).post('/api/v1/ml/process-batch').set('Authorization', 'Bearer auditor').send({ maxWindows: 2 });
    expect(accepted.status).toBe(200);
    expect(process).toHaveBeenCalledWith(expect.objectContaining({ actorId: AUDITOR_ID, maxWindows: 2 }));
  });

  test('allows auditors to retrieve bounded feature and detection pages through caller-scoped clients', async () => {
    const dbReads = [];
    const supabase = {
      from(table) {
        dbReads.push(table);
        let rows = table === 'user_activity_features' ? [{ id: EVENT_ID, feature_vector: Array(12).fill(0) }] : [{ id: EVENT_ID, status: 'DETECTED', anomaly_score: 0.82 }];
        const builder = {
          select: () => builder,
          order: () => builder,
          range: async (from, to) => ({ data: rows.slice(from, to + 1), count: rows.length, error: null }),
          eq: (field, value) => { rows = rows.filter(row => row[field] === value); return builder; }
        };
        return builder;
      }
    };
    auth.setMockUserResolver(async token => ({
      authUser: { id: token === 'auditor' ? AUDITOR_ID : USER_ID },
      profile: { id: token === 'auditor' ? AUDITOR_ID : USER_ID, role: token === 'auditor' ? 'AUDITOR' : 'USER', status: 'ACTIVE' },
      supabase
    }));
    const features = await request(app).get('/api/v1/ml/features').set('Authorization', 'Bearer auditor');
    const anomalies = await request(app).get('/api/v1/anomalies').set('Authorization', 'Bearer auditor');
    const forbidden = await request(app).get('/api/v1/anomalies').set('Authorization', 'Bearer user');
    expect(features.status).toBe(200);
    expect(features.body.data.features[0].feature_vector).toHaveLength(12);
    expect(anomalies.status).toBe(200);
    expect(anomalies.body.data.detections[0].status).toBe('DETECTED');
    expect(forbidden.status).toBe(403);
    expect(dbReads).toEqual(['user_activity_features', 'anomaly_detections']);
  });

  test('extracts, validates and persists features plus DETECTED evidence with internal authentication', async () => {
    const events = [makeEvent(0), makeEvent(1)];
    const db = createDatabase(events);
    const { fetchImpl, calls } = makeFetch(events);
    const processor = makeProcessor(fetchImpl, db.adminDb);
    const result = await processor.process({ userDb: db.userDb, requestId: 'request-1234567890', actorId: AUDITOR_ID, maxWindows: 1 });

    expect(result).toMatchObject({ windowsProcessed: 1, eventsProcessed: 2, featuresPersisted: 1, detectionsPersisted: 1 });
    expect(db.state.features).toHaveLength(1);
    expect(db.state.features[0].feature_vector).toHaveLength(12);
    expect(db.state.features[0].metadata.source_audit_event_ids).toEqual(events.map(event => event.id));
    expect(db.state.detections[0]).toMatchObject({ status: 'DETECTED', severity: 'HIGH', model_version: 'v1.0.0' });
    expect(db.state.detections[0].supporting_evidence).toEqual(events.map(event => event.id));
    expect(db.state.detections[0].metadata.score_semantics).toMatch(/not an attack probability/);
    expect(calls).toHaveLength(2);
    expect(calls[0].options.headers['X-Internal-Service-Key']).toBeTruthy();
    const sentEvents = JSON.parse(calls[0].options.body).events;
    expect(sentEvents[0]).not.toHaveProperty('old_data');
    expect(sentEvents[0]).not.toHaveProperty('new_data');
    expect(db.state.queue.every(row => row.processed_at !== null)).toBe(true);
    expect(db.state.auditMutations).toBe(0);
  });

  test('does not repeat a committed window on a duplicate batch request', async () => {
    const events = [makeEvent(0)];
    const db = createDatabase(events);
    const { fetchImpl } = makeFetch(events);
    const processor = makeProcessor(fetchImpl, db.adminDb);
    await processor.process({ userDb: db.userDb, requestId: 'request-1234567890', actorId: ADMIN_ID, maxWindows: 1 });
    const second = await processor.process({ userDb: db.userDb, requestId: 'request-1234567891', actorId: ADMIN_ID, maxWindows: 1 });
    expect(second.windowsProcessed).toBe(0);
    expect(db.state.features).toHaveLength(1);
    expect(db.state.detections).toHaveLength(1);
  });

  test('continues across consecutive closed windows using pending queue rows', async () => {
    const events = [makeEvent(0, HOUR_START), makeEvent(1, '2026-11-21T11:00:00.000Z')];
    const db = createDatabase(events);
    let extractedFeatures = [];
    const fetchImpl = jest.fn(async (url, options) => {
      const payload = JSON.parse(options.body);
      if (url.endsWith('/api/v1/features/extract')) {
        const feature = makeFeature(payload.events);
        const start = new Date(payload.events[0].timestamp);
        start.setUTCMinutes(0, 0, 0);
        feature.window_start = start.toISOString();
        feature.window_end = new Date(start.getTime() + 60 * 60 * 1000).toISOString();
        extractedFeatures = [feature];
        return jsonResponse({ status: 'success', features: extractedFeatures, total_windows: 1, feature_dim: 12, feature_names: FEATURE_NAMES });
      }
      const predictions = payload.features.map(feature => makePrediction(feature));
      return jsonResponse({ status: 'success', model_name: 'IsolationForest', model_version: 'v1.0.0', total_evaluated: predictions.length, anomalies_detected_count: predictions.length, predictions });
    });
    const processor = makeProcessor(fetchImpl, db.adminDb);
    const result = await processor.process({ userDb: db.userDb, requestId: 'request-1234567890', actorId: ADMIN_ID, maxWindows: 2 });
    expect(result).toMatchObject({ windowsProcessed: 2, eventsProcessed: 2, featuresPersisted: 2, detectionsPersisted: 2 });
    expect(db.state.features).toHaveLength(2);
    expect(db.state.queue.every(row => row.processed_at !== null)).toBe(true);
  });

  test('orders pending queue candidates by exact timestamp and UUID tie-break', async () => {
    const timestamp = '2026-11-21T10:00:00.123456Z';
    const events = [
      { ...makeEvent(0), id: '22222222-2222-4222-8222-222222222222', timestamp },
      { ...makeEvent(1), id: '11111111-1111-4111-8111-111111111111', timestamp },
      { ...makeEvent(2), id: '33333333-3333-4333-8333-333333333333', timestamp: '2026-11-21T10:00:00.123457Z' }
    ];
    const db = createDatabase(events);
    const processor = makeProcessor(jest.fn(), db.adminDb);
    const pending = await processor.readPendingQueue(db.adminDb, '2026-11-22T00:00:00.000Z');
    expect(pending.map(row => row.audit_event_id)).toEqual([
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
      '33333333-3333-4333-8333-333333333333'
    ]);
  });

  test('leaves pending events untouched while another processor owns the window lease', async () => {
    const events = [makeEvent(0)];
    const db = createDatabase(events);
    db.state.leases.set(HOUR_START, 'another-worker-token');
    const { fetchImpl } = makeFetch(events);
    const processor = makeProcessor(fetchImpl, db.adminDb);

    const busy = await processor.process({ userDb: db.userDb, requestId: 'request-lease-busy-0001', actorId: ADMIN_ID, maxWindows: 1 });
    expect(busy.windowsProcessed).toBe(0);
    expect(db.state.queue[0].processed_at).toBeNull();
    expect(db.state.features).toHaveLength(0);

    db.state.leases.delete(HOUR_START);
    const retry = await processor.process({ userDb: db.userDb, requestId: 'request-lease-busy-0002', actorId: ADMIN_ID, maxWindows: 1 });
    expect(retry.windowsProcessed).toBe(1);
    expect(db.state.queue[0].processed_at).not.toBeNull();
  });

  test('discovers a late-visible event and recomputes its window without duplicate derived rows', async () => {
    const transactionAEvent = { ...makeEvent(1), timestamp: '2026-11-21T10:00:01.000000Z' };
    const transactionBEvent = { ...makeEvent(2), timestamp: '2026-11-21T10:00:02.000000Z' };
    const visibleEvents = [transactionBEvent];
    const db = createDatabase(visibleEvents);
    const fetchImpl = jest.fn(async (url, options) => {
      const payload = JSON.parse(options.body);
      if (url.endsWith('/api/v1/features/extract')) {
        const feature = makeFeature(payload.events);
        feature.window_start = HOUR_START;
        feature.window_end = '2026-11-21T11:00:00.000Z';
        feature.feature_vector[0] = payload.events.length;
        feature.metadata.evidence_ids = payload.events.map(event => event.id);
        return jsonResponse({ status: 'success', features: [feature], total_windows: 1, feature_dim: 12, feature_names: FEATURE_NAMES });
      }
      const predictions = payload.features.map(feature => makePrediction(feature));
      return jsonResponse({ status: 'success', model_name: 'IsolationForest', model_version: 'v1.0.0', total_evaluated: predictions.length, anomalies_detected_count: predictions.length, predictions });
    });
    const processor = makeProcessor(fetchImpl, db.adminDb);

    // Transaction A has started and has its earlier timestamp, but is still uncommitted.
    // Transaction B commits later, so only B and its transactional queue marker are visible.
    const first = await processor.process({ userDb: db.userDb, requestId: 'request-late-event-0001', actorId: ADMIN_ID, maxWindows: 1 });
    expect(first.eventsProcessed).toBe(1);
    expect(db.state.features).toHaveLength(1);
    expect(db.state.features[0].feature_vector[0]).toBe(1);
    db.state.detections[0].status = 'INVESTIGATING';

    // Transaction A commits after the processor has completed B. Its trigger-created
    // pending marker becomes visible even though its timestamp sorts before B.
    visibleEvents.push(transactionAEvent);
    db.state.queue.push({ audit_event_id: transactionAEvent.id, event_timestamp: transactionAEvent.timestamp, processed_at: null });
    const second = await processor.process({ userDb: db.userDb, requestId: 'request-late-event-0002', actorId: ADMIN_ID, maxWindows: 1 });

    expect(second).toMatchObject({ windowsProcessed: 1, eventsProcessed: 2 });
    expect(db.state.features).toHaveLength(1);
    expect(db.state.features[0].feature_vector[0]).toBe(2);
    expect(db.state.features[0].metadata.source_audit_event_ids).toHaveLength(2);
    expect(db.state.detections).toHaveLength(1);
    expect(db.state.detections[0].supporting_evidence).toHaveLength(2);
    expect(db.state.detections[0].status).toBe('INVESTIGATING');
    expect(db.state.queue.every(row => row.processed_at !== null)).toBe(true);

    const duplicate = await processor.process({ userDb: db.userDb, requestId: 'request-late-event-0003', actorId: ADMIN_ID, maxWindows: 1 });
    expect(duplicate.windowsProcessed).toBe(0);
    expect(db.state.features).toHaveLength(1);
    expect(db.state.detections).toHaveLength(1);
  });

  test('removes an unreviewed detection when recomputed evidence is no longer anomalous', async () => {
    const events = [makeEvent(0)];
    const db = createDatabase(events);
    let currentAnomaly = true;
    const fetchImpl = jest.fn(async (url, options) => {
      const payload = JSON.parse(options.body);
      if (url.endsWith('/api/v1/features/extract')) {
        const feature = makeFeature(payload.events);
        feature.metadata.evidence_ids = payload.events.map(event => event.id);
        return jsonResponse({ status: 'success', features: [feature], total_windows: 1, feature_dim: 12, feature_names: FEATURE_NAMES });
      }
      const predictions = payload.features.map(feature => makePrediction(feature, currentAnomaly));
      return jsonResponse({ status: 'success', model_name: 'IsolationForest', model_version: 'v1.0.0', total_evaluated: 1, anomalies_detected_count: predictions.filter(prediction => prediction.is_anomaly).length, predictions });
    });
    const processor = makeProcessor(fetchImpl, db.adminDb);
    await processor.process({ userDb: db.userDb, requestId: 'request-reconcile-0001', actorId: ADMIN_ID, maxWindows: 1 });
    expect(db.state.detections).toHaveLength(1);

    currentAnomaly = false;
    const lateEvent = makeEvent(1);
    events.push(lateEvent);
    db.state.queue.push({ audit_event_id: lateEvent.id, event_timestamp: lateEvent.timestamp, processed_at: null });
    await processor.process({ userDb: db.userDb, requestId: 'request-reconcile-0002', actorId: ADMIN_ID, maxWindows: 1 });
    expect(db.state.features).toHaveLength(1);
    expect(db.state.features[0].metadata.source_audit_event_ids).toHaveLength(2);
    expect(db.state.detections).toHaveLength(0);
  });

  test('persists features and detections with null user_id for orphaned/missing actor profile', async () => {
    const missingActorId = '99999999-9999-4999-8999-999999999999';
    const event = { ...makeEvent(0), actor_id: missingActorId };
    const db = createDatabase([event], { existingProfiles: [] });
    const feature = { ...makeFeature([event]), user_id: missingActorId };
    const prediction = { ...makePrediction(feature, true), user_id: missingActorId };
    const fetchImpl = jest.fn(async (url) => {
      if (url.endsWith('/api/v1/features/extract')) {
        return jsonResponse({
          status: 'success',
          features: [feature],
          total_windows: 1,
          feature_dim: 12,
          feature_names: FEATURE_NAMES
        });
      }
      return jsonResponse({
        status: 'success',
        model_name: 'IsolationForest',
        model_version: 'v1.0.0',
        total_evaluated: 1,
        anomalies_detected_count: 1,
        predictions: [prediction]
      });
    });
    const processor = makeProcessor(fetchImpl, db.adminDb);
    const result = await processor.process({
      userDb: db.userDb,
      requestId: 'request-missing-profile',
      actorId: ADMIN_ID,
      maxWindows: 1
    });

    expect(result).toMatchObject({ windowsProcessed: 1, eventsProcessed: 1, featuresPersisted: 1, detectionsPersisted: 1 });
    expect(db.state.features).toHaveLength(1);
    expect(db.state.features[0].user_id).toBeNull();
    expect(db.state.features[0].idempotency_key).toBeTruthy();
    expect(db.state.detections).toHaveLength(1);
    expect(db.state.detections[0].user_id).toBeNull();
    expect(db.state.detections[0].idempotency_key).toBe(db.state.features[0].idempotency_key);
    expect(db.state.detections[0].status).toBe('DETECTED');
  });

  test('retries atomic window persistence safely without acknowledging pending events early', async () => {
    const events = [makeEvent(0)];
    const db = createDatabase(events, { failDetectionOnce: true });
    const { fetchImpl } = makeFetch(events);
    const processor = makeProcessor(fetchImpl, db.adminDb);
    await expect(processor.process({ userDb: db.userDb, requestId: 'request-1234567890', actorId: ADMIN_ID, maxWindows: 1 })).rejects.toMatchObject({ statusCode: 500 });
    expect(db.state.queue[0].processed_at).toBeNull();
    expect(db.state.features).toHaveLength(0);
    await processor.process({ userDb: db.userDb, requestId: 'request-1234567891', actorId: ADMIN_ID, maxWindows: 1 });
    expect(db.state.features).toHaveLength(1);
    expect(db.state.detections).toHaveLength(1);
    expect(db.state.queue[0].processed_at).not.toBeNull();
  });

  test('does not acknowledge a window when atomic feature persistence fails', async () => {
    const events = [makeEvent(0)];
    const db = createDatabase(events, { failFeatureOnce: true });
    const { fetchImpl } = makeFetch(events);
    const processor = makeProcessor(fetchImpl, db.adminDb);
    await expect(processor.process({ userDb: db.userDb, requestId: 'request-1234567890', actorId: ADMIN_ID, maxWindows: 1 })).rejects.toMatchObject({ statusCode: 500 });
    expect(db.state.queue[0].processed_at).toBeNull();
    await processor.process({ userDb: db.userDb, requestId: 'request-1234567891', actorId: ADMIN_ID, maxWindows: 1 });
    expect(db.state.features).toHaveLength(1);
    expect(db.state.detections).toHaveLength(1);
    expect(db.state.queue[0].processed_at).not.toBeNull();
  });

  test('retries idempotently if atomic queue acknowledgement fails', async () => {
    const events = [makeEvent(0)];
    const db = createDatabase(events, { failQueueAckOnce: true });
    const { fetchImpl } = makeFetch(events);
    const processor = makeProcessor(fetchImpl, db.adminDb);
    await expect(processor.process({ userDb: db.userDb, requestId: 'request-1234567890', actorId: ADMIN_ID, maxWindows: 1 })).rejects.toMatchObject({ statusCode: 500 });
    await processor.process({ userDb: db.userDb, requestId: 'request-1234567891', actorId: ADMIN_ID, maxWindows: 1 });
    expect(db.state.features).toHaveLength(1);
    expect(db.state.detections).toHaveLength(1);
    expect(db.state.queue[0].processed_at).not.toBeNull();
  });

  test('does not advance the checkpoint on ML timeout or invalid response', async () => {
    const events = [makeEvent(0)];
    const db = createDatabase(events);
    const timeout = makeProcessor(jest.fn().mockRejectedValue(new Error('timeout')), db.adminDb);
    await expect(timeout.process({ userDb: db.userDb, requestId: 'request-1234567890', actorId: ADMIN_ID, maxWindows: 1 })).rejects.toMatchObject({ statusCode: 503 });
    expect(db.state.queue[0].processed_at).toBeNull();

    const invalid = makeProcessor(makeFetch(events, { invalid: true }).fetchImpl, db.adminDb);
    await expect(invalid.process({ userDb: db.userDb, requestId: 'request-1234567891', actorId: ADMIN_ID, maxWindows: 1 })).rejects.toMatchObject({ statusCode: 503 });
    expect(db.state.queue[0].processed_at).toBeNull();
  });

  test('paginates a large single-hour window and keeps every audit event immutable', async () => {
    const events = Array.from({ length: 251 }, (_, index) => makeEvent(index));
    const db = createDatabase(events);
    const { fetchImpl, calls } = makeFetch(events);
    const processor = makeProcessor(fetchImpl, db.adminDb);
    const result = await processor.process({ userDb: db.userDb, requestId: 'request-1234567890', actorId: ADMIN_ID, maxWindows: 1 });
    expect(result.eventsProcessed).toBe(251);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(db.state.auditMutations).toBe(0);
    expect(calls[0].options.headers['X-Request-Id']).toBe('request-1234567890');
  });
});
