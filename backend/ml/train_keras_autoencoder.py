"""
Train a simple Keras autoencoder for anomaly detection on vitals.

Usage:
  pip install -r requirements.txt
  python train_keras_autoencoder.py data.csv

Input CSV should have columns: patient_id, metric_type, value, time
The script builds per-metric features, trains an autoencoder, saves model, scaler, and threshold.
"""
import sys
import os
import json
import numpy as np
import pandas as pd
import joblib
import tensorflow as tf
from sklearn.preprocessing import StandardScaler


def main(path):
    df = pd.read_csv(path)
    df = df[['patient_id', 'metric_type', 'value']].dropna()

    # Pivot so each metric_type is a feature column
    pivot = df.pivot_table(index=df.index, columns='metric_type', values='value')
    X = pivot.fillna(method='ffill').fillna(0)

    feature_names = list(X.columns)
    Xv = X.values.astype('float32')

    scaler = StandardScaler()
    Xs = scaler.fit_transform(Xv)

    input_dim = Xs.shape[1]

    # Simple dense autoencoder
    inputs = tf.keras.Input(shape=(input_dim,))
    encoded = tf.keras.layers.Dense(max(4, input_dim // 2), activation='relu')(inputs)
    encoded = tf.keras.layers.Dense(2, activation='relu')(encoded)
    decoded = tf.keras.layers.Dense(max(4, input_dim // 2), activation='relu')(encoded)
    outputs = tf.keras.layers.Dense(input_dim, activation='linear')(decoded)

    autoencoder = tf.keras.Model(inputs, outputs)
    autoencoder.compile(optimizer='adam', loss='mse')

    autoencoder.fit(Xs, Xs, epochs=50, batch_size=32, validation_split=0.1, verbose=2)

    # Reconstruction error threshold
    recon = autoencoder.predict(Xs)
    mse = np.mean(np.power(Xs - recon, 2), axis=1)
    threshold = float(np.percentile(mse, 97.5))

    out_dir = os.path.join(os.path.dirname(__file__), 'keras_autoencoder')
    if not os.path.exists(out_dir):
        os.makedirs(out_dir)

    # Save model, scaler, and metadata
    model_path = os.path.join(out_dir, 'model')
    autoencoder.save(model_path)
    joblib.dump(scaler, os.path.join(out_dir, 'scaler.joblib'))
    with open(os.path.join(out_dir, 'metadata.json'), 'w') as f:
        json.dump({'features': feature_names, 'threshold': threshold}, f)

    print('Saved Keras autoencoder to', model_path)
    print('Saved scaler and metadata to', out_dir)
    print('Threshold (97.5 percentile):', threshold)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('Usage: python train_keras_autoencoder.py path/to/data.csv')
        sys.exit(1)
    main(sys.argv[1])
