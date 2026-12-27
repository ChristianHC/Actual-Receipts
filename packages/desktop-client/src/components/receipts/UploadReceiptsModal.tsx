import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button, ButtonWithLoading } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';

import { Error as ErrorAlert } from '#components/alerts';
import { Modal, ModalCloseButton, ModalHeader } from '#components/common/Modal';
import { useReceiptUploadMutation } from '#nexi';

import {
  getDetailsFromFileName,
  isComplete,
  parseTotal,
  readAsBase64,
  RECEIPT_FILE_TYPES,
} from './receiptFiles';
import type { ReceiptDetails } from './receiptFiles';
import { useNexiErrorMessage } from './useNexiErrorMessage';

type PendingReceipt = ReceiptDetails & {
  id: number;
  file: File;
  error: string | null;
};

export function UploadReceiptsModal() {
  const { t } = useTranslation();
  const { isNarrowWidth } = useResponsive();
  const getErrorMessage = useNexiErrorMessage();
  const upload = useReceiptUploadMutation();
  const fileInput = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const [pending, setPending] = useState<PendingReceipt[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const controlSize = isNarrowWidth ? { height: styles.mobileMinHeight } : {};

  function onAddFiles(event: ChangeEvent<HTMLInputElement>) {
    const added = [...(event.target.files ?? [])].map(file => ({
      id: nextId.current++,
      file,
      error: null,
      ...getDetailsFromFileName(file.name),
    }));
    // Otherwise the same file can't be chosen again after removing it
    event.target.value = '';
    setPending(current => [...current, ...added]);
  }

  function update(id: number, changes: Partial<PendingReceipt>) {
    setPending(current =>
      current.map(receipt =>
        receipt.id === id ? { ...receipt, ...changes } : receipt,
      ),
    );
  }

  function remove(id: number) {
    setPending(current => current.filter(receipt => receipt.id !== id));
  }

  /** One at a time, so that one bad file doesn't stop the others */
  async function uploadAll() {
    let hasFailed = false;
    for (const { id, file, store, date, total } of pending) {
      try {
        await upload.mutateAsync({
          store,
          date,
          total: parseTotal(total) ?? 0,
          fileName: file.name,
          content: await readAsBase64(file),
        });
        remove(id);
      } catch (error) {
        hasFailed = true;
        update(id, { error: error instanceof Error ? error.message : '' });
      }
    }
    return !hasFailed;
  }

  async function onUpload(close: () => void) {
    setIsUploading(true);
    const isDone = await uploadAll();
    setIsUploading(false);
    if (isDone) {
      close();
    }
  }

  return (
    <Modal
      name="upload-receipts"
      containerProps={{ style: isNarrowWidth ? {} : { width: 640 } }}
    >
      {({ state }) => (
        <>
          <ModalHeader
            title={t('Upload receipts')}
            rightContent={<ModalCloseButton onPress={() => state.close()} />}
          />
          <View style={{ gap: spacing.lg }}>
            <Text style={{ lineHeight: 1.5 }}>
              <Trans>
                Choose PDFs or pictures. They are stored on your Actual server
                and linked to the transaction with the same amount. A name like
                "2026-12-24 Zalando 494.00.pdf" fills in the details for you.
                Use a negative amount for a refund.
              </Trans>
            </Text>

            {pending.map(({ id, file, store, date, total, error }) => (
              <fieldset
                key={id}
                aria-label={file.name}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  flexShrink: 0,
                  gap: spacing.sm,
                  minWidth: 0,
                  margin: 0,
                  padding: 0,
                  paddingTop: spacing.md,
                  border: 0,
                  borderTop: `1px solid ${theme.tableBorder}`,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: spacing.sm,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      color: theme.pageTextLight,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {file.name}
                  </Text>
                  <Button
                    variant="bare"
                    isDisabled={isUploading}
                    onPress={() => remove(id)}
                  >
                    <Trans>Remove</Trans>
                  </Button>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.sm,
                  }}
                >
                  <Input
                    aria-label={t('Store')}
                    placeholder={t('Store')}
                    value={store}
                    disabled={isUploading}
                    onChangeValue={value => update(id, { store: value })}
                    style={{ flex: '1 1 200px', ...controlSize }}
                  />
                  <Input
                    aria-label={t('Date')}
                    type="date"
                    value={date}
                    disabled={isUploading}
                    onChangeValue={value => update(id, { date: value })}
                    style={{ flex: '1 1 140px', ...controlSize }}
                  />
                  <Input
                    aria-label={t('Total')}
                    placeholder={t('Total')}
                    value={total}
                    disabled={isUploading}
                    onChangeValue={value => update(id, { total: value })}
                    style={{
                      flex: '1 1 100px',
                      textAlign: 'right',
                      ...styles.tnum,
                      ...controlSize,
                    }}
                  />
                </View>
                {error !== null && (
                  <ErrorAlert>{getErrorMessage(error)}</ErrorAlert>
                )}
              </fieldset>
            ))}

            <input
              ref={fileInput}
              type="file"
              multiple
              accept={RECEIPT_FILE_TYPES}
              aria-label={t('Receipt files')}
              onChange={onAddFiles}
              style={{ display: 'none' }}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                gap: spacing.sm,
              }}
            >
              <Button
                variant={pending.length === 0 ? 'primary' : 'normal'}
                isDisabled={isUploading}
                style={controlSize}
                onPress={() => fileInput.current?.click()}
              >
                <Trans>Choose files</Trans>
              </Button>
              {pending.length > 0 && (
                <ButtonWithLoading
                  variant="primary"
                  isLoading={isUploading}
                  isDisabled={!pending.every(isComplete)}
                  style={controlSize}
                  onPress={() => void onUpload(() => state.close())}
                >
                  <Trans>Upload</Trans>
                </ButtonWithLoading>
              )}
            </View>
          </View>
        </>
      )}
    </Modal>
  );
}
