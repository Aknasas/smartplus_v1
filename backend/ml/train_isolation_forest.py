"""
Train an IsolationForest on historical heart-rate and spo2 readings.
Produces a joblib model file that can be used for server-side scoring.

Usage:
  pip install -r requirements.txt
  python train_isolation_forest.py data.csv

Input CSV should have columns: patient_id, metric_type, value, time
"""
import sys
import pandas as pd
from sklearn.ensemble import IsolationForest
import joblib

def main(path):
    df = pd.read_csv(path)
    # Keep only numeric metric values and pivot by metric_type
    df = df[['patient_id', 'metric_type', 'value']].dropna()
    # Simple feature: recent value; for a production model you'd aggregate windows
    X = df.pivot_table(index=df.index, columns='metric_type', values='value').fillna(method='ffill').fillna(0)

    clf = IsolationForest(n_estimators=100, contamination=0.01, random_state=42)
    clf.fit(X)

    out_path = 'backend/ml/isolation_forest.joblib'
    joblib.dump(clf, out_path)
    print('Saved model to', out_path)

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('Usage: python train_isolation_forest.py path/to/data.csv')
        sys.exit(1)
    main(sys.argv[1])
