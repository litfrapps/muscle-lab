import { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Keyboard,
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
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeftRight,
  HelpCircle,
  Pencil,
  Plus,
  Ruler,
  Trash2,
  X,
} from 'lucide-react-native';
import { SegmentedBar, MeasurementTrendChart } from '@/components/analytics/TelemetryCharts';
import { BodyMeasurementGuide } from '@/components/BodyMeasurementGuide';
import { AlertDialog, ConfirmDialog, ui } from '@/components/Controls';
import { ScreenShell, SurfaceCard } from '@/components/ScreenShell';
import { useActiveSession } from '@/data/ActiveSessionProvider';
import { useRepository } from '@/data/RepositoryProvider';
import {
  MEASUREMENT_LOCATIONS,
  MEASUREMENT_SITES,
  bilateralSymmetry,
  compareBodyMeasurements,
  convertLength,
  measurementSeries,
  parseDateInput,
  parseOptionalNumber,
  toCm,
  toKg,
  toLocalDateInput,
  type BodyMeasurementEntry,
  type LengthUnit,
  type MeasurementMetricKey,
  type MeasurementSiteKey,
} from '@/domain/measurements';
import { convertWeight } from '@/domain/progression';
import {
  colors,
  fonts,
  radii,
  spacing,
  touchTargets,
  typography,
} from '@/theme/tokens';
import { triggerWarningHaptic } from '@/utils/haptics';

type MeasurementsTab = 'trends' | 'compare' | 'guide';

const REGIONS = ['Upper', 'Torso', 'Arms', 'Legs'] as const;
const HISTORY_PAGE_SIZE = 10;

