/**
 * Supabase Client Factory & Context Management
 * 
 * Enforces architectural boundary:
 * 1. createUserClient(jwt): Preserves end-user JWT context when calling RPCs or tables,
 *    ensuring PostgreSQL auth.uid() reflects the real authenticated user.
 * 2. getServiceRoleClient(): Administrative client strictly for background,
 *    invitation, or system-level administrative operations.
 */

const { createClient } = require('@supabase/supabase-js');
const { env } = require('./env');
const { logger } = require('../utils/logger');

let serviceRoleClientInstance = null;
let anonClientInstance = null;

function getResolvedConfig() {
  const isTest = process.env.NODE_ENV === 'test' || env.NODE_ENV === 'test';
  const url = env.SUPABASE_URL || (isTest ? 'https://test-project.supabase.co' : '');
  const anonKey = env.SUPABASE_ANON_KEY || (isTest ? 'test-anon-key' : '');
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY || (isTest ? 'test-service-role-key' : '');

  return { url, anonKey, serviceRoleKey };
}

/**
 * Returns a Supabase client scoped to an end-user's verified JWT.
 * This is the MANDATORY client for document mutations and user data access.
 * 
 * @param {string} token - The raw Bearer JWT from the verified client
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
function createUserClient(token) {
  if (!token) {
    throw new Error('User JWT token is required to create a scoped Supabase client');
  }

  const { url, anonKey } = getResolvedConfig();

  if (!url || !anonKey) {
    throw new Error('Supabase configuration missing (SUPABASE_URL or SUPABASE_ANON_KEY)');
  }

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  });
}

/**
 * Returns the administrative Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Restricted to narrowly-scoped administrative/internal tasks (e.g., user invites, readiness probe).
 * 
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
function getServiceRoleClient() {
  if (!serviceRoleClientInstance) {
    const { url, serviceRoleKey } = getResolvedConfig();

    if (!url || !serviceRoleKey) {
      throw new Error('Supabase service role configuration missing');
    }

    serviceRoleClientInstance = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    });
    logger.debug('Initialized Supabase service_role client singleton');
  }

  return serviceRoleClientInstance;
}

/**
 * Returns the public anon Supabase client.
 * 
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
function getAnonClient() {
  if (!anonClientInstance) {
    const { url, anonKey } = getResolvedConfig();

    if (!url || !anonKey) {
      throw new Error('Supabase anon configuration missing');
    }

    anonClientInstance = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    });
  }

  return anonClientInstance;
}

module.exports = {
  createUserClient,
  getServiceRoleClient,
  getAnonClient
};
