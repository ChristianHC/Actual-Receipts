import { Trans, useTranslation } from 'react-i18next';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';

import { Link } from '#components/common/Link';
import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLocale } from '#hooks/useLocale';
import { pushModal } from '#modals/modalsSlice';
import type { Modal as ModalType } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

import { useFormatCount } from './DetailRow';
import { getPricePoints, getStorePrices } from './itemInsights';
import type { PricePoint } from './itemInsights';
import { ItemTypeSelect } from './ItemTypeSelect';
import { PriceHistoryGraph } from './PriceHistoryGraph';
import { ReceiptAmount } from './ReceiptAmount';
import { getPurchasedItems } from './receiptData';
import { useReceipts } from './useReceipts';

type PurchasedItemModalProps = Extract<
  ModalType,
  { name: 'nexi-item' }
>['options'];

const rowStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.sm,
  padding: '7px 0',
  borderTop: `1px solid ${theme.tableBorder}`,
} as const;
const headingStyle = { fontWeight: 600, marginBottom: 5 };

export function PurchasedItemModal({ itemId }: PurchasedItemModalProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { isNarrowWidth } = useResponsive();
  const locale = useLocale();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const formatCount = useFormatCount();
  const { receipts, itemTypes } = useReceipts();

  // Prices are compared across all receipts, whatever period is shown
  const item = getPurchasedItems(receipts).find(({ id }) => id === itemId);
  const points = item ? getPricePoints(item) : [];
  const stores = getStorePrices(points);
  const formatDate = (date: string) =>
    monthUtils.format(date, dateFormat, locale);

  return (
    <Modal
      name="nexi-item"
      containerProps={{ style: isNarrowWidth ? {} : { width: 560 } }}
    >
      {({ state }) => (
        <>
          <ModalHeader
            title={item?.name ?? t('Item')}
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          {item && (
            <View style={{ gap: spacing.lg }}>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: spacing.sm,
                }}
              >
                <Text>
                  <Trans>Type</Trans>
                </Text>
                <ItemTypeSelect item={item} itemTypes={itemTypes} />
              </View>

              {points.length > 1 && (
                <View>
                  <Text style={headingStyle}>
                    <Trans>Price history</Trans>
                  </Text>
                  <PriceChange points={points} />
                  <PriceHistoryGraph points={points} currency={item.currency} />
                </View>
              )}

              {stores.length > 1 && (
                <View>
                  <Text style={headingStyle}>
                    <Trans>Stores, cheapest first</Trans>
                  </Text>
                  {stores.map(({ store, last, lowest }) => (
                    <View key={store} style={rowStyle}>
                      <View style={{ flex: 1 }}>
                        <Text>{store}</Text>
                        <Text
                          style={{
                            ...styles.smallText,
                            color: theme.pageTextLight,
                          }}
                        >
                          <Trans>
                            Last bought {{ date: formatDate(last.date) }}
                          </Trans>
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <ReceiptAmount
                          amount={last.price}
                          currency={item.currency}
                        />
                        {lowest < last.price && (
                          <Text
                            style={{
                              ...styles.smallText,
                              color: theme.pageTextLight,
                            }}
                          >
                            <Trans>Lowest</Trans>{' '}
                            <ReceiptAmount
                              amount={lowest}
                              currency={item.currency}
                            />
                          </Text>
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <View>
                <Text style={headingStyle}>
                  <Trans>Purchases</Trans>
                </Text>
                {item.purchases.map((purchase, index) => (
                  <View
                    key={`${purchase.receiptId}-${index}`}
                    style={{ ...rowStyle, flexShrink: 0 }}
                  >
                    <Text style={{ flex: 1 }}>
                      <Link
                        variant="text"
                        onClick={() =>
                          dispatch(
                            pushModal({
                              modal: {
                                name: 'nexi-receipt',
                                options: { receiptId: purchase.receiptId },
                              },
                            }),
                          )
                        }
                      >
                        {formatDate(purchase.date)}
                      </Link>
                      {' · '}
                      {purchase.store}
                    </Text>
                    {purchase.count !== 1 && purchase.count > 0 && (
                      <Text style={{ color: theme.pageTextLight }}>
                        {formatCount(purchase.count)} ×{' '}
                        <ReceiptAmount
                          amount={Math.round(purchase.amount / purchase.count)}
                          currency={item.currency}
                        />
                      </Text>
                    )}
                    <ReceiptAmount
                      amount={purchase.amount}
                      currency={item.currency}
                    />
                  </View>
                ))}
              </View>
              <Text style={{ ...styles.smallText, color: theme.pageTextLight }}>
                <Trans>
                  Prices are before discounts, which receipts list separately.
                </Trans>
              </Text>
            </View>
          )}
        </>
      )}
    </Modal>
  );
}

function PriceChange({ points }: { points: PricePoint[] }) {
  const locale = useLocale();
  const [first] = points;
  const last = points[points.length - 1];
  const percent = Math.round((last.price / first.price - 1) * 100);
  const since = monthUtils.format(first.date, 'MMMM yyyy', locale);

  return (
    <Text style={{ color: theme.pageTextLight }}>
      {percent > 0 ? (
        <Trans>
          {{ percent }}% more expensive than in {{ since }}
        </Trans>
      ) : percent < 0 ? (
        <Trans>
          {{ percent: -percent }}% cheaper than in {{ since }}
        </Trans>
      ) : (
        <Trans>The same price as in {{ since }}</Trans>
      )}
    </Text>
  );
}
