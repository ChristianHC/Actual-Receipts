import { send } from '@actual-app/core/platform/client/connection';
import type {
  NexiAnnotations,
  NexiWarranty,
} from '@actual-app/core/types/models';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { nexiQueries, unwrapNexiResult } from './queries';

function useInvalidateStatus() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: nexiQueries.status().queryKey });
}

export function useNexiLoginMutation() {
  const invalidateStatus = useInvalidateStatus();

  return useMutation({
    mutationFn: async (identifier: string) =>
      unwrapNexiResult(await send('nexi-login', { identifier })),
    onSuccess: ({ step }) => (step === 'done' ? invalidateStatus() : undefined),
  });
}

export function useNexiVerifyOtpMutation() {
  const invalidateStatus = useInvalidateStatus();

  return useMutation({
    mutationFn: async (code: string) =>
      unwrapNexiResult(await send('nexi-verify-otp', { code })),
    onSuccess: invalidateStatus,
  });
}

export function useNexiPasswordLoginMutation() {
  const invalidateStatus = useInvalidateStatus();

  return useMutation({
    mutationFn: async (password: string) =>
      unwrapNexiResult(await send('nexi-password-login', { password })),
    onSuccess: invalidateStatus,
  });
}

export function useNexiSyncMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => unwrapNexiResult(await send('nexi-sync')),
    onSuccess: status =>
      queryClient.setQueryData(nexiQueries.status().queryKey, status),
  });
}

export function useNexiDisconnectMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => unwrapNexiResult(await send('nexi-disconnect')),
    onSuccess: async () => {
      for (const key of ['receipts', 'annotations']) {
        queryClient.removeQueries({ queryKey: [...nexiQueries.all(), key] });
      }
      await queryClient.invalidateQueries({
        queryKey: nexiQueries.status().queryKey,
      });
    },
  });
}

function useSetAnnotations() {
  const queryClient = useQueryClient();
  return (annotations: NexiAnnotations) =>
    queryClient.setQueriesData(
      { queryKey: [...nexiQueries.all(), 'annotations'] },
      annotations,
    );
}

export function useNexiItemTypeMutation() {
  const setAnnotations = useSetAnnotations();

  return useMutation({
    mutationFn: async (args: { item: string; type: string | null }) =>
      unwrapNexiResult(await send('nexi-item-type-set', args)),
    onSuccess: setAnnotations,
  });
}

export function useNexiWarrantyMutation() {
  const setAnnotations = useSetAnnotations();

  return useMutation({
    mutationFn: async (
      args: Omit<NexiWarranty, 'years'> & { years: number | null },
    ) => unwrapNexiResult(await send('nexi-warranty-set', args)),
    onSuccess: setAnnotations,
  });
}
