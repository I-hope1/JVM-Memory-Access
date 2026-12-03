package jvmbench;

import jvmbench.boot.A1Bootstrap;
import java.lang.management.ManagementFactory;
import java.util.Arrays;
import java.util.List;
import java.util.Random;

/**
 * Rigorous HotSpot JVM microbenchmark comparing:
 *   A1 (7 flattened int fields + bootstrap @Stable offset[] + Unsafe.getInt)
 *   vs A1 control variants (non-@Stable plain offset[], linear offset, switch)
 *   vs A2 (int[] arr; arr[x]) and A2 (final int[] arr; arr[x])
 */
public final class JvmMemoryAccessBench {

    // Plain AppClassLoader class with non-@Stable static final long[] offset table
    public static final class A1Plain {
        public int a1, a2, a3, a4, a5, a6, a7;
        private static final long[] OFFSETS = new long[] {
            A1Bootstrap.objectFieldOffset(A1Plain.class, "a1"),
            A1Bootstrap.objectFieldOffset(A1Plain.class, "a2"),
            A1Bootstrap.objectFieldOffset(A1Plain.class, "a3"),
            A1Bootstrap.objectFieldOffset(A1Plain.class, "a4"),
            A1Bootstrap.objectFieldOffset(A1Plain.class, "a5"),
            A1Bootstrap.objectFieldOffset(A1Plain.class, "a6"),
            A1Bootstrap.objectFieldOffset(A1Plain.class, "a7")
        };

        public A1Plain(int v1, int v2, int v3, int v4, int v5, int v6, int v7) {
            this.a1 = v1; this.a2 = v2; this.a3 = v3; this.a4 = v4;
            this.a5 = v5; this.a6 = v6; this.a7 = v7;
        }

        public int getPlainOffset(int idx) {
            return A1Bootstrap.getIntUnsafe(this, OFFSETS[idx]);
        }
    }

    public static final class A2Mutable {
        public int[] arr;
        public A2Mutable(int[] arr) {
            this.arr = arr;
        }
        public int get(int idx) {
            return arr[idx];
        }
    }

    public static final class A2Final {
        public final int[] arr;
        public A2Final(int[] arr) {
            this.arr = arr;
        }
        public int get(int idx) {
            return arr[idx];
        }
    }

    // Prevent Dead Code Elimination
    public static volatile long BLACKHOLE = 0;

    private static final int SMALL_N = 256;          // Fits in L1d cache (~10KB A1 / ~16KB A2)
    private static final int SMALL_MASK = SMALL_N - 1;
    private static final int LARGE_N = 524_288;      // 2^19 objects (~21MB A1 / ~33.5MB A2, exceeds L2/L3)
    private static final int LARGE_MASK = LARGE_N - 1;
    private static final int IDX_BUF = 4096;
    private static final int IDX_MASK = IDX_BUF - 1;

    private static final int[] DYN_INDICES = new int[IDX_BUF];
    private static final int[] RAND_ORDER = new int[LARGE_N];
    private static final int[] MOD7_LUT = new int[64];

    private static A1Bootstrap[] a1Small;
    private static A1Plain[] a1PlainSmall;
    private static A2Mutable[] a2Small;
    private static A2Final[] a2FinalSmall;

    private static A1Bootstrap[] a1Large;
    private static A1Plain[] a1PlainLarge;
    private static A2Mutable[] a2LargeContig;
    private static A2Final[] a2FinalLargeContig;
    private static A2Mutable[] a2LargeFrag;
    private static A2Final[] a2FinalLargeFrag;

    private static long measuredA1HeapBytes;
    private static long measuredA2HeapBytes;

    @FunctionalInterface
    interface Kernel {
        long run(int ops);
    }

    static final class BenchResult {
        final String scenarioId;
        final String variantId;
        final double meanNs;
        final double minNs;
        final double maxNs;
        final double stddevNs;
        final double opsPerSecM;
        final long checksum;

