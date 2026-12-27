import { Trans } from 'react-i18next';

// The singular is spelled out, as new texts have no translated plurals yet

export function ReceiptCount({ count }: { count: number }) {
  return count === 1 ? (
    <Trans>1 receipt</Trans>
  ) : (
    <Trans count={count}>{{ count }} receipts</Trans>
  );
}

export function ItemCount({ count }: { count: number }) {
  return count === 1 ? (
    <Trans>1 item</Trans>
  ) : (
    <Trans count={count}>{{ count }} items</Trans>
  );
}
