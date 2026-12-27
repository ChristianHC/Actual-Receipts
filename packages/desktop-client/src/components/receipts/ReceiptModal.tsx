import { Trans, useTranslation } from 'react-i18next';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';

import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLocale } from '#hooks/useLocale';
import type { Modal as ModalType } from '#modals/modalsSlice';

import { useFormatCount } from './DetailRow';
import { ReceiptAmount } from './ReceiptAmount';
import { ReceiptAttachment } from './ReceiptAttachment';
import { useReceipts } from './useReceipts';
import { getWarrantyId } from './warranties';
import { WarrantyButton } from './WarrantyButton';

type ReceiptModalProps = Extract<
  ModalType,
  { name: 'nexi-receipt' }
>['options'];

export function ReceiptModal({ receiptId }: ReceiptModalProps) {
  const { t } = useTranslation();
  const { isNarrowWidth } = useResponsive();
  const locale = useLocale();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const formatCount = useFormatCount();
  const { receipts, warranties } = useReceipts();
  const trackedIds = new Set(
    warranties.map(({ receiptId: id, line }) => getWarrantyId(id, line)),
  );
  const receipt = receipts.find(({ id }) => id === receiptId);

  return (
    <Modal
      name="nexi-receipt"
      containerProps={{ style: isNarrowWidth ? {} : { width: 460 } }}
    >
      {({ state }) => (
        <>
          <ModalHeader
            title={receipt?.store || t('Receipt')}
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          {receipt && (
            <View>
              <Text
                style={{ color: theme.pageTextLight, marginBottom: spacing.md }}
              >
                {[
                  monthUtils.format(receipt.date, dateFormat, locale),
                  receipt.time?.slice(0, 5),
                  receipt.address,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {receipt.lines.map((line, index) => (
                <View
                  key={index}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    flexShrink: 0,
                    gap: spacing.sm,
                    minHeight: 32,
                    borderTop: `1px solid ${theme.tableBorder}`,
                  }}
                >
                  <Text style={{ flex: 1 }}>{line.name}</Text>
                  {line.count !== 1 && line.count !== 0 && (
                    <Text style={{ color: theme.pageTextLight }}>
                      {formatCount(line.count)} ×{' '}
                      <ReceiptAmount
                        amount={Math.round(line.amount / line.count)}
                        currency={receipt.currency}
                      />
                    </Text>
                  )}
                  <WarrantyButton
                    receipt={receipt}
                    lineIndex={index}
                    isTracked={trackedIds.has(getWarrantyId(receipt.id, index))}
                  />
                  <ReceiptAmount
                    amount={line.amount}
                    currency={receipt.currency}
                  />
                </View>
              ))}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  fontWeight: 600,
                  padding: '10px 0',
                  borderTop: `2px solid ${theme.tableBorder}`,
                }}
              >
                <Text>
                  <Trans>Total</Trans>
                </Text>
                <ReceiptAmount
                  amount={receipt.total}
                  currency={receipt.currency}
                />
              </View>
              {receipt.attachment && (
                <ReceiptAttachment
                  receipt={receipt}
                  attachment={receipt.attachment}
                />
              )}
            </View>
          )}
        </>
      )}
    </Modal>
  );
}
