import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { z } from 'zod';

import { AuthHeader } from '@/components/AuthHeader';
import { OAuthButtons } from '@/components/OAuthButtons';
import { Button, Input, Screen, Text } from '@/components/ui';
import { notify } from '@/lib/dialog';
import { authErrorMessage } from '@/lib/authErrors';
import { handOffEmail } from '@/lib/signInHandoff';
import { useAuth } from '@/providers/AuthProvider';
import { colors, layout, motion, spacing } from '@/theme';

const schema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'At least 3 characters')
    .max(30, 'Too long')
    .regex(/^[a-zA-Z0-9_]+$/, 'Letters, numbers and _ only'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(6, 'At least 6 characters').max(72, 'Password too long'),
});
type FormValues = z.infer<typeof schema>;

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [oauthPending, setOAuthPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const reduced = useReducedMotion() ?? false;
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { username: '', email: '', password: '' },
  });

  const onSubmit = async (values: FormValues) => {
    if (isSubmitting || oauthPending) return;
    setFormError(null);
    try {
      const { needsConfirmation } = await signUp({
        email: values.email.trim(),
        password: values.password,
        username: values.username.trim(),
      });
      if (needsConfirmation) {
        notify(
          'Confirm your email',
          'We sent you a confirmation link. Open it in this same browser or app to finish signing in.',
        );
        handOffEmail(values.email.trim());
        router.replace('/sign-in');
      }
      // otherwise the root layout redirects into the app automatically
    } catch (e) {
      setFormError(authErrorMessage(e, 'Could not create your account'));
    }
  };

  return (
    <Screen scroll contentContainerStyle={styles.page}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View
          entering={
            reduced
              ? undefined
              : FadeInDown.duration(motion.enter).springify().damping(motion.damping)
          }
          style={styles.header}
        >
          <AuthHeader
            title="Good things start here."
            subtitle="Join your neighbours in helping cats find their way home."
          />
        </Animated.View>

        <OAuthButtons disabled={isSubmitting} onBusyChange={setOAuthPending} />

        <View style={styles.form}>
          <Animated.View
            entering={
              reduced
                ? undefined
                : FadeInDown.delay(1 * motion.stagger)
                    .duration(motion.enter)
                    .springify()
                    .damping(motion.damping)
            }
          >
            <Controller
              control={control}
              name="username"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  label="Username"
                  placeholder="catlover"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.username?.message}
                />
              )}
            />
          </Animated.View>
          <Animated.View
            entering={
              reduced
                ? undefined
                : FadeInDown.delay(2 * motion.stagger)
                    .duration(motion.enter)
                    .springify()
                    .damping(motion.damping)
            }
          >
            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  label="Email"
                  placeholder="you@example.com"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.email?.message}
                />
              )}
            />
          </Animated.View>
          <Animated.View
            entering={
              reduced
                ? undefined
                : FadeInDown.delay(3 * motion.stagger)
                    .duration(motion.enter)
                    .springify()
                    .damping(motion.damping)
            }
          >
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  label="Password"
                  placeholder="••••••••"
                  secureTextEntry
                  autoComplete="new-password"
                  onSubmitEditing={handleSubmit(onSubmit)}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.password?.message}
                  hint="At least 6 characters"
                />
              )}
            />
          </Animated.View>

          {formError ? (
            <Text accessibilityRole="alert" variant="small" color={colors.danger}>
              {formError}
            </Text>
          ) : null}

          <Animated.View
            entering={
              reduced
                ? undefined
                : FadeInDown.delay(4 * motion.stagger)
                    .duration(motion.enter)
                    .springify()
                    .damping(motion.damping)
            }
          >
            <Button
              title="Create account"
              size="lg"
              fullWidth
              loading={isSubmitting}
              disabled={oauthPending}
              onPress={handleSubmit(onSubmit)}
              style={styles.submit}
            />
          </Animated.View>

          <Animated.View
            entering={
              reduced
                ? undefined
                : FadeInDown.delay(4.5 * motion.stagger)
                    .duration(motion.enter)
                    .springify()
                    .damping(motion.damping)
            }
            style={styles.legalNotice}
          >
            <Text variant="caption" muted center>
              By creating an account, you agree to our{' '}
              <Text
                variant="caption"
                color={colors.primary}
                onPress={() => router.push('/terms')}
                accessibilityRole="link"
                accessibilityLabel="Terms of Service"
              >
                Terms of Service
              </Text>{' '}
              and{' '}
              <Text
                variant="caption"
                color={colors.primary}
                onPress={() => router.push('/privacy')}
                accessibilityRole="link"
                accessibilityLabel="Privacy Policy"
              >
                Privacy Policy
              </Text>
              .
            </Text>
          </Animated.View>
        </View>

        <Animated.View
          entering={
            reduced
              ? undefined
              : FadeInDown.delay(5 * motion.stagger)
                  .duration(motion.enter)
                  .springify()
                  .damping(motion.damping)
          }
        >
          <Pressable
            onPress={() => router.replace('/sign-in')}
            style={styles.switch}
            hitSlop={8}
            accessibilityRole="link"
            accessibilityLabel="Sign in"
          >
            <Text variant="body" muted center>
              Already have an account?{' '}
              <Text variant="bodyStrong" color={colors.primary}>
                Sign in
              </Text>
            </Text>
          </Pressable>
        </Animated.View>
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
  header: {},
  logo: { fontSize: 56 },
  sub: { maxWidth: 300 },
  form: { gap: spacing.lg },
  submit: { marginTop: spacing.sm },
  legalNotice: { marginTop: spacing.xs, paddingHorizontal: spacing.sm },
  switch: { marginTop: spacing.xxl },
});
