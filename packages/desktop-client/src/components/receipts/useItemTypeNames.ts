import { useTranslation } from 'react-i18next';

import type { ItemType } from './itemTypes';

export function useItemTypeNames(): Record<ItemType, string> {
  const { t } = useTranslation();

  return {
    'fruit-vegetables': t('Fruit and vegetables'),
    'dairy-eggs': t('Dairy and eggs'),
    'meat-fish': t('Meat and fish'),
    'bread-bakery': t('Bread and pastry'),
    pantry: t('Pantry'),
    'ready-meals': t('Ready meals'),
    'sweets-snacks': t('Sweets and snacks'),
    drinks: t('Drinks'),
    alcohol: t('Beer, wine and spirits'),
    baby: t('Baby'),
    'personal-care': t('Personal care and medicine'),
    household: t('Cleaning and household'),
    pets: t('Pets'),
    'home-garden': t('Home, garden and DIY'),
    'clothing-toys': t('Clothing and toys'),
    transport: t('Fuel and transport'),
    'bags-deposits': t('Bags and deposits'),
    discounts: t('Discounts'),
    other: t('Other'),
  };
}
