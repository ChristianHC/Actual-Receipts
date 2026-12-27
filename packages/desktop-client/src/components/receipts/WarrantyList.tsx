import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { SvgDelete } from '@actual-app/components/icons/v0';
import { Select } from '@actual-app/components/select';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';

import { EmptyMessage } from '#components/common/EmptyMessage';
import { Link } from '#components/common/Link';
import { Field, Row, Table } from '#components/table';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLocale } from '#hooks/useLocale';
import { pushModal } from '#modals/modalsSlice';
import { useNexiWarrantyMutation } from '#nexi';
import { useDispatch } from '#redux';

import { ExpandableRow, NARROW_ROW_HEIGHT } from './ExpandableRow';
import { ReceiptAmount } from './ReceiptAmount';
import { useSaveError } from './useSaveError';
import { DEFAULT_WARRANTY_YEARS, WARRANTY_YEARS } from './warranties';
import type { TrackedPurchase } from './warranties';

type WarrantyListProps = {
  tracked: TrackedPurchase[];
  suggested: TrackedPurchase[];
  isLoading: boolean;
};

type WarrantyRow =
  | { id: string; isHeader: true }
  | { id: string; purchase: TrackedPurchase };

export function WarrantyList({
  tracked,
  suggested,
  isLoading,
}: WarrantyListProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { isNarrowWidth } = useResponsive();
  const locale = useLocale();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const setWarranty = useNexiWarrantyMutation();
  const onError = useSaveError();
  const [areSuggestionsShown, setAreSuggestionsShown] = useState(false);

  const height = isNarrowWidth ? NARROW_ROW_HEIGHT : undefined;
  const actionWidth = isNarrowWidth ? 100 : 130;
  const toRow = (purchase: TrackedPurchase): WarrantyRow => ({
    id: purchase.id,
    purchase,
  });
  const rows: WarrantyRow[] = [
    ...tracked.map(toRow),
    ...(suggested.length > 0
      ? [{ id: 'suggested', isHeader: true } as const]
      : []),
    ...(areSuggestionsShown ? suggested.map(toRow) : []),
  ];

  function onSave(
    { receipt, lineIndex }: TrackedPurchase,
    years: number | null,
  ) {
    setWarranty.mutate(
      {
        receiptId: receipt.id,
        line: lineIndex,
        years,
        isReminderDismissed: false,
      },
      { onError },
    );
  }

  return (
    <>
      <Text
        style={{
          ...styles.smallText,
          flexShrink: 0,
          color: theme.pageTextLight,
        }}
      >
        <Trans>
          Actual reminds you when a warranty has 30 days left. Add more with the
          shield next to an item on a receipt.
        </Trans>
      </Text>
      <View
        style={{
          ...styles.tableContainer,
          ...(isNarrowWidth && { minHeight: 300 }),
        }}
      >
        <Table<WarrantyRow>
          items={rows}
          loading={isLoading}
          rowHeight={height}
          headers={
            isNarrowWidth
              ? undefined
              : [
                  { name: t('Item'), width: 'flex' },
                  { name: t('Store'), width: 130 },
                  { name: t('Bought'), width: 110 },
                  { name: t('Expires'), width: 200 },
                  { name: t('Warranty'), width: actionWidth },
                  {
                    name: t('Price'),
                    width: 110,
                    style: { textAlign: 'right' },
                  },
                  { name: '', width: 40 },
                ]
          }
          renderEmpty={
            <EmptyMessage>
              <Trans>No warranties yet</Trans>
            </EmptyMessage>
          }
          renderItem={({ item: row }) => {
            if ('isHeader' in row) {
              const title = t('Larger purchases you could add');
              return (
                <ExpandableRow
                  isGroup
                  label={title}
                  isExpanded={areSuggestionsShown}
                  height={height}
                  onToggle={() => setAreSuggestionsShown(!areSuggestionsShown)}
                >
                  <Field width="flex">{title}</Field>
                  <Field width={60} style={{ textAlign: 'right' }}>
                    {suggested.length}
                  </Field>
                </ExpandableRow>
              );
            }

            const { purchase } = row;
            const { receipt, line, warranty, daysLeft } = purchase;
            const expiresOn = monthUtils.format(
              purchase.expiresOn,
              dateFormat,
              locale,
            );
            const expiry =
              daysLeft < 0
                ? t('Expired {{date}}', { date: expiresOn })
                : daysLeft <= 90
                  ? t('{{date}} (days left: {{daysLeft}})', {
                      date: expiresOn,
                      daysLeft,
                    })
                  : expiresOn;
            const expiryColor =
              daysLeft < 0
                ? theme.tableTextLight
                : daysLeft <= 30
                  ? theme.warningText
                  : undefined;
            const name = (
              <Link
                variant="text"
                style={{ color: theme.tableText, textDecoration: 'none' }}
                onClick={() =>
                  dispatch(
                    pushModal({
                      modal: {
                        name: 'nexi-receipt',
                        options: { receiptId: receipt.id },
                      },
                    }),
                  )
                }
              >
                {line.name}
              </Link>
            );

            return (
              <Row
                height={height}
                style={{
                  color: theme.tableText,
                  backgroundColor: theme.tableBackground,
                }}
              >
                {isNarrowWidth ? (
                  <Field width="flex" truncate={false}>
                    <Text
                      style={{ ...styles.mediumText, ...styles.lineClamp(1) }}
                    >
                      {name}
                    </Text>
                    <Text
                      style={{
                        color: expiryColor ?? theme.tableTextLight,
                        ...styles.lineClamp(1),
                      }}
                    >
                      {expiry}
                    </Text>
                  </Field>
                ) : (
                  <>
                    <Field width="flex">{name}</Field>
                    <Field width={130}>{receipt.store}</Field>
                    <Field width={110}>
                      {monthUtils.format(receipt.date, dateFormat, locale)}
                    </Field>
                    <Field width={200} style={{ color: expiryColor }}>
                      {expiry}
                    </Field>
                  </>
                )}
                <Field width={actionWidth} truncate={false}>
                  {warranty ? (
                    <Select<number>
                      bare
                      value={warranty.years}
                      defaultLabel={t('Years: {{years}}', {
                        years: warranty.years,
                      })}
                      disabled={setWarranty.isPending}
                      onChange={years => onSave(purchase, years)}
                      options={WARRANTY_YEARS.map(
                        years =>
                          [
                            years,
                            years === 1
                              ? t('1 year')
                              : t('{{years}} years', { years }),
                          ] as const,
                      )}
                    />
                  ) : (
                    <Button
                      variant="bare"
                      isDisabled={setWarranty.isPending}
                      style={{
                        alignSelf: 'flex-start',
                        color: theme.pageTextLink,
                      }}
                      aria-label={t('Add {{name}} to warranties', {
                        name: line.name,
                      })}
                      onPress={() => onSave(purchase, DEFAULT_WARRANTY_YEARS)}
                    >
                      <Trans>Add</Trans>
                    </Button>
                  )}
                </Field>
                {!isNarrowWidth && (
                  <Field width={110} style={{ textAlign: 'right' }}>
                    <ReceiptAmount
                      amount={line.amount}
                      currency={receipt.currency}
                    />
                  </Field>
                )}
                <Field width={40} truncate={false}>
                  {warranty && (
                    <Button
                      variant="bare"
                      isDisabled={setWarranty.isPending}
                      aria-label={t('Remove {{name}} from warranties', {
                        name: line.name,
                      })}
                      onPress={() => onSave(purchase, null)}
                    >
                      <SvgDelete width={9} height={9} />
                    </Button>
                  )}
                </Field>
              </Row>
            );
          }}
        />
      </View>
    </>
  );
}
