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
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AnimatedDialogCard,
  AnimatedScrim,
  DraggableSheetContainer,
  HoldToConfirmButton,
  PressScale,
  useSlidingIndicator,
} from '@/components/Motion';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { triggerSelectionHaptic } from '@/utils/haptics';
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
  dialogOverlayAnimated: {
    flex: 1,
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
  modalAnimated: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.screen,
  },
  panel: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    width: '100%',
    maxWidth: 620,
    maxHeight: '92%',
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
  danger,
  disabled,
  hint,
  style,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={hint ?? label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        primary && {
          backgroundColor: colors.crimsonPrimary,
          borderColor: colors.crimsonPrimary,
        },
        pressed && { borderColor: colors.inkPrimary },
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      <Text
        style={[
          ui.label,
          { textAlign: 'center' },
          primary && { color: colors.obsidianGround },
          !primary && danger && { color: colors.danger },
        ]}
      >
        {label}
      </Text>
    </PressScale>
  );
}

export function Sheet({
  title,
  header,
  close,
  overlay,
  children,
}: {
  title: string;
  header?: ReactNode;
  close: () => void;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent statusBarTranslucent animationType="none" onRequestClose={close}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <DraggableSheetContainer
          onClose={close}
          containerStyle={[
            ui.modalAnimated,
            {
              paddingTop: Math.max(spacing.screen, insets.top + spacing.sm),
              paddingBottom: Math.max(spacing.screen, insets.bottom + spacing.sm),
            },
          ]}
          panelStyle={ui.panel}
          header={
            header ?? (
              <View style={ui.line}>
                <Text style={[ui.title, { flex: 1 }]}>{title}</Text>
                <Action label="Close" onPress={close} />
              </View>
            )
          }
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={ui.stack}
          >
            {children}
          </ScrollView>
        </DraggableSheetContainer>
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
  holdingLabel,
  holdToConfirm = false,
  cancelAccessibilityLabel,
  confirmAccessibilityLabel,
  error,
  disabled = false,
  withinModal = false,
  onHoldStart,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  message: string;
  cancelLabel?: string;
  confirmLabel: string;
  holdingLabel?: string;
  holdToConfirm?: boolean;
  cancelAccessibilityLabel?: string;
  confirmAccessibilityLabel?: string;
  error?: string;
  disabled?: boolean;
  withinModal?: boolean;
  onHoldStart?: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!visible) return null;

  const content = (
    <View
      style={[
        ui.dialogOverlayAnimated,
        withinModal && StyleSheet.absoluteFill,
      ]}
    >
      <AnimatedScrim
        accessibilityLabel="Dismiss confirmation"
        disabled={disabled}
        onPress={onCancel}
      />
      <AnimatedDialogCard style={ui.dialog}>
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
          <PressScale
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
          </PressScale>
          {holdToConfirm ? (
            <HoldToConfirmButton
              label={confirmLabel}
              holdingLabel={holdingLabel ?? 'Hold to confirm…'}
              accessibilityLabel={confirmAccessibilityLabel ?? confirmLabel}
              disabled={disabled}
              fillColor={colors.danger}
              style={[
                ui.confirmationButton,
                { backgroundColor: colors.surfaceInteractive },
                disabled && ui.disabled,
              ]}
              labelStyle={ui.dangerLabel}
              onHoldStart={onHoldStart}
              onConfirm={onConfirm}
            />
          ) : (
            <PressScale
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
            </PressScale>
          )}
        </View>
      </AnimatedDialogCard>
    </View>
  );

  if (withinModal) return content;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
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
        ui.dialogOverlayAnimated,
        withinModal && StyleSheet.absoluteFill,
      ]}
    >
      <AnimatedScrim accessibilityLabel="Dismiss notice" onPress={onDismiss} />
      <AnimatedDialogCard style={ui.dialog}>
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
          <PressScale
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
          </PressScale>
        </View>
      </AnimatedDialogCard>
    </View>
  );

  if (withinModal) return content;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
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
      style={[ui.dialogOverlayAnimated, withinModal && StyleSheet.absoluteFill]}
    >
      <AnimatedScrim
        accessibilityLabel="Cancel rename"
        disabled={saving}
        onPress={onCancel}
      />
      <AnimatedDialogCard style={ui.dialog}>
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
          <PressScale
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
          </PressScale>
          <PressScale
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
          </PressScale>
        </View>
      </AnimatedDialogCard>
    </KeyboardAvoidingView>
  );

  if (withinModal) return content;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={() => {
        if (!saving) onCancel();
      }}
    >
      {content}
    </Modal>
  );
}

export function SegmentedBar<T extends string>({
  options,
  value,
  onChange,
  compact = false,
  disabled = false,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const { settings } = useActiveSession();
  const { onItemLayout, indicatorStyle, hasLayout } =
    useSlidingIndicator(value);

  return (
    <View
      style={[
        segmentStyles.track,
        compact && segmentStyles.trackCompact,
        disabled && ui.disabled,
      ]}
      accessibilityRole="tablist"
    >
      <Animated.View
        pointerEvents="none"
        style={[
          segmentStyles.indicator,
          compact && segmentStyles.indicatorCompact,
          indicatorStyle,
        ]}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{
              selected: active,
              disabled: Boolean(disabled),
            }}
            disabled={disabled}
            hitSlop={compact ? { top: 7, bottom: 7 } : undefined}
            onLayout={onItemLayout(option.value)}
            onPress={() => {
              if (!active) {
                triggerSelectionHaptic(settings.hapticsEnabled);
                onChange(option.value);
              }
            }}
            style={({ pressed }) => [
              segmentStyles.item,
              compact && segmentStyles.itemCompact,
              active && !hasLayout && segmentStyles.itemActive,
              pressed && !active && !disabled && segmentStyles.itemPressed,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                compact ? segmentStyles.labelCompact : segmentStyles.label,
                active && segmentStyles.labelActive,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const segmentStyles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    position: 'relative',
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 3,
    gap: 3,
  },
  trackCompact: {
    borderRadius: radii.input,
    padding: 2,
    gap: 2,
  },
  indicator: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: radii.input - 1,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  indicatorCompact: {
    top: 2,
    bottom: 2,
    borderRadius: radii.badge + 2,
  },
  item: {
    flex: 1,
    minHeight: 38,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.input - 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemCompact: {
    minHeight: 30,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.badge + 2,
  },
  itemActive: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  itemPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  label: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  labelCompact: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  labelActive: {
    color: colors.inkPrimary,
  },
});
