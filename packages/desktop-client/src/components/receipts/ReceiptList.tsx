import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import type {
  NexiReceiptEntity,
  NexiReceiptLine,
  NexiWarranty,
} from '@actual-app/core/types/models';

import { EmptyMessage } from '#components/common/EmptyMessage';
import { Link } from '#components/common/Link';
import { Field, Table } from '#components/table';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLocale } from '#hooks/useLocale';
import { pushModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

import { ReceiptCount } from './Counts';
import { DetailRow } from './DetailRow';
import {
  CHEVRON_WIDTH,
  ExpandableRow,
  NARROW_ROW_HEIGHT,
} from './ExpandableRow';
import { ReceiptAmount } from './ReceiptAmount';
import { getMatchingLines, groupReceipts } from './receiptData';
import type { ReceiptGroup, ReceiptGrouping } from './receiptData';
import { getWarrantyId } from './warranties';
import { WarrantyButton } from './WarrantyButton';

type ReceiptListProps = {
  receipts: NexiReceiptEntity[];
  warranties: NexiWarranty[];
  grouping: ReceiptGrouping;
  search: string;
  isLoading: boolean;
};

type ReceiptRow =
  | { id: string; group: ReceiptGroup }
  | {
      id: string;
      receipt: NexiReceiptEntity;
      line?: NexiReceiptLine;
    };

export function ReceiptList({
  receipts,
  warranties,
  grouping,
  search,
  isLoading,
}: ReceiptListProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { isNarrowWidth } = useResponsive();
  const locale = useLocale();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  // Undefined as long as the search decides whether the lines are shown
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  function getReceiptRows(receipt: NexiReceiptEntity): ReceiptRow[] {
    const matchingLines = getMatchingLines(receipt, search);
    const isExpanded = toggled[receipt.id] ?? matchingLines.length > 0;
    // Looking for an item should show that item, unless opened by hand
    const lines = toggled[receipt.id] ? receipt.lines : matchingLines;
    return [
      { id: receipt.id, receipt },
      ...(isExpanded
        ? lines.map((line, index) => ({
            id: `${receipt.id}-${index}`,
            receipt,
            line,
          }))
        : []),
    ];
  }

  const trackedIds = new Set(
    warranties.map(({ receiptId, line }) => getWarrantyId(receiptId, line)),
  );

  // Groups start closed as an overview, but must not hide what was found
  function isGroupExpanded(group: ReceiptGroup) {
    return toggled[group.id] ?? search.trim() !== '';
  }

  const rows =
    grouping === 'none'
      ? receipts.flatMap(getReceiptRows)
      : groupReceipts(receipts, grouping).flatMap((group): ReceiptRow[] => [
          { id: group.id, group },
          ...(isGroupExpanded(group)
            ? group.receipts.flatMap(getReceiptRows)
            : []),
        ]);
  const expandedIds = new Set(
    rows.flatMap(row => ('receipt' in row && row.line ? [row.receipt.id] : [])),
  );

  function getGroupName({ receipts: [first] }: ReceiptGroup) {
    switch (grouping) {
      case 'store':
        return first.store;
      case 'category':
        return first.transaction
          ? (first.transaction.categoryName ?? t('Uncategorized'))
          : t('No matching transaction');
      default:
        return monthUtils.format(first.date, 'MMMM yyyy', locale);
    }
  }

  return (
    <Table<ReceiptRow>
      items={rows}
      loading={isLoading}
      rowHeight={isNarrowWidth ? NARROW_ROW_HEIGHT : undefined}
      headers={
        isNarrowWidth
          ? undefined
          : [
              { name: '', width: CHEVRON_WIDTH },
              { name: t('Date'), width: 110 },
              { name: t('Store'), width: 'flex' },
              { name: t('Transaction'), width: 'flex' },
              { name: t('Category'), width: 'flex' },
              {
                name: t('Total'),
                width: 110,
                style: { textAlign: 'right' },
              },
            ]
      }
      renderEmpty={
        <EmptyMessage>
          <Trans>No receipts found</Trans>
        </EmptyMessage>
      }
      renderItem={({ item }) => {
        if ('group' in item) {
          const { group } = item;
          const name = getGroupName(group);
          const isExpanded = isGroupExpanded(group);
          const count = <ReceiptCount count={group.receipts.length} />;
          return (
            <ExpandableRow
              isGroup
              label={group.currency ? `${name} ${group.currency}` : name}
              isExpanded={isExpanded}
              height={isNarrowWidth ? NARROW_ROW_HEIGHT : undefined}
              onToggle={() =>
                setToggled({ ...toggled, [group.id]: !isExpanded })
              }
            >
              {isNarrowWidth ? (
                <Field width="flex" truncate={false}>
                  <Text style={{ ...styles.mediumText, fontWeight: 600 }}>
                    {name}
                  </Text>
                  <Text style={{ color: theme.tableTextLight }}>{count}</Text>
                </Field>
              ) : (
                <>
                  <Field width="flex">{name}</Field>
                  <Field width={110} style={{ textAlign: 'right' }}>
                    {count}
                  </Field>
                </>
              )}
              <Field width={110} style={{ textAlign: 'right' }}>
                <ReceiptAmount amount={group.total} currency={group.currency} />
              </Field>
            </ExpandableRow>
          );
        }

        const { receipt, line } = item;
        const date = monthUtils.format(receipt.date, dateFormat, locale);

        if (line) {
          // The search may have left out lines, so not the position in the list
          const lineIndex = receipt.lines.indexOf(line);
          return (
            <DetailRow
              count={line.count}
              amount={line.amount}
              currency={receipt.currency}
              height={isNarrowWidth ? NARROW_ROW_HEIGHT : undefined}
              action={
                <WarrantyButton
                  receipt={receipt}
                  lineIndex={lineIndex}
                  isTracked={trackedIds.has(
                    getWarrantyId(receipt.id, lineIndex),
                  )}
                />
              }
            >
              {line.name}
            </DetailRow>
          );
        }

        const isExpanded = expandedIds.has(receipt.id);
        const { transaction } = receipt;
        const total = (
          <Field width={110} style={{ textAlign: 'right' }}>
            <ReceiptAmount amount={receipt.total} currency={receipt.currency} />
          </Field>
        );

        return (
          <ExpandableRow
            label={`${receipt.store} ${date}`}
            isExpanded={isExpanded}
            height={isNarrowWidth ? NARROW_ROW_HEIGHT : undefined}
            onToggle={() =>
              // An uploaded receipt has a file instead of lines
              receipt.attachment
                ? dispatch(
                    pushModal({
                      modal: {
                        name: 'nexi-receipt',
                        options: { receiptId: receipt.id },
                      },
                    }),
                  )
                : setToggled({ ...toggled, [receipt.id]: !isExpanded })
            }
          >
            {isNarrowWidth ? (
              <Field width="flex" truncate={false}>
                <Text style={styles.mediumText}>{receipt.store}</Text>
                <Text style={{ color: theme.tableTextLight }}>
                  {[date, transaction?.categoryName]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </Field>
            ) : (
              <>
                <Field width={110}>{date}</Field>
                <Field width="flex" title={receipt.address ?? undefined}>
                  {receipt.store}
                </Field>
                <Field width="flex">
                  {transaction ? (
                    <View
                      style={{ display: 'inline' }}
                      onClick={event => event.stopPropagation()}
                    >
                      <Link
                        variant="internal"
                        to={`/accounts/${transaction.accountId}`}
                        style={{ color: theme.pageTextLink }}
                      >
                        {[transaction.payeeName, transaction.accountName]
                          .filter(Boolean)
                          .join(' · ')}
                      </Link>
                    </View>
                  ) : (
                    <Text style={{ color: theme.tableTextLight }}>
                      <Trans>No matching transaction</Trans>
                    </Text>
                  )}
                </Field>
                <Field width="flex">{transaction?.categoryName}</Field>
              </>
            )}
            {total}
          </ExpandableRow>
        );
      }}
    />
  );
}
