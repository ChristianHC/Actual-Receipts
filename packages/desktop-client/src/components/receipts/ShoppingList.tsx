import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';

import { EmptyMessage } from '#components/common/EmptyMessage';
import { Link } from '#components/common/Link';
import { Checkbox } from '#components/forms';
import { Field, Row, Table } from '#components/table';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLocale } from '#hooks/useLocale';
import { pushModal } from '#modals/modalsSlice';
import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';

import { copyText } from './copyText';
import { CHEVRON_WIDTH, NARROW_ROW_HEIGHT } from './ExpandableRow';
import type { RegularItem } from './itemInsights';
import { ReceiptAmount } from './ReceiptAmount';

type ShoppingListProps = {
  items: RegularItem[];
  isLoading: boolean;
};

export function ShoppingList({ items, isLoading }: ShoppingListProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { isNarrowWidth } = useResponsive();
  const locale = useLocale();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  // What is not in here is selected when it is time to buy it again
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const isSelected = ({ item, isDue }: RegularItem) =>
    toggled[item.id] ?? isDue;
  const selected = items.filter(isSelected);
  const total = selected
    .filter(({ item }) => !item.currency)
    .reduce(
      (sum, { lastPrice, usualCount }) => sum + lastPrice * usualCount,
      0,
    );

  async function onCopy() {
    const text = selected
      .map(({ item, usualCount }) =>
        usualCount > 1 ? `${usualCount} × ${item.name}` : item.name,
      )
      .join('\n');
    try {
      await copyText(text);
      dispatch(
        addNotification({
          notification: {
            type: 'message',
            message: t('The shopping list was copied'),
          },
        }),
      );
    } catch {
      dispatch(
        addNotification({
          notification: {
            type: 'error',
            message: t('The shopping list could not be copied'),
          },
        }),
      );
    }
  }

  return (
    <>
      <View
        style={{
          ...styles.smallText,
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: spacing.sm,
          flexShrink: 0,
          color: theme.pageTextLight,
        }}
      >
        <Text style={{ flex: '1 1 250px' }}>
          <Trans>
            What you bought at least three times in the last year. What you
            probably need by now is selected.
          </Trans>
        </Text>
        <Text>
          <Trans>Selected: {{ count: selected.length }}</Trans>
          {' · '}
          <ReceiptAmount amount={total} currency={null} />
        </Text>
        <Button
          isDisabled={selected.length === 0}
          onPress={() => void onCopy()}
        >
          <Trans>Copy list</Trans>
        </Button>
      </View>
      <View
        style={{
          ...styles.tableContainer,
          ...(isNarrowWidth && { minHeight: 300 }),
        }}
      >
        <Table
          items={items.map(regular => ({ ...regular, id: regular.item.id }))}
          loading={isLoading}
          rowHeight={isNarrowWidth ? NARROW_ROW_HEIGHT : undefined}
          headers={
            isNarrowWidth
              ? undefined
              : [
                  { name: '', width: CHEVRON_WIDTH },
                  { name: t('Item'), width: 'flex' },
                  { name: t('How often'), width: 130 },
                  { name: t('Last bought'), width: 110 },
                  { name: t('Cheapest store'), width: 130 },
                  {
                    name: t('Quantity'),
                    width: 90,
                    style: { textAlign: 'right' },
                  },
                  {
                    name: t('Last price'),
                    width: 110,
                    style: { textAlign: 'right' },
                  },
                ]
          }
          renderEmpty={
            <EmptyMessage>
              <Trans>Nothing was bought regularly in the last year</Trans>
            </EmptyMessage>
          }
          renderItem={({ item: regular }) => {
            const { item, interval, lastDate, usualCount, cheapestStore } =
              regular;
            const frequency =
              interval === 1
                ? t('Every day')
                : t('Every {{interval}} days', { interval });
            const name = (
              <Link
                variant="text"
                style={{ color: theme.tableText, textDecoration: 'none' }}
                onClick={() =>
                  dispatch(
                    pushModal({
                      modal: {
                        name: 'nexi-item',
                        options: { itemId: item.id },
                      },
                    }),
                  )
                }
              >
                {item.name}
              </Link>
            );

            return (
              <Row
                height={isNarrowWidth ? NARROW_ROW_HEIGHT : undefined}
                style={{
                  color: theme.tableText,
                  backgroundColor: theme.tableBackground,
                }}
              >
                <Field
                  width={CHEVRON_WIDTH}
                  truncate={false}
                  contentStyle={{ padding: 0, alignItems: 'center' }}
                >
                  <Checkbox
                    aria-label={t('Select {{name}}', { name: item.name })}
                    checked={isSelected(regular)}
                    onChange={() =>
                      setToggled({
                        ...toggled,
                        [item.id]: !isSelected(regular),
                      })
                    }
                  />
                </Field>
                {isNarrowWidth ? (
                  <Field width="flex" truncate={false}>
                    <Text
                      style={{ ...styles.mediumText, ...styles.lineClamp(1) }}
                    >
                      {name}
                    </Text>
                    <Text
                      style={{
                        color: theme.tableTextLight,
                        ...styles.lineClamp(1),
                      }}
                    >
                      {[frequency, cheapestStore].filter(Boolean).join(' · ')}
                    </Text>
                  </Field>
                ) : (
                  <>
                    <Field width="flex">{name}</Field>
                    <Field width={130}>{frequency}</Field>
                    <Field width={110}>
                      {monthUtils.format(lastDate, dateFormat, locale)}
                    </Field>
                    <Field width={130}>{cheapestStore}</Field>
                  </>
                )}
                <Field
                  width={isNarrowWidth ? 50 : 90}
                  style={{ textAlign: 'right', ...styles.tnum }}
                >
                  {usualCount} ×
                </Field>
                <Field
                  width={isNarrowWidth ? 80 : 110}
                  style={{ textAlign: 'right' }}
                >
                  <ReceiptAmount
                    amount={regular.lastPrice}
                    currency={item.currency}
                  />
                </Field>
              </Row>
            );
          }}
        />
      </View>
    </>
  );
}
