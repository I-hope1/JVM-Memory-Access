import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMemorySavings,
  computeSpeedup,
  filterAndSortEntries,
  formatNs,
  formatOpsM,
  getScenarioComparison,
  projectHeapFootprintMB,
} from './analysis';
import { BenchResultEntry, MemoryLayoutInfo, VariantId } from '../types/benchmark';

const MOCK_ENTRIES: BenchResultEntry[] = [
  { scenarioId: 'large_rand_frag', variantId: 'a1_stable', meanNs: 14.0, minNs: 13.5, maxNs: 14.5, stddevNs: 0.3, opsPerSecM: 71.4, checksum: 1 },
  { scenarioId: 'large_rand_frag', variantId: 'a1_plain', meanNs: 14.8, minNs: 14.2, maxNs: 15.1, stddevNs: 0.3, opsPerSecM: 67.6, checksum: 1 },
  { scenarioId: 'large_rand_frag', variantId: 'a1_linear', meanNs: 13.6, minNs: 13.1, maxNs: 14.0, stddevNs: 0.2, opsPerSecM: 73.5, checksum: 1 },
  { scenarioId: 'large_rand_frag', variantId: 'a2_array', meanNs: 28.0, minNs: 27.1, maxNs: 29.0, stddevNs: 0.6, opsPerSecM: 35.7, checksum: 1 },
];

const MOCK_LAYOUT: MemoryLayoutInfo = {
  a1FieldOffsets: [12, 16, 20, 24, 28, 32, 36],
  a1HeaderBytes: 12,
  a1TheoreticalInstanceBytes: 40,
  a2ArrFieldOffset: 12,
  a2IntArrayBaseOffset: 16,
  a2IntArrayIndexScale: 4,
  a2TheoreticalShellBytes: 16,
  a2TheoreticalArrayBytes: 48,
  a2TheoreticalTotalBytes: 64,
  measuredA1HeapBytesForLargeN: 20_971_520,
  measuredA2HeapBytesForLargeN: 33_554_432,
  measuredA1BytesPerObj: 40.0,
  measuredA2BytesPerObj: 64.0,
};

test('computeSpeedup calculates faster, slower, and parity ratios accurately', () => {
  const faster = computeSpeedup(28.0, 14.0);
  assert.equal(faster.ratio, 2.0);
  assert.equal(faster.latencyReductionPct, 50);
  assert.equal(faster.label, '2.00x 更快');

  const slower = computeSpeedup(10.0, 20.0);
  assert.equal(slower.ratio, 0.5);
  assert.equal(slower.latencyReductionPct, -100);
  assert.equal(slower.label, '0.50x 较慢');

  const parity = computeSpeedup(10.0, 10.1);
  assert.equal(parity.label, '0.99x 基本持平');
});

test('getScenarioComparison identifies fastest, slowest, and A1 vs A2 speedup', () => {
  const comp = getScenarioComparison(MOCK_ENTRIES, 'large_rand_frag');
  assert.equal(comp.fastest?.variantId, 'a1_linear');
  assert.equal(comp.slowest?.variantId, 'a2_array');
  assert.equal(comp.a1VsA2?.ratio, 2.0);
  assert.ok((comp.stableVsPlain?.ratio ?? 0) > 1.0);
});

test('filterAndSortEntries filters disabled variants and sorts ascending/descending', () => {
  const enabled = new Set<VariantId>(['a1_stable', 'a2_array']);
  const asc = filterAndSortEntries(MOCK_ENTRIES, 'large_rand_frag', enabled, 'meanNs', 'asc');
  assert.deepEqual(asc.map((e) => e.variantId), ['a1_stable', 'a2_array']);

  const desc = filterAndSortEntries(MOCK_ENTRIES, 'large_rand_frag', enabled, 'opsPerSecM', 'desc');
  assert.deepEqual(desc.map((e) => e.variantId), ['a1_stable', 'a2_array']);
});

test('computeMemorySavings and projectHeapFootprintMB match 40B vs 64B geometry', () => {
  const mem = computeMemorySavings(MOCK_LAYOUT);
  assert.equal(mem.theoreticalSavedBytesPerObj, 24);
  assert.equal(mem.theoreticalReductionPct, 37.5);
  assert.equal(mem.measuredReductionPct, 37.5);

  const mb = projectHeapFootprintMB(1_048_576, 40);
  assert.equal(mb, 40);
});

test('numeric formatters handle precision ranges cleanly', () => {
  assert.equal(formatNs(1.23456), '1.235 ns');
  assert.equal(formatNs(24.567), '24.57 ns');
  assert.equal(formatOpsM(812.4), '812 M/s');
  assert.equal(formatOpsM(42.34), '42.3 M/s');
});
