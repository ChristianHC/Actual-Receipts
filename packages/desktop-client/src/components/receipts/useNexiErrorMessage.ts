import { useTranslation } from 'react-i18next';

export function useNexiErrorMessage() {
  const { t } = useTranslation();

  return (reason: string): string => {
    switch (reason) {
      case 'nexi-invalid-login':
        return t(
          'Nexi did not accept the login. Check the phone number, email or password.',
        );
      case 'nexi-invalid-code':
        return t('The code is wrong or has expired.');
      case 'nexi-login-expired':
        return t('The login took too long. Please start again.');
      case 'nexi-session-expired':
        return t('Your Nexi login has expired. Please log in again.');
      case 'nexi-terms-required':
        return t(
          'Nexi wants you to accept its terms first. Open the Nexi app, accept them there and try again.',
        );
      case 'nexi-blocked':
        return t(
          'Nexi blocked the request from your server. Wait a while and try again.',
        );
      case 'nexi-unavailable':
        return t('Nexi could not be reached. Please try again later.');
      case 'nexi-unexpected-response':
        return t(
          'Nexi sent an answer that Actual does not understand. The service may have changed.',
        );
      case 'receipt-file-type':
        return t('Only PDF, JPEG, PNG and WebP files can be uploaded.');
      case 'receipt-too-large':
        return t('The file is larger than 10 MB.');
      case 'receipt-invalid':
        return t('Check the store, date and total.');
      case 'receipt-not-found':
        return t('The file is no longer on your Actual server.');
      case 'network-failure':
      case 'no-server':
        return t('The Actual server could not be reached.');
      case 'no-cloud-file':
        return t(
          'This budget is not on the server yet. Upload it in the settings to use receipts.',
        );
      case 'file-access-denied':
        return t('You do not have access to the receipts of this budget.');
      default:
        return t('Something went wrong while talking to the Actual server.');
    }
  };
}
