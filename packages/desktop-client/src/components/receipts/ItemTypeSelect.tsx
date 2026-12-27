import { useTranslation } from 'react-i18next';

import { Menu } from '@actual-app/components/menu';
import { Select } from '@actual-app/components/select';

import { useNexiItemTypeMutation } from '#nexi';

import { getItemKey, guessItemType, isItemType, ITEM_TYPES } from './itemTypes';
import type { ItemType } from './itemTypes';
import type { PurchasedItem } from './receiptData';
import { useItemTypeNames } from './useItemTypeNames';
import { useSaveError } from './useSaveError';

type ItemTypeSelectProps = {
  item: PurchasedItem;
  itemTypes: Record<string, string>;
};

export function ItemTypeSelect({ item, itemTypes }: ItemTypeSelectProps) {
  const { t } = useTranslation();
  const names = useItemTypeNames();
  const setItemType = useNexiItemTypeMutation();
  const onError = useSaveError();

  const key = getItemKey(item.name);
  const chosen = itemTypes[key];

  return (
    <Select<ItemType | 'automatic'>
      value={isItemType(chosen) ? chosen : 'automatic'}
      disabled={setItemType.isPending}
      onChange={type =>
        setItemType.mutate(
          { item: key, type: type === 'automatic' ? null : type },
          { onError },
        )
      }
      options={[
        [
          'automatic',
          t('{{type}} (automatic)', {
            type: names[guessItemType(item.name, item.stores)],
          }),
        ],
        Menu.line,
        ...ITEM_TYPES.map(type => [type, names[type]] as const),
      ]}
    />
  );
}
