import {
  BenchResultEntry,
  MemoryLayoutInfo,
  ScenarioId,
  VariantId,
} from '../types/benchmark';

export interface SpeedupMetrics {
  /** baselineNs / candidateNs (> 1 means candidate is faster) */
  ratio: number;
  /** Positive means candidate reduces latency by X%; negative means slower */
  latencyReductionPct: number;
  /** Formatted label e.g. "1.42x 更快" or "0.88x 较慢" */
  label: string;
}

export interface ScenarioComparison {
  scenarioId: ScenarioId;
  entries: BenchResultEntry[];
  fastest: BenchResultEntry | null;
  slowest: BenchResultEntry | null;
  a1Stable: BenchResultEntry | null;
  a1Plain: BenchResultEntry | null;
  a1Linear: BenchResultEntry | null;
  a2Array: BenchResultEntry | null;
  a1VsA2: SpeedupMetrics | null;
  stableVsPlain: SpeedupMetrics | null;
}

export interface MemorySavingsSummary {
  theoreticalSavedBytesPerObj: number;
  theoreticalReductionPct: number;
  measuredSavedBytesPerObj: number;
  measuredReductionPct: number;
  a1ObjectsPerCacheLine: number;
  a2CacheLinesTouched: number;
}

export type SortField = 'meanNs' | 'opsPerSecM' | 'minNs' | 'stddevNs' | 'variantId';
export type SortDirection = 'asc' | 'desc';

/**
 * Computes how much faster candidateNs is relative to baselineNs.
 * ratio = baselineNs / candidateNs.
 */
export function computeSpeedup(baselineNs: number, candidateNs: number): SpeedupMetrics {
  if (!Number.isFinite(baselineNs) || !Number.isFinite(candidateNs) || baselineNs <= 0 || candidateNs <= 0) {
    return { ratio: 1, latencyReductionPct: 0, label: '1.00x 持平' };
  }
  const ratio = baselineNs / candidateNs;
  const latencyReductionPct = ((baselineNs - candidateNs) / baselineNs) * 100;

  let label: string;
  if (Math.abs(ratio - 1) < 0.02) {
    label = `${ratio.toFixed(2)}x 基本持平`;
  } else if (ratio > 1) {
    label = `${ratio.toFixed(2)}x 更快`;
  } else {
    label = `${ratio.toFixed(2)}x 较慢`;
  }

  return { ratio, latencyReductionPct, label };
}

export function getScenarioComparison(
  results: BenchResultEntry[],
  scenarioId: ScenarioId
): ScenarioComparison {
  const entries = results.filter((r) => r.scenarioId === scenarioId);
  if (entries.length === 0) {
    return {
      scenarioId,
      entries: [],
      fastest: null,
      slowest: null,
      a1Stable: null,
      a1Plain: null,
      a1Linear: null,
      a2Array: null,
      a1VsA2: null,
      stableVsPlain: null,
    };
  }

  const sorted = [...entries].sort((a, b) => a.meanNs - b.meanNs);
  const a1Stable = entries.find((e) => e.variantId === 'a1_stable') ?? null;
  const a1Plain = entries.find((e) => e.variantId === 'a1_plain') ?? null;
  const a1Linear = entries.find((e) => e.variantId === 'a1_linear') ?? null;
  const a2Array = entries.find((e) => e.variantId === 'a2_array') ?? null;

  return {
    scenarioId,
    entries,
    fastest: sorted[0],
    slowest: sorted[sorted.length - 1],
    a1Stable,
    a1Plain,
    a1Linear,
    a2Array,
    a1VsA2: a1Stable && a2Array ? computeSpeedup(a2Array.meanNs, a1Stable.meanNs) : null,
    stableVsPlain: a1Stable && a1Plain ? computeSpeedup(a1Plain.meanNs, a1Stable.meanNs) : null,
  };
}

export function filterAndSortEntries(
  results: BenchResultEntry[],
  scenarioId: ScenarioId,
  enabledVariants: Set<VariantId>,
  sortBy: SortField,
  direction: SortDirection
): BenchResultEntry[] {
  const filtered = results.filter(
    (r) => r.scenarioId === scenarioId && enabledVariants.has(r.variantId)
  );
  const mult = direction === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    if (sortBy === 'variantId') {
      return a.variantId.localeCompare(b.variantId) * mult;
    }
    return (a[sortBy] - b[sortBy]) * mult;
  });
}

export function computeMemorySavings(layout: MemoryLayoutInfo): MemorySavingsSummary {
  const theoreticalSavedBytesPerObj =
    layout.a2TheoreticalTotalBytes - layout.a1TheoreticalInstanceBytes;
  const theoreticalReductionPct =
    layout.a2TheoreticalTotalBytes > 0
      ? (theoreticalSavedBytesPerObj / layout.a2TheoreticalTotalBytes) * 100
      : 0;

  const measuredSavedBytesPerObj =
    layout.measuredA2BytesPerObj - layout.measuredA1BytesPerObj;
  const measuredReductionPct =
    layout.measuredA2BytesPerObj > 0
      ? (measuredSavedBytesPerObj / layout.measuredA2BytesPerObj) * 100
      : 0;

  return {
    theoreticalSavedBytesPerObj,
    theoreticalReductionPct,
    measuredSavedBytesPerObj,
    measuredReductionPct,
    a1ObjectsPerCacheLine: 64 / layout.a1TheoreticalInstanceBytes,
    a2CacheLinesTouched: 2,
  };
}

export function projectHeapFootprintMB(
  objectCount: number,
  bytesPerObj: number
): number {
  return (objectCount * bytesPerObj) / (1024 * 1024);
}

export function formatNs(ns: number): string {
  if (!Number.isFinite(ns)) return '—';
  if (ns < 10) return `${ns.toFixed(3)} ns`;
  return `${ns.toFixed(2)} ns`;
}

export function formatOpsM(opsM: number): string {
  if (!Number.isFinite(opsM)) return '—';
  if (opsM >= 100) return `${opsM.toFixed(0)} M/s`;
  return `${opsM.toFixed(1)} M/s`;
}

export function formatBytesMB(bytes: number): string {
  if (!Number.isFinite(bytes)) return '—';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
