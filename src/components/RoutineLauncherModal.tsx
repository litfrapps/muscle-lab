import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Play, X } from 'lucide-react-native';
import { Action, ui } from '@/components/Controls';
import type { Routine } from '@/domain/routines';
import type { Session } from '@/domain/types';
import { colors, radii, spacing, touchTargets } from '@/theme/tokens';

export function RoutineLauncherModal({
  visible,
  routines,
  activeSession,
  loadingError,
  startingId,
  onClose,
  onStartRoutine,
  onResumeActiveSession,
  onOpenWorkoutTab,
}: {
  visible: boolean;
  routines: Routine[];
  activeSession: Session | null;
  loadingError?: string;
  startingId: string | null;
  onClose: () => void;
  onStartRoutine: (routine: Routine) => void;
  onResumeActiveSession: () => void;
  onOpenWorkoutTab: () => void;
}) {
  const disabled =
    activeSession !== null || startingId !== null || Boolean(loadingError);

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={ui.dialogOverlay}
      >
        <Pressable
          accessible={false}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={[ui.dialog, styles.dialog]}>
          <View style={ui.line}>
            <Text accessibilityRole="header" style={[ui.title, styles.title]}>
              START A ROUTINE
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close routine launcher"
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && ui.cancelPressed]}
            >
              <X size={20} color={colors.inkSecondary} />
            </Pressable>
          </View>
          <ScrollView
            style={ui.dialogBody}
            contentContainerStyle={ui.stack}
            keyboardShouldPersistTaps="handled"
          >
            {activeSession !== null ? (
              <View style={styles.notice}>
                <Text style={ui.body}>
                  Active session in progress. Finish or discard it before
                  starting a routine.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={onResumeActiveSession}
                  style={({ pressed }) => [
                    styles.resume,
                    pressed && styles.resumePressed,
                  ]}
                >
                  <Text style={ui.primaryDialogLabel}>Resume Active Session</Text>
                </Pressable>
              </View>
            ) : null}

            {loadingError ? (
              <Text accessibilityRole="alert" style={ui.error}>
                {loadingError}
              </Text>
            ) : null}

            {!loadingError && routines.length === 0 ? (
              <>
                <Text style={ui.body}>
                  No saved routines yet. Build a routine in Workout to launch it
                  in one tap from Home.
                </Text>
                <Action label="Open Workout" onPress={onOpenWorkoutTab} />
              </>
            ) : routines.length > 0 ? (
              <View>
                {routines.map((routine, index) => {
                  const exercises = routine.items.length;
                  const sets = routine.items.reduce(
                    (sum, item) => sum + item.target,
                    0
                  );
                  const starting =
                    activeSession === null && startingId === routine.id;
                  return (
                    <Pressable
                      key={routine.id}
                      accessibilityRole="button"
                      accessibilityState={{ disabled, busy: starting }}
                      disabled={disabled}
                      onPress={
                        disabled ? undefined : () => onStartRoutine(routine)
                      }
                      style={({ pressed }) => [
                        styles.row,
                        index > 0 && styles.rowDivider,
                        disabled && !starting && ui.disabled,
                        pressed && styles.rowPressed,
                      ]}
                    >
                      <View style={styles.rowCopy}>
                        <Text style={ui.label}>{routine.name}</Text>
                        <Text style={ui.meta}>
                          {exercises} {exercises === 1 ? 'exercise' : 'exercises'} ·{' '}
                          {sets} {sets === 1 ? 'set' : 'sets'}
                        </Text>
                      </View>
                      {starting ? (
                        <ActivityIndicator color={colors.crimsonPrimary} />
                      ) : (
                        <Play
                          size={18}
                          color={
                            disabled ? colors.inkSecondary : colors.crimsonPrimary
                          }
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dialog: {
    backgroundColor: colors.surfaceCard,
    maxWidth: 420,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  title: { flex: 1 },
  close: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.control,
    padding: spacing.md,
    gap: spacing.md,
  },
  resume: {
    minHeight: touchTargets.primaryCta,
    backgroundColor: colors.crimsonPrimary,
    borderRadius: radii.control,
    padding: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumePressed: { backgroundColor: colors.crimsonPressed },
  row: {
    minHeight: touchTargets.primaryCta,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.input,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  rowCopy: { flex: 1, gap: spacing.xs },
  rowPressed: { backgroundColor: colors.surfaceElevated },
});
