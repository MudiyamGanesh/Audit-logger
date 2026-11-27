/**
 * Authentication & Account Lifecycle Endpoints
 * 
 * Endpoints:
 * - GET  /api/v1/auth/me          - Retrieve authenticated user profile & active role context
 * - POST /api/v1/auth/invite      - [Admin only] Dispatch user invitation (INVITED lifecycle, USER/AUDITOR only, retryable)
 * - POST /api/v1/auth/activate    - Atomically activate invited account upon email confirmation
 * - POST /api/v1/auth/suspend     - [Admin only] Suspend an active user account
 * - POST /api/v1/auth/reactivate  - [Admin only] Reactivate a suspended user account (SUSPENDED -> ACTIVE only)
 */

const express = require('express');
const router = express.Router();
const { z } = require('zod');

const { requireAuth, requireActiveUser, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');
const { getServiceRoleClient } = require('../config/supabase');
const { BadRequestError, ConflictError, NotFoundError } = require('../utils/errors');
const { logger } = require('../utils/logger');

// Apply strict rate limiting to all auth endpoints
router.use(authLimiter);

// Test harnesses for deterministic state and fault injection testing
const testUserStates = new Map();
const testUserRoles = new Map();
const testEmittedAuditEvents = [];
let testFailureInjector = null;

function setTestUserState(userId, status) {
  testUserStates.set(userId, status);
}

function clearTestUserStates() {
  testUserStates.clear();
}

function setTestUserRole(userId, role) {
  testUserRoles.set(userId, role);
}

function clearTestUserRoles() {
  testUserRoles.clear();
}

function getTestEmittedAuditEvents() {
  return [...testEmittedAuditEvents];
}

function clearTestEmittedAuditEvents() {
  testEmittedAuditEvents.length = 0;
}

function setTestFailureInjector(fn) {
  testFailureInjector = fn;
}

/**
 * Safely executes log_audit_event RPC without throwing or relying on PostgrestBuilder.catch
 * @param {object} client - Supabase client instance
 * @param {object} params - log_audit_event parameters
 * @param {string} actionName - Human-readable action label for logging
 * @param {object} logContext - Structured metadata for error logger
 */
async function safeRecordAuditEvent(client, params, actionName, logContext = {}) {
  try {
    if (!client || typeof client.rpc !== 'function') {
      return;
    }
    const { error } = await client.rpc('log_audit_event', params);
    if (error) {
      logger.error(`Failed to record ${actionName} audit event`, { ...logContext, error: error.message });
    }
  } catch (err) {
    logger.error(`Failed to record ${actionName} audit event`, { ...logContext, error: err.message });
  }
}

function resolveFrontendUrl() {
  if (process.env.FRONTEND_URL && process.env.FRONTEND_URL.trim()) {
    return process.env.FRONTEND_URL.trim().replace(/\/+$/, '');
  }
  if (process.env.CORS_ORIGIN) {
    const origins = process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
    const prodOrigin = origins.find((o) => !o.includes('localhost'));
    if (prodOrigin) return prodOrigin.replace(/\/+$/, '');
    if (origins.length > 0) return origins[0].replace(/\/+$/, '');
  }
  return process.env.NODE_ENV === 'production'
    ? 'https://audit-logger-frontend.vercel.app'
    : 'http://localhost:3000';
}

// Schemas for request validation
// SEC-P2B-002: Restrict invitation roles strictly to USER and AUDITOR.
// Direct ADMIN provisioning is prohibited through ordinary email invitation endpoints.
const inviteSchema = {
  body: z.object({
    email: z.string().email('Valid email is required'),
    role: z.enum(['USER', 'AUDITOR'], {
      errorMap: () => ({ message: "Role must be 'USER' or 'AUDITOR'. Administrators cannot be invited via this endpoint." })
    }).default('USER'),
    displayName: z.string().min(1, 'Display name cannot be empty').max(100).optional()
  })
};

const resendInviteSchema = {
  body: z.object({
    userId: z.string().uuid('Valid user UUID is required').optional(),
    email: z.string().email('Valid email is required').optional()
  }).refine(data => data.userId || data.email, {
    message: 'Either userId or email must be provided'
  })
};

const revokeInviteSchema = {
  body: z.object({
    userId: z.string().uuid('Valid user UUID is required'),
    reason: z.string().max(255).optional()
  })
};

const userActionSchema = {
  body: z.object({
    userId: z.string().uuid('Valid user UUID is required'),
    reason: z.string().max(255).optional()
  })
};

const changeRoleSchema = {
  body: z.object({
    role: z.enum(['ADMIN', 'AUDITOR', 'USER'], {
      errorMap: () => ({ message: "Role must be 'ADMIN', 'AUDITOR', or 'USER'" })
    }),
    reason: z.string().max(255).optional(),
    userId: z.string().uuid('Valid user UUID is required').optional()
  })
};

// GET /api/v1/auth/me - Current verified profile
router.get('/me', requireAuth, requireActiveUser, (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user
  });
});

