import { useTranslation } from 'react-i18next';

import { addNotification } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';

import { useNexiErrorMessage } from './useNexiErrorMessage';

/** For changes made where there is no room to show what went wrong */
export function useSaveError() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const getErrorMessage = useNexiErrorMessage();

  return (error: Error) =>
    dispatch(
      addNotification({
        notification: {
          type: 'error',
          title: t('The change was not saved'),
          message: getErrorMessage(error.message),
        },
      }),
    );
}
