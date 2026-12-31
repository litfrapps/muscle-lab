import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Copy, Download, Share, X } from 'lucide-react-native';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import {
  getIosInstallPromptKind,
  getWebBackupNudge,
  readWebLastDataChange,
  type IosInstallPromptKind,
} from '@/domain/web-safeguards';
import { colors, radii, spacing, typography } from '@/theme/tokens';
import { confirmNativeBackupExport, exportNativeBackup } from '@/utils/files';

const INSTALL_DISMISS_KEY = 'muscle-lab-dismiss-ios-install';
const BACKUP_DISMISS_KEY = 'muscle-lab-dismiss-web-backup';

function readSessionFlag(key: string): boolean {
  try {
    return (
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(key) === '1'
    );
  } catch {
    return false;
  }
}

function writeSessionFlag(key: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, '1');
    }
  } catch {
    // Ignore restricted sessionStorage environments.
  }
}

function detectIosInstallPrompt(): IosInstallPromptKind | null {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    nav.standalone === true ||
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches);
  return getIosInstallPromptKind({
    userAgent: navigator.userAgent || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    isStandalone,
  });
}

async function copyCurrentUrl(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const url = window.location.href;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback for restricted in-app WebViews.
  }
  try {
    if (typeof document === 'undefined') return false;
    const input = document.createElement('textarea');
    input.value = url;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(input);
    return ok;
  } catch {
    return false;
  }
}

