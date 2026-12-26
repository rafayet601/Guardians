import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet } from 'react-native';
import { z } from 'zod';

import { Button, Input, Loading, Screen, Text } from '@/components/ui';
import { scrubAuthCallbackUrl, useAuthCallbackUrl } from '@/hooks/useAuthCallbackUrl';
import { recoveryUserFromUrl } from '@/lib/authLink';
import { notify } from '@/lib/dialog';
import { authErrorMessage } from '@/lib/authErrors';
import { useAuth } from '@/providers/AuthProvider';
import { colors, layout, spacing } from '@/theme';

const schema = z
  .object({
    password: z.string().min(6, 'At least 6 characters').max(72, 'Password too long'),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    message: 'Passwords do not match',
    path: ['confirm'],
  });
type FormValues = z.infer<typeof schema>;

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { url, ready } = useAuthCallbackUrl();
  const { session, updatePassword } = useAuth();
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  const exchange = useRef<{ url: string; attempt: number; promise: Promise<string | null> } | null>(
    null,
  );
  const [status, setStatus] = useState<'loading' | 'ready' | 'invalid'>('loading');
  const [formError, setFormError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirm: '' },
  });

  // A pre-existing session must never authorize an invalid explicit recovery link.
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const verify = async () => {
      try {
        if (!url) {
          if (active) {
            setProcessedUrl(url);
            setStatus('invalid');
          }
          return;
        }
        if (exchange.current?.url !== url || exchange.current.attempt !== attempt) {
          exchange.current = { url, attempt, promise: recoveryUserFromUrl(url) };
        }
        const userId = await exchange.current.promise;
        scrubAuthCallbackUrl(url);
        if (active) {
          setProcessedUrl(url);
          setRecoveryUserId(userId);
          setStatus(userId ? 'ready' : 'invalid');
        }
      } catch {
        scrubAuthCallbackUrl(url);
        if (active) {
          setProcessedUrl(url);
          setStatus('invalid');
        }
      }
    };
    void verify();
    return () => {
      active = false;
    };
  }, [url, ready, attempt]);

  const onSubmit = async (values: FormValues) => {
    if (isSubmitting || !recoveryUserId || session?.user.id !== recoveryUserId) return;
    setFormError(null);
    try {
      await updatePassword(values.password, recoveryUserId);
      notify('Password updated', 'You can now use your new password.');
      router.replace('/');
    } catch (e) {
      setFormError(authErrorMessage(e, 'Could not update your password'));
    }
  };

  if (!ready || processedUrl !== url || status === 'loading')
    return <Loading label="Verifying your reset link…" />;

  if (status === 'invalid' || !recoveryUserId || session?.user.id !== recoveryUserId) {
    return (
      <Screen scroll contentContainerStyle={styles.page}>
        <Text style={styles.logo}>⚠️</Text>
        <Text variant="title" center>
          Reset link could not be verified
        </Text>
        <Text variant="body" muted center style={styles.sub}>
          Check your connection and try again. If this link has expired or already been used,
          request a new password-reset email from sign in.
        </Text>
        {url ? (
          <Button
            title="Try again"
            size="lg"
            fullWidth
            style={styles.submit}
            onPress={() => {
              setStatus('loading');
              setAttempt((value) => value + 1);
            }}
          />
        ) : null}
        <Button
          title="Back to sign in"
          size="lg"
          fullWidth
          onPress={() => router.replace('/sign-in')}
          style={styles.submit}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll contentContainerStyle={styles.page}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Text style={styles.logo}>🔐</Text>
        <Text variant="title" center>
          Choose a new password
        </Text>

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="New password"
              placeholder="••••••••"
              secureTextEntry
              autoComplete="new-password"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.password?.message}
              style={styles.field}
            />
          )}
        />
        <Controller
          control={control}
          name="confirm"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Confirm password"
              onSubmitEditing={handleSubmit(onSubmit)}
              placeholder="••••••••"
              secureTextEntry
              autoComplete="new-password"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.confirm?.message}
            />
          )}
        />

        {formError ? (
          <Text
            accessibilityRole="alert"
            variant="small"
            color={colors.danger}
            style={styles.formError}
          >
            {formError}
          </Text>
        ) : null}

        <Button
          title="Update password"
          size="lg"
          fullWidth
          loading={isSubmitting}
          onPress={handleSubmit(onSubmit)}
          style={styles.submit}
        />

        <Pressable
          onPress={() => router.replace('/sign-in')}
          style={styles.switch}
          hitSlop={8}
          accessibilityRole="link"
          accessibilityLabel="Back to sign in"
        >
          <Text variant="body" muted center>
            Back to{' '}
            <Text variant="bodyStrong" color={colors.primary}>
              sign in
            </Text>
          </Text>
        </Pressable>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: layout.formMax,
    alignSelf: 'center',
    paddingHorizontal: spacing.xl,
  },
  logo: { fontSize: 56, textAlign: 'center', marginTop: spacing.xxl, marginBottom: spacing.sm },
  sub: { maxWidth: 300, alignSelf: 'center', marginTop: spacing.xs },
  field: { marginTop: spacing.lg },
  formError: { marginTop: spacing.sm },
  submit: { marginTop: spacing.lg },
  switch: { marginTop: spacing.xxl },
});
