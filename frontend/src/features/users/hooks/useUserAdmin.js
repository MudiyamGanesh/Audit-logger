import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../../api/supabaseClient';
import { apiClient } from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import { useDemo } from '../../demo/DemoContext';

export function useUsers() {
  const demo = useDemo();
  return useQuery({
    queryKey: ['admin-users', demo.isDemoMode ? 'demo' : 'live', demo.isDemoMode ? demo.users : null],
    queryFn: async () => {
      if (demo.isDemoMode) {
        return demo.users;
      }
      // Query profiles via Supabase RLS (permitted for ADMIN/AUDITOR under is_auditor())
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, display_name, role, status, created_at, updated_at')
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(error.message);
      }

      return data || [];
    },
    staleTime: 10000,
  });
}

export function useInviteUser() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async ({ email, role = 'USER', displayName }) => {
      if (demo.isDemoMode) {
        return await demo.inviteDemoUser({ email, role, displayName });
      }
      const response = await apiClient.post('/api/v1/auth/invite', {
        email,
        role,
        displayName,
      });
      return response.invitation;
    },
    onSuccess: (invitation) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      if (invitation.actionLink) {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(invitation.actionLink).catch(() => {});
        }
        addToast({
          title: 'Invitation Link Generated',
          message: `Provider email rate limit reached. Link generated and copied to clipboard!`,
          variant: 'default',
        });
      } else {
        addToast({
          title: 'Invitation Dispatched',
          message: `Successfully invited ${invitation.email} as ${invitation.role}`,
          variant: 'success',
        });
      }
    },
    onError: (err) => {
      addToast({
        title: 'Invitation Failed',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useSuspendUser() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async ({ userId, reason }) => {
      if (demo.isDemoMode) {
        return await demo.suspendDemoUser({ userId, reason });
      }
      const response = await apiClient.post('/api/v1/auth/suspend', {
        userId,
        reason,
      });
      return response.user;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      addToast({
        title: 'User Suspended',
        message: 'Account access has been suspended and active sessions invalidated',
        variant: 'default',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Suspension Failed',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useReactivateUser() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async ({ userId, reason }) => {
      if (demo.isDemoMode) {
        return await demo.reactivateDemoUser({ userId, reason });
      }
      const response = await apiClient.post('/api/v1/auth/reactivate', {
        userId,
        reason,
      });
      return response.user;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      addToast({
        title: 'User Reactivated',
        message: 'Account restored to ACTIVE status',
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Reactivation Failed',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useChangeUserRole() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async ({ userId, role, reason }) => {
      if (demo.isDemoMode) {
        return await demo.changeDemoUserRole({ userId, role, reason });
      }
      const response = await apiClient.patch(`/api/v1/auth/users/${userId}/role`, {
        role,
        reason,
      });
      return response.user;
    },
    onSuccess: (updatedUser) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      addToast({
        title: 'User Role Updated',
        message: `Successfully changed role to ${updatedUser?.role || 'requested role'}`,
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Role Update Failed',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useResendInvite() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async ({ userId, email }) => {
      if (demo.isDemoMode) {
        return { email, actionLink: `https://auditlogger.demo/auth/accept-invitation?token=demo-${userId}` };
      }
      const response = await apiClient.post('/api/v1/auth/invite/resend', {
        userId,
        email,
      });
      return response.invitation;
    },
    onSuccess: (invitation) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      if (invitation.actionLink) {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(invitation.actionLink).catch(() => {});
        }
        addToast({
          title: 'Invitation Link Generated',
          message: `Provider email rate limit reached. Fresh link generated and copied to clipboard!`,
          variant: 'default',
        });
      } else {
        addToast({
          title: 'Invitation Resent',
          message: `Fresh invitation email dispatched to ${invitation.email}`,
          variant: 'success',
        });
      }
    },
    onError: (err) => {
      addToast({
        title: 'Resend Failed',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useRevokeInvite() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async ({ userId, reason }) => {
      if (demo.isDemoMode) {
        return await demo.revokeDemoInvite({ userId, reason });
      }
      const response = await apiClient.post('/api/v1/auth/invite/revoke', {
        userId,
        reason,
      });
      return response.user;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      addToast({
        title: 'Invitation Revoked',
        message: 'The invitation has been successfully revoked and access revoked',
        variant: 'default',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Revoke Failed',
        message: err.message,
        variant: 'error',
      });
    },
  });
}