export default function BodyMeasurementsScreen() {
  const { repository } = useRepository();
  const {
    bodyMeasurements,
    settings,
    updateLocalSettings,
    refreshBodyMeasurements,
  } = useActiveSession();
  const weightUnit = settings.preferredUnit;
  const lengthUnit = settings.measurementUnit;

  function handleLengthUnitChange(next: LengthUnit) {
    if (next === lengthUnit) return;
    void repository
      .updateSettings({ measurementUnit: next })
      .then((saved) => updateLocalSettings(saved))
      .catch((err) => {
        setScreenError(
          err instanceof Error
            ? err.message
            : 'Unable to save measurement unit.'
        );
      });
  }
  const [tab, setTab] = useState<MeasurementsTab>('trends');
  const [selectedMetric, setSelectedMetric] =
    useState<MeasurementMetricKey>('bodyweight');
  const [guideSite, setGuideSite] = useState<MeasurementSiteKey>('chest');

  const sorted = useMemo(
    () =>
      [...bodyMeasurements].sort((a, b) => {
        const diff = Date.parse(b.measuredAt) - Date.parse(a.measuredAt);
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      }),
    [bodyMeasurements]
  );

  const [olderId, setOlderId] = useState('');
  const [newerId, setNewerId] = useState('');
  const [visibleHistoryCount, setVisibleHistoryCount] =
    useState(HISTORY_PAGE_SIZE);

  // Modal state for Log / Edit Check-in
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorLengthUnit, setEditorLengthUnit] =
    useState<LengthUnit>(lengthUnit);
  const [editingEntry, setEditingEntry] = useState<BodyMeasurementEntry | null>(
    null
  );
  const [initialDrafts, setInitialDrafts] = useState<{
    bw: string;
    bf: string;
    sites: Partial<Record<MeasurementSiteKey, string>>;
  } | null>(null);
  const [dateDraft, setDateDraft] = useState('');
  const [bwDraft, setBwDraft] = useState('');
  const [bfDraft, setBfDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [siteDrafts, setSiteDrafts] = useState<
    Partial<Record<MeasurementSiteKey, string>>
  >({});
  const [inlineGuideKey, setInlineGuideKey] =
    useState<MeasurementSiteKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BodyMeasurementEntry | null>(
    null
  );
  const [screenError, setScreenError] = useState<string | null>(null);

  function openNewEntry() {
    setEditorLengthUnit(lengthUnit);
    setEditingEntry(null);
    setInitialDrafts(null);
    setDateDraft(toLocalDateInput(new Date().toISOString()));
    setBwDraft('');
    setBfDraft('');
    setNoteDraft('');
    setSiteDrafts({});
    setInlineGuideKey(null);
    setFormError(null);
    setEditorOpen(true);
  }

  function openEditEntry(entry: BodyMeasurementEntry) {
    setEditorLengthUnit(lengthUnit);
    const initialDate = toLocalDateInput(entry.measuredAt);
    const initialBw =
      entry.bodyweightKg !== null
        ? String(convertWeight(entry.bodyweightKg, 'kg', weightUnit))
        : '';
    const initialBf =
      entry.bodyFatPercent !== null ? String(entry.bodyFatPercent) : '';
    const drafts: Partial<Record<MeasurementSiteKey, string>> = {};
    for (const site of MEASUREMENT_SITES) {
      const cm = entry.measurementsCm[site.key];
      if (cm !== undefined) {
        drafts[site.key] = String(convertLength(cm, lengthUnit));
      }
    }
    setEditingEntry(entry);
    setInitialDrafts({
      bw: initialBw,
      bf: initialBf,
      sites: drafts,
    });
    setDateDraft(initialDate);
    setBwDraft(initialBw);
    setBfDraft(initialBf);
    setNoteDraft(entry.note);
    setSiteDrafts(drafts);
    setInlineGuideKey(null);
    setFormError(null);
    setEditorOpen(true);
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setFormError(null);
    try {
      const measuredAt = parseDateInput(dateDraft, editingEntry?.measuredAt);
      const bwTrimmed = bwDraft.trim();
      const bodyweightKg =
        editingEntry && initialDrafts && bwTrimmed === initialDrafts.bw
          ? editingEntry.bodyweightKg
          : (() => {
              const bwRaw = parseOptionalNumber(bwTrimmed, 'Bodyweight');
              return bwRaw !== null ? toKg(bwRaw, weightUnit) : null;
            })();
      const bfTrimmed = bfDraft.trim();
      const bodyFatPercent =
        editingEntry && initialDrafts && bfTrimmed === initialDrafts.bf
          ? editingEntry.bodyFatPercent
          : parseOptionalNumber(bfTrimmed, 'Body fat %');
      const measurementsCm: Partial<Record<MeasurementSiteKey, number>> = {};
      for (const site of MEASUREMENT_SITES) {
        const rawText = (siteDrafts[site.key] ?? '').trim();
        if (
          editingEntry &&
          initialDrafts &&
          rawText === (initialDrafts.sites[site.key] ?? '')
        ) {
          const originalCm = editingEntry.measurementsCm[site.key];
          if (originalCm !== undefined) {
            measurementsCm[site.key] = originalCm;
          }
          continue;
        }
        const val = parseOptionalNumber(rawText, site.label);
        if (val !== null) {
          measurementsCm[site.key] =
            Math.round(toCm(val, editorLengthUnit) * 100) / 100;
        }
      }
      const saved = await repository.saveBodyMeasurement({
        ...(editingEntry ? { id: editingEntry.id } : {}),
        measuredAt,
        bodyweightKg,
        bodyFatPercent,
        measurementsCm,
        note: noteDraft.trim(),
      });
      setEditingEntry(saved);
      try {
        await refreshBodyMeasurements();
        setEditorOpen(false);
      } catch (refreshErr) {
        setEditorOpen(false);
        setScreenError(
          refreshErr instanceof Error
            ? `Saved check-in, but refresh failed: ${refreshErr.message}`
            : 'Saved check-in, but refresh failed.'
        );
      }
    } catch (err) {
      Keyboard.dismiss();
      triggerWarningHaptic(settings.hapticsEnabled);
      setFormError(
        err instanceof Error ? err.message : 'Unable to save measurement.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      await repository.deleteBodyMeasurement(deleteTarget.id);
      setDeleteTarget(null);
      try {
        await refreshBodyMeasurements();
      } catch (refreshErr) {
        setScreenError(
          refreshErr instanceof Error
            ? `Deleted check-in, but refresh failed: ${refreshErr.message}`
            : 'Deleted check-in, but refresh failed.'
        );
      }
    } catch (err) {
      setDeleteTarget(null);
      setScreenError(
        err instanceof Error ? err.message : 'Unable to delete check-in.'
      );
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  const metricMeta = useMemo(() => {
    if (selectedMetric === 'bodyweight') {
      return { label: 'Bodyweight', unit: weightUnit };
    }
    if (selectedMetric === 'bodyFat') {
      return { label: 'Body fat', unit: '%' };
    }
    const site = MEASUREMENT_SITES.find((s) => s.key === selectedMetric);
    return { label: site?.label ?? 'Site', unit: lengthUnit };
  }, [selectedMetric, weightUnit, lengthUnit]);

  const seriesPoints = useMemo(
    () =>
      measurementSeries(sorted, selectedMetric, lengthUnit, weightUnit),
    [sorted, selectedMetric, lengthUnit, weightUnit]
  );

  const latest = sorted[0] ?? null;
  const symmetry = useMemo(
    () => (latest ? bilateralSymmetry(latest, lengthUnit) : []),
    [latest, lengthUnit]
  );
  const hasSymmetryData = symmetry.some(
    (s) => s.left !== null || s.right !== null
  );

  const rawNewerIdx = sorted.findIndex((e) => e.id === newerId);
  const newerIdx =
    rawNewerIdx >= 0 && rawNewerIdx < sorted.length - 1 ? rawNewerIdx : 0;
  const rawOlderIdx = sorted.findIndex((e) => e.id === olderId);
  const olderIdx =
    rawOlderIdx > newerIdx ? rawOlderIdx : Math.max(0, sorted.length - 1);
  const newerEntry = sorted[newerIdx] ?? null;
  const olderEntry = sorted[olderIdx] ?? null;

  const compareChipLabels = useMemo(() => {
    const labels = new Map<string, string>();
    if (tab !== 'compare') return labels;
    const years = new Set(
      sorted.map((e) => new Date(e.measuredAt).getFullYear())
    );
    const multiYear = years.size > 1;
    const dayCounts = new Map<string, number>();
    for (const entry of sorted) {
      const key = toLocalDateInput(entry.measuredAt);
      dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    }
    const baseLabels = new Map<string, string>();
    const labelCounts = new Map<string, number>();
    for (const entry of sorted) {
      const d = new Date(entry.measuredAt);
      const dayKey = toLocalDateInput(entry.measuredAt);
      const dateStr = d.toLocaleDateString(
        undefined,
        multiYear
          ? { month: 'short', day: 'numeric', year: '2-digit' }
          : { month: 'short', day: 'numeric' }
      );
      const label =
        (dayCounts.get(dayKey) ?? 0) > 1
          ? `${dateStr} · ${d.toLocaleTimeString(undefined, {
              hour: 'numeric',
              minute: '2-digit',
            })}`
          : dateStr;
      baseLabels.set(entry.id, label);
      labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
    }
    const seen = new Map<string, number>();
    for (const entry of [...sorted].reverse()) {
      const base = baseLabels.get(entry.id) ?? '';
      if ((labelCounts.get(base) ?? 0) > 1) {
        const next = (seen.get(base) ?? 0) + 1;
        seen.set(base, next);
        labels.set(entry.id, `${base} #${next}`);
      } else {
        labels.set(entry.id, base);
      }
    }
    return labels;
  }, [sorted, tab]);

  const comparisonRows = useMemo(() => {
    if (sorted.length < 2 || !olderEntry || !newerEntry || olderEntry.id === newerEntry.id) {
      return [];
    }
    return compareBodyMeasurements(
      olderEntry,
      newerEntry,
      lengthUnit,
      weightUnit
    ).filter((r) => r.olderValue !== null || r.newerValue !== null);
  }, [sorted.length, olderEntry, newerEntry, lengthUnit, weightUnit]);

  const metricChoices = useMemo(() => {
    const loggedKeys = new Set<MeasurementMetricKey>();
    for (const entry of sorted) {
      if (entry.bodyweightKg !== null) loggedKeys.add('bodyweight');
      if (entry.bodyFatPercent !== null) loggedKeys.add('bodyFat');
      for (const k of Object.keys(entry.measurementsCm) as MeasurementSiteKey[]) {
        loggedKeys.add(k);
      }
    }
    const base: { key: MeasurementMetricKey; label: string }[] = [
      { key: 'bodyweight', label: 'Bodyweight' },
      { key: 'bodyFat', label: 'Body fat %' },
      ...MEASUREMENT_SITES.map((s) => ({ key: s.key, label: s.shortLabel })),
    ];
    return base.sort((a, b) => {
      const aHas = loggedKeys.has(a.key) ? 0 : 1;
      const bHas = loggedKeys.has(b.key) ? 0 : 1;
      return aHas - bHas;
    });
  }, [sorted]);

  return (
    <ScreenShell
      bottomSafeArea
      title="BODY LAB"
      subtitle="Anthropometrics, visual tape guides & comparisons"
      headerRight={
        <View style={styles.unitSwitch}>
          <SegmentedBar
            compact
            value={lengthUnit}
            onChange={handleLengthUnitChange}
            options={[
              { value: 'cm', label: 'cm' },
              { value: 'in', label: 'in' },
            ]}
          />
        </View>
      }
    >
      <View style={styles.topActionRow}>
        <View style={styles.tabWrap}>
          <SegmentedBar
            value={tab}
            onChange={setTab}
            options={[
              { value: 'trends', label: 'Trends' },
              { value: 'compare', label: 'Compare' },
              { value: 'guide', label: 'Guide' },
            ]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Log body measurement check-in"
          onPress={openNewEntry}
          style={({ pressed }) => [
            styles.logCta,
            pressed && styles.logCtaPressed,
          ]}
        >
          <Plus size={18} color={colors.obsidianGround} strokeWidth={2.5} />
          <Text style={styles.logCtaText}>LOG CHECK-IN</Text>
        </Pressable>
      </View>

      {tab === 'trends' && (
        <>
          <SurfaceCard label="Measurement trend">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {metricChoices.map((choice) => {
                const active = choice.key === selectedMetric;
                return (
                  <Pressable
                    key={choice.key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setSelectedMetric(choice.key)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {choice.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <MeasurementTrendChart
              key={selectedMetric}
              points={seriesPoints}
              unitLabel={metricMeta.unit}
              metricLabel={metricMeta.label}
            />
          </SurfaceCard>

          {hasSymmetryData && (
            <SurfaceCard label="Left / right symmetry">
              <Text style={styles.metaText}>
                Latest check-in ·{' '}
                {latest
                  ? new Date(latest.measuredAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : ''}
              </Text>
              <View style={styles.symList}>
                {symmetry.map((row) => {
                  if (row.left === null && row.right === null) return null;
                  const deltaLabel =
                    row.diff !== null
                      ? row.dominant === 'Even'
                        ? 'Even'
                        : `${row.dominant} ${row.diff > 0 ? `+${row.diff}` : '<0.1'} ${lengthUnit} (${row.diffPercent}%)`
                      : 'Single side';
                  return (
                    <View key={row.pairLabel} style={styles.symRow}>
                      <View style={styles.symTop}>
                        <Text style={styles.symName}>{row.pairLabel}</Text>
                        <Text style={styles.symDelta}>{deltaLabel}</Text>
                      </View>
                      <View style={styles.symValues}>
                        <Text style={styles.symSide}>
                          L {row.left !== null ? `${row.left} ${lengthUnit}` : '—'}
                        </Text>
                        <Text style={styles.symSide}>
                          R {row.right !== null ? `${row.right} ${lengthUnit}` : '—'}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </SurfaceCard>
          )}

          <SurfaceCard label="Check-in history">
            {!sorted.length ? (
              <Text style={styles.metaText}>
                No check-ins logged yet. Tap LOG CHECK-IN above or inspect the
                Guide tab to standardize your tape landmarks first.
              </Text>
            ) : (
              <View>
                {sorted.slice(0, visibleHistoryCount).map((entry, idx) => {
                  const dateLabel = new Date(
                    entry.measuredAt
                  ).toLocaleDateString(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });
                  const siteCount = Object.keys(entry.measurementsCm).length;
                  const pieces = [
                    entry.bodyweightKg !== null
                      ? `${convertWeight(entry.bodyweightKg, 'kg', weightUnit)} ${weightUnit}`
                      : null,
                    entry.bodyFatPercent !== null
                      ? `${entry.bodyFatPercent}% BF`
                      : null,
                    siteCount > 0
                      ? `${siteCount} tape ${siteCount === 1 ? 'site' : 'sites'}`
                      : null,
                  ].filter(Boolean);
                  return (
                    <View
                      key={entry.id}
                      style={[
                        styles.historyRow,
                        idx > 0 && styles.rowDivider,
                      ]}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit check-in from ${dateLabel}`}
                        onPress={() => openEditEntry(entry)}
                        style={styles.historyMain}
                      >
                        <Text style={styles.historyDate}>{dateLabel}</Text>
                        <Text style={styles.historyMeta}>
                          {pieces.join(' · ')}
                        </Text>
                        {!!entry.note && (
                          <Text style={styles.historyNote} numberOfLines={2}>
                            {entry.note}
                          </Text>
                        )}
                      </Pressable>
                      <View style={styles.historyActions}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Edit ${dateLabel}`}
                          onPress={() => openEditEntry(entry)}
                          style={styles.iconBtn}
                        >
                          <Pencil size={16} color={colors.inkSecondary} />
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Delete ${dateLabel}`}
                          onPress={() => {
                            triggerWarningHaptic(settings.hapticsEnabled);
                            setDeleteTarget(entry);
                          }}
                          style={styles.iconBtn}
                        >
                          <Trash2 size={16} color={colors.danger} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
                {sorted.length > visibleHistoryCount && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      setVisibleHistoryCount((n) => n + HISTORY_PAGE_SIZE)
                    }
                    style={({ pressed }) => [
                      styles.showMoreBtn,
                      pressed && styles.showMoreBtnPressed,
                    ]}
                  >
                    <Text style={styles.showMoreText}>
                      Show more ({sorted.length - visibleHistoryCount} remaining)
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </SurfaceCard>
        </>
      )}

      {tab === 'compare' && (
        <SurfaceCard label="Over-time comparison">
          {sorted.length < 2 ? (
            <Text style={styles.metaText}>
              Log at least 2 body check-ins on different dates to compare
              progress side-by-side.
            </Text>
          ) : (
            <View style={styles.compareStack}>
              <View style={styles.comparePickers}>
                <View style={styles.compareCol}>
                  <Text style={styles.subCaption}>BASELINE</Text>
                  <FlatList
                    horizontal
                    data={sorted}
                    keyExtractor={(entry) => `old-${entry.id}`}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                    renderItem={({ item: entry, index: idx }) => {
                      const active = entry.id === olderEntry?.id;
                      const disabled = idx <= newerIdx;
                      return (
                        <Pressable
                          disabled={disabled}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active, disabled }}
                          onPress={() => setOlderId(entry.id)}
                          style={[
                            styles.chip,
                            active && styles.chipActive,
                            disabled && styles.chipDisabled,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              active && styles.chipTextActive,
                            ]}
                          >
                            {compareChipLabels.get(entry.id)}
                          </Text>
                        </Pressable>
                      );
                    }}
                  />
                </View>

                <View style={styles.compareArrowRow}>
                  <ArrowLeftRight size={14} color={colors.inkMuted} />
                  <Text style={styles.subCaption}>COMPARED TO</Text>
                </View>

                <View style={styles.compareCol}>
                  <FlatList
                    horizontal
                    data={sorted}
                    keyExtractor={(entry) => `new-${entry.id}`}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                    renderItem={({ item: entry, index: idx }) => {
                      const active = entry.id === newerEntry?.id;
                      const disabled = idx >= olderIdx;
                      return (
                        <Pressable
                          disabled={disabled}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active, disabled }}
                          onPress={() => setNewerId(entry.id)}
                          style={[
                            styles.chip,
                            active && styles.chipActive,
                            disabled && styles.chipDisabled,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              active && styles.chipTextActive,
                            ]}
                          >
                            {compareChipLabels.get(entry.id)}
                          </Text>
                        </Pressable>
                      );
                    }}
                  />
                </View>
              </View>

              <View style={styles.tableHead}>
                <Text style={[styles.th, styles.cmpSite]}>METRIC</Text>
                <Text style={[styles.th, styles.cmpVal]}>BASE</Text>
                <Text style={[styles.th, styles.cmpVal]}>NOW</Text>
                <Text style={[styles.th, styles.cmpDelta]}>DELTA</Text>
              </View>

              {comparisonRows.map((row, idx) => {
                const deltaStr =
                  row.delta === null
                    ? '—'
                    : row.delta === 0
                      ? '0'
                      : `${row.delta > 0 ? '+' : '−'}${Math.abs(row.delta)}${
                          row.deltaPercent !== null
                            ? ` (${row.deltaPercent > 0 ? '+' : '−'}${Math.abs(
                                row.deltaPercent
                              )}%)`
                            : ''
                        }`;
                const deltaColor =
                  row.delta === null || row.delta === 0
                    ? colors.inkMuted
                    : colors.inkPrimary;
                return (
                  <View
                    key={row.key}
                    style={[styles.cmpRow, idx > 0 && styles.rowDivider]}
                  >
                    <Text style={[styles.tdStrong, styles.cmpSite]}>
                      {row.label}
                    </Text>
                    <Text style={[styles.tdMuted, styles.cmpVal]}>
                      {row.olderValue !== null ? `${row.olderValue}` : '—'}
                    </Text>
                    <Text style={[styles.tdStrong, styles.cmpVal]}>
                      {row.newerValue !== null
                        ? `${row.newerValue} ${row.unit}`
                        : '—'}
                    </Text>
                    <Text
                      style={[
                        styles.tdDelta,
                        styles.cmpDelta,
                        { color: deltaColor },
                      ]}
                    >
                      {deltaStr}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </SurfaceCard>
      )}

      {tab === 'guide' && (
        <SurfaceCard label="Anatomical tape guide">
          <BodyMeasurementGuide
            selectedSiteKey={guideSite}
            onSelectSite={setGuideSite}
          />
        </SurfaceCard>
      )}

      <Modal
        visible={editorOpen}
        animationType="slide"
        onRequestClose={() => {
          if (saving) return;
          if (formError) {
            setFormError(null);
            return;
          }
          setEditorOpen(false);
        }}
      >
        <SafeAreaView style={styles.modalSafe}>
          <KeyboardAvoidingView
            style={styles.modalFlex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleGroup}>
                <Ruler size={18} color={colors.crimsonPrimary} />
                <Text style={styles.modalTitle}>
                  {editingEntry ? 'EDIT CHECK-IN' : 'LOG CHECK-IN'}
                </Text>
              </View>
              <Pressable
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Close check-in editor"
                onPress={() => {
                  if (!saving) setEditorOpen(false);
                }}
                style={[styles.iconBtn, saving && ui.disabled]}
              >
                <X size={20} color={colors.inkSecondary} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.modalFlex}
              contentContainerStyle={styles.modalScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.formSection}>
                <Text style={styles.subCaption}>CHECK-IN DETAILS</Text>
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Date (YYYY-MM-DD)</Text>
                  <TextInput
                    style={[ui.input, styles.fieldInputWide]}
                    value={dateDraft}
                    onChangeText={setDateDraft}
                    placeholder="2026-12-24"
                    placeholderTextColor={colors.inkMuted}
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.twoColRow}>
                  <View style={styles.twoColItem}>
                    <Text style={styles.fieldLabel}>
                      Bodyweight ({weightUnit})
                    </Text>
                    <TextInput
                      style={ui.input}
                      value={bwDraft}
                      onChangeText={setBwDraft}
                      keyboardType="decimal-pad"
                      placeholder="e.g. 78.5"
                      placeholderTextColor={colors.inkMuted}
                    />
                  </View>
                  <View style={styles.twoColItem}>
                    <Text style={styles.fieldLabel}>Body Fat (%)</Text>
                    <TextInput
                      style={ui.input}
                      value={bfDraft}
                      onChangeText={setBfDraft}
                      keyboardType="decimal-pad"
                      placeholder="Optional"
                      placeholderTextColor={colors.inkMuted}
                    />
                  </View>
                </View>
              </View>

              {REGIONS.map((region) => {
                const locations = MEASUREMENT_LOCATIONS.filter(
                  (loc) => loc.region === region
                );
                const hasDual = locations.some((loc) => loc.kind === 'dual');
                return (
                  <View key={region} style={styles.formSection}>
                    {hasDual ? (
                      <View style={styles.regionHeaderRow}>
                        <Text style={[styles.subCaption, styles.regionHeaderTitle]}>
                          {region.toUpperCase()} ({editorLengthUnit})
                        </Text>
                        <View style={styles.dualInputPair}>
                          <Text style={[styles.subCaption, styles.dualColHeader]}>
                            RELAXED
                          </Text>
                          <Text style={[styles.subCaption, styles.dualColHeader]}>
                            FLEXED
                          </Text>
                        </View>
                      </View>
                    ) : (
                      <Text style={styles.subCaption}>
                        {region.toUpperCase()} ({editorLengthUnit})
                      </Text>
                    )}
                    {locations.map((loc) => {
                      const guideKey =
                        loc.kind === 'single' ? loc.siteKey : loc.relaxedKey;
                      const guideOpen = inlineGuideKey === guideKey;
                      return (
                        <View key={loc.id} style={styles.siteFieldWrap}>
                          <View style={styles.siteFieldRow}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Toggle visual guide for ${loc.label}`}
                              onPress={() =>
                                setInlineGuideKey(guideOpen ? null : guideKey)
                              }
                              style={styles.siteLabelBtn}
                            >
                              <Text style={styles.siteFieldLabel}>
                                {loc.label}
                              </Text>
                              <HelpCircle
                                size={15}
                                color={
                                  guideOpen
                                    ? colors.crimsonPrimary
                                    : colors.inkMuted
                                }
                              />
                            </Pressable>
                            {loc.kind === 'single' ? (
                              <TextInput
                                accessibilityLabel={`${loc.label} (${editorLengthUnit})`}
                                style={[ui.input, styles.siteInput]}
                                value={siteDrafts[loc.siteKey] ?? ''}
                                onChangeText={(text) =>
                                  setSiteDrafts((prev) => ({
                                    ...prev,
                                    [loc.siteKey]: text,
                                  }))
                                }
                                keyboardType="decimal-pad"
                                placeholder={editorLengthUnit}
                                placeholderTextColor={colors.inkMuted}
                              />
                            ) : (
                              <View style={styles.dualInputPair}>
                                <TextInput
                                  accessibilityLabel={`${loc.label} relaxed (${editorLengthUnit})`}
                                  style={[ui.input, styles.dualSiteInput]}
                                  value={siteDrafts[loc.relaxedKey] ?? ''}
                                  onChangeText={(text) =>
                                    setSiteDrafts((prev) => ({
                                      ...prev,
                                      [loc.relaxedKey]: text,
                                    }))
                                  }
                                  keyboardType="decimal-pad"
                                  placeholder={editorLengthUnit}
                                  placeholderTextColor={colors.inkMuted}
                                />
                                <TextInput
                                  accessibilityLabel={`${loc.label} flexed (${editorLengthUnit})`}
                                  style={[ui.input, styles.dualSiteInput]}
                                  value={siteDrafts[loc.flexedKey] ?? ''}
                                  onChangeText={(text) =>
                                    setSiteDrafts((prev) => ({
                                      ...prev,
                                      [loc.flexedKey]: text,
                                    }))
                                  }
                                  keyboardType="decimal-pad"
                                  placeholder={editorLengthUnit}
                                  placeholderTextColor={colors.inkMuted}
                                />
                              </View>
                            )}
                          </View>
                          {guideOpen && (
                            <BodyMeasurementGuide
                              selectedSiteKey={guideKey}
                              compact
                            />
                          )}
                        </View>
                      );
                    })}
                  </View>
                );
              })}

              <View style={styles.formSection}>
                <Text style={styles.subCaption}>NOTE (OPTIONAL)</Text>
                <TextInput
                  style={[ui.input, styles.noteInput]}
                  value={noteDraft}
                  onChangeText={setNoteDraft}
                  placeholder="Morning fasted, post-deload, lighting notes..."
                  placeholderTextColor={colors.inkMuted}
                  multiline
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                disabled={saving}
                accessibilityRole="button"
                onPress={() => void handleSave()}
                style={({ pressed }) => [
                  styles.saveButton,
                  pressed && styles.logCtaPressed,
                  saving && ui.disabled,
                ]}
              >
                <Text style={styles.saveButtonText}>
                  {saving ? 'SAVING...' : 'SAVE CHECK-IN'}
                </Text>
              </Pressable>
            </View>

            <AlertDialog
              visible={Boolean(formError)}
              withinModal
              title="Check Measurement"
              message={formError ?? ''}
              onDismiss={() => setFormError(null)}
            />
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete check-in?"
        message="This removes the selected body measurement entry from history and comparisons."
        confirmLabel={deleting ? 'Deleting...' : 'Delete Check-in'}
        disabled={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />

      <AlertDialog
        visible={Boolean(screenError)}
        title="Measurement Error"
        message={screenError ?? ''}
        onDismiss={() => setScreenError(null)}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  unitSwitch: {
    width: 96,
  },
  topActionRow: {
    gap: spacing.sm,
  },
  tabWrap: {
    width: '100%',
  },
  logCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    paddingHorizontal: spacing.card,
  },
  logCtaPressed: {
    backgroundColor: colors.crimsonPressed,
  },
  logCtaText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
  chipRow: {
    gap: spacing.xs,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.inkPrimary,
    borderColor: colors.inkPrimary,
  },
  chipDisabled: {
    opacity: 0.35,
  },
  chipText: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
  chipTextActive: {
    color: colors.obsidianGround,
  },
  metaText: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  symList: {
    gap: spacing.sm,
  },
  symRow: {
    backgroundColor: colors.surfaceRecessed,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: 4,
  },
  symTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  symName: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
  },
  symDelta: {
    ...typography.micro,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  symValues: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  symSide: {
    ...typography.meta,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  historyMain: {
    flex: 1,
    gap: 2,
  },
  historyDate: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  historyMeta: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  historyNote: {
    ...typography.meta,
    color: colors.inkMuted,
  },
  historyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: radii.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareStack: {
    gap: spacing.md,
  },
  comparePickers: {
    gap: spacing.sm,
  },
  compareCol: {
    gap: 6,
  },
  compareArrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subCaption: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
  },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
    gap: spacing.xs,
  },
  th: {
    ...typography.micro,
    fontSize: 10,
    color: colors.inkMuted,
  },
  cmpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 42,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  cmpSite: {
    flex: 1,
  },
  cmpVal: {
    width: 62,
    textAlign: 'right',
  },
  cmpDelta: {
    width: 86,
    textAlign: 'right',
  },
  tdStrong: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
  tdMuted: {
    ...typography.meta,
    color: colors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  tdDelta: {
    ...typography.micro,
    fontFamily: fonts.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  modalSafe: {
    flex: 1,
    backgroundColor: colors.obsidianGround,
  },
  modalFlex: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.surfaceRecessed,
  },
  modalTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  modalTitle: {
    ...typography.screenTitle,
    fontSize: 20,
    color: colors.inkPrimary,
  },
  modalScrollContent: {
    padding: spacing.screen,
    gap: spacing.section,
    maxWidth: 620,
    width: '100%',
    alignSelf: 'center',
  },
  formSection: {
    gap: spacing.sm,
  },
  fieldRow: {
    gap: 6,
  },
  fieldLabel: {
    ...typography.meta,
    color: colors.inkSecondary,
  },
  fieldInputWide: {
    width: '100%',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  twoColItem: {
    flex: 1,
    gap: 6,
  },
  siteFieldWrap: {
    gap: spacing.sm,
  },
  siteFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  siteLabelBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: touchTargets.minimum,
  },
  siteFieldLabel: {
    ...typography.bodyStrong,
    fontSize: 14,
    color: colors.inkPrimary,
  },
  regionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  regionHeaderTitle: {
    flex: 1,
  },
  dualInputPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dualColHeader: {
    width: 78,
    textAlign: 'right',
  },
  siteInput: {
    width: 108,
    textAlign: 'right',
  },
  dualSiteInput: {
    width: 78,
    paddingHorizontal: spacing.sm,
    textAlign: 'right',
  },
  noteInput: {
    minHeight: 72,
    textAlignVertical: 'top',
    paddingVertical: spacing.sm,
  },
  modalFooter: {
    padding: spacing.screen,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surfaceRecessed,
  },
  saveButton: {
    minHeight: touchTargets.primaryCta,
    borderRadius: radii.control,
    backgroundColor: colors.crimsonPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    ...typography.ctaLabel,
    color: colors.obsidianGround,
  },
  showMoreBtn: {
    marginTop: spacing.sm,
    minHeight: touchTargets.minimum,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceRecessed,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  showMoreBtnPressed: {
    backgroundColor: colors.surfaceInteractive,
  },
  showMoreText: {
    ...typography.meta,
    color: colors.inkPrimary,
    fontVariant: ['tabular-nums'],
  },
});
