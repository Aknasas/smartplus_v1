"""
Convert saved Keras model to TFLite format for on-device use.

Usage:
  python convert_to_tflite.py

Expects the Keras model saved under backend/ml/keras_autoencoder/model
and writes model.tflite to the same folder.
"""
import os
import tensorflow as tf


def main():
    base = os.path.dirname(__file__)
    model_dir = os.path.join(base, 'keras_autoencoder', 'model')
    out_tflite = os.path.join(base, 'keras_autoencoder', 'model.tflite')

    if not os.path.exists(model_dir):
        print('Saved Keras model not found at', model_dir)
        return

    converter = tf.lite.TFLiteConverter.from_saved_model(model_dir)
    tflite_model = converter.convert()

    with open(out_tflite, 'wb') as f:
        f.write(tflite_model)

    print('Wrote TFLite model to', out_tflite)


if __name__ == '__main__':
    main()
