import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgShield } from '@actual-app/components/icons/v1';
import { theme } from '@actual-app/components/theme';
import type { NexiReceiptEntity } from '@actual-app/core/types/models';

import { useNexiWarrantyMutation } from '#nexi';

import { useSaveError } from './useSaveError';
import { DEFAULT_WARRANTY_YEARS, MIN_TRACKED_AMOUNT } from './warranties';

type WarrantyButtonProps = {
  receipt: NexiReceiptEntity;
  lineIndex: number;
  isTracked: boolean;
};

/** Adds a purchase to the warranties, or removes it again */
export function WarrantyButton({
  receipt,
  lineIndex,
  isTracked,
}: WarrantyButtonProps) {
  const { t } = useTranslation();
  const setWarranty = useNexiWarrantyMutation();
  const onError = useSaveError();

  const { name, amount } = receipt.lines[lineIndex];
  if (!isTracked && amount < MIN_TRACKED_AMOUNT) {
    return null;
  }

  return (
    <Button
      variant="bare"
      aria-label={
        isTracked
          ? t('Remove {{name}} from warranties', { name })
          : t('Add {{name}} to warranties', { name })
      }
      aria-pressed={isTracked}
      isDisabled={setWarranty.isPending}
      onPress={() =>
        setWarranty.mutate(
          {
            receiptId: receipt.id,
            line: lineIndex,
            years: isTracked ? null : DEFAULT_WARRANTY_YEARS,
            isReminderDismissed: false,
          },
          { onError },
        )
      }
    >
      <SvgShield
        width={13}
        height={13}
        style={{
          color: isTracked ? theme.pageTextPositive : theme.tableTextLight,
          opacity: isTracked ? 1 : 0.6,
        }}
      />
    </Button>
  );
}
