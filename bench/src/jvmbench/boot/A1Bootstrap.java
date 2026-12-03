package jvmbench.boot;

import jdk.internal.misc.Unsafe;
import jdk.internal.vm.annotation.ForceInline;
import jdk.internal.vm.annotation.Stable;

/**
 * Loaded on the HotSpot Bootstrap ClassLoader (-Xbootclasspath/a:...)
 * so that @Stable and jdk.internal.misc.Unsafe are genuinely honored by C2 JIT.
 */
public final class A1Bootstrap {
    private static final Unsafe UNSAFE = Unsafe.getUnsafe();

    public int a1, a2, a3, a4, a5, a6, a7;

    @Stable
    private static final long[] OFFSETS;

    public static final long BASE_OFFSET;
    public static final boolean IS_CONTIGUOUS;

    static {
        long[] offs = new long[7];
        offs[0] = UNSAFE.objectFieldOffset(A1Bootstrap.class, "a1");
        offs[1] = UNSAFE.objectFieldOffset(A1Bootstrap.class, "a2");
        offs[2] = UNSAFE.objectFieldOffset(A1Bootstrap.class, "a3");
        offs[3] = UNSAFE.objectFieldOffset(A1Bootstrap.class, "a4");
        offs[4] = UNSAFE.objectFieldOffset(A1Bootstrap.class, "a5");
        offs[5] = UNSAFE.objectFieldOffset(A1Bootstrap.class, "a6");
        offs[6] = UNSAFE.objectFieldOffset(A1Bootstrap.class, "a7");
        OFFSETS = offs;
        BASE_OFFSET = offs[0];

        boolean contiguous = true;
        for (int i = 0; i < 7; i++) {
            if (offs[i] != BASE_OFFSET + ((long) i << 2)) {
                contiguous = false;
                break;
            }
        }
        IS_CONTIGUOUS = contiguous;
    }

    public A1Bootstrap(int v1, int v2, int v3, int v4, int v5, int v6, int v7) {
        this.a1 = v1;
        this.a2 = v2;
        this.a3 = v3;
        this.a4 = v4;
        this.a5 = v5;
        this.a6 = v6;
        this.a7 = v7;
    }

    @ForceInline
    public int getStableOffset(int idx) {
        return UNSAFE.getInt(this, OFFSETS[idx]);
    }

    @ForceInline
    public int getLinearOffset(int idx) {
        return UNSAFE.getInt(this, BASE_OFFSET + ((long) idx << 2));
    }

    @ForceInline
    public int getSwitch(int idx) {
        switch (idx) {
            case 0: return a1;
            case 1: return a2;
            case 2: return a3;
            case 3: return a4;
            case 4: return a5;
            case 5: return a6;
            case 6: return a7;
            default: throw new IndexOutOfBoundsException(idx);
        }
    }

    public static long[] getOffsetsSnapshot() {
        return OFFSETS.clone();
    }

    public static boolean isLoadedByBootstrap() {
        return A1Bootstrap.class.getClassLoader() == null;
    }

    public static int getAddressSize() {
        return UNSAFE.addressSize();
    }

    public static int getIntArrayBaseOffset() {
        return Unsafe.ARRAY_INT_BASE_OFFSET;
    }

    public static int getIntArrayIndexScale() {
        return Unsafe.ARRAY_INT_INDEX_SCALE;
    }

    public static long objectFieldOffset(Class<?> cls, String name) {
        return UNSAFE.objectFieldOffset(cls, name);
    }

    public static int getIntUnsafe(Object obj, long offset) {
        return UNSAFE.getInt(obj, offset);
    }
}
