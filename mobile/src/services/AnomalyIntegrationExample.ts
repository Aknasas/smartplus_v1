import RollingDetector, { Reading } from './AnomalyDetector';

// Example: integrate with your BLE or health pipeline
const detector = new RollingDetector(30);

detector.onAnomaly(async (a) => {
  console.log('Anomaly detected', a);
  // POST to backend endpoint to store anomaly and optionally trigger alerts
  try {
    await fetch(`http://localhost:3000/api/users/${a.patientId}/anomalies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        metric_type: a.metricType,
        metric_value: a.value,
        expected_min: a.expectedRange?.min,
        expected_max: a.expectedRange?.max,
        severity: a.severity,
        level: a.severity === 'critical' ? 'Critical' : 'Warning',
        notes: a.reason
      })
    });
  } catch (err) {
    console.warn('Failed to report anomaly', err);
  }
});

// Call this function from where you receive streaming data
export function handleIncomingReading(reading: Reading) {
  detector.process(reading);
}

export default { handleIncomingReading };
