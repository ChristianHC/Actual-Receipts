import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { Button, ButtonWithLoading } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { AnimatedLoading } from '@actual-app/components/icons/AnimatedLoading';
import { ModeButton } from '@actual-app/components/mode-button';
import { Select } from '@actual-app/components/select';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import type { NexiStatus } from '@actual-app/core/types/models';
import { useQuery } from '@tanstack/react-query';

import { Error, Warning } from '#components/alerts';
import { ManagePage } from '#components/common/ManagePage';
import { PageMenuButton } from '#components/common/PageMenuButton';
import { Search } from '#components/common/Search';
import { MOBILE_NAV_HEIGHT } from '#components/mobile/MobileNavTabs';
import { Page } from '#components/Page';
import { useDateFormat } from '#hooks/useDateFormat';
import { useLocale } from '#hooks/useLocale';
import { pushModal } from '#modals/modalsSlice';
import {
  nexiQueries,
  useNexiDisconnectMutation,
  useNexiSyncMutation,
} from '#nexi';
import { useDispatch } from '#redux';

import { ItemCount, ReceiptCount } from './Counts';
import { getRegularItems } from './itemInsights';
import { ItemList } from './ItemList';
import type { ItemGrouping } from './ItemList';
import { NexiLogin } from './NexiLogin';
import { ReceiptAmount } from './ReceiptAmount';
import {
  filterByPeriod,
  getPurchasedItems,
  searchItems,
  searchReceipts,
} from './receiptData';
import type { ReceiptGrouping, ReceiptPeriod } from './receiptData';
import { ReceiptList } from './ReceiptList';
import { ShoppingList } from './ShoppingList';
import { useNexiErrorMessage } from './useNexiErrorMessage';
import { useReceipts } from './useReceipts';
import {
  getSuggestedPurchases,
  getTrackedPurchases,
  searchPurchases,
} from './warranties';
import { WarrantyList } from './WarrantyList';

const VIEWS = ['receipts', 'items', 'shopping', 'warranties'] as const;
type ReceiptsView = (typeof VIEWS)[number];

export function Receipts() {
  const { t } = useTranslation();
  const { isNarrowWidth } = useResponsive();
  const getErrorMessage = useNexiErrorMessage();
  const {
    data: status,
    error,
    isFetching,
    refetch,
  } = useQuery(nexiQueries.status());

  return (
    <Page header={t('Receipts')}>
      <View
        style={{
          flex: 1,
          minHeight: 0,
          paddingTop: spacing.md,
          paddingBottom: isNarrowWidth ? MOBILE_NAV_HEIGHT : 0,
        }}
      >
        {status ? (
          status.isConnected || status.receiptCount > 0 ? (
            <ConnectedReceipts status={status} />
          ) : (
            <View style={{ gap: spacing.lg, alignItems: 'center' }}>
              <NexiLogin initialIdentifier={status.identifier} />
              <UploadButton />
            </View>
          )
        ) : error ? (
          <View style={{ gap: spacing.md, alignItems: 'flex-start' }}>
            <Error>{getErrorMessage(error.message)}</Error>
            <ButtonWithLoading
              isLoading={isFetching}
              onPress={() => void refetch()}
            >
              <Trans>Try again</Trans>
            </ButtonWithLoading>
          </View>
        ) : (
          <View style={{ alignItems: 'center', padding: spacing.xl }}>
            <AnimatedLoading width={25} color={theme.pageText} />
          </View>
        )}
      </View>
    </Page>
  );
}

function UploadButton() {
  const dispatch = useDispatch();
  return (
    <Button
      onPress={() =>
        dispatch(pushModal({ modal: { name: 'upload-receipts' } }))
      }
    >
      <Trans>Upload receipts</Trans>
    </Button>
  );
}

