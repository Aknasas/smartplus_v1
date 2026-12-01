ML tools for anomaly detection

- `train_isolation_forest.py` — minimal script to train an IsolationForest on historical readings.

- `train_keras_autoencoder.py` — recommended: trains a Keras/TensorFlow autoencoder on historical readings and saves model + scaler + threshold.
- (legacy) `train_isolation_forest.py` — minimal IsolationForest trainer (kept for reference).

Quick start:

1. Prepare CSV with columns: `patient_id, metric_type, value, time` (e.g. export from `health_metrics`).

2. Create a virtualenv and install dependencies (recommended):

```
python -m venv .venv
# Activate (Linux/macOS): source .venv/bin/activate
# Activate (Windows PowerShell): .\.venv\Scripts\Activate.ps1
# Activate (Windows CMD): .\.venv\Scripts\activate
pip install pandas scikit-learn joblib numpy tensorflow flask
```

3. Train Keras autoencoder:

```
python train_keras_autoencoder.py data.csv
```

Notes:

- Preferred stack: TensorFlow + Keras for model training and on-device conversion; `scikit-learn` for preprocessing utilities.
- After training, the Keras model, scaler, and metadata are saved to `backend/ml/keras_autoencoder/`.
- Use `backend/ml/score_server.py` to serve the model (or use the fallback rule-based scoring if model absent).
- On-device detection uses a simple rolling-window detector in `mobile/src/services/AnomalyDetector.ts` for low-latency alerts; convert trained Keras model to a mobile-friendly format (TFLite) when ready for client inference.

## Convert to TFLite

After training, convert the saved model to TFLite for mobile deployment:

```
pip install tensorflow
python convert_to_tflite.py
```

The TFLite file will be written to `backend/ml/keras_autoencoder/model.tflite`.

## Mobile integration

- Copy `model.tflite` into your mobile project's assets (e.g. `mobile/android/app/src/main/assets/models/model.tflite` for Android).
- Use a React Native TFLite runtime such as `tflite-react-native` or `@tensorflow/tfjs-react-native` to run inference on-device. An example helper is provided at `mobile/src/services/ModelScorer.ts` which attempts to load a TFLite runtime and falls back to the backend proxy route.

## Node proxy

Add a Node proxy to forward scoring requests to the Flask scoring server (useful for firewall/port restrictions). A proxy route is included at `backend/routes/ml.js`. Mount this route under `/api/ml` in your Express app.

## Scoring server

A small Flask scoring server is provided at `backend/ml/score_server.py` which will load
`isolation_forest.joblib` if present and expose a `POST /score` endpoint.

Examples:

```
# With metric_type fallback rules
curl -X POST http://localhost:5001/score -H 'Content-Type: application/json' -d '{"metric_type":"heart_rate","value":135}'

# With features (model required)
curl -X POST http://localhost:5001/score -H 'Content-Type: application/json' -d '{"features": [72, 98]}'
```

Run the server:

```
python -m venv .venv
# Activate venv (Windows): .\.venv\Scripts\activate
pip install flask joblib scikit-learn numpy
python backend/ml/score_server.py
```
