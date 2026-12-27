import type { ReactNode } from 'react';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';

import { Field, Row } from '#components/table';
import { useLanguage } from '#hooks/useLocale';

import { CHEVRON_WIDTH } from './ExpandableRow';
import { ReceiptAmount } from './ReceiptAmount';

type DetailRowProps = {
  children: ReactNode;
  count: number;
  amount: number;
  currency: string | null;
  height?: number;
  /** A small button in front of the line */
  action?: ReactNode;
};

/** A line of a receipt */
export function DetailRow({
  children,
  count,
  amount,
  currency,
  height,
  action,
}: DetailRowProps) {
  const formatCount = useFormatCount();
  const { isNarrowWidth } = useResponsive();
  const quantity = count !== 1 && count !== 0 && (
    <>
      {formatCount(count)} ×{' '}
      <ReceiptAmount amount={Math.round(amount / count)} currency={currency} />
    </>
  );

  return (
    <Row
      height={height}
      style={{
        color: theme.tableText,
        backgroundColor: theme.tableRowHeaderBackground,
      }}
    >
      <Field
        width={CHEVRON_WIDTH}
        truncate={false}
        contentStyle={{ padding: 0, alignItems: 'center' }}
      >
        {action}
      </Field>
      {isNarrowWidth ? (
        <Field width="flex" truncate={false}>
          <Text style={styles.lineClamp(1)}>{children}</Text>
          {quantity && (
            <Text style={{ color: theme.tableTextLight }}>{quantity}</Text>
          )}
        </Field>
      ) : (
        <>
          <Field width="flex">{children}</Field>
          {quantity && (
            <Field width={150} style={{ textAlign: 'right' }}>
              {quantity}
            </Field>
          )}
        </>
      )}
      <Field width={110} style={{ textAlign: 'right' }}>
        <ReceiptAmount amount={amount} currency={currency} />
      </Field>
    </Row>
  );
}

/** Goods sold by weight have a quantity such as 0.564 */
export function useFormatCount() {
  const language = useLanguage();
  const formatter = new Intl.NumberFormat(language, {
    maximumFractionDigits: 3,
  });
  return (count: number) => formatter.format(count);
}
