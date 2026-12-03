export type ScenarioId =
  | 'const_idx_ring'
  | 'dyn_idx_l1'
  | 'dep_chain_l1'
  | 'large_rand_contig'
  | 'large_rand_frag'
  | 'seq_scan_large';

export type VariantId =
  | 'a1_stable'
  | 'a1_plain'
  | 'a1_linear'
  | 'a1_switch'
  | 'a2_array'
  | 'a2_final_array';

export interface EnvironmentInfo {
  javaVersion: string;
  vmName: string;
  vmVersion: string;
  osArch: string;
  availableProcessors: number;
  a1LoadedByBootstrap: boolean;
  a1FieldsContiguous: boolean;
  addressSizeBytes: number;
  vmArgs: string;
  mode: 'fast' | 'full';
  smallN: number;
  largeN: number;
  smallOpsPerIter: number;
  largeOpsPerIter: number;
  warmupIters: number;
  measureIters: number;
}

export interface MemoryLayoutInfo {
  a1FieldOffsets: number[];
  a1HeaderBytes: number;
  a1TheoreticalInstanceBytes: number;
  a2ArrFieldOffset: number;
  a2IntArrayBaseOffset: number;
  a2IntArrayIndexScale: number;
  a2TheoreticalShellBytes: number;
  a2TheoreticalArrayBytes: number;
  a2TheoreticalTotalBytes: number;
  measuredA1HeapBytesForLargeN: number;
  measuredA2HeapBytesForLargeN: number;
  measuredA1BytesPerObj: number;
  measuredA2BytesPerObj: number;
}

export interface BenchResultEntry {
  scenarioId: ScenarioId;
  variantId: VariantId;
  meanNs: number;
  minNs: number;
  maxNs: number;
  stddevNs: number;
  opsPerSecM: number;
  checksum: number;
}

export interface BenchmarkPayload {
  environment: EnvironmentInfo;
  memoryLayout: MemoryLayoutInfo;
  results: BenchResultEntry[];
  ranAt?: string;
}

export interface ScenarioMeta {
  id: ScenarioId;
  shortTitle: string;
  title: string;
  workingSet: string;
  accessPattern: string;
  summary: string;
  c2Analysis: string;
}

export interface VariantMeta {
  id: VariantId;
  shortName: string;
  name: string;
  family: 'A1' | 'A2';
  description: string;
  color: string;
  barClass: string;
}

export const SCENARIO_METAS: ScenarioMeta[] = [
  {
    id: 'const_idx_ring',
    shortTitle: '固定下标 · L1 热环',
    title: '固定下标访问 (idx = 3, N = 256)',
    workingSet: 'L1d 缓存内 (~10-16 KB)',
    accessPattern: '编译期常量下标 + 对象环遍历',
    summary: '测试 C2 对 Bootstrap @Stable 偏移表的常量折叠能力。',
    c2Analysis:
      '当 idx 为编译期常量时，Bootstrap 类加载器中的 @Stable long[] OFFSETS 允许 C2 直接将 OFFSETS[3] 折叠为立即数偏移量（如 +24），生成单条 mov eax, [obj+0x18]，消除数组边界检查与表查询；而 A2 仍需先解引用 obj.arr 再读 arr[3]。',
  },
  {
    id: 'dyn_idx_l1',
    shortTitle: '动态下标 · L1 热态',
    title: '动态随机下标访问 (idx ∈ [0,6], N = 256)',
    workingSet: 'L1d 缓存内 (~10-16 KB)',
    accessPattern: '运行时动态下标 + 吞吐导向循环',
    summary: '对象全部命中 L1d，考察指令路径长度与 CPU 乱序执行 (ILP)。',
    c2Analysis:
      '动态 idx 无法被 @Stable 常量折叠，A1_Stable 需要从 L1 读取 OFFSETS[idx] 再调用 Unsafe.getInt；但 OFFSETS 查表不依赖当前 obj 地址，可与对象指针加载并行发射，而 A2 必须串行等待 obj.arr 解引用完成并执行越界检查。',
  },
  {
    id: 'dep_chain_l1',
    shortTitle: '依赖链延迟 · L1 热态',
    title: '数据依赖链延迟测试 (Load-to-Use Latency)',
    workingSet: 'L1d 缓存内 (~10-16 KB)',
    accessPattern: '下一次索引强依赖上次读出值，抑制 OoO',
    summary: '剥离乱序执行掩盖效应，直接测量单次访存关键路径延迟。',
    c2Analysis:
      'A1 的关键路径为 2 级串行加载：val -> (并行取 objs[i] 与 OFFSETS[idx]) -> Unsafe.getInt；A2 则是 3 级串行指针追踪：val -> objs[i] -> obj.arr -> arr[idx]，多出一整跳 L1 Load-to-Use 延迟（约 4~5 个时钟周期）。',
  },
  {
    id: 'large_rand_contig',
    shortTitle: '大堆随机 · 连续分配',
    title: '大工作集随机访问 — 连续 TLAB 分配 (N = 524,288)',
    workingSet: '超越 L2/L3 (~21-34 MB)',
    accessPattern: '随机排列遍历 + 动态下标',
    summary: '模拟刚分配完成、A2 外壳与 int[7] 在 TLAB 中相邻的场景。',
    c2Analysis:
      '即便 A2 与其 int[7] 数组在 TLAB 分配时物理紧邻，A2 总计 64B（常跨越 2 条 64B 缓存行）而 A1 仅 40B（单对象紧凑布局），导致 A2 缓存有效容量缩水 37.5%，随机访问的 LLC/DRAM 缺失率显著高于 A1。',
  },
  {
    id: 'large_rand_frag',
    shortTitle: '大堆随机 · 堆碎片化',
    title: '大工作集随机访问 — 碎片化堆分布 (N = 524,288)',
    workingSet: '超越 L2/L3 (~21-34 MB)',
    accessPattern: 'A2 外壳与数组分离分配 + 随机遍历',
    summary: '模拟长生命周期堆经 GC 晋升或数组替换后的真实指针追踪开销。',
    c2Analysis:
      '这是 A1 相对 A2 优势最大的真实业务场景：A1 的 OFFSETS[] 仅 56B 永久常驻 L1d，每次随机访存只触发 1 次 LLC/DRAM 缺失；A2 必须先 Miss 一次读取外壳拿 arr 指针，再 Miss 一次读取远端的 int[7] 数组，产生双倍内存延迟！',
  },
  {
    id: 'seq_scan_large',
    shortTitle: '大堆顺序扫描',
    title: '大工作集线性顺序扫描 (Bandwidth / Prefetch, N = 524,288)',
    workingSet: '超越 L2/L3 (~21-34 MB)',
    accessPattern: '顺序遍历 objs[0..N-1] + 动态下标',
    summary: '考察硬件预取器友好度与 40B vs 64B 内存带宽差异。',
    c2Analysis:
      '顺序扫描时硬件预取器能够掩盖大部分指针延迟，但 A1 单实例 40B 相比 A2 64B 减少了 37.5% 的内存流量与对象头扫描开销，且无需额外追随次级指针流，带宽效率更高。',
  },
];