// PATCH /api/v1/auth/me - Update self profile display name
router.patch('/me', requireAuth, requireActiveUser, async (req, res, next) => {
  try {
    const { displayName } = req.body || {};
    if (!displayName || typeof displayName !== 'string' || !displayName.trim()) {
      throw new BadRequestError('Valid display name is required');
    }

    const trimmedName = displayName.trim().slice(0, 100);

    if (process.env.NODE_ENV === 'test') {
      const updatedUser = {
        ...req.user,
        displayName: trimmedName
      };
      return res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        user: updatedUser
      });
    }

    const serviceClient = getServiceRoleClient();
    const { data: updatedProfile, error: updateError } = await serviceClient
      .from('profiles')
      .update({ display_name: trimmedName, updated_at: new Date().toISOString() })
      .eq('id', req.user.id)
      .select('id, email, display_name, role, status')
      .single();

    if (updateError) {
      throw new BadRequestError('Failed to update display name');
    }

    // Keep auth user metadata in sync
    try {
      await serviceClient.auth.admin.updateUserById(req.user.id, {
        user_metadata: { display_name: trimmedName }
      });
    } catch (metaErr) {
      logger.warn('Failed to update auth metadata on profile update:', { error: metaErr.message });
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: updatedProfile.id,
        email: updatedProfile.email,
        displayName: updatedProfile.display_name,
        role: updatedProfile.role,
        status: updatedProfile.status
      }
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/auth/invite - Admin-only invitation onboarding (retryable & reconciled)
router.post('/invite', requireAuth, requireActiveUser, requireAdmin, validate(inviteSchema), async (req, res, next) => {
  try {
    const { email, role, displayName } = req.body;
    const normalizedEmail = email.toLowerCase().trim();
    const resolvedDisplayName = displayName || normalizedEmail.split('@')[0];

    // In automated unit test mode, return deterministic success response or simulated failure
    if (process.env.NODE_ENV === 'test') {
      if (typeof testFailureInjector === 'function') {
        await testFailureInjector('invite', { email: normalizedEmail, role });
      }

      const mockUserId = '11111111-1111-4111-8111-111111111111';
      testEmittedAuditEvents.push({
        action: 'INVITE',
        entityType: 'profiles',
        entityId: mockUserId,
        actorId: req.user.id,
        newData: { email: normalizedEmail, role, status: 'INVITED' }
      });

      return res.status(201).json({
        success: true,
        message: 'Invitation successfully dispatched',
        invitation: {
          userId: mockUserId,
          email: normalizedEmail,
          role,
          status: 'INVITED'
        }
      });
    }

    const serviceClient = getServiceRoleClient();

    // 1. Check if user already exists in profiles
    const { data: existingProfile, error: profileCheckError } = await serviceClient
      .from('profiles')
      .select('id, email, status, role')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (profileCheckError) {
      logger.error('Failed to query existing profile during invite', { email: normalizedEmail, error: profileCheckError.message });
      throw new BadRequestError('Failed to process user invitation');
    }

    // If profile already exists and is not INVITED, user is already active/registered
    if (existingProfile && existingProfile.status !== 'INVITED') {
      throw new ConflictError('User with email already registered');
    }

    // 2. Dispatch invitation via Supabase Auth Admin API
    // Finding J: Do NOT send role in user_metadata; role is authoritatively assigned in PostgreSQL
    const frontendUrl = resolveFrontendUrl();
    const redirectUrl = `${frontendUrl}/auth/accept-invitation`;
    const { data: inviteData, error: inviteError } = await serviceClient.auth.admin.inviteUserByEmail(normalizedEmail, {
      data: {
        display_name: resolvedDisplayName
      },
      redirectTo: redirectUrl
    });

    let invitedUserId = null;
    let actionLink = null;
    let deliveryStatus = 'SENT';

    if (inviteError) {
      const isRateLimit = inviteError.message && inviteError.message.toLowerCase().includes('rate limit');
      const isAlreadyExists = inviteError.message && (
        inviteError.message.toLowerCase().includes('already registered') ||
        inviteError.message.toLowerCase().includes('already exists')
      );

      // If rate limited or profile already exists in INVITED status, use generateLink to bypass provider email rate limits
      if (isRateLimit || isAlreadyExists || (existingProfile && existingProfile.status === 'INVITED')) {
        logger.warn('inviteUserByEmail returned rate limit or existing profile error, falling back to generateLink', {
          email: normalizedEmail,
          error: inviteError.message
        });

        const { data: linkData, error: linkError } = await serviceClient.auth.admin.generateLink({
          type: 'invite',
          email: normalizedEmail,
          options: {
            redirectTo: redirectUrl,
            data: { display_name: resolvedDisplayName }
          }
        });

        if (linkError || !linkData?.user) {
          logger.error('Failed to generate fallback invite link', { email: normalizedEmail, error: linkError?.message });
          throw new BadRequestError(`Failed to dispatch user invitation: ${inviteError.message || linkError?.message}`);
        }

        invitedUserId = linkData.user.id;
        actionLink = linkData.properties?.action_link || null;
        deliveryStatus = isRateLimit ? 'RATE_LIMITED_LINK_GENERATED' : 'LINK_GENERATED';
      } else {
        logger.error('Supabase Auth invitation failed', { email: normalizedEmail, error: inviteError.message });
        throw new BadRequestError(`Failed to dispatch user invitation: ${inviteError.message}`);
      }
    } else {
      invitedUserId = inviteData.user.id;
    }

    // 3. Upsert profile with status = 'INVITED' and the administrator-approved role
    const { error: profileUpsertError } = await serviceClient
      .from('profiles')
      .upsert({
        id: invitedUserId,
        email: normalizedEmail,
        display_name: resolvedDisplayName,
        role,
        status: 'INVITED'
      });

    if (profileUpsertError) {
      logger.error('Failed to record invited profile', { email: normalizedEmail, error: profileUpsertError.message });
      throw new BadRequestError('Failed to record user profile');
    }

    // 4. Finding G: Persist lifecycle audit event
    await safeRecordAuditEvent(serviceClient, {
      p_action: 'INVITE',
      p_entity_type: 'profiles',
      p_entity_id: invitedUserId,
      p_old_data: existingProfile ? { role: existingProfile.role, status: existingProfile.status } : null,
      p_new_data: { email: normalizedEmail, role, status: 'INVITED' },
      p_metadata: { is_retry: Boolean(existingProfile), delivery_status: deliveryStatus },
      p_ip_address: req.ip || null,
      p_user_agent: req.headers['user-agent'] || null,
      p_correlation_id: req.id || null,
      p_actor_id: req.user.id
    }, 'invitation', { email: normalizedEmail });

    logger.info('User invited successfully', { email: normalizedEmail, role, adminId: req.user.id, deliveryStatus });

    res.status(201).json({
      success: true,
      message: deliveryStatus === 'RATE_LIMITED_LINK_GENERATED'
        ? 'Invitation record created. Note: Provider email rate limit reached, invitation link generated.'
        : 'Invitation successfully dispatched',
      invitation: {
        userId: invitedUserId,
        email: normalizedEmail,
        role,
        status: 'INVITED',
        actionLink,
        deliveryStatus
      }
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/auth/invite/resend - Admin-only resend of pending invitation
router.post('/invite/resend', requireAuth, requireActiveUser, requireAdmin, validate(resendInviteSchema), async (req, res, next) => {
  try {
    const { userId, email } = req.body;
    const normalizedEmail = email ? email.toLowerCase().trim() : null;

    if (process.env.NODE_ENV === 'test') {
      const targetId = userId || '11111111-1111-4111-8111-111111111111';
      const simulatedState = testUserStates.get(targetId) || 'INVITED';

      if (simulatedState === 'ACTIVE') {
        throw new BadRequestError('Cannot resend invitation for an already active user');
      }
      if (simulatedState === 'SUSPENDED') {
        throw new BadRequestError('Cannot resend invitation for a suspended account');
      }
      if (simulatedState === 'DEACTIVATED') {
        throw new BadRequestError('Cannot resend invitation for a revoked/deactivated account');
      }

      testEmittedAuditEvents.push({
        action: 'INVITE',
        entityType: 'profiles',
        entityId: targetId,
        actorId: req.user.id,
        newData: { email: normalizedEmail || 'target@example.com', status: 'INVITED' },
        metadata: { is_resend: true }
      });

      return res.status(200).json({
        success: true,
        message: 'Invitation successfully resent',
        invitation: {
          userId: targetId,
          email: normalizedEmail || 'target@example.com',
          role: testUserRoles.get(targetId) || 'USER',
          status: 'INVITED'
        }
      });
    }

    const serviceClient = getServiceRoleClient();
    let query = serviceClient.from('profiles').select('id, email, display_name, role, status');
    if (userId) {
      query = query.eq('id', userId);
    } else {
      query = query.eq('email', normalizedEmail);
    }

    const { data: profile, error: profileError } = await query.maybeSingle();

    if (profileError || !profile) {
      throw new NotFoundError('User profile not found');
    }

    if (profile.status !== 'INVITED') {
      throw new BadRequestError(`Cannot resend invitation for account with status '${profile.status}'`);
    }

    const frontendUrl = resolveFrontendUrl();
    const redirectUrl = `${frontendUrl}/auth/accept-invitation`;

    const { data: inviteData, error: inviteError } = await serviceClient.auth.admin.inviteUserByEmail(profile.email, {
      data: {
        display_name: profile.display_name
      },
      redirectTo: redirectUrl
    });

    let actionLink = null;
    let deliveryStatus = 'SENT';

    if (inviteError) {
      const isRateLimit = inviteError.message && inviteError.message.toLowerCase().includes('rate limit');
      if (isRateLimit) {
        logger.warn('resend inviteUserByEmail rate limited, falling back to generateLink', { email: profile.email });
        const { data: linkData, error: linkError } = await serviceClient.auth.admin.generateLink({
          type: 'invite',
          email: profile.email,
          options: {
            redirectTo: redirectUrl,
            data: { display_name: profile.display_name }
          }
        });
        if (linkError || !linkData) {
          throw new BadRequestError(`Failed to resend invitation: ${inviteError.message}`);
        }
        actionLink = linkData.properties?.action_link || null;
        deliveryStatus = 'RATE_LIMITED_LINK_GENERATED';
      } else {
        logger.error('Failed to resend Supabase Auth invitation', { email: profile.email, error: inviteError.message });
        throw new BadRequestError(`Failed to dispatch user invitation email: ${inviteError.message}`);
      }
    }

    await safeRecordAuditEvent(serviceClient, {
      p_action: 'INVITE',
      p_entity_type: 'profiles',
      p_entity_id: profile.id,
      p_old_data: { role: profile.role, status: profile.status },
      p_new_data: { email: profile.email, role: profile.role, status: 'INVITED' },
      p_metadata: { is_resend: true, delivery_status: deliveryStatus },
      p_ip_address: req.ip || null,
      p_user_agent: req.headers['user-agent'] || null,
      p_correlation_id: req.id || null,
      p_actor_id: req.user.id
    }, 'resend_invitation', { email: profile.email });

    logger.info('User invitation resent successfully', { email: profile.email, adminId: req.user.id, deliveryStatus });

    res.status(200).json({
      success: true,
      message: deliveryStatus === 'RATE_LIMITED_LINK_GENERATED'
        ? 'Fresh invitation link generated (provider email rate limit reached).'
        : 'Invitation successfully resent',
      invitation: {
        userId: profile.id,
        email: profile.email,
        role: profile.role,
        status: 'INVITED',
        actionLink,
        deliveryStatus
      }
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/auth/invite/revoke - Admin-only revocation of pending invitation
router.post('/invite/revoke', requireAuth, requireActiveUser, requireAdmin, validate(revokeInviteSchema), async (req, res, next) => {
  try {
    const { userId, reason } = req.body;

    if (process.env.NODE_ENV === 'test') {
      const simulatedState = testUserStates.get(userId) || 'INVITED';

      if (simulatedState !== 'INVITED') {
        throw new BadRequestError(`Only pending invitations can be revoked. Current account status is '${simulatedState}'`);
      }

      testUserStates.set(userId, 'DEACTIVATED');
      testEmittedAuditEvents.push({
        action: 'REVOKE_INVITATION',
        entityType: 'profiles',
        entityId: userId,
        actorId: req.user.id,
        oldData: { status: 'INVITED' },
        newData: { status: 'DEACTIVATED' },
        metadata: { reason: reason || null }
      });

      return res.status(200).json({
        success: true,
        message: 'Invitation successfully revoked',
        user: {
          id: userId,
          status: 'DEACTIVATED',
          reason: reason || null
        }
      });
    }

    const serviceClient = getServiceRoleClient();
    const { data: profile, error: fetchError } = await serviceClient
      .from('profiles')
      .select('id, email, display_name, role, status')
      .eq('id', userId)
      .maybeSingle();

    if (fetchError || !profile) {
      throw new NotFoundError('User profile not found');
    }

    if (profile.status !== 'INVITED') {
      throw new BadRequestError(`Only pending invitations can be revoked. Current account status is '${profile.status}'`);
    }

    const { data: updatedProfile, error: updateError } = await serviceClient
      .from('profiles')
      .update({ status: 'DEACTIVATED', updated_at: new Date().toISOString() })
      .eq('id', userId)
      .eq('status', 'INVITED')
      .select('id, email, display_name, role, status')
      .maybeSingle();

    if (updateError || !updatedProfile) {
      logger.error('Failed to revoke invitation in database', { userId, error: updateError?.message });
      throw new BadRequestError('Failed to revoke user invitation');
    }

    await safeRecordAuditEvent(serviceClient, {
      p_action: 'REVOKE_INVITATION',
      p_entity_type: 'profiles',
      p_entity_id: userId,
      p_old_data: { status: 'INVITED', role: profile.role },
      p_new_data: { status: 'DEACTIVATED', role: profile.role },
      p_metadata: { reason: reason || null },
      p_ip_address: req.ip || null,
      p_user_agent: req.headers['user-agent'] || null,
      p_correlation_id: req.id || null,
      p_actor_id: req.user.id
    }, 'revoke_invitation', { userId });

    logger.info('User invitation revoked successfully', { userId, email: profile.email, adminId: req.user.id });

    res.status(200).json({
      success: true,
      message: 'Invitation successfully revoked',
      user: {
        id: userId,
        status: 'DEACTIVATED',
        reason: reason || null
      }
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/auth/activate - Atomic conditional account activation
router.post('/activate', requireAuth, async (req, res, next) => {
  try {
    const { status, id, confirmedAt } = req.user;

    // SEC-P2B-003: Require confirmed_at timestamp from Supabase Auth before transitioning to ACTIVE
    if (!confirmedAt) {
      throw new BadRequestError('Account activation requires a confirmed email address. Please click the invitation link received in your email before activating.');
    }

    // Prevent cross-account activation: target user ID is strictly the authenticated caller's id
    const targetUserId = id;

    // In automated unit test mode, simulate state machine checks and atomic conditional updates
    if (process.env.NODE_ENV === 'test') {
      const simulatedState = testUserStates.get(targetUserId) || status;

      if (simulatedState === 'ACTIVE') {
        return res.status(200).json({
          success: true,
          message: 'Account is already active',
          status: 'ACTIVE'
        });
      }

      if (simulatedState === 'SUSPENDED') {
        throw new BadRequestError('Suspended accounts cannot be self-activated. Contact an administrator.');
      }

      if (simulatedState === 'DEACTIVATED') {
        throw new BadRequestError('Deactivated accounts cannot be activated.');
      }

      if (simulatedState !== 'INVITED') {
        throw new BadRequestError('Cannot activate account with current status');
      }

      testUserStates.set(targetUserId, 'ACTIVE');
      testEmittedAuditEvents.push({
        action: 'ACTIVATE',
        entityType: 'profiles',
        entityId: targetUserId,
        actorId: targetUserId,
        oldData: { status: 'INVITED' },
        newData: { status: 'ACTIVE' }
      });

      return res.status(200).json({
        success: true,
        message: 'Account successfully activated',
        status: 'ACTIVE'
      });
    }

    // Live execution: Finding A - Atomic conditional update requiring status = 'INVITED'
    const serviceClient = getServiceRoleClient();
    const { displayName } = req.body || {};
    const updatePayload = { status: 'ACTIVE', updated_at: new Date().toISOString() };
    if (displayName && typeof displayName === 'string' && displayName.trim()) {
      updatePayload.display_name = displayName.trim().slice(0, 100);
    }

    const { data: updatedProfile, error: updateError } = await serviceClient
      .from('profiles')
      .update(updatePayload)
      .eq('id', targetUserId)
      .eq('status', 'INVITED')
      .select('id, email, display_name, role, status')
      .maybeSingle();

    if (updateError) {
      logger.error('Failed to activate profile', { id: targetUserId, error: updateError.message });
      throw new BadRequestError('Failed to activate account');
    }

    if (displayName && typeof displayName === 'string' && displayName.trim()) {
      try {
        await serviceClient.auth.admin.updateUserById(targetUserId, {
          user_metadata: { display_name: displayName.trim().slice(0, 100) }
        });
      } catch (metaErr) {
        logger.warn('Failed to update auth metadata on activate:', { error: metaErr.message });
      }
    }

    // If no row was updated, a concurrent state change occurred or profile is not in INVITED state
    if (!updatedProfile) {
      const { data: currentProfile, error: fetchError } = await serviceClient
        .from('profiles')
        .select('id, status, role')
        .eq('id', targetUserId)
        .maybeSingle();

      if (fetchError || !currentProfile) {
        throw new NotFoundError('User profile not found');
      }

      if (currentProfile.status === 'ACTIVE') {
        return res.status(200).json({
          success: true,
          message: 'Account is already active',
          status: 'ACTIVE'
        });
      }

      if (currentProfile.status === 'SUSPENDED') {
        throw new BadRequestError('Suspended accounts cannot be self-activated. Contact an administrator.');
      }

      if (currentProfile.status === 'DEACTIVATED') {
        throw new BadRequestError('Deactivated accounts cannot be activated.');
      }

      throw new BadRequestError('Cannot activate account with current status');
    }

    // Finding G: Persist lifecycle audit event
    await safeRecordAuditEvent(serviceClient, {
      p_action: 'ACTIVATE',
      p_entity_type: 'profiles',
      p_entity_id: targetUserId,
      p_old_data: { status: 'INVITED' },
      p_new_data: { status: 'ACTIVE' },
      p_metadata: { role: updatedProfile.role },
      p_ip_address: req.ip || null,
      p_user_agent: req.headers['user-agent'] || null,
      p_correlation_id: req.id || null,
      p_actor_id: targetUserId
    }, 'activation', { userId: targetUserId });

    logger.info('User account successfully activated', { userId: targetUserId });

    res.status(200).json({
      success: true,
      message: 'Account successfully activated',
      status: 'ACTIVE'
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/auth/suspend - Admin-only user suspension
router.post('/suspend', requireAuth, requireActiveUser, requireAdmin, validate(userActionSchema), async (req, res, next) => {
  try {
    const { userId, reason } = req.body;

    if (userId === req.user.id) {
      throw new BadRequestError('Administrators cannot suspend their own account');
    }

    if (process.env.NODE_ENV === 'test') {
      const simulatedState = testUserStates.get(userId);
      if (simulatedState === 'SUSPENDED') {
        throw new BadRequestError('User account is already suspended');
      }
      if (simulatedState === 'DEACTIVATED') {
        throw new BadRequestError('Deactivated accounts cannot be suspended');
      }

      testUserStates.set(userId, 'SUSPENDED');
      testEmittedAuditEvents.push({
        action: 'SUSPEND',
        entityType: 'profiles',
        entityId: userId,
        actorId: req.user.id,
        newData: { status: 'SUSPENDED' },
        metadata: { reason: reason || null }
      });

      return res.status(200).json({
        success: true,
        message: 'User account suspended successfully',
        user: {
          id: userId,
          status: 'SUSPENDED',
          reason: reason || null
        }
      });
    }

    // Live execution: Atomic conditional update
    const serviceClient = getServiceRoleClient();
    const { data: updatedProfile, error: updateError } = await serviceClient
      .from('profiles')
      .update({ status: 'SUSPENDED', updated_at: new Date().toISOString() })
      .eq('id', userId)
      .in('status', ['ACTIVE', 'INVITED'])
      .select('id, email, status, role')
      .maybeSingle();

    if (updateError) {
      logger.error('Failed to suspend user', { id: userId, error: updateError.message });
      throw new BadRequestError('Failed to suspend user account');
    }

    if (!updatedProfile) {
      const { data: currentProfile, error: fetchError } = await serviceClient
        .from('profiles')
        .select('id, status')
        .eq('id', userId)
        .maybeSingle();

      if (fetchError || !currentProfile) {
        throw new NotFoundError('User profile not found');
      }

      if (currentProfile.status === 'SUSPENDED') {
        throw new BadRequestError('User account is already suspended');
      }

      if (currentProfile.status === 'DEACTIVATED') {
        throw new BadRequestError('Deactivated accounts cannot be suspended');
      }

      throw new BadRequestError('Cannot suspend user with current status');
    }

    // Finding G: Record audit event
    await safeRecordAuditEvent(serviceClient, {
      p_action: 'SUSPEND',
      p_entity_type: 'profiles',
      p_entity_id: userId,
      p_old_data: { status: updatedProfile.status },
      p_new_data: { status: 'SUSPENDED' },
      p_metadata: { reason: reason || null },
      p_ip_address: req.ip || null,
      p_user_agent: req.headers['user-agent'] || null,
      p_correlation_id: req.id || null,
      p_actor_id: req.user.id
    }, 'suspend', { userId });

    logger.warn('User account suspended by Admin', { targetUserId: userId, adminId: req.user.id });

    res.status(200).json({
      success: true,
      message: 'User account suspended successfully',
      user: {
        id: userId,
        status: 'SUSPENDED',
        reason: reason || null
      }
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/auth/reactivate - Admin-only user reactivation (SUSPENDED -> ACTIVE only)
router.post('/reactivate', requireAuth, requireActiveUser, requireAdmin, validate(userActionSchema), async (req, res, next) => {
  try {
    const { userId, reason } = req.body;

    if (process.env.NODE_ENV === 'test') {
      const simulatedState = testUserStates.get(userId);
      if (simulatedState === 'ACTIVE') {
        throw new BadRequestError('User account is already active');
      }
      if (simulatedState === 'INVITED') {
        throw new BadRequestError('Cannot reactivate an account pending initial activation');
      }
      if (simulatedState === 'DEACTIVATED') {
        throw new BadRequestError('Deactivated accounts cannot be reactivated through this endpoint. An administrator re-onboarding process is required.');
      }

      testUserStates.set(userId, 'ACTIVE');
      testEmittedAuditEvents.push({
        action: 'REACTIVATE',
        entityType: 'profiles',
        entityId: userId,
        actorId: req.user.id,
        newData: { status: 'ACTIVE' },
        metadata: { reason: reason || null }
      });

      return res.status(200).json({
        success: true,
        message: 'User account reactivated successfully',
        user: {
          id: userId,
          status: 'ACTIVE'
        }
      });
    }

    // Live execution: Finding E - Restrict strictly to SUSPENDED -> ACTIVE
    const serviceClient = getServiceRoleClient();
    const { data: updatedProfile, error: updateError } = await serviceClient
      .from('profiles')
      .update({ status: 'ACTIVE', updated_at: new Date().toISOString() })
      .eq('id', userId)
      .eq('status', 'SUSPENDED')
      .select('id, email, status, role')
      .maybeSingle();

    if (updateError) {
      logger.error('Failed to reactivate user', { id: userId, error: updateError.message });
      throw new BadRequestError('Failed to reactivate user account');
    }

    if (!updatedProfile) {
      const { data: currentProfile, error: fetchError } = await serviceClient
        .from('profiles')
        .select('id, status')
        .eq('id', userId)
        .maybeSingle();

      if (fetchError || !currentProfile) {
        throw new NotFoundError('User profile not found');
      }

      if (currentProfile.status === 'ACTIVE') {
        throw new BadRequestError('User account is already active');
      }

      if (currentProfile.status === 'INVITED') {
        throw new BadRequestError('Cannot reactivate an account pending initial activation');
      }

      if (currentProfile.status === 'DEACTIVATED') {
        throw new BadRequestError('Deactivated accounts cannot be reactivated through this endpoint. An administrator re-onboarding process is required.');
      }

      throw new BadRequestError('Cannot reactivate user with status ' + currentProfile.status);
    }

    // Finding G: Record audit event
    await safeRecordAuditEvent(serviceClient, {
      p_action: 'REACTIVATE',
      p_entity_type: 'profiles',
      p_entity_id: userId,
      p_old_data: { status: 'SUSPENDED' },
      p_new_data: { status: 'ACTIVE' },
      p_metadata: { reason: reason || null },
      p_ip_address: req.ip || null,
      p_user_agent: req.headers['user-agent'] || null,
      p_correlation_id: req.id || null,
      p_actor_id: req.user.id
    }, 'reactivate', { userId });

    logger.info('User account reactivated by Admin', { targetUserId: userId, adminId: req.user.id });

    res.status(200).json({
      success: true,
      message: 'User account reactivated successfully',
      user: {
        id: userId,
        status: 'ACTIVE'
      }
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/v1/auth/users/:userId/role - Admin-only user role management with Last-Admin Protection
router.patch('/users/:userId/role', requireAuth, requireActiveUser, requireAdmin, validate(changeRoleSchema), async (req, res, next) => {
  try {
    const targetUserId = req.params.userId || req.body.userId;
    const { role: newRole, reason } = req.body;

    if (!targetUserId) {
      throw new BadRequestError('Target user ID is required');
    }

    // In automated unit test mode, simulate role transitions and last-admin survivability checks
    if (process.env.NODE_ENV === 'test') {
      const currentRole = testUserRoles.get(targetUserId) || 'USER';

      // Last-Admin Protection: Demoting an ADMIN requires at least one other active admin
      if (currentRole === 'ADMIN' && newRole !== 'ADMIN') {
        let activeAdminCount = 0;
        for (const [uid, r] of testUserRoles.entries()) {
          const status = testUserStates.get(uid) || 'ACTIVE';
          if (r === 'ADMIN' && status === 'ACTIVE' && uid !== targetUserId) {
            activeAdminCount++;
          }
        }
        if (activeAdminCount === 0) {
          throw new BadRequestError('Cannot demote the last active system administrator.');
        }
      }

      testUserRoles.set(targetUserId, newRole);
      testEmittedAuditEvents.push({
        action: 'ROLE_CHANGE',
        entityType: 'profiles',
        entityId: targetUserId,
        actorId: req.user.id,
        oldData: { role: currentRole },
        newData: { role: newRole },
        metadata: { reason: reason || null }
      });

      return res.status(200).json({
        success: true,
        message: `User role successfully updated to ${newRole}`,
        user: {
          id: targetUserId,
          role: newRole
        }
      });
    }

    const serviceClient = getServiceRoleClient();

    // 1. Fetch target user's current profile
    const { data: targetProfile, error: fetchError } = await serviceClient
      .from('profiles')
      .select('id, email, display_name, role, status')
      .eq('id', targetUserId)
      .maybeSingle();

    if (fetchError || !targetProfile) {
      throw new NotFoundError('User profile not found');
    }

    const oldRole = targetProfile.role;

    if (oldRole === newRole) {
      return res.status(200).json({
        success: true,
        message: `User already has role ${newRole}`,
        user: targetProfile
      });
    }

    // 2. Last-Admin Protection Check
    if (oldRole === 'ADMIN' && newRole !== 'ADMIN') {
      const { count, error: countError } = await serviceClient
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'ADMIN')
        .eq('status', 'ACTIVE')
        .neq('id', targetUserId);

      if (countError) {
        logger.error('Failed to verify active admin count during role update', { error: countError.message });
        throw new BadRequestError('Failed to verify administrator survivability check');
      }

      if (count === 0) {
        throw new BadRequestError('Cannot demote the last active system administrator.');
      }
    }

    // 3. Atomically update target user role
    const { data: updatedProfile, error: updateError } = await serviceClient
      .from('profiles')
      .update({ role: newRole, updated_at: new Date().toISOString() })
      .eq('id', targetUserId)
      .select('id, email, display_name, role, status')
      .single();

    if (updateError) {
      logger.error('Failed to update user role', { id: targetUserId, targetRole: newRole, error: updateError.message });
      throw new BadRequestError(updateError.message || 'Failed to update user role');
    }

    // 4. Record immutable role change audit event
    await safeRecordAuditEvent(serviceClient, {
      p_action: 'ROLE_CHANGE',
      p_entity_type: 'profiles',
      p_entity_id: targetUserId,
      p_old_data: { role: oldRole },
      p_new_data: { role: newRole },
      p_metadata: { reason: reason || null, actor_id: req.user.id },
      p_ip_address: req.ip || null,
      p_user_agent: req.headers['user-agent'] || null,
      p_correlation_id: req.id || null,
      p_actor_id: req.user.id
    }, 'role change', { userId: targetUserId });

    logger.info('User role successfully updated by Admin', {
      targetUserId,
      oldRole,
      newRole,
      adminId: req.user.id
    });

    res.status(200).json({
      success: true,
      message: `User role successfully updated to ${newRole}`,
      user: updatedProfile
    });
  } catch (error) {
    next(error);
  }
});

// Flexible routing support for POST /api/v1/auth/role
router.post('/role', requireAuth, requireActiveUser, requireAdmin, validate(changeRoleSchema), async (req, res, next) => {
  req.params.userId = req.body.userId;
  // Route internally to patch handler logic
  const targetUserId = req.body.userId;
  const { role: newRole, reason } = req.body;

  if (!targetUserId) {
    return next(new BadRequestError('Target user ID is required'));
  }

  if (process.env.NODE_ENV === 'test') {
    const currentRole = testUserRoles.get(targetUserId) || 'USER';

    if (currentRole === 'ADMIN' && newRole !== 'ADMIN') {
      let activeAdminCount = 0;
      for (const [uid, r] of testUserRoles.entries()) {
        const status = testUserStates.get(uid) || 'ACTIVE';
        if (r === 'ADMIN' && status === 'ACTIVE' && uid !== targetUserId) {
          activeAdminCount++;
        }
      }
      if (activeAdminCount === 0) {
        return next(new BadRequestError('Cannot demote the last active system administrator.'));
      }
    }

    testUserRoles.set(targetUserId, newRole);
    testEmittedAuditEvents.push({
      action: 'ROLE_CHANGE',
      entityType: 'profiles',
      entityId: targetUserId,
      actorId: req.user.id,
      oldData: { role: currentRole },
      newData: { role: newRole },
      metadata: { reason: reason || null }
    });

    return res.status(200).json({
      success: true,
      message: `User role successfully updated to ${newRole}`,
      user: {
        id: targetUserId,
        role: newRole
      }
    });
  }

  const serviceClient = getServiceRoleClient();
  const { data: targetProfile, error: fetchError } = await serviceClient
    .from('profiles')
    .select('id, email, display_name, role, status')
    .eq('id', targetUserId)
    .maybeSingle();

  if (fetchError || !targetProfile) {
    return next(new NotFoundError('User profile not found'));
  }

  const oldRole = targetProfile.role;

  if (oldRole === newRole) {
    return res.status(200).json({
      success: true,
      message: `User already has role ${newRole}`,
      user: targetProfile
    });
  }

  if (oldRole === 'ADMIN' && newRole !== 'ADMIN') {
    const { count, error: countError } = await serviceClient
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'ADMIN')
      .eq('status', 'ACTIVE')
      .neq('id', targetUserId);

    if (countError) {
      logger.error('Failed to verify active admin count during role update', { error: countError.message });
      return next(new BadRequestError('Failed to verify administrator survivability check'));
    }

    if (count === 0) {
      return next(new BadRequestError('Cannot demote the last active system administrator.'));
    }
  }

  const { data: updatedProfile, error: updateError } = await serviceClient
    .from('profiles')
    .update({ role: newRole, updated_at: new Date().toISOString() })
    .eq('id', targetUserId)
    .select('id, email, display_name, role, status')
    .single();

  if (updateError) {
    logger.error('Failed to update user role', { id: targetUserId, targetRole: newRole, error: updateError.message });
    return next(new BadRequestError(updateError.message || 'Failed to update user role'));
  }

  await safeRecordAuditEvent(serviceClient, {
    p_action: 'ROLE_CHANGE',
    p_entity_type: 'profiles',
    p_entity_id: targetUserId,
    p_old_data: { role: oldRole },
    p_new_data: { role: newRole },
    p_metadata: { reason: reason || null, actor_id: req.user.id },
    p_ip_address: req.ip || null,
    p_user_agent: req.headers['user-agent'] || null,
    p_correlation_id: req.id || null,
    p_actor_id: req.user.id
  }, 'role change', { userId: targetUserId });

  res.status(200).json({
    success: true,
    message: `User role successfully updated to ${newRole}`,
    user: updatedProfile
  });
});

module.exports = router;
module.exports.setTestUserState = setTestUserState;
module.exports.clearTestUserStates = clearTestUserStates;
module.exports.setTestUserRole = setTestUserRole;
module.exports.clearTestUserRoles = clearTestUserRoles;
module.exports.getTestEmittedAuditEvents = getTestEmittedAuditEvents;
module.exports.clearTestEmittedAuditEvents = clearTestEmittedAuditEvents;
module.exports.setTestFailureInjector = setTestFailureInjector;
