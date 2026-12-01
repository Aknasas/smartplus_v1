"""
Scoring server supporting Keras autoencoder (preferred) and fallback rules.

POST /score accepts either:
- {"features": [...]}  -> returns reconstruction error and anomaly flag (requires trained Keras model)
- {"metric_type":"heart_rate","value":135} -> uses Keras model if available, else simple rules

Run:
  pip install flask tensorflow numpy scikit-learn joblib
  python score_server.py
"""
from flask import Flask, request, jsonify
import os
import json
import numpy as np

app = Flask(__name__)

BASE_DIR = os.path.dirname(__file__)
KERAS_DIR = os.path.join(BASE_DIR, 'keras_autoencoder')
MODEL = None
SCALER = None
METADATA = None

if os.path.exists(KERAS_DIR):
    try:
        import tensorflow as tf
        MODEL = tf.keras.models.load_model(os.path.join(KERAS_DIR, 'model'))
        import joblib
        SCALER = joblib.load(os.path.join(KERAS_DIR, 'scaler.joblib'))
        with open(os.path.join(KERAS_DIR, 'metadata.json'), 'r') as f:
            METADATA = json.load(f)
        print('Loaded Keras model and metadata from', KERAS_DIR)
    except Exception as e:
        print('Failed to load Keras model:', e)


@app.route('/score', methods=['POST'])
def score():
    data = request.get_json() or {}

    # If a features vector provided and model available
    if 'features' in data and MODEL is not None and SCALER is not None:
        X = np.array(data['features'], dtype=float)
        if X.ndim == 1:
            X = X.reshape(1, -1)
        Xs = SCALER.transform(X)
        recon = MODEL.predict(Xs)
        mse = np.mean(np.power(Xs - recon, 2), axis=1)
        threshold = METADATA.get('threshold') if METADATA else None
        is_anomaly = bool(mse[0] > threshold) if threshold is not None else None
        return jsonify({'success': True, 'mse': float(mse[0]), 'is_anomaly': is_anomaly})

    # If metric_type + value provided, try to use model if available, else use rules
    metric_type = data.get('metric_type')
    value = data.get('value')
    if metric_type and value is not None:
        try:
            v = float(value)
        except Exception:
            return jsonify({'success': False, 'error': 'value must be numeric'}), 400

        # Use Keras model if possible (construct feature vector with only this metric)
        if MODEL is not None and SCALER is not None and METADATA is not None:
            features = METADATA.get('features', [])
            vec = np.zeros((1, len(features)), dtype=float)
            if metric_type in features:
                idx = features.index(metric_type)
                vec[0, idx] = v
            else:
                # unknown metric, return error
                return jsonify({'success': False, 'error': 'metric_type not in trained features'}), 400

            Xs = SCALER.transform(vec)
            recon = MODEL.predict(Xs)
            mse = np.mean(np.power(Xs - recon, 2), axis=1)
            threshold = METADATA.get('threshold')
            is_anomaly = bool(mse[0] > threshold)
            return jsonify({'success': True, 'mse': float(mse[0]), 'is_anomaly': is_anomaly})

        # Fallback simple rules
        if metric_type == 'heart_rate':
            is_anomaly = v < 50 or v > 120
            return jsonify({'success': True, 'is_anomaly': is_anomaly, 'mse': None})
        if metric_type == 'spo2':
            is_anomaly = v < 95
            return jsonify({'success': True, 'is_anomaly': is_anomaly, 'mse': None})

    return jsonify({'success': False, 'error': 'invalid input or model not available'}), 400


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5001)