function ConnectedReceipts({ status }: { status: NexiStatus }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { isNarrowWidth } = useResponsive();
  const getErrorMessage = useNexiErrorMessage();
  const {
    receipts: allReceipts,
    itemTypes,
    warranties,
    isLoading,
    error: receiptsError,
  } = useReceipts();
  const sync = useNexiSyncMutation();
  const disconnect = useNexiDisconnectMutation();
  // Part of the address, so that a reminder can open the warranties
  const [searchParams, setSearchParams] = useSearchParams();
  const view =
    VIEWS.find(name => name === searchParams.get('view')) ?? 'receipts';
  const [period, setPeriod] = useState<ReceiptPeriod>('last-3-months');
  const [grouping, setGrouping] = useState<ReceiptGrouping>('none');
  const [itemGrouping, setItemGrouping] = useState<ItemGrouping>('none');
  const [search, setSearch] = useState('');

  const today = monthUtils.currentDay();
  const receipts = filterByPeriod(allReceipts, period, today);
  const shownReceipts = searchReceipts(receipts, search);
  const shownItems = searchItems(getPurchasedItems(receipts), search);
  const hasPeriod = view === 'receipts' || view === 'items';

  // Money in other currencies can't be added up
  const shownRows = view === 'receipts' ? shownReceipts : shownItems;
  const total = shownRows
    .filter(row => !row.currency)
    .reduce((sum, row) => sum + row.total, 0);

  const error =
    sync.error ??
    disconnect.error ??
    receiptsError ??
    // An expired login already has its own message
    (status.isConnected && status.sync.error
      ? { message: status.sync.error }
      : null);

  function setView(newView: ReceiptsView) {
    setSearchParams(newView === 'receipts' ? {} : { view: newView }, {
      replace: true,
    });
  }

  function onDisconnect() {
    dispatch(
      pushModal({
        modal: {
          name: 'confirm-delete',
          options: {
            message: t(
              'Disconnect Nexi? The login, all downloaded receipts, your warranties and the item types you chose are removed from your Actual server. The receipts stay in the Nexi app, and the receipts you uploaded and your transactions are not changed.',
            ),
            onConfirm: () => disconnect.mutate(),
          },
        },
      }),
    );
  }

  const viewNames: Record<ReceiptsView, string> = {
    receipts: t('Receipts'),
    items: t('Items'),
    shopping: t('Shopping list'),
    warranties: t('Warranties'),
  };

  const filters = hasPeriod && (
    <>
      <Select<ReceiptPeriod>
        value={period}
        onChange={setPeriod}
        options={[
          ['this-month', t('This month')],
          ['last-month', t('Last month')],
          ['last-3-months', t('Last 3 months')],
          ['last-12-months', t('Last 12 months')],
          ['all', t('All time')],
        ]}
      />
      {view === 'receipts' && (
        <Select<ReceiptGrouping>
          value={grouping}
          onChange={setGrouping}
          options={[
            ['none', t('No grouping')],
            ['store', t('Group by store')],
            ['category', t('Group by category')],
            ['month', t('Group by month')],
          ]}
        />
      )}
      {view === 'items' && (
        <Select<ItemGrouping>
          value={itemGrouping}
          onChange={setItemGrouping}
          options={[
            ['none', t('No grouping')],
            ['type', t('Group by type')],
          ]}
        />
      )}
    </>
  );

  return (
    <ManagePage
      actions={
        <>
          {status.isConnected && (
            <ButtonWithLoading
              variant="primary"
              isLoading={status.sync.isSyncing || sync.isPending}
              onPress={() => sync.mutate()}
            >
              <Trans>Sync now</Trans>
            </ButtonWithLoading>
          )}
          <UploadButton />
          {isNarrowWidth ? (
            <Select<ReceiptsView>
              value={view}
              onChange={setView}
              options={VIEWS.map(name => [name, viewNames[name]] as const)}
            />
          ) : (
            <View style={{ flexDirection: 'row' }}>
              {VIEWS.map(name => (
                <ModeButton
                  key={name}
                  selected={view === name}
                  onSelect={() => setView(name)}
                >
                  {viewNames[name]}
                </ModeButton>
              ))}
            </View>
          )}
          {!isNarrowWidth && filters}
        </>
      }
      search={
        <Search
          placeholder={t('Search stores and items…')}
          width="100%"
          value={search}
          onChange={setSearch}
        />
      }
      menu={
        // Without a login, there are only uploaded receipts
        status.identifier !== null && (
          <PageMenuButton<'disconnect'>
            items={[{ name: 'disconnect', text: t('Disconnect Nexi') }]}
            onMenuSelect={onDisconnect}
          />
        )
      }
    >
      {isNarrowWidth && filters && (
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexShrink: 0 }}>
          {filters}
        </View>
      )}
      {!status.isConnected && (
        <View style={{ gap: spacing.md, flexShrink: 0 }}>
          {status.identifier !== null && (
            <Warning>{getErrorMessage('nexi-session-expired')}</Warning>
          )}
          <NexiLogin initialIdentifier={status.identifier} />
        </View>
      )}
      {error && <Error>{getErrorMessage(error.message)}</Error>}

      <View
        style={{
          ...styles.smallText,
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: spacing.sm,
          flexShrink: 0,
          color: theme.pageTextLight,
        }}
      >
        <SyncProgress status={status} />
        {hasPeriod && (
          <Text>
            {view === 'receipts' ? (
              <ReceiptCount count={shownReceipts.length} />
            ) : (
              <ItemCount count={shownItems.length} />
            )}
            {' · '}
            <ReceiptAmount amount={total} currency={null} />
          </Text>
        )}
      </View>

      {hasPeriod && (
        <View
          style={{
            ...styles.tableContainer,
            ...(isNarrowWidth && { minHeight: 300 }),
          }}
        >
          {view === 'receipts' ? (
            <ReceiptList
              receipts={shownReceipts}
              warranties={warranties}
              grouping={grouping}
              search={search}
              isLoading={isLoading}
            />
          ) : (
            <ItemList
              items={shownItems}
              itemTypes={itemTypes}
              grouping={itemGrouping}
              search={search}
              isLoading={isLoading}
            />
          )}
        </View>
      )}
      {view === 'shopping' && <ShoppingListView search={search} />}
      {view === 'warranties' && <WarrantiesView search={search} />}
    </ManagePage>
  );
}