export const VARIANT_METAS: VariantMeta[] = [
  {
    id: 'a1_stable',
    shortName: 'A1 @Stable+Unsafe',
    name: 'A1 (Bootstrap @Stable offset[] + Unsafe)',
    family: 'A1',
    description: '题目核心方案：7 个平铺 int 字段，Bootstrap 类加载器 + @Stable long[] 偏移表 + Unsafe.getInt',
    color: '#2563EB',
    barClass: 'bg-blue-600',
  },
  {
    id: 'a1_linear',
    shortName: 'A1 线性偏移 Unsafe',
    name: 'A1 (BASE + idx<<2 + Unsafe)',
    family: 'A1',
    description: '对照组：验证字段连续布局后直接按 BASE_OFFSET + (idx << 2) 寻址，免去查表',
    color: '#0D9488',
    barClass: 'bg-teal-600',
  },
  {
    id: 'a1_plain',
    shortName: 'A1 普通表+Unsafe',
    name: 'A1 (AppLoader 普通 static final offset[])',
    family: 'A1',
    description: '对照组：不加 @Stable 且在普通 AppClassLoader 加载，用于隔离验证 @Stable 真实收益',
    color: '#4F46E5',
    barClass: 'bg-indigo-600',
  },
  {
    id: 'a1_switch',
    shortName: 'A1 Switch 直读',
    name: 'A1 (纯 Java switch 分支直读字段)',
    family: 'A1',
    description: '对照组：不使用 Unsafe，纯 Java switch(idx) 跳转到 a1..a7（动态随机下标易触发分支预测失败）',
    color: '#7C3AED',
    barClass: 'bg-violet-600',
  },
  {
    id: 'a2_array',
    shortName: 'A2 int[] arr',
    name: 'A2 (int[] arr; arr[x])',
    family: 'A2',
    description: '题目对比方案：包装对象持有 int[7] 引用，访问需解引用 + 边界检查',
    color: '#D97706',
    barClass: 'bg-amber-600',
  },
  {
    id: 'a2_final_array',
    shortName: 'A2 final int[]',
    name: 'A2 (final int[] arr; arr[x])',
    family: 'A2',
    description: '对照组：给 arr 字段加 final 修饰符，验证 C2 是否产生额外优化差异',
    color: '#EA580C',
    barClass: 'bg-orange-600',
  },
];

export const SCENARIO_MAP: Record<ScenarioId, ScenarioMeta> = Object.fromEntries(
  SCENARIO_METAS.map((s) => [s.id, s])
) as Record<ScenarioId, ScenarioMeta>;

export const VARIANT_MAP: Record<VariantId, VariantMeta> = Object.fromEntries(
  VARIANT_METAS.map((v) => [v.id, v])
) as Record<VariantId, VariantMeta>;
