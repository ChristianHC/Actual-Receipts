import { useState } from 'react';
import type { FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button, ButtonWithLoading } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { radius, spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';

import { Error } from '#components/alerts';
import { FormField, FormLabel } from '#components/forms';
import {
  useNexiLoginMutation,
  useNexiPasswordLoginMutation,
  useNexiVerifyOtpMutation,
} from '#nexi';

import { useNexiErrorMessage } from './useNexiErrorMessage';

type NexiLoginProps = {
  initialIdentifier: string | null;
};

type Step = 'identifier' | 'otp' | 'password';

export function NexiLogin({ initialIdentifier }: NexiLoginProps) {
  const { t } = useTranslation();
  const { isNarrowWidth } = useResponsive();
  const getErrorMessage = useNexiErrorMessage();
  const login = useNexiLoginMutation();
  const verifyOtp = useNexiVerifyOtpMutation();
  const passwordLogin = useNexiPasswordLoginMutation();
  const [step, setStep] = useState<Step>('identifier');
  const [identifier, setIdentifier] = useState(initialIdentifier ?? '');
  const [secret, setSecret] = useState('');

  const mutation = {
    identifier: login,
    otp: verifyOtp,
    password: passwordLogin,
  }[step];
  const value = step === 'identifier' ? identifier : secret;
  const controlSize = isNarrowWidth ? { height: styles.mobileMinHeight } : {};

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!value.trim() || mutation.isPending) {
      return;
    }
    if (step === 'identifier') {
      login.mutate(identifier, {
        onSuccess: result => {
          if (result.step !== 'done') {
            setStep(result.step);
          }
        },
      });
    } else {
      mutation.mutate(secret);
    }
  }

  function onStartOver() {
    login.reset();
    verifyOtp.reset();
    passwordLogin.reset();
    setSecret('');
    setStep('identifier');
  }

  const inputLabel = {
    identifier: t('Phone number or email'),
    otp: t('Code from Nexi'),
    password: t('Nexi password'),
  }[step];

  return (
    <form
      onSubmit={onSubmit}
      style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}
    >
      <View
        style={{
          gap: spacing.lg,
          padding: spacing.xl,
          borderRadius: radius.sm,
          border: `1px solid ${theme.tableBorder}`,
          color: theme.tableText,
          backgroundColor: theme.tableBackground,
        }}
      >
        <View style={{ gap: spacing.sm }}>
          <Text style={{ ...styles.mediumText, fontWeight: 500 }}>
            <Trans>Connect Nexi Smart Receipt</Trans>
          </Text>
          <Text style={{ lineHeight: 1.5 }}>
            {step === 'identifier' ? (
              <Trans>
                Log in the same way as in the Nexi app to see what you bought.
                Your receipts and the login are stored on your own Actual
                server, and your transactions are not changed.
              </Trans>
            ) : step === 'otp' ? (
              <Trans>Nexi has sent you a code. Enter it to finish.</Trans>
            ) : (
              <Trans>
                Your Nexi account uses a password. It is sent on to Nexi and is
                not stored.
              </Trans>
            )}
          </Text>
        </View>

        {mutation.error && (
          <Error>{getErrorMessage(mutation.error.message)}</Error>
        )}

        <FormField>
          <FormLabel title={inputLabel} htmlFor="nexi-login-field" />
          <Input
            // A new field for every step, so that it takes the focus again
            key={step}
            id="nexi-login-field"
            autoFocus
            type={step === 'password' ? 'password' : 'text'}
            inputMode={step === 'otp' ? 'numeric' : undefined}
            autoComplete={
              step === 'otp'
                ? 'one-time-code'
                : step === 'password'
                  ? 'current-password'
                  : 'username'
            }
            value={value}
            onChangeValue={step === 'identifier' ? setIdentifier : setSecret}
            style={controlSize}
          />
        </FormField>

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'flex-end',
            gap: spacing.sm,
          }}
        >
          {step !== 'identifier' && (
            <Button style={controlSize} onPress={onStartOver}>
              <Trans>Start over</Trans>
            </Button>
          )}
          <ButtonWithLoading
            type="submit"
            variant="primary"
            isLoading={mutation.isPending}
            isDisabled={!value.trim()}
            style={controlSize}
          >
            {step === 'identifier' ? (
              <Trans>Continue</Trans>
            ) : (
              <Trans>Log in</Trans>
            )}
          </ButtonWithLoading>
        </View>
      </View>
    </form>
  );
}
