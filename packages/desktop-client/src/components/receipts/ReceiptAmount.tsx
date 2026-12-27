import { FinancialText } from '#components/FinancialText';
import { PrivacyFilter } from '#components/PrivacyFilter';
import { useFormat } from '#hooks/useFormat';

type ReceiptAmountProps = {
  amount: number;
  /** Only set for receipts that are not in the usual currency */
  currency: string | null;
};

export function ReceiptAmount({ amount, currency }: ReceiptAmountProps) {
  const format = useFormat();

  return (
    <PrivacyFilter>
      <FinancialText>
        {format(amount, 'financial')}
        {currency && ` ${currency}`}
      </FinancialText>
    </PrivacyFilter>
  );
}
