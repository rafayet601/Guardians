import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark, Button, Text } from '@/components/ui';
import { SHOW_RESCUE_TOUR } from '@/constants/demo';
import { colors, layout, radius, spacing } from '@/theme';

// Local walkthrough only. No location request, Supabase writes, points or alerts.
const steps = [
  {
    status: 'Spotted',
    title: 'A tabby by the tennis courts',
    body: 'A neighbour spotted this friendly cat near the park. The cat has a collar and seems lost. Can you coordinate help?',
    action: 'Claim this sample rescue',
  },
  {
    status: 'Claimed',
    title: 'You’re coordinating help',
    body: 'The reporter can now see you’re helping. Stay at a safe distance and check for an owner. In this example, a neighbour recognises the cat as Mango.',
    action: 'Post a sample update',
  },
  {
    status: 'In rescue',
    title: 'Mango’s family is on the way',
    body: 'The family shared identifying details privately. You’ve arranged a safe reunion. Wait for the handover before marking Mango safe.',
    action: 'Confirm the sample handover',
  },
  {
    status: 'Safe',
    title: 'Mango is home',
    body: 'The reporter sees the good news. In a real rescue, updates like this help other volunteers know when they can stand down.',
    action: 'Finish the tour',
  },
];

export default function DemoScreen() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  if (!SHOW_RESCUE_TOUR) return <Redirect href="/welcome" />;
  const step = steps[index];
  const exit = () => router.replace('/welcome');
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.row}>
          <BrandMark />
          <Button title="Close tour" variant="ghost" size="sm" onPress={exit} />
        </View>
        <View style={styles.track}>
          {steps.map(({ status }, i) => (
            <View key={status} style={[styles.segment, i <= index && styles.active]} />
          ))}
        </View>
        <Text variant="smallStrong" color={colors.primaryDark}>
          Sample rescue · {index + 1} of {steps.length}
        </Text>
        <View>
          <Image
            source={require('../../assets/demo-cats/orange-tabby.jpg')}
            style={styles.photo}
            contentFit="cover"
            accessibilityLabel="Mango, an orange tabby cat"
          />
          <View style={styles.badge}>
            <Text variant="smallStrong" color={colors.primaryDeep}>
              {step.status}
            </Text>
          </View>
        </View>
        <Text variant="title" accessibilityRole="header" accessibilityLiveRegion="polite">
          {step.title}
        </Text>
        <Text>{step.body}</Text>
        <Button
          title={step.action}
          onPress={index === steps.length - 1 ? exit : () => setIndex(index + 1)}
        />
        <Text variant="small" muted center>
          This is a practice case. Nothing is saved or sent.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  page: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: layout.formMax,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  track: { flexDirection: 'row', gap: spacing.xs },
  segment: { flex: 1, height: 5, borderRadius: radius.pill, backgroundColor: colors.divider },
  active: { backgroundColor: colors.primary },
  photo: { width: '100%', aspectRatio: 1.65, borderRadius: radius.xl },
  badge: {
    position: 'absolute',
    bottom: spacing.md,
    left: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
  },
});