// Only calculated while they are shown, as they go through every receipt

function ShoppingListView({ search }: { search: string }) {
  const { receipts, itemTypes, isLoading } = useReceipts();
  const regularItems = getRegularItems(
    getPurchasedItems(receipts),
    itemTypes,
    monthUtils.currentDay(),
  );
  const found = new Set(
    searchItems(
      regularItems.map(({ item }) => item),
      search,
    ),
  );
  return (
    <ShoppingList
      items={regularItems.filter(({ item }) => found.has(item))}
      isLoading={isLoading}
    />
  );
}

function WarrantiesView({ search }: { search: string }) {
  const { receipts, warranties, isLoading } = useReceipts();
  const today = monthUtils.currentDay();
  return (
    <WarrantyList
      tracked={searchPurchases(
        getTrackedPurchases(receipts, warranties, today),
        search,
      )}
      suggested={searchPurchases(
        getSuggestedPurchases(receipts, warranties, today),
        search,
      )}
      isLoading={isLoading}
    />
  );
}

function SyncProgress({ status }: { status: NexiStatus }) {
  const locale = useLocale();
  const dateFormat = useDateFormat() || 'MM/dd/yyyy';
  const { isSyncing, done, total } = status.sync;

  if (isSyncing) {
    return (
      <Text aria-live="polite">
        {total > 0 ? (
          <Trans>
            Downloading receipts: {{ done }} of {{ total }}
          </Trans>
        ) : (
          <Trans>Looking for new receipts…</Trans>
        )}
      </Text>
    );
  }
  if (!status.lastSyncedAt) {
    return <Text />;
  }
  const lastSynced = monthUtils.format(
    new Date(status.lastSyncedAt),
    `${dateFormat} HH:mm`,
    locale,
  );
  return (
    <Text>
      <Trans>Last synced {{ lastSynced }}</Trans>
    </Text>
  );
}
