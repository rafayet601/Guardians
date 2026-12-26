import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { PressableScale } from '@/components/PressableScale';
import { colors, radius, shadow, spacing, typography } from '@/theme';

interface MapSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
  onFilterPress?: () => void;
  submitting?: boolean;
  /** Defaults to the map screen's wording. */
  placeholder?: string;
}

/**
 * "Search this area" pill that floats over the map. Search icon left, a
 * filter/options affordance right. Border eases to primary on focus.
 */
export function MapSearchBar({
  value,
  onChangeText,
  onSubmit,
  onFilterPress,
  submitting,
  placeholder = 'Search this area',
}: MapSearchBarProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.bar, focused && styles.barFocused]}>
      <Ionicons name="search" size={18} color={focused ? colors.primary : colors.textMuted} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        autoCorrect={false}
        editable={!submitting}
        accessibilityRole="search"
        accessibilityLabel={placeholder}
      />
      {Platform.OS === 'web' && onSubmit && value.trim().length > 0 ? (
        <PressableScale
          onPress={onSubmit}
          hitSlop={10}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel="Set location"
        >
          <Text style={styles.setLocation}>Set location</Text>
        </PressableScale>
      ) : null}
      {onFilterPress ? (
        <PressableScale
          onPress={onFilterPress}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Filter sightings"
        >
          <Ionicons name="options-outline" size={19} color={colors.textSecondary} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 54,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  barFocused: { borderColor: colors.primary },
  setLocation: { ...typography.smallStrong, color: colors.primary },
  input: {
    flex: 1,
    ...typography.body,
    minWidth: 0,
    color: colors.text,
    paddingVertical: 0,
  },
});
