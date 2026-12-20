import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ReactNode } from 'react';
import {
  colors,
  spacing,
  radii,
  touchTargets,
  typography,
} from '@/theme/tokens';

export const ui = StyleSheet.create({
  input: {
    ...typography.body,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
    borderRadius: radii.input,
    paddingHorizontal: spacing.md,
    minHeight: touchTargets.minimum,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.inkMuted,
  },
  stack: { gap: spacing.md },
  selectedChip: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
  },
  selectedChipText: {
    color: colors.obsidianGround,
  },
  error: {
    ...typography.body,
    color: colors.danger,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  confirmation: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.card,
    padding: spacing.card,
    gap: spacing.sm,
  },
  confirmationCopy: {
    ...typography.body,
    color: colors.inkSecondary,
  },
  confirmationActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  confirmationButton: {
    flexGrow: 1,
    flexBasis: 128,
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancel: { backgroundColor: colors.borderStrong },
  dangerLabel: {
    ...typography.bodyStrong,
    color: colors.danger,
    textAlign: 'center',
  },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.screenTitle,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  body: {
    ...typography.body,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  meta: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  button: {
    minWidth: touchTargets.minimum,
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.borderStrong,
    borderWidth: 1,
  },
  label: {
    ...typography.bodyStrong,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  modal: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
    justifyContent: 'center',
    padding: spacing.screen,
  },
  panel: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radii.card,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    flexShrink: 1,
    padding: spacing.card,
    gap: spacing.md,
  },
});

export function Action({
  label,
  onPress,
  primary,
  disabled,
  hint,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ?? label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        primary && { backgroundColor: colors.crimsonPrimary },
        pressed && { borderColor: colors.inkPrimary },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[ui.label, primary && { color: colors.obsidianGround }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible transparent onRequestClose={close}>
      <SafeAreaView style={ui.modal}>
        <View style={ui.panel}>
          <View style={ui.line}>
            <Text style={[ui.title, { flex: 1 }]}>{title}</Text>
            <Action label="Close" onPress={close} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={ui.stack}
          >
            {children}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
