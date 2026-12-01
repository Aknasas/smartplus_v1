// Simple rolling-window anomaly detector for heart rate and SpO2
// Exports a Detector class that ingests readings and emits anomaly events

type MetricType = 'heart_rate' | 'spo2' | string;

export type Reading = {
  patientId?: string;
  metricType: MetricType;
  value: number;
  timestamp?: number;
};

export type Anomaly = {
  patientId?: string;
  metricType: MetricType;
  value: number;
  detectedAt: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  reason?: string;
  expectedRange?: { min?: number; max?: number };
};

export class RollingDetector {
  private windowSize: number;
  private data: Map<string, number[]>; // metricType -> values
  private callback?: (a: Anomaly) => void;
  private thresholds: { [k: string]: { z: number; min?: number; max?: number } };

  constructor(windowSize = 30) {
    this.windowSize = windowSize;
    this.data = new Map();
    // default thresholds: z-score threshold, optional hard min/max
    this.thresholds = {
      heart_rate: { z: 3, min: 40, max: 180 },
      spo2: { z: 3, min: 80, max: 100 }
    };
  }

  onAnomaly(cb: (a: Anomaly) => void) {
    this.callback = cb;
  }

  setThreshold(metricType: string, opts: { z?: number; min?: number; max?: number }) {
    this.thresholds[metricType] = { ...(this.thresholds[metricType] || {}), ...opts } as any;
  }

  process(reading: Reading) {
    const key = reading.metricType;
    const arr = this.data.get(key) || [];
    arr.push(reading.value);
    if (arr.length > this.windowSize) arr.shift();
    this.data.set(key, arr);

    const anomaly = this.checkAnomaly(reading, arr);
    if (anomaly && this.callback) this.callback(anomaly);
    return anomaly;
  }

  private checkAnomaly(reading: Reading, window: number[]): Anomaly | null {
    const ts = Date.now();
    const cfg = this.thresholds[reading.metricType] || { z: 3 };
    if (window.length < Math.max(5, Math.floor(this.windowSize / 3))) return null; // not enough data

    const mean = window.reduce((s, v) => s + v, 0) / window.length;
    const variance = window.reduce((s, v) => s + (v - mean) * (v - mean), 0) / window.length;
    const std = Math.sqrt(variance || 0.0001);
    const z = Math.abs((reading.value - mean) / std);

    // Hard bounds check
    if ((cfg.min !== undefined && reading.value < cfg.min) || (cfg.max !== undefined && reading.value > cfg.max)) {
      const sev = reading.metricType === 'spo2' && reading.value < 90 ? 'high' : 'medium';
      return {
        patientId: reading.patientId,
        metricType: reading.metricType,
        value: reading.value,
        detectedAt: ts,
        severity: sev as any,
        reason: 'hard_bound',
        expectedRange: { min: cfg.min, max: cfg.max }
      };
    }

    if (z >= (cfg.z || 3)) {
      // severity by z
      const sev = z > 6 ? 'critical' : z > 4 ? 'high' : 'medium';
      return {
        patientId: reading.patientId,
        metricType: reading.metricType,
        value: reading.value,
        detectedAt: ts,
        severity: sev as any,
        reason: `z_score:${z.toFixed(2)}`,
        expectedRange: { min: mean - 2 * std, max: mean + 2 * std }
      };
    }

    return null;
  }
}

export default RollingDetector;