        BenchResult(String scenarioId, String variantId, double[] samplesNs, long checksum) {
            this.scenarioId = scenarioId;
            this.variantId = variantId;
            this.checksum = checksum;
            double sum = 0, min = Double.MAX_VALUE, max = 0;
            for (double v : samplesNs) {
                sum += v;
                if (v < min) min = v;
                if (v > max) max = v;
            }
            this.meanNs = sum / samplesNs.length;
            this.minNs = min;
            this.maxNs = max;
            double var = 0;
            for (double v : samplesNs) {
                double d = v - this.meanNs;
                var += d * d;
            }
            this.stddevNs = Math.sqrt(var / samplesNs.length);
            this.opsPerSecM = 1000.0 / this.meanNs;
        }
    }

    private static long usedHeapAfterGc() {
        for (int i = 0; i < 4; i++) {
            System.gc();
            try { Thread.sleep(40); } catch (InterruptedException ignored) {}
        }
        Runtime rt = Runtime.getRuntime();
        return rt.totalMemory() - rt.freeMemory();
    }

    private static void initData() {
        Random rng = new Random(42L);
        for (int i = 0; i < IDX_BUF; i++) {
            DYN_INDICES[i] = rng.nextInt(7);
        }
        for (int i = 0; i < 64; i++) {
            MOD7_LUT[i] = i % 7;
        }
        // Create random permutation for pointer-chasing / random traversal
        for (int i = 0; i < LARGE_N; i++) {
            RAND_ORDER[i] = i;
        }
        for (int i = LARGE_N - 1; i > 0; i--) {
            int j = rng.nextInt(i + 1);
            int tmp = RAND_ORDER[i];
            RAND_ORDER[i] = RAND_ORDER[j];
            RAND_ORDER[j] = tmp;
        }

        // Small L1-hot arrays (values are non-trivial so dependent chain hops randomly)
        a1Small = new A1Bootstrap[SMALL_N];
        a1PlainSmall = new A1Plain[SMALL_N];
        a2Small = new A2Mutable[SMALL_N];
        a2FinalSmall = new A2Final[SMALL_N];
        for (int i = 0; i < SMALL_N; i++) {
            int[] vals = new int[7];
            for (int k = 0; k < 7; k++) {
                vals[k] = rng.nextInt(1_000_000) + 1;
            }
            a1Small[i] = new A1Bootstrap(vals[0], vals[1], vals[2], vals[3], vals[4], vals[5], vals[6]);
            a1PlainSmall[i] = new A1Plain(vals[0], vals[1], vals[2], vals[3], vals[4], vals[5], vals[6]);
            a2Small[i] = new A2Mutable(vals.clone());
            a2FinalSmall[i] = new A2Final(vals.clone());
        }

        // Measure heap footprint of LARGE_N A1 instances
        long h0 = usedHeapAfterGc();
        A1Bootstrap[] tmpA1 = new A1Bootstrap[LARGE_N];
        for (int i = 0; i < LARGE_N; i++) {
            int base = i * 7 + 1;
            tmpA1[i] = new A1Bootstrap(base, base + 1, base + 2, base + 3, base + 4, base + 5, base + 6);
        }
        long h1 = usedHeapAfterGc();
        measuredA1HeapBytes = Math.max(0, h1 - h0);
        a1Large = tmpA1;

        a1PlainLarge = new A1Plain[LARGE_N];
        for (int i = 0; i < LARGE_N; i++) {
            int base = i * 7 + 1;
            a1PlainLarge[i] = new A1Plain(base, base + 1, base + 2, base + 3, base + 4, base + 5, base + 6);
        }

        // Measure heap footprint of LARGE_N A2 instances (contiguous allocation)
        long h2 = usedHeapAfterGc();
        A2Mutable[] tmpA2 = new A2Mutable[LARGE_N];
        for (int i = 0; i < LARGE_N; i++) {
            int base = i * 7 + 1;
            tmpA2[i] = new A2Mutable(new int[] { base, base + 1, base + 2, base + 3, base + 4, base + 5, base + 6 });
        }
        long h3 = usedHeapAfterGc();
        measuredA2HeapBytes = Math.max(0, h3 - h2);
        a2LargeContig = tmpA2;

        a2FinalLargeContig = new A2Final[LARGE_N];
        for (int i = 0; i < LARGE_N; i++) {
            int base = i * 7 + 1;
            a2FinalLargeContig[i] = new A2Final(new int[] { base, base + 1, base + 2, base + 3, base + 4, base + 5, base + 6 });
        }

        // Fragmented A2: allocate all shells first, then all int[7] arrays in shuffled order
        // simulating long-lived heap / GC relocation where shell and array are not adjacent
        a2LargeFrag = new A2Mutable[LARGE_N];
        a2FinalLargeFrag = new A2Final[LARGE_N];
        int[][] backingPool1 = new int[LARGE_N][];
        int[][] backingPool2 = new int[LARGE_N][];
        for (int i = 0; i < LARGE_N; i++) {
            int idx = RAND_ORDER[i];
            int base = idx * 7 + 1;
            backingPool1[idx] = new int[] { base, base + 1, base + 2, base + 3, base + 4, base + 5, base + 6 };
            backingPool2[idx] = new int[] { base, base + 1, base + 2, base + 3, base + 4, base + 5, base + 6 };
        }
        for (int i = 0; i < LARGE_N; i++) {
            a2LargeFrag[i] = new A2Mutable(backingPool1[i]);
            a2FinalLargeFrag[i] = new A2Final(backingPool2[i]);
        }
    }