export function WebSafeguardBanner() {
  const insets = useSafeAreaInsets();
  const { repository } = useRepository();
  const {
    loading,
    isSimulated,
    completedSessions,
    settings,
    setWebBannerVisible,
    updateLocalSettings,
  } = useActiveSession();

  const [installDismissed, setInstallDismissed] = useState(() =>
    Platform.OS === 'web' ? readSessionFlag(INSTALL_DISMISS_KEY) : true
  );
  const [backupDismissed, setBackupDismissed] = useState(() =>
    Platform.OS === 'web' ? readSessionFlag(BACKUP_DISMISS_KEY) : true
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [pendingBackupAt, setPendingBackupAt] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    []
  );

  const iosInstallKind = useMemo(
    () =>
      Platform.OS === 'web' && !installDismissed
        ? detectIosInstallPrompt()
        : null,
    [installDismissed]
  );

  const lastChangeAt =
    Platform.OS === 'web' && !loading && !isSimulated
      ? readWebLastDataChange()
      : null;

  const backupNudge = useMemo(() => {
    if (Platform.OS !== 'web' || loading || isSimulated || backupDismissed) {
      return null;
    }
    return getWebBackupNudge({
      completedSessions,
      lastBackupAt: settings.lastBackupAt,
      lastChangeAt,
    });
  }, [
    backupDismissed,
    completedSessions,
    isSimulated,
    lastChangeAt,
    loading,
    settings.lastBackupAt,
  ]);

  const isBannerVisible =
    Platform.OS === 'web' &&
    !loading &&
    !isSimulated &&
    Boolean(iosInstallKind || backupNudge);

  useEffect(() => {
    setWebBannerVisible(isBannerVisible);
    return () => setWebBannerVisible(false);
  }, [isBannerVisible, setWebBannerVisible]);

  if (!isBannerVisible) return null;

  if (iosInstallKind) {
    const needsSafari = iosInstallKind === 'open_in_safari';

    async function handleCopyLink() {
      const ok = await copyCurrentUrl();
      if (!ok) return;
      setCopiedLink(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedLink(false), 2000);
    }

    return (
      <View
        accessibilityRole="header"
        style={[styles.outer, { paddingTop: insets.top }]}
      >
        <View style={styles.inner}>
          <View style={styles.left}>
            <Share
              color={colors.warmupAmber}
              size={15}
              strokeWidth={2.2}
              style={styles.icon}
            />
            <View style={styles.copy}>
              <Text style={styles.title} numberOfLines={1}>
                {needsSafari
                  ? 'Open in Safari to install'
                  : 'Add to Home Screen before logging'}
              </Text>
              <Text style={styles.subtitle}>
                {needsSafari
                  ? 'Open this link in Safari → Share → Add to Home Screen so workouts aren’t cleared.'
                  : 'Tap Share → Add to Home Screen (use Safari if you don’t see it) so iOS doesn’t clear workouts after 7 days.'}
              </Text>
            </View>
          </View>

          <View style={styles.actions}>
            {needsSafari ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copy app link to open in Safari"
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                onPress={() => void handleCopyLink()}
                style={({ pressed }) => [
                  styles.actionButton,
                  pressed && styles.actionButtonPressed,
                ]}
              >
                {copiedLink ? (
                  <Check
                    color={colors.completeGreen}
                    size={13}
                    strokeWidth={2.4}
                  />
                ) : (
                  <Copy
                    color={colors.inkPrimary}
                    size={13}
                    strokeWidth={2.2}
                  />
                )}
                <Text style={styles.actionLabel}>
                  {copiedLink ? 'Copied' : 'Copy link'}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss install reminder"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              onPress={() => {
                writeSessionFlag(INSTALL_DISMISS_KEY);
                setInstallDismissed(true);
              }}
              style={({ pressed }) => [
                styles.dismissButton,
                pressed && styles.pressed,
              ]}
            >
              <X color={colors.inkSecondary} size={16} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  if (!backupNudge) return null;

  const hasNewerDataAfterPending = Boolean(
    pendingBackupAt &&
      ((lastChangeAt &&
        Date.parse(lastChangeAt) > Date.parse(pendingBackupAt)) ||
        completedSessions.some(
          (s) =>
            Date.parse(s.completedAt ?? s.startedAt) >
            Date.parse(pendingBackupAt)
        ))
  );
  const activePendingBackupAt = hasNewerDataAfterPending
    ? null
    : pendingBackupAt;

  async function handleExportBackup() {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      const exported = await exportNativeBackup(repository);
      if (!exported) return;
      if (exported.status === 'confirmed') {
        updateLocalSettings(exported.settings);
        setPendingBackupAt(null);
      } else {
        setPendingBackupAt(exported.exportedAt);
      }
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Unable to export backup.'
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleConfirmPendingBackup() {
    if (exporting || !activePendingBackupAt) return;
    setExporting(true);
    setExportError(null);
    try {
      const nextSettings = await confirmNativeBackupExport(
        repository,
        activePendingBackupAt
      );
      updateLocalSettings(nextSettings);
      setPendingBackupAt(null);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Unable to confirm backup.'
      );
    } finally {
      setExporting(false);
    }
  }

  const countLabel =
    backupNudge.unsavedCount > 0
      ? `${backupNudge.unsavedCount} ${
          backupNudge.unsavedCount === 1 ? 'workout' : 'workouts'
        } not backed up yet`
      : 'Recent changes not backed up yet';

  return (
    <View
      accessibilityRole="header"
      style={[styles.outer, { paddingTop: insets.top }]}
    >
      <View style={styles.inner}>
        <View style={styles.left}>
          <Download
            color={colors.prGold}
            size={15}
            strokeWidth={2.2}
            style={styles.icon}
          />
          <View style={styles.copy}>
            <Text style={styles.title} numberOfLines={1}>
              Back up your workouts
            </Text>
            <Text style={styles.subtitle}>
              {exportError
                ? exportError
                : activePendingBackupAt
                  ? 'Download started · Tap Saved once stored, or Retry'
                  : `${countLabel} · Save to Files / iCloud`}
            </Text>
          </View>
        </View>

        <View style={styles.actions}>
          {activePendingBackupAt ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry workout backup download"
                disabled={exporting}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                onPress={() => void handleExportBackup()}
                style={({ pressed }) => [
                  styles.actionButton,
                  pressed && !exporting && styles.actionButtonPressed,
                  exporting && styles.disabled,
                ]}
              >
                <Text style={styles.actionLabel}>Retry</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm workout backup saved"
                disabled={exporting}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                onPress={() => void handleConfirmPendingBackup()}
                style={({ pressed }) => [
                  styles.actionButton,
                  pressed && !exporting && styles.actionButtonPressed,
                  exporting && styles.disabled,
                ]}
              >
                <Text style={styles.actionLabel}>
                  {exporting ? 'Saving…' : 'Saved'}
                </Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Export workout backup"
              disabled={exporting}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={() => void handleExportBackup()}
              style={({ pressed }) => [
                styles.actionButton,
                pressed && !exporting && styles.actionButtonPressed,
                exporting && styles.disabled,
              ]}
            >
              <Text style={styles.actionLabel}>
                {exporting ? 'Saving…' : 'Back up'}
              </Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss backup reminder"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={() => {
              writeSessionFlag(BACKUP_DISMISS_KEY);
              setBackupDismissed(true);
            }}
            style={({ pressed }) => [
              styles.dismissButton,
              pressed && styles.pressed,
            ]}
          >
            <X color={colors.inkSecondary} size={16} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
  },
  inner: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  left: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  icon: {
    marginTop: 2,
    flexShrink: 0,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...typography.micro,
    color: colors.inkPrimary,
    letterSpacing: 0.4,
  },
  subtitle: {
    ...typography.meta,
    color: colors.inkSecondary,
    marginTop: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  actionButton: {
    minHeight: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceInteractive,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  actionButtonPressed: {
    backgroundColor: colors.surfaceCard,
  },
  actionLabel: {
    ...typography.micro,
    color: colors.inkPrimary,
  },
  dismissButton: {
    width: 30,
    height: 30,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  disabled: {
    opacity: 0.45,
  },
});
