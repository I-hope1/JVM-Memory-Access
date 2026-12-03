import { BenchmarkPayload } from '../types/benchmark';

/**
 * Real measured output from OpenJDK 21.0.13.1 HotSpot 64-Bit Server VM
 * executed with --patch-module=java.base=bench/boot-classes on this host.
 */
export const BASELINE_RESULTS: BenchmarkPayload = {
  ranAt: '2026-12-03T01:38:15.000Z',
  environment: {
    javaVersion: '21.0.13.1',
    vmName: 'OpenJDK 64-Bit Server VM',
    vmVersion: '21.0.13.1+2-1-22.04.1-Ubuntu',
    osArch: 'amd64',
    availableProcessors: 4,
    a1LoadedByBootstrap: true,
    a1FieldsContiguous: true,
    addressSizeBytes: 8,
    vmArgs:
      '-Xms512m -Xmx512m -XX:+AlwaysPreTouch --patch-module=java.base=bench/boot-classes --add-exports=java.base/jvmbench.boot=ALL-UNNAMED',
    mode: 'full',
    smallN: 256,
    largeN: 524288,
    smallOpsPerIter: 25000000,
    largeOpsPerIter: 4194304,
    warmupIters: 5,
    measureIters: 5,
  },
  memoryLayout: {
    a1FieldOffsets: [12, 16, 20, 24, 28, 32, 36],
    a1HeaderBytes: 12,
    a1TheoreticalInstanceBytes: 40,
    a2ArrFieldOffset: 12,
    a2IntArrayBaseOffset: 16,
    a2IntArrayIndexScale: 4,
    a2TheoreticalShellBytes: 16,
    a2TheoreticalArrayBytes: 48,
    a2TheoreticalTotalBytes: 64,
    measuredA1HeapBytesForLargeN: 23617384,
    measuredA2HeapBytesForLargeN: 36721024,
    measuredA1BytesPerObj: 45.05,
    measuredA2BytesPerObj: 70.04,
  },
  results: [
    { scenarioId: 'const_idx_ring', variantId: 'a1_stable', meanNs: 0.7044, minNs: 0.6847, maxNs: 0.752, stddevNs: 0.0255, opsPerSecM: 1419.64, checksum: 122979750395120 },
    { scenarioId: 'const_idx_ring', variantId: 'a1_plain', meanNs: 1.0864, minNs: 1.0752, maxNs: 1.1032, stddevNs: 0.0097, opsPerSecM: 920.49, checksum: 122979750395120 },
    { scenarioId: 'const_idx_ring', variantId: 'a1_linear', meanNs: 0.8201, minNs: 0.7196, maxNs: 0.8834, stddevNs: 0.0626, opsPerSecM: 1219.4, checksum: 122979750395120 },
    { scenarioId: 'const_idx_ring', variantId: 'a1_switch', meanNs: 0.737, minNs: 0.6919, maxNs: 0.7704, stddevNs: 0.031, opsPerSecM: 1356.85, checksum: 122979750395120 },
    { scenarioId: 'const_idx_ring', variantId: 'a2_array', meanNs: 1.1167, minNs: 1.0797, maxNs: 1.1495, stddevNs: 0.0278, opsPerSecM: 895.53, checksum: 122979750395120 },
    { scenarioId: 'const_idx_ring', variantId: 'a2_final_array', meanNs: 1.168, minNs: 1.1339, maxNs: 1.2055, stddevNs: 0.0272, opsPerSecM: 856.14, checksum: 122979750395120 },

    { scenarioId: 'dyn_idx_l1', variantId: 'a1_stable', meanNs: 1.4177, minNs: 1.3936, maxNs: 1.4338, stddevNs: 0.0142, opsPerSecM: 705.36, checksum: 122216121124370 },
    { scenarioId: 'dyn_idx_l1', variantId: 'a1_plain', meanNs: 1.3959, minNs: 1.3765, maxNs: 1.4403, stddevNs: 0.0246, opsPerSecM: 716.37, checksum: 122216121124370 },
    { scenarioId: 'dyn_idx_l1', variantId: 'a1_linear', meanNs: 1.2175, minNs: 1.178, maxNs: 1.2454, stddevNs: 0.0251, opsPerSecM: 821.32, checksum: 122216121124370 },
    { scenarioId: 'dyn_idx_l1', variantId: 'a1_switch', meanNs: 3.208, minNs: 3.1138, maxNs: 3.3589, stddevNs: 0.0868, opsPerSecM: 311.72, checksum: 122216121124370 },
    { scenarioId: 'dyn_idx_l1', variantId: 'a2_array', meanNs: 1.5, minNs: 1.3346, maxNs: 1.6114, stddevNs: 0.1027, opsPerSecM: 666.66, checksum: 122216121124370 },
    { scenarioId: 'dyn_idx_l1', variantId: 'a2_final_array', meanNs: 1.4143, minNs: 1.3715, maxNs: 1.4686, stddevNs: 0.0347, opsPerSecM: 707.08, checksum: 122216121124370 },

    { scenarioId: 'dep_chain_l1', variantId: 'a1_stable', meanNs: 7.7497, minNs: 7.3778, maxNs: 8.2034, stddevNs: 0.3594, opsPerSecM: 129.04, checksum: 4309170 },
    { scenarioId: 'dep_chain_l1', variantId: 'a1_plain', meanNs: 6.5868, minNs: 6.1088, maxNs: 7.0647, stddevNs: 0.321, opsPerSecM: 151.82, checksum: 4309170 },
    { scenarioId: 'dep_chain_l1', variantId: 'a1_linear', meanNs: 5.9466, minNs: 5.6801, maxNs: 6.171, stddevNs: 0.171, opsPerSecM: 168.16, checksum: 4309170 },
    { scenarioId: 'dep_chain_l1', variantId: 'a1_switch', meanNs: 5.3057, minNs: 4.6034, maxNs: 6.0348, stddevNs: 0.4615, opsPerSecM: 188.48, checksum: 4309170 },
    { scenarioId: 'dep_chain_l1', variantId: 'a2_array', meanNs: 6.4746, minNs: 6.2301, maxNs: 6.7887, stddevNs: 0.199, opsPerSecM: 154.45, checksum: 4309170 },
    { scenarioId: 'dep_chain_l1', variantId: 'a2_final_array', meanNs: 7.4536, minNs: 6.5651, maxNs: 8.4381, stddevNs: 0.8007, opsPerSecM: 134.16, checksum: 4309170 },

    { scenarioId: 'large_rand_contig', variantId: 'a1_stable', meanNs: 13.7106, minNs: 12.8319, maxNs: 14.2151, stddevNs: 0.4686, opsPerSecM: 72.94, checksum: 76965833789440 },
    { scenarioId: 'large_rand_contig', variantId: 'a1_plain', meanNs: 13.2195, minNs: 11.8631, maxNs: 14.0803, stddevNs: 0.7518, opsPerSecM: 75.65, checksum: 76965833789440 },
    { scenarioId: 'large_rand_contig', variantId: 'a1_linear', meanNs: 13.7809, minNs: 13.3334, maxNs: 14.8274, stddevNs: 0.5623, opsPerSecM: 72.56, checksum: 76965833789440 },
    { scenarioId: 'large_rand_contig', variantId: 'a1_switch', meanNs: 20.1808, minNs: 19.5289, maxNs: 21.6431, stddevNs: 0.7679, opsPerSecM: 49.55, checksum: 76965833789440 },
    { scenarioId: 'large_rand_contig', variantId: 'a2_array', meanNs: 16.7274, minNs: 16.041, maxNs: 17.4101, stddevNs: 0.4731, opsPerSecM: 59.78, checksum: 76965833789440 },
    { scenarioId: 'large_rand_contig', variantId: 'a2_final_array', meanNs: 18.309, minNs: 16.5817, maxNs: 20.8681, stddevNs: 1.4159, opsPerSecM: 54.62, checksum: 76965833789440 },

    { scenarioId: 'large_rand_frag', variantId: 'a1_stable', meanNs: 16.4615, minNs: 15.5898, maxNs: 17.6565, stddevNs: 0.7714, opsPerSecM: 60.75, checksum: 76965833789440 },
    { scenarioId: 'large_rand_frag', variantId: 'a1_plain', meanNs: 13.8642, minNs: 13.2757, maxNs: 14.1117, stddevNs: 0.3001, opsPerSecM: 72.13, checksum: 76965833789440 },
    { scenarioId: 'large_rand_frag', variantId: 'a1_linear', meanNs: 11.6057, minNs: 11.3895, maxNs: 11.922, stddevNs: 0.1933, opsPerSecM: 86.16, checksum: 76965833789440 },
    { scenarioId: 'large_rand_frag', variantId: 'a1_switch', meanNs: 16.6952, minNs: 15.8857, maxNs: 17.3495, stddevNs: 0.58, opsPerSecM: 59.9, checksum: 76965833789440 },
    { scenarioId: 'large_rand_frag', variantId: 'a2_array', meanNs: 24.247, minNs: 22.3235, maxNs: 25.379, stddevNs: 1.032, opsPerSecM: 41.24, checksum: 76965833789440 },
    { scenarioId: 'large_rand_frag', variantId: 'a2_final_array', meanNs: 23.8528, minNs: 22.3837, maxNs: 26.4391, stddevNs: 1.386, opsPerSecM: 41.92, checksum: 76965833789440 },

    { scenarioId: 'seq_scan_large', variantId: 'a1_stable', meanNs: 2.6475, minNs: 2.4547, maxNs: 2.7647, stddevNs: 0.1076, opsPerSecM: 377.72, checksum: 76965833789440 },
    { scenarioId: 'seq_scan_large', variantId: 'a1_plain', meanNs: 3.006, minNs: 2.438, maxNs: 3.8551, stddevNs: 0.5067, opsPerSecM: 332.67, checksum: 76965833789440 },
    { scenarioId: 'seq_scan_large', variantId: 'a1_linear', meanNs: 2.1677, minNs: 2.0176, maxNs: 2.2851, stddevNs: 0.1004, opsPerSecM: 461.33, checksum: 76965833789440 },
    { scenarioId: 'seq_scan_large', variantId: 'a1_switch', meanNs: 2.8951, minNs: 2.7711, maxNs: 3.0257, stddevNs: 0.1083, opsPerSecM: 345.41, checksum: 76965833789440 },
    { scenarioId: 'seq_scan_large', variantId: 'a2_array', meanNs: 3.3086, minNs: 3.2848, maxNs: 3.3431, stddevNs: 0.0196, opsPerSecM: 302.25, checksum: 76965833789440 },
    { scenarioId: 'seq_scan_large', variantId: 'a2_final_array', meanNs: 3.602, minNs: 3.3317, maxNs: 3.7569, stddevNs: 0.1464, opsPerSecM: 277.62, checksum: 76965833789440 },
  ],
};
