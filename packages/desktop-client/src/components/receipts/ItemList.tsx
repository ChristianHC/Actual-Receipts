import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import type { CSSProperties } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import * as monthUtils from '@actual-app/core/shared/months';

import { EmptyMessage } from '#components/common/EmptyMessage';
import { Link } from '#components/common/Link';
import { Field, Row, Table } from '#components/table';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLocale } from '#hooks/useLocale';
import { pushModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

import { ItemCount } from './Counts';
import { useFormatCount } from './DetailRow';
import { ExpandableRow, NARROW_ROW_HEIGHT } from './ExpandableRow';
import { groupItems } from './itemInsights';
import type { ItemGroup } from './itemInsights';
import { getItemType } from './itemTypes';
import { ReceiptAmount } from './ReceiptAmount';
import type { PurchasedItem } from './receiptData';
import { useItemTypeNames } from './useItemTypeNames';

export type ItemGrouping = 'none' | 'type';

type ItemListProps = {
  items: PurchasedItem[];
  itemTypes: Record<string, string>;
  grouping: ItemGrouping;
  search: string;
  isLoading: boolean;
};

type ItemRow =
  | { id: string; group: ItemGroup }
  | { id: string; item: PurchasedItem };

const rightAligned: CSSProperties = { textAlign: 'right' };

export function ItemList({
  items,
  itemTypes,
  grouping,
  search,
  isLoading,
}: ItemListProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { isNarrowWidth } = useResponsive();
  const locale = useLocale();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const formatCount = useFormatCount();
  const typeNames = useItemTypeNames();
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  // Groups start closed as an overview, but must not hide what was found
  const isGroupExpanded = (group: ItemGroup) =>
    toggled[group.id] ?? search.trim() !== '';
  const toRow = (item: PurchasedItem): ItemRow => ({ id: item.id, item });
  const rows =
    grouping === 'none'
      ? items.map(toRow)
      : groupItems(items, itemTypes).flatMap((group): ItemRow[] => [
          { id: group.id, group },
          ...(isGroupExpanded(group) ? group.items.map(toRow) : []),
        ]);
  const height = isNarrowWidth ? NARROW_ROW_HEIGHT : undefined;

  return (
    <Table<ItemRow>
      items={rows}
      loading={isLoading}
      rowHeight={height}
      headers={
        isNarrowWidth
          ? undefined
          : [
              { name: t('Item'), width: 'flex' },
              { name: t('Type'), width: 'flex' },
              { name: t('Stores'), width: 'flex' },
              { name: t('Last bought'), width: 110 },
              { name: t('Quantity'), width: 90, style: rightAligned },
              { name: t('Last price'), width: 110, style: rightAligned },
              { name: t('Total'), width: 110, style: rightAligned },
            ]
      }
      renderEmpty={
        <EmptyMessage>
          <Trans>No items found</Trans>
        </EmptyMessage>
      }
      renderItem={({ item: row }) => {
        if ('group' in row) {
          const { group } = row;
          const name = typeNames[group.type];
          const isExpanded = isGroupExpanded(group);
          const count = <ItemCount count={group.items.length} />;
          return (
            <ExpandableRow
              isGroup
              label={group.currency ? `${name} ${group.currency}` : name}
              isExpanded={isExpanded}
              height={height}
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
                  <Field width={110} style={rightAligned}>
                    {count}
                  </Field>
                </>
              )}
              <Field width={110} style={rightAligned}>
                <ReceiptAmount amount={group.total} currency={group.currency} />
              </Field>
            </ExpandableRow>
          );
        }

        const { item } = row;
        const [last] = item.purchases;
        const name = (
          <Link
            variant="text"
            style={{ color: theme.tableText, textDecoration: 'none' }}
            onClick={() =>
              dispatch(
                pushModal({
                  modal: { name: 'nexi-item', options: { itemId: item.id } },
                }),
              )
            }
          >
            {item.name}
          </Link>
        );

        return (
          <Row
            height={height}
            style={{
              color: theme.tableText,
              backgroundColor: theme.tableBackground,
              ':hover': { backgroundColor: theme.tableRowBackgroundHover },
            }}
          >
            {isNarrowWidth ? (
              <Field width="flex" truncate={false}>
                <Text style={{ ...styles.mediumText, ...styles.lineClamp(1) }}>
                  {name}
                </Text>
                <Text
                  style={{
                    color: theme.tableTextLight,
                    ...styles.lineClamp(1),
                  }}
                >
                  {formatCount(item.count)} × · {item.stores.join(', ')}
                </Text>
              </Field>
            ) : (
              <>
                <Field width="flex">{name}</Field>
                <Field width="flex">
                  {typeNames[getItemType(item, itemTypes)]}
                </Field>
                <Field width="flex">{item.stores.join(', ')}</Field>
                <Field width={110}>
                  {monthUtils.format(last.date, dateFormat, locale)}
                </Field>
                <Field width={90} style={{ ...rightAligned, ...styles.tnum }}>
                  {formatCount(item.count)}
                </Field>
                <Field width={110} style={rightAligned}>
                  <ReceiptAmount
                    amount={Math.round(last.amount / (last.count || 1))}
                    currency={item.currency}
                  />
                </Field>
              </>
            )}
            <Field width={110} style={rightAligned}>
              <ReceiptAmount amount={item.total} currency={item.currency} />
            </Field>
          </Row>
        );
      }}
    />
  );
}
