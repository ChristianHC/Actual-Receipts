import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { AnimatedLoading } from '@actual-app/components/icons/AnimatedLoading';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import type { NexiReceiptEntity } from '@actual-app/core/types/models';
import { useQuery } from '@tanstack/react-query';

import { Error } from '#components/alerts';
import { replaceModal } from '#modals/modalsSlice';
import { nexiQueries, useReceiptDeleteMutation } from '#nexi';
import { useDispatch } from '#redux';

import { createFileUrl } from './receiptFiles';
import { useNexiErrorMessage } from './useNexiErrorMessage';
import { useSaveError } from './useSaveError';

type ReceiptAttachmentProps = {
  receipt: NexiReceiptEntity;
  attachment: NonNullable<NexiReceiptEntity['attachment']>;
};

/** The file of an uploaded receipt */
export function ReceiptAttachment({
  receipt,
  attachment,
}: ReceiptAttachmentProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const getErrorMessage = useNexiErrorMessage();
  const onError = useSaveError();
  const deleteReceipt = useReceiptDeleteMutation();
  const { data: content, error } = useQuery(nexiQueries.attachment(receipt.id));
  const { name, type } = attachment;

  function onOpen() {
    if (content) {
      // Has its own address, as the file stays open after closing the receipt
      window.open(createFileUrl(content, type), '_blank', 'noopener');
    }
  }

  function onDelete() {
    dispatch(
      replaceModal({
        modal: {
          name: 'confirm-delete',
          options: {
            message: t(
              'Delete the uploaded receipt {{name}} from your Actual server? The transaction is not changed.',
              { name },
            ),
            onConfirm: () => deleteReceipt.mutate(receipt.id, { onError }),
          },
        },
      }),
    );
  }

  return (
    <View style={{ gap: spacing.md, flexShrink: 0 }}>
      {error ? (
        <Error>{getErrorMessage(error.message)}</Error>
      ) : !content ? (
        <View style={{ alignItems: 'center', padding: spacing.xl }}>
          <AnimatedLoading width={25} color={theme.pageText} />
        </View>
      ) : (
        type.startsWith('image/') && (
          <img
            src={`data:${type};base64,${content}`}
            alt={name}
            style={{ width: '100%' }}
          />
        )
      )}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          gap: spacing.sm,
        }}
      >
        <Button variant="bare" onPress={onDelete}>
          <Trans>Delete</Trans>
        </Button>
        <Button variant="primary" isDisabled={!content} onPress={onOpen}>
          <Trans>Open file</Trans>
        </Button>
      </View>
    </View>
  );
}
