import React, { useState } from 'react';
import { MemoryLayoutInfo } from '../types/benchmark';
import {
  computeMemorySavings,
  formatBytesMB,
  projectHeapFootprintMB,
} from '../utils/analysis';

interface MemoryLayoutVisualizerProps {
  layout: MemoryLayoutInfo;
  largeN: number;
}

interface ByteSlot {
  label: string;
  offsetStart: number;
  bytes: number;
  kind: 'header' | 'field' | 'ref' | 'length' | 'padding';
  fieldIdx?: number;
}

export const MemoryLayoutVisualizer: React.FC<MemoryLayoutVisualizerProps> = ({
  layout,
  largeN,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number>(3);
  const [projectedMillions, setProjectedMillions] = useState<number>(10);

  const savings = computeMemorySavings(layout);
  const selectedA1Offset = layout.a1FieldOffsets[selectedIdx] ?? 12 + selectedIdx * 4;
  const selectedA2ElemOffset =
    layout.a2IntArrayBaseOffset + selectedIdx * layout.a2IntArrayIndexScale;

  const a1Slots: ByteSlot[] = [
    { label: 'Mark Word', offsetStart: 0, bytes: 8, kind: 'header' },
    { label: 'Klass', offsetStart: 8, bytes: 4, kind: 'header' },
    ...layout.a1FieldOffsets.map((off, idx) => ({
      label: `a${idx + 1}`,
      offsetStart: off,
      bytes: 4,
      kind: 'field' as const,
      fieldIdx: idx,
    })),
  ];

  const a2ShellSlots: ByteSlot[] = [
    { label: 'Mark Word', offsetStart: 0, bytes: 8, kind: 'header' },
    { label: 'Klass', offsetStart: 8, bytes: 4, kind: 'header' },
    { label: 'arr ref', offsetStart: layout.a2ArrFieldOffset, bytes: 4, kind: 'ref' },
  ];

  const a2ArraySlots: ByteSlot[] = [
    { label: 'Mark Word', offsetStart: 0, bytes: 8, kind: 'header' },
    { label: 'Klass', offsetStart: 8, bytes: 4, kind: 'header' },
    { label: 'len=7', offsetStart: 12, bytes: 4, kind: 'length' },
    ...Array.from({ length: 7 }, (_, idx) => ({
      label: `[${idx}]`,
      offsetStart: layout.a2IntArrayBaseOffset + idx * layout.a2IntArrayIndexScale,
      bytes: 4,
      kind: 'field' as const,
      fieldIdx: idx,
    })),
    { label: 'pad', offsetStart: 44, bytes: 4, kind: 'padding' },
  ];

  const objCount = projectedMillions * 1_000_000;
  const a1ProjectedMB = projectHeapFootprintMB(objCount, layout.a1TheoreticalInstanceBytes);
  const a2ProjectedMB = projectHeapFootprintMB(objCount, layout.a2TheoreticalTotalBytes);
  const savedProjectedMB = a2ProjectedMB - a1ProjectedMB;

  const renderSlotStyle = (slot: ByteSlot, isSelected: boolean, family: 'A1' | 'A2') => {
    if (isSelected) {
      return family === 'A1'
        ? 'bg-blue-600 text-white border-blue-700'
        : 'bg-amber-500 text-white border-amber-600';
    }
    switch (slot.kind) {
      case 'header':
        return 'bg-slate-200 text-slate-700 border-slate-300';
      case 'ref':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'length':
        return 'bg-slate-100 text-slate-700 border-slate-300';
      case 'padding':
        return 'bg-slate-50 text-slate-400 border-slate-200 border-dashed';
      default:
        return 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Index Trace Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              HotSpot 64-bit CompressedOops 对象内存布局与寻址路径追踪
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              以下偏移量均由本机 OpenJDK 21 通过 Unsafe.objectFieldOffset 与 ARRAY_INT_BASE_OFFSET 实测读取
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-medium text-slate-600">追踪下标 idx:</span>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md" role="group" aria-label="选择要追踪的字段下标">
              {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  aria-pressed={selectedIdx === idx}
                  className={`w-8 h-8 rounded-sm font-mono text-xs font-semibold transition-colors cursor-pointer ${
                    selectedIdx === idx
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  {idx}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* A1 Byte-Level Layout */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-sm font-semibold text-slate-900">
              A1 单对象扁平布局（总计 {layout.a1TheoreticalInstanceBytes} Bytes · 1 个堆对象 · 落在单条 64B Cache Line 内）
            </div>
            <div className="text-xs font-mono tabular-nums text-blue-700">
              目标字段 a{selectedIdx + 1} → [this + {selectedA1Offset}] (0x{selectedA1Offset.toString(16)})
            </div>
          </div>

          {/* 64B cache line ruler */}
          <div className="space-y-1.5">
            <div className="flex items-stretch gap-1 overflow-x-auto pb-1">
              {a1Slots.map((slot) => {
                const isSelected = slot.fieldIdx === selectedIdx;
                const widthPct = (slot.bytes / 64) * 100;
                return (
                  <button
                    key={`${slot.label}-${slot.offsetStart}`}
                    type="button"
                    disabled={slot.fieldIdx === undefined}
                    onClick={() => {
                      if (slot.fieldIdx !== undefined) setSelectedIdx(slot.fieldIdx);
                    }}
                    style={{ width: `${widthPct}%`, minWidth: slot.bytes >= 8 ? '88px' : '54px' }}
                    className={`border rounded-sm px-1.5 py-2 text-center transition-colors ${
                      slot.fieldIdx !== undefined ? 'cursor-pointer' : 'cursor-default'
                    } ${renderSlotStyle(slot, isSelected, 'A1')}`}
                  >
                    <div className="text-xs font-mono font-semibold truncate">{slot.label}</div>
                    <div className="text-[10px] font-mono tabular-nums opacity-75">
                      +{slot.offsetStart} ({slot.bytes}B)
                    </div>
                  </button>
                );
              })}
              <div
                style={{ width: `${(24 / 64) * 100}%`, minWidth: '120px' }}
                className="border border-dashed border-slate-200 bg-slate-50/70 rounded-sm px-2 py-2 flex flex-col justify-center text-center text-slate-400"
              >
                <div className="text-[11px] font-mono">64B 缓存行剩余空间</div>
                <div className="text-[10px] font-mono tabular-nums">40..63 (24B 可放相邻对象)</div>
              </div>
            </div>
            <div className="text-xs text-slate-600 font-mono bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
              <span className="font-semibold text-blue-700">A1 寻址步骤:</span>{' '}
              常量下标 → C2 折叠 OFFSETS[{selectedIdx}]={selectedA1Offset} →{' '}
              <span className="text-slate-900 font-semibold">mov eax, [obj + 0x{selectedA1Offset.toString(16)}]</span>{' '}
              (1 次内存读，0 指针追踪，0 越界检查)
            </div>
          </div>
        </div>

        {/* A2 Two-Object Layout */}
        <div className="space-y-3 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-sm font-semibold text-slate-900">
              A2 间接数组布局（总计 {layout.a2TheoreticalTotalBytes} Bytes = {layout.a2TheoreticalShellBytes}B 外壳 + {layout.a2TheoreticalArrayBytes}B int[7] · 2 个独立堆对象 · 最多触发 2 条 Cache Line Miss）
            </div>
            <div className="text-xs font-mono tabular-nums text-amber-700">
              目标元素 arr[{selectedIdx}] → [[this + {layout.a2ArrFieldOffset}] + {selectedA2ElemOffset}] (0x{selectedA2ElemOffset.toString(16)})
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            {/* Shell Object (16B) */}
            <div className="lg:col-span-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">
                对象 1：A2 外壳 ({layout.a2TheoreticalShellBytes}B)
              </div>
              <div className="flex items-stretch gap-1">
                {a2ShellSlots.map((slot) => (
                  <div
                    key={slot.label}
                    style={{ width: `${(slot.bytes / 16) * 100}%` }}
                    className={`border rounded-sm px-1.5 py-2 text-center ${renderSlotStyle(
                      slot,
                      false,
                      'A2'
                    )}`}
                  >
                    <div className="text-xs font-mono font-semibold truncate">{slot.label}</div>
                    <div className="text-[10px] font-mono tabular-nums opacity-75">
                      +{slot.offsetStart} ({slot.bytes}B)
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-1 text-center text-xs font-mono text-amber-700 font-semibold">
              指针跳转 →
            </div>

            {/* Array Object (48B) */}
            <div className="lg:col-span-7 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">
                对象 2：int[7] 独立堆数组 ({layout.a2TheoreticalArrayBytes}B，可能位于远端内存页)
              </div>
              <div className="flex items-stretch gap-1 overflow-x-auto pb-1">
                {a2ArraySlots.map((slot) => {
                  const isSelected = slot.fieldIdx === selectedIdx;
                  return (
                    <button
                      key={`${slot.label}-${slot.offsetStart}`}
                      type="button"
                      disabled={slot.fieldIdx === undefined}
                      onClick={() => {
                        if (slot.fieldIdx !== undefined) setSelectedIdx(slot.fieldIdx);
                      }}
                      style={{
                        width: `${(slot.bytes / 48) * 100}%`,
                        minWidth: slot.bytes >= 8 ? '74px' : '44px',
                      }}
                      className={`border rounded-sm px-1 py-2 text-center transition-colors ${
                        slot.fieldIdx !== undefined ? 'cursor-pointer' : 'cursor-default'
                      } ${renderSlotStyle(slot, isSelected, 'A2')}`}
                    >
                      <div className="text-xs font-mono font-semibold truncate">{slot.label}</div>
                      <div className="text-[10px] font-mono tabular-nums opacity-75">
                        +{slot.offsetStart}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-600 font-mono bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
            <span className="font-semibold text-amber-700">A2 寻址步骤:</span>{' '}
            ① 读压缩指针 <span className="text-slate-900">r = [obj + 0x{layout.a2ArrFieldOffset.toString(16)}]</span> 并解码/判空 →{' '}
            ② 读 <span className="text-slate-900">[r + 0x0c]</span> 做无符号越界检查 <span className="text-slate-900">{selectedIdx} &lt;u 7</span> →{' '}
            ③ 读 <span className="text-slate-900 font-semibold">[r + 0x{selectedA2ElemOffset.toString(16)}]</span> (2 次串行内存依赖)
          </div>
        </div>
      </div>

      {/* Measured Heap Footprint + Interactive Capacity Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            本机 JVM 堆占用实测 ({largeN.toLocaleString()} 实例)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 text-left font-medium">指标</th>
                  <th className="py-2 text-right font-medium">A1 (平铺字段)</th>
                  <th className="py-2 text-right font-medium">A2 (int[7])</th>
                  <th className="py-2 text-right font-medium">A1 节省</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-xs">
                <tr>
                  <td className="py-2.5 font-sans text-slate-700">单实例理论字节</td>
                  <td className="py-2.5 text-right font-semibold text-slate-900">
                    {layout.a1TheoreticalInstanceBytes} B
                  </td>
                  <td className="py-2.5 text-right text-slate-700">
                    {layout.a2TheoreticalTotalBytes} B
                  </td>
                  <td className="py-2.5 text-right text-emerald-700 font-semibold">
                    -{savings.theoreticalSavedBytesPerObj} B (-{savings.theoreticalReductionPct.toFixed(1)}%)
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 font-sans text-slate-700">Full GC 后实测均值</td>
                  <td className="py-2.5 text-right font-semibold text-slate-900">
                    {layout.measuredA1BytesPerObj.toFixed(2)} B
                  </td>
                  <td className="py-2.5 text-right text-slate-700">
                    {layout.measuredA2BytesPerObj.toFixed(2)} B
                  </td>
                  <td className="py-2.5 text-right text-emerald-700 font-semibold">
                    -{savings.measuredSavedBytesPerObj.toFixed(2)} B (-{savings.measuredReductionPct.toFixed(1)}%)
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 font-sans text-slate-700">524,288 实例总堆占用</td>
                  <td className="py-2.5 text-right font-semibold text-slate-900">
                    {formatBytesMB(layout.measuredA1HeapBytesForLargeN)}
                  </td>
                  <td className="py-2.5 text-right text-slate-700">
                    {formatBytesMB(layout.measuredA2HeapBytesForLargeN)}
                  </td>
                  <td className="py-2.5 text-right text-emerald-700 font-semibold">
                    -{formatBytesMB(layout.measuredA2HeapBytesForLargeN - layout.measuredA1HeapBytesForLargeN)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 font-sans text-slate-700">GC 需扫描的堆对象总数</td>
                  <td className="py-2.5 text-right font-semibold text-slate-900">
                    {largeN.toLocaleString()}
                  </td>
                  <td className="py-2.5 text-right text-slate-700">
                    {(largeN * 2).toLocaleString()}
                  </td>
                  <td className="py-2.5 text-right text-emerald-700 font-semibold">
                    -50.0%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            注：实测单对象均值包含外部引用数组元素 (4B CompressedOop) 与 G1 堆区对齐开销，因此较纯对象理论值各高约 5~6B。
          </p>
        </div>

        {/* Interactive Scale Calculator */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              生产规模堆内存与 GC 压力估算器
            </h2>
            <span className="font-mono tabular-nums text-sm font-bold text-blue-700">
              {projectedMillions}M 实例
            </span>
          </div>

          <div className="space-y-2">
            <label htmlFor="heap-scale-slider" className="text-xs text-slate-600 block">
              拖动调整常驻堆内实例数量（100 万 – 5,000 万）
            </label>
            <input
              id="heap-scale-slider"
              type="range"
              min={1}
              max={50}
              step={1}
              value={projectedMillions}
              onChange={(e) => setProjectedMillions(Number(e.target.value))}
              className="w-full accent-blue-600 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
              <span>1M</span>
              <span>10M</span>
              <span>25M</span>
              <span>50M</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-500">A1 总堆内存</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {a1ProjectedMB.toFixed(0)} MB
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                {projectedMillions}M 个对象
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">A2 总堆内存</div>
              <div className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
                {a2ProjectedMB.toFixed(0)} MB
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                {projectedMillions * 2}M 个对象
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">直接节省 RAM</div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {savedProjectedMB.toFixed(0)} MB
              </div>
              <div className="text-[11px] text-emerald-700 font-mono tabular-nums">
                少追踪 {projectedMillions}M 引用
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
