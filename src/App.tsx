import React, { useEffect, useState } from 'react';
import { Play, Loader2, AlertCircle } from 'lucide-react';
import { BASELINE_RESULTS } from './data/baselineResults';
import { BenchmarkPayload, ScenarioId } from './types/benchmark';
import { OverviewSection } from './components/OverviewSection';
import { ScenarioExplorer } from './components/ScenarioExplorer';
import { MemoryLayoutVisualizer } from './components/MemoryLayoutVisualizer';
import { CodeAndJitSection } from './components/CodeAndJitSection';

type TabId = 'overview' | 'scenarios' | 'layout' | 'code';

const NAV_TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: '实测总览' },
  { id: 'scenarios', label: '场景对比' },
  { id: 'layout', label: '内存布局' },
  { id: 'code', label: 'C2 源码与分析' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [selectedScenario, setSelectedScenario] =
    useState<ScenarioId>('large_rand_frag');
  const [data, setData] = useState<BenchmarkPayload>(BASELINE_RESULTS);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/benchmark/latest')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: BenchmarkPayload | null) => {
        if (!cancelled && payload && Array.isArray(payload.results) && payload.results.length > 0) {
          setData(payload);
        }
      })
      .catch(() => {
        // Fallback silently to bundled measured baseline if API is unavailable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRunLiveBenchmark = async () => {
    if (isRunning) return;
    setIsRunning(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/benchmark/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'fast' }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'JVM 基准测试执行失败');
      }
      setData(json as BenchmarkPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '无法连接到 JVM 测试服务');
    } finally {
      setIsRunning(false);
    }
  };

  const handleJumpToScenario = (scenarioId: ScenarioId) => {
    setSelectedScenario(scenarioId);
    setActiveTab('scenarios');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('overview');
            }}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            JVM Memory Lab
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="主导航"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-blue-600 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleRunLiveBenchmark}
              disabled={isRunning}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  正在运行 JVM...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  重新运行 JVM 实测
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Nav Row */}
        <nav
          aria-label="移动端导航"
          className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium"
        >
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {errorMsg && (
          <div
            role="alert"
            className="mb-6 flex items-center gap-2.5 bg-red-50 border border-red-200 text-red-800 rounded-md px-4 py-3 text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {activeTab === 'overview' && (
          <OverviewSection data={data} onSelectScenario={handleJumpToScenario} />
        )}
        {activeTab === 'scenarios' && (
          <ScenarioExplorer
            data={data}
            selectedScenario={selectedScenario}
            onSelectScenario={setSelectedScenario}
          />
        )}
        {activeTab === 'layout' && (
          <MemoryLayoutVisualizer
            layout={data.memoryLayout}
            largeN={data.environment.largeN}
          />
        )}
        {activeTab === 'code' && <CodeAndJitSection environment={data.environment} />}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
          <span>
            HotSpot {data.environment.javaVersion} · 模式: {data.environment.mode === 'full' ? '完整压测' : '快速复测'}
          </span>
          <span>
            {data.ranAt
              ? `实测时间戳: ${new Date(data.ranAt).toLocaleString('zh-CN', { hour12: false })}`
              : '基线实测数据'}
          </span>
        </div>
      </footer>
    </div>
  );
}