    private static BenchResult measure(String scenarioId, String variantId, int opsPerIter, int warmupIters, int measureIters, Kernel kernel) {
        long sink = 0;
        for (int w = 0; w < warmupIters; w++) {
            sink += kernel.run(opsPerIter);
        }
        double[] samples = new double[measureIters];
        for (int m = 0; m < measureIters; m++) {
            long t0 = System.nanoTime();
            long res = kernel.run(opsPerIter);
            long t1 = System.nanoTime();
            sink += res;
            samples[m] = (double) (t1 - t0) / (double) opsPerIter;
        }
        BLACKHOLE ^= sink;
        return new BenchResult(scenarioId, variantId, samples, sink);
    }

    // ==================== SCENARIO 1: Constant Index (idx = 3), L1 Ring ====================
    private static long s1_a1Stable(int ops) {
        A1Bootstrap[] arr = a1Small;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].getStableOffset(3);
        }
        return sum;
    }

    private static long s1_a1Plain(int ops) {
        A1Plain[] arr = a1PlainSmall;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].getPlainOffset(3);
        }
        return sum;
    }

    private static long s1_a1Linear(int ops) {
        A1Bootstrap[] arr = a1Small;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].getLinearOffset(3);
        }
        return sum;
    }

    private static long s1_a1Switch(int ops) {
        A1Bootstrap[] arr = a1Small;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].getSwitch(3);
        }
        return sum;
    }

    private static long s1_a2Mutable(int ops) {
        A2Mutable[] arr = a2Small;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].get(3);
        }
        return sum;
    }

    private static long s1_a2Final(int ops) {
        A2Final[] arr = a2FinalSmall;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].get(3);
        }
        return sum;
    }

    // ==================== SCENARIO 2: Dynamic Index, L1 Hot ====================
    private static long s2_a1Stable(int ops) {
        A1Bootstrap[] arr = a1Small;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].getStableOffset(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s2_a1Plain(int ops) {
        A1Plain[] arr = a1PlainSmall;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].getPlainOffset(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s2_a1Linear(int ops) {
        A1Bootstrap[] arr = a1Small;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].getLinearOffset(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s2_a1Switch(int ops) {
        A1Bootstrap[] arr = a1Small;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].getSwitch(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s2_a2Mutable(int ops) {
        A2Mutable[] arr = a2Small;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].get(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s2_a2Final(int ops) {
        A2Final[] arr = a2FinalSmall;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & SMALL_MASK].get(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    // ==================== SCENARIO 3: Latency-Bound Data Dependency Chain (L1 Hot) ====================
    private static long s3_a1Stable(int ops) {
        A1Bootstrap[] arr = a1Small;
        int[] mod7 = MOD7_LUT;
        int v = 17;
        for (int i = 0; i < ops; i++) {
            int next = v ^ i;
            v = arr[next & SMALL_MASK].getStableOffset(mod7[(next >>> 8) & 63]);
        }
        return v;
    }

    private static long s3_a1Plain(int ops) {
        A1Plain[] arr = a1PlainSmall;
        int[] mod7 = MOD7_LUT;
        int v = 17;
        for (int i = 0; i < ops; i++) {
            int next = v ^ i;
            v = arr[next & SMALL_MASK].getPlainOffset(mod7[(next >>> 8) & 63]);
        }
        return v;
    }

    private static long s3_a1Linear(int ops) {
        A1Bootstrap[] arr = a1Small;
        int[] mod7 = MOD7_LUT;
        int v = 17;
        for (int i = 0; i < ops; i++) {
            int next = v ^ i;
            v = arr[next & SMALL_MASK].getLinearOffset(mod7[(next >>> 8) & 63]);
        }
        return v;
    }

    private static long s3_a1Switch(int ops) {
        A1Bootstrap[] arr = a1Small;
        int[] mod7 = MOD7_LUT;
        int v = 17;
        for (int i = 0; i < ops; i++) {
            int next = v ^ i;
            v = arr[next & SMALL_MASK].getSwitch(mod7[(next >>> 8) & 63]);
        }
        return v;
    }

    private static long s3_a2Mutable(int ops) {
        A2Mutable[] arr = a2Small;
        int[] mod7 = MOD7_LUT;
        int v = 17;
        for (int i = 0; i < ops; i++) {
            int next = v ^ i;
            v = arr[next & SMALL_MASK].get(mod7[(next >>> 8) & 63]);
        }
        return v;
    }

    private static long s3_a2Final(int ops) {
        A2Final[] arr = a2FinalSmall;
        int[] mod7 = MOD7_LUT;
        int v = 17;
        for (int i = 0; i < ops; i++) {
            int next = v ^ i;
            v = arr[next & SMALL_MASK].get(mod7[(next >>> 8) & 63]);
        }
        return v;
    }

    // ==================== SCENARIO 4: Large Working Set Random Traversal (Contiguous Alloc) ====================
    private static long s4_a1Stable(int ops) {
        A1Bootstrap[] arr = a1Large;
        int[] order = RAND_ORDER;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[order[i & LARGE_MASK]].getStableOffset(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s4_a1Plain(int ops) {
        A1Plain[] arr = a1PlainLarge;
        int[] order = RAND_ORDER;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[order[i & LARGE_MASK]].getPlainOffset(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s4_a1Linear(int ops) {
        A1Bootstrap[] arr = a1Large;
        int[] order = RAND_ORDER;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[order[i & LARGE_MASK]].getLinearOffset(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s4_a1Switch(int ops) {
        A1Bootstrap[] arr = a1Large;
        int[] order = RAND_ORDER;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[order[i & LARGE_MASK]].getSwitch(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s4_a2Mutable(int ops) {
        A2Mutable[] arr = a2LargeContig;
        int[] order = RAND_ORDER;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[order[i & LARGE_MASK]].get(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s4_a2Final(int ops) {
        A2Final[] arr = a2FinalLargeContig;
        int[] order = RAND_ORDER;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[order[i & LARGE_MASK]].get(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    // ==================== SCENARIO 5: Large Working Set Random Traversal (Fragmented Heap) ====================
    private static long s5_a1Stable(int ops) {
        return s4_a1Stable(ops);
    }

    private static long s5_a1Plain(int ops) {
        return s4_a1Plain(ops);
    }

    private static long s5_a1Linear(int ops) {
        return s4_a1Linear(ops);
    }

    private static long s5_a1Switch(int ops) {
        return s4_a1Switch(ops);
    }

    private static long s5_a2MutableFrag(int ops) {
        A2Mutable[] arr = a2LargeFrag;
        int[] order = RAND_ORDER;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[order[i & LARGE_MASK]].get(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s5_a2FinalFrag(int ops) {
        A2Final[] arr = a2FinalLargeFrag;
        int[] order = RAND_ORDER;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[order[i & LARGE_MASK]].get(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    // ==================== SCENARIO 6: Large Sequential Scan (Prefetch / Bandwidth) ====================
    private static long s6_a1Stable(int ops) {
        A1Bootstrap[] arr = a1Large;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & LARGE_MASK].getStableOffset(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s6_a1Plain(int ops) {
        A1Plain[] arr = a1PlainLarge;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & LARGE_MASK].getPlainOffset(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s6_a1Linear(int ops) {
        A1Bootstrap[] arr = a1Large;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & LARGE_MASK].getLinearOffset(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s6_a1Switch(int ops) {
        A1Bootstrap[] arr = a1Large;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & LARGE_MASK].getSwitch(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s6_a2Mutable(int ops) {
        A2Mutable[] arr = a2LargeContig;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & LARGE_MASK].get(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static long s6_a2Final(int ops) {
        A2Final[] arr = a2FinalLargeContig;
        int[] idxs = DYN_INDICES;
        long sum = 0;
        for (int i = 0; i < ops; i++) {
            sum += arr[i & LARGE_MASK].get(idxs[i & IDX_MASK]);
        }
        return sum;
    }

    private static String escapeJson(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n");
    }

    public static void main(String[] args) {
        boolean fastMode = args.length > 0 && "fast".equals(args[0]);
        int smallOps = fastMode ? 8_000_000 : 25_000_000;
        int largeOps = fastMode ? 1_048_576 : 4_194_304;
        int warmup = fastMode ? 3 : 5;
        int iters = fastMode ? 3 : 5;

        initData();

        long[] a1Offsets = A1Bootstrap.getOffsetsSnapshot();
        long a2ArrFieldOffset = A1Bootstrap.objectFieldOffset(A2Mutable.class, "arr");

        List<BenchResult> results = Arrays.asList(
            // Scenario 1: Constant index (3), L1 hot ring
            measure("const_idx_ring", "a1_stable", smallOps, warmup, iters, JvmMemoryAccessBench::s1_a1Stable),
            measure("const_idx_ring", "a1_plain", smallOps, warmup, iters, JvmMemoryAccessBench::s1_a1Plain),
            measure("const_idx_ring", "a1_linear", smallOps, warmup, iters, JvmMemoryAccessBench::s1_a1Linear),
            measure("const_idx_ring", "a1_switch", smallOps, warmup, iters, JvmMemoryAccessBench::s1_a1Switch),
            measure("const_idx_ring", "a2_array", smallOps, warmup, iters, JvmMemoryAccessBench::s1_a2Mutable),
            measure("const_idx_ring", "a2_final_array", smallOps, warmup, iters, JvmMemoryAccessBench::s1_a2Final),

            // Scenario 2: Dynamic index, L1 hot
            measure("dyn_idx_l1", "a1_stable", smallOps, warmup, iters, JvmMemoryAccessBench::s2_a1Stable),
            measure("dyn_idx_l1", "a1_plain", smallOps, warmup, iters, JvmMemoryAccessBench::s2_a1Plain),
            measure("dyn_idx_l1", "a1_linear", smallOps, warmup, iters, JvmMemoryAccessBench::s2_a1Linear),
            measure("dyn_idx_l1", "a1_switch", smallOps, warmup, iters, JvmMemoryAccessBench::s2_a1Switch),
            measure("dyn_idx_l1", "a2_array", smallOps, warmup, iters, JvmMemoryAccessBench::s2_a2Mutable),
            measure("dyn_idx_l1", "a2_final_array", smallOps, warmup, iters, JvmMemoryAccessBench::s2_a2Final),

            // Scenario 3: Latency-bound dependency chain (L1 hot)
            measure("dep_chain_l1", "a1_stable", smallOps / 2, warmup, iters, JvmMemoryAccessBench::s3_a1Stable),
            measure("dep_chain_l1", "a1_plain", smallOps / 2, warmup, iters, JvmMemoryAccessBench::s3_a1Plain),
            measure("dep_chain_l1", "a1_linear", smallOps / 2, warmup, iters, JvmMemoryAccessBench::s3_a1Linear),
            measure("dep_chain_l1", "a1_switch", smallOps / 2, warmup, iters, JvmMemoryAccessBench::s3_a1Switch),
            measure("dep_chain_l1", "a2_array", smallOps / 2, warmup, iters, JvmMemoryAccessBench::s3_a2Mutable),
            measure("dep_chain_l1", "a2_final_array", smallOps / 2, warmup, iters, JvmMemoryAccessBench::s3_a2Final),

            // Scenario 4: Large random traversal (contiguous allocation)
            measure("large_rand_contig", "a1_stable", largeOps, warmup, iters, JvmMemoryAccessBench::s4_a1Stable),
            measure("large_rand_contig", "a1_plain", largeOps, warmup, iters, JvmMemoryAccessBench::s4_a1Plain),
            measure("large_rand_contig", "a1_linear", largeOps, warmup, iters, JvmMemoryAccessBench::s4_a1Linear),
            measure("large_rand_contig", "a1_switch", largeOps, warmup, iters, JvmMemoryAccessBench::s4_a1Switch),
            measure("large_rand_contig", "a2_array", largeOps, warmup, iters, JvmMemoryAccessBench::s4_a2Mutable),
            measure("large_rand_contig", "a2_final_array", largeOps, warmup, iters, JvmMemoryAccessBench::s4_a2Final),

            // Scenario 5: Large random traversal (fragmented heap)
            measure("large_rand_frag", "a1_stable", largeOps, warmup, iters, JvmMemoryAccessBench::s5_a1Stable),
            measure("large_rand_frag", "a1_plain", largeOps, warmup, iters, JvmMemoryAccessBench::s5_a1Plain),
            measure("large_rand_frag", "a1_linear", largeOps, warmup, iters, JvmMemoryAccessBench::s5_a1Linear),
            measure("large_rand_frag", "a1_switch", largeOps, warmup, iters, JvmMemoryAccessBench::s5_a1Switch),
            measure("large_rand_frag", "a2_array", largeOps, warmup, iters, JvmMemoryAccessBench::s5_a2MutableFrag),
            measure("large_rand_frag", "a2_final_array", largeOps, warmup, iters, JvmMemoryAccessBench::s5_a2FinalFrag),

            // Scenario 6: Large sequential scan
            measure("seq_scan_large", "a1_stable", largeOps, warmup, iters, JvmMemoryAccessBench::s6_a1Stable),
            measure("seq_scan_large", "a1_plain", largeOps, warmup, iters, JvmMemoryAccessBench::s6_a1Plain),
            measure("seq_scan_large", "a1_linear", largeOps, warmup, iters, JvmMemoryAccessBench::s6_a1Linear),
            measure("seq_scan_large", "a1_switch", largeOps, warmup, iters, JvmMemoryAccessBench::s6_a1Switch),
            measure("seq_scan_large", "a2_array", largeOps, warmup, iters, JvmMemoryAccessBench::s6_a2Mutable),
            measure("seq_scan_large", "a2_final_array", largeOps, warmup, iters, JvmMemoryAccessBench::s6_a2Final)
        );

        StringBuilder sb = new StringBuilder();
        sb.append("{\n");
        sb.append("  \"environment\": {\n");
        sb.append("    \"javaVersion\": \"").append(escapeJson(System.getProperty("java.version"))).append("\",\n");
        sb.append("    \"vmName\": \"").append(escapeJson(System.getProperty("java.vm.name"))).append("\",\n");
        sb.append("    \"vmVersion\": \"").append(escapeJson(System.getProperty("java.vm.version"))).append("\",\n");
        sb.append("    \"osArch\": \"").append(escapeJson(System.getProperty("os.arch"))).append("\",\n");
        sb.append("    \"availableProcessors\": ").append(Runtime.getRuntime().availableProcessors()).append(",\n");
        sb.append("    \"a1LoadedByBootstrap\": ").append(A1Bootstrap.isLoadedByBootstrap()).append(",\n");
        sb.append("    \"a1FieldsContiguous\": ").append(A1Bootstrap.IS_CONTIGUOUS).append(",\n");
        sb.append("    \"addressSizeBytes\": ").append(A1Bootstrap.getAddressSize()).append(",\n");
        sb.append("    \"vmArgs\": \"").append(escapeJson(String.join(" ", ManagementFactory.getRuntimeMXBean().getInputArguments()))).append("\",\n");
        sb.append("    \"mode\": \"").append(fastMode ? "fast" : "full").append("\",\n");
        sb.append("    \"smallN\": ").append(SMALL_N).append(",\n");
        sb.append("    \"largeN\": ").append(LARGE_N).append(",\n");
        sb.append("    \"smallOpsPerIter\": ").append(smallOps).append(",\n");
        sb.append("    \"largeOpsPerIter\": ").append(largeOps).append(",\n");
        sb.append("    \"warmupIters\": ").append(warmup).append(",\n");
        sb.append("    \"measureIters\": ").append(iters).append("\n");
        sb.append("  },\n");
        sb.append("  \"memoryLayout\": {\n");
        sb.append("    \"a1FieldOffsets\": ").append(Arrays.toString(a1Offsets)).append(",\n");
        sb.append("    \"a1HeaderBytes\": ").append(a1Offsets[0]).append(",\n");
        sb.append("    \"a1TheoreticalInstanceBytes\": 40,\n");
        sb.append("    \"a2ArrFieldOffset\": ").append(a2ArrFieldOffset).append(",\n");
        sb.append("    \"a2IntArrayBaseOffset\": ").append(A1Bootstrap.getIntArrayBaseOffset()).append(",\n");
        sb.append("    \"a2IntArrayIndexScale\": ").append(A1Bootstrap.getIntArrayIndexScale()).append(",\n");
        sb.append("    \"a2TheoreticalShellBytes\": 16,\n");
        sb.append("    \"a2TheoreticalArrayBytes\": 48,\n");
        sb.append("    \"a2TheoreticalTotalBytes\": 64,\n");
        sb.append("    \"measuredA1HeapBytesForLargeN\": ").append(measuredA1HeapBytes).append(",\n");
        sb.append("    \"measuredA2HeapBytesForLargeN\": ").append(measuredA2HeapBytes).append(",\n");
        sb.append("    \"measuredA1BytesPerObj\": ").append(String.format("%.2f", (double) measuredA1HeapBytes / LARGE_N)).append(",\n");
        sb.append("    \"measuredA2BytesPerObj\": ").append(String.format("%.2f", (double) measuredA2HeapBytes / LARGE_N)).append("\n");
        sb.append("  },\n");
        sb.append("  \"results\": [\n");
        for (int i = 0; i < results.size(); i++) {
            BenchResult r = results.get(i);
            sb.append("    {");
            sb.append("\"scenarioId\": \"").append(r.scenarioId).append("\", ");
            sb.append("\"variantId\": \"").append(r.variantId).append("\", ");
            sb.append("\"meanNs\": ").append(String.format("%.4f", r.meanNs)).append(", ");
            sb.append("\"minNs\": ").append(String.format("%.4f", r.minNs)).append(", ");
            sb.append("\"maxNs\": ").append(String.format("%.4f", r.maxNs)).append(", ");
            sb.append("\"stddevNs\": ").append(String.format("%.4f", r.stddevNs)).append(", ");
            sb.append("\"opsPerSecM\": ").append(String.format("%.2f", r.opsPerSecM)).append(", ");
            sb.append("\"checksum\": ").append(r.checksum);
            sb.append("}").append(i + 1 < results.size() ? ",\n" : "\n");
        }
        sb.append("  ]\n");
        sb.append("}\n");
        System.out.print(sb.toString());
    }
}
