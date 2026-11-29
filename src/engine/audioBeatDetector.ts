export function extractWaveformPeaks(samples: Float32Array, buckets = 80): number[] {
  if (samples.length === 0 || buckets <= 0) {
    return Array.from({ length: Math.max(1, buckets) }, () => 0);
  }
  const blockSize = Math.max(1, Math.floor(samples.length / buckets));
  const peaks: number[] = [];
  let globalMax = 0.001;

  for (let i = 0; i < buckets; i++) {
    const start = i * blockSize;
    const end = Math.min(samples.length, start + blockSize);
    let maxAmp = 0;
    for (let j = start; j < end; j++) {
      const a = Math.abs(samples[j]);
      if (a > maxAmp) maxAmp = a;
    }
    if (maxAmp > globalMax) globalMax = maxAmp;
    peaks.push(maxAmp);
  }

  return peaks.map((p) => Number((p / globalMax).toFixed(3)));
}

/**
 * Energy-flux onset detector that outputs beat timestamps (in seconds).
 */
export function detectBeatTimes(
  samples: Float32Array,
  sampleRate: number,
  sensitivity = 1.45,
  minGapSeconds = 0.28
): number[] {
  if (samples.length === 0 || sampleRate <= 0) return [];
  const windowSize = Math.max(256, Math.floor(sampleRate * 0.04)); // 40ms frames
  const energies: number[] = [];

  for (let i = 0; i < samples.length; i += windowSize) {
    let sum = 0;
    const end = Math.min(samples.length, i + windowSize);
    for (let j = i; j < end; j++) {
      sum += samples[j] * samples[j];
    }
    energies.push(Math.sqrt(sum / Math.max(1, end - i)));
  }

  const beats: number[] = [];
  const historyFrames = 12;
  let lastBeatTime = -minGapSeconds;

  for (let i = 1; i < energies.length; i++) {
    const startHist = Math.max(0, i - historyFrames);
    let avg = 0;
    for (let h = startHist; h < i; h++) avg += energies[h];
    avg /= Math.max(1, i - startHist);

    const timeSec = (i * windowSize) / sampleRate;
    if (
      energies[i] > 0.04 &&
      energies[i] > avg * sensitivity &&
      energies[i] >= energies[i - 1] &&
      timeSec - lastBeatTime >= minGapSeconds
    ) {
      beats.push(Number(timeSec.toFixed(3)));
      lastBeatTime = timeSec;
    }
  }

  return beats;
}
