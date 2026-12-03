import React, { useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import {
  BenchmarkPayload,
  SCENARIO_MAP,
  SCENARIO_METAS,
  ScenarioId,
  VARIANT_MAP,
  VARIANT_METAS,
  VariantId,
} from '../types/benchmark';
import {
  SortDirection,
  SortField,
  computeSpeedup,
  filterAndSortEntries,
  formatNs,
  formatOpsM,
  getScenarioComparison,
} from '../utils/analysis';

interface ScenarioExplorerProps {
  data: BenchmarkPayload;
  selectedScenario: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
}

export const ScenarioExplorer: React.FC<ScenarioExplorerProps> = ({
  data,
  selectedScenario,
  onSelectScenario,
}) => {
  const [metric, setMetric] = useState<'latency' | 'throughput'>('latency');
  const [sortBy, setSortBy] = useState<SortField>('meanNs');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [enabledVariants, setEnabledVariants] = useState<Set<VariantId>>(
    () => new Set(VARIANT_METAS.map((v) => v.id))
  );

  const scenarioMeta = SCENARIO_MAP[selectedScenario];
  const comparison = useMemo(
    () => getScenarioComparison(data.results, selectedScenario),
    [data.results, selectedScenario]
  );

  const visibleRows = useMemo(
    () =>
      filterAndSortEntries(
        data.results,
        selectedScenario,
        enabledVariants,
        sortBy,
        sortDir
      ),
    [data.results, selectedScenario, enabledVariants, sortBy, sortDir]
  );

  const maxBarValue = useMemo(() => {
    if (visibleRows.length === 0) return 1;
    if (metric === 'latency') {
      return Math.max(...visibleRows.map((r) => r.maxNs)) * 1.06;
    }
    return Math.max(...visibleRows.map((r) => r.opsPerSecM)) * 1.06;
  }, [visibleRows, metric]);

  const toggleVariant = (id: VariantId) => {
    setEnabledVariants((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size <= 1) return prev;
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'opsPerSecM' ? 'desc' : 'asc');
    }
  };

  const a2BaselineNs = comparison.a2Array?.meanNs ?? 0;

  return (
    <div className="space-y-6">
      {/* Scenario Selector Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              分场景全变体详细对比
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              切换 6 种微基准负载，勾选对照组变体并按延迟或吞吐排序
            </p>
          </div>
          <div
            role="group"
            aria-label="图表度量指标切换"
            className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start sm:self-auto"
          >
            <button
              type="button"
              onClick={() => setMetric('latency')}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metric === 'latency'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              延迟 ns/op (越低越好)
            </button>
            <button
              type="button"
              onClick={() => setMetric('throughput')}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metric === 'throughput'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              吞吐 M ops/s (越高越好)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2" role="tablist" aria-label="测试场景列表">
          {SCENARIO_METAS.map((s) => {
            const active = s.id === selectedScenario;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectScenario(s.id)}
                className={`px-3 py-2 text-left rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className="truncate">{s.shortTitle}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Scenario Analysis + Visual Bar Chart */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="space-y-1.5 max-w-3xl">
            <h2 className="text-lg font-semibold text-slate-900">{scenarioMeta.title}</h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span>工作集: {scenarioMeta.workingSet}</span>
              <span aria-hidden="true">·</span>
              <span>访问模式: {scenarioMeta.accessPattern}</span>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed pt-1">
              {scenarioMeta.c2Analysis}
            </p>
          </div>
          {comparison.a1VsA2 && (
            <div className="shrink-0 bg-slate-50 border border-slate-200 rounded-md px-4 py-3 text-right">
              <div className="text-xs text-slate-500">A1 @Stable 相对 A2 int[]</div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${
                  comparison.a1VsA2.ratio >= 1.02
                    ? 'text-emerald-700'
                    : comparison.a1VsA2.ratio <= 0.98
                      ? 'text-amber-700'
                      : 'text-slate-800'
                }`}
              >
                {comparison.a1VsA2.label}
              </div>
              {comparison.stableVsPlain && (
                <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
                  @Stable vs 普通表: {comparison.stableVsPlain.ratio.toFixed(2)}x
                </div>
              )}
            </div>
          )}
        </div>

        {/* Variant Filter Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">显示变体:</span>
          {VARIANT_METAS.map((v) => {
            const checked = enabledVariants.has(v.id);
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={checked}
                onClick={() => toggleVariant(v.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  checked
                    ? 'bg-slate-100 text-slate-900 border-slate-300'
                    : 'bg-white text-slate-400 border-slate-200 hover:text-slate-700'
                }`}
              >
                <span
                  className={`w-2.5 h-2 rounded-xs shrink-0 ${checked ? 'opacity-100' : 'opacity-30'}`}
                  style={{ backgroundColor: v.color }}
                />
                {v.shortName}
              </button>
            );
          })}
        </div>

        {/* Horizontal Bar Visualization with Min-Max Range Whisker */}
        <div className="space-y-3 pt-1">
          {visibleRows.map((row) => {
            const vMeta = VARIANT_MAP[row.variantId];
            const val = metric === 'latency' ? row.meanNs : row.opsPerSecM;
            const pct = Math.max(3, (val / maxBarValue) * 100);
            const minPct = metric === 'latency' ? (row.minNs / maxBarValue) * 100 : 0;
            const maxPct = metric === 'latency' ? (row.maxNs / maxBarValue) * 100 : 0;
            const isFastest = comparison.fastest?.variantId === row.variantId;

            return (
              <div
                key={row.variantId}
                className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-center"
              >
                <div className="md:col-span-3 flex items-center justify-between md:justify-start gap-2 min-w-0">
                  <span className="text-xs font-semibold text-slate-800 truncate">
                    {vMeta.shortName}
                  </span>
                  {isFastest && (
                    <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap shrink-0">
                      本组最快
                    </span>
                  )}
                </div>
                <div className="md:col-span-7 relative h-6 bg-slate-100 rounded-sm overflow-hidden flex items-center">
                  <div
                    className={`h-full ${vMeta.barClass} rounded-sm opacity-90`}
                    style={{ width: `${pct}%` }}
                  />
                  {metric === 'latency' && (
                    <div
                      title={`区间: ${formatNs(row.minNs)} – ${formatNs(row.maxNs)}`}
                      className="absolute top-1/2 -translate-y-1/2 h-2 border-l-2 border-r-2 border-slate-900/70"
                      style={{
                        left: `${Math.min(99, minPct)}%`,
                        width: `${Math.max(0.5, maxPct - minPct)}%`,
                      }}
                    >
                      <div className="w-full h-0.5 bg-slate-900/60 mt-[3px]" />
                    </div>
                  )}
                </div>
                <div className="md:col-span-2 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                  {metric === 'latency' ? formatNs(row.meanNs) : formatOpsM(row.opsPerSecM)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* High-Density Sortable Data Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleSort('variantId')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap cursor-pointer"
                  >
                    实现变体
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('meanNs')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap cursor-pointer ml-auto"
                  >
                    均值 (ns/op)
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('minNs')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap cursor-pointer ml-auto"
                  >
                    最小值 / 最大值
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('stddevNs')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap cursor-pointer ml-auto"
                  >
                    标准差 (±)
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('opsPerSecM')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 whitespace-nowrap cursor-pointer ml-auto"
                  >
                    吞吐量
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap">对比 A2 int[]</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {visibleRows.map((row) => {
                const vMeta = VARIANT_MAP[row.variantId];
                const rel =
                  a2BaselineNs > 0
                    ? computeSpeedup(a2BaselineNs, row.meanNs)
                    : null;
                return (
                  <tr
                    key={row.variantId}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{vMeta.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {vMeta.description}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatNs(row.meanNs)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {formatNs(row.minNs)} / {formatNs(row.maxNs)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      ±{row.stddevNs.toFixed(3)} ns
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatOpsM(row.opsPerSecM)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap">
                      {row.variantId === 'a2_array' ? (
                        <span className="text-slate-400">基准 1.00x</span>
                      ) : rel ? (
                        <span
                          className={
                            rel.ratio >= 1.02
                              ? 'text-emerald-700'
                              : rel.ratio <= 0.98
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }
                        >
                          {rel.label}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
