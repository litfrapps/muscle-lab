import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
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
  dialogOverlay: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'center',
    padding: spacing.screen,
  },
  dialog: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    width: '100%',
    maxWidth: 400,
    maxHeight: '85%',
    alignSelf: 'center',
    padding: spacing.card,
    gap: spacing.sm,
  },
  dialogBody: {
    flexShrink: 1,
  },
  dialogBodyContent: {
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
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancel: { backgroundColor: colors.borderStrong },
  cancelPressed: { opacity: 0.85 },
  primaryDialogButton: { backgroundColor: colors.crimsonPrimary },
  primaryDialogLabel: {
    ...typography.bodyStrong,
    color: colors.obsidianGround,
    textAlign: 'center',
  },
  dangerPressed: { backgroundColor: colors.surfaceInteractive },
  disabled: { opacity: 0.5 },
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
  overlay,
  children,
}: {
  title: string;
  close: () => void;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Modal visible transparent onRequestClose={close}>
      <GestureHandlerRootView style={{ flex: 1 }}>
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
        {overlay}
      </GestureHandlerRootView>
    </Modal>
  );
}

export function ConfirmDialog({
  visible,
  title,
  message,
  cancelLabel = 'Cancel',
  confirmLabel,
  cancelAccessibilityLabel,
  confirmAccessibilityLabel,
  error,
  disabled = false,
  withinModal = false,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  message: string;
  cancelLabel?: string;
  confirmLabel: string;
  cancelAccessibilityLabel?: string;
  confirmAccessibilityLabel?: string;
  error?: string;
  disabled?: boolean;
  withinModal?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!visible) return null;

  const content = (
    <View
      style={[
        ui.dialogOverlay,
        withinModal && StyleSheet.absoluteFill,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss confirmation"
        disabled={disabled}
        onPress={onCancel}
        style={StyleSheet.absoluteFill}
      />
      <View accessibilityViewIsModal style={ui.dialog}>
        <ScrollView
          style={ui.dialogBody}
          contentContainerStyle={ui.dialogBodyContent}
          bounces={false}
        >
          <Text style={ui.title}>{title}</Text>
          <Text style={ui.confirmationCopy}>{message}</Text>
          {error ? (
            <Text accessibilityRole="alert" style={ui.error}>
              {error}
            </Text>
          ) : null}
        </ScrollView>
        <View style={ui.confirmationActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cancelAccessibilityLabel ?? cancelLabel}
            disabled={disabled}
            onPress={onCancel}
            style={({ pressed }) => [
              ui.confirmationButton,
              ui.cancel,
              pressed && !disabled && ui.cancelPressed,
              disabled && ui.disabled,
            ]}
          >
            <Text style={ui.label}>{cancelLabel}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={confirmAccessibilityLabel ?? confirmLabel}
            disabled={disabled}
            onPress={onConfirm}
            style={({ pressed }) => [
              ui.confirmationButton,
              pressed && !disabled && ui.dangerPressed,
              disabled && ui.disabled,
            ]}
          >
            <Text style={ui.dangerLabel}>{confirmLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  if (withinModal) return content;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => {
        if (!disabled) onCancel();
      }}
    >
      {content}
    </Modal>
  );
}

export function AlertDialog({
  visible,
  title,
  message,
  dismissLabel = 'OK',
  withinModal = false,
  onDismiss,
}: {
  visible: boolean;
  title: string;
  message: string;
  dismissLabel?: string;
  withinModal?: boolean;
  onDismiss: () => void;
}) {
  if (!visible) return null;

  const content = (
    <View
      style={[
        ui.dialogOverlay,
        withinModal && StyleSheet.absoluteFill,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss notice"
        onPress={onDismiss}
        style={StyleSheet.absoluteFill}
      />
      <View accessibilityViewIsModal style={ui.dialog}>
        <ScrollView
          style={ui.dialogBody}
          contentContainerStyle={ui.dialogBodyContent}
          bounces={false}
        >
          <Text style={ui.title}>{title}</Text>
          <Text accessibilityRole="alert" style={ui.confirmationCopy}>
            {message}
          </Text>
        </ScrollView>
        <View style={ui.confirmationActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={dismissLabel}
            onPress={onDismiss}
            style={({ pressed }) => [
              ui.confirmationButton,
              ui.cancel,
              pressed && ui.cancelPressed,
            ]}
          >
            <Text style={ui.label}>{dismissLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  if (withinModal) return content;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      {content}
    </Modal>
  );
}

export function RenameSessionDialog(props: {
  visible: boolean;
  initialValue: string;
  autoTitle: string;
  error?: string;
  saving?: boolean;
  withinModal?: boolean;
  onCancel: () => void;
  onSave: (value: string) => void;
}) {
  if (!props.visible) return null;
  return <RenameSessionDialogContent {...props} />;
}

function RenameSessionDialogContent({
  initialValue,
  autoTitle,
  error,
  saving = false,
  withinModal = false,
  onCancel,
  onSave,
}: {
  initialValue: string;
  autoTitle: string;
  error?: string;
  saving?: boolean;
  withinModal?: boolean;
  onCancel: () => void;
  onSave: (value: string) => void;
}) {
  const [draft, setDraft] = useState(initialValue);

  const content = (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[ui.dialogOverlay, withinModal && StyleSheet.absoluteFill]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cancel rename"
        disabled={saving}
        onPress={onCancel}
        style={StyleSheet.absoluteFill}
      />
      <View accessibilityViewIsModal style={ui.dialog}>
        <Text style={ui.title}>Rename Session</Text>
        <TextInput
          accessibilityLabel="Session title"
          autoFocus
          editable={!saving}
          maxLength={80}
          placeholder={autoTitle}
          placeholderTextColor={colors.inkMuted}
          returnKeyType="done"
          style={ui.input}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => {
            if (!saving) onSave(draft);
          }}
        />
        <Text style={ui.meta}>
          Leave blank to auto-name as “{autoTitle}”.
        </Text>
        {error ? (
          <Text accessibilityRole="alert" style={ui.error}>
            {error}
          </Text>
        ) : null}
        <View style={ui.confirmationActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel rename"
            disabled={saving}
            onPress={onCancel}
            style={({ pressed }) => [
              ui.confirmationButton,
              ui.cancel,
              pressed && !saving && ui.cancelPressed,
              saving && ui.disabled,
            ]}
          >
            <Text style={ui.label}>Cancel</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save session title"
            disabled={saving}
            onPress={() => onSave(draft)}
            style={({ pressed }) => [
              ui.confirmationButton,
              ui.primaryDialogButton,
              pressed && !saving && ui.cancelPressed,
              saving && ui.disabled,
            ]}
          >
            <Text style={ui.primaryDialogLabel}>
              {saving ? 'Saving...' : 'Save'}
            </Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );

  if (withinModal) return content;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => {
        if (!saving) onCancel();
      }}
    >
      {content}
    </Modal>
  );
}
