// ModelScorer: attempts on-device TFLite inference via `tflite-react-native`.
// If TFLite is not available, falls back to remote scoring via the Node proxy.

import { Platform } from 'react-native';

const SCORING_PROXY = 'http://10.0.2.2:4100/api/ml/score'; // Android emulator -> backend localhost:4100

let Tflite: any;
try {
  // optional dependency: tflite-react-native
  // npm install tflite-react-native
  Tflite = require('tflite-react-native');
} catch (e) {
  Tflite = null;
}

export default class ModelScorer {
  private tflite: any;
  private modelLoaded = false;

  constructor() {
    if (Tflite) {
      this.tflite = new Tflite();
    }
  }

  async loadModel(localModelPath = 'models/model.tflite') {
    if (!this.tflite) return false;
    return new Promise((resolve) => {
      this.tflite.loadModel({ model: localModelPath }, (err: any, res: any) => {
        if (err) {
          console.warn('TFLite loadModel error', err);
          resolve(false);
        } else {
          this.modelLoaded = true;
          resolve(true);
        }
      });
    });
  }

  // Run inference on a numeric feature vector (array)
  async scoreFeatures(features: number[]) {
    if (this.tflite && this.modelLoaded) {
      return new Promise((resolve, reject) => {
        // tflite-react-native API varies; use runModelOnTensor if available
        if (this.tflite.runModelOnTensor) {
          const input = { tensor: { shape: [1, features.length], data: features } };
          this.tflite.runModelOnTensor(input, (err: any, res: any) => {
            if (err) return reject(err);
            resolve(res);
          });
        } else if (this.tflite.runModelOnInput) {
          this.tflite.runModelOnInput({ input: features }, (err: any, res: any) => {
            if (err) return reject(err);
            resolve(res);
          });
        } else {
          reject(new Error('Unsupported TFLite runtime API'));
        }
      });
    }

    // Fallback to proxy scoring
    try {
      const resp = await fetch(SCORING_PROXY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ features })
      });
      const json = await resp.json();
      return json.data || json;
    } catch (err) {
      throw err;
    }
  }

  // Score a single metric via proxy
  async scoreMetric(metric_type: string, value: number) {
    try {
      const resp = await fetch(SCORING_PROXY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metric_type, value })
      });
      const json = await resp.json();
      return json.data || json;
    } catch (err) {
      console.warn('Proxy scoring failed', err);
      return null;
    }
  }
}
