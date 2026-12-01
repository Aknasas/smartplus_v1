// backend/routes/anomalies.js
const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const authenticateToken = require('../middleware/auth');
const axios = require('axios');

// Get user's anomalies
router.get('/users/:userId/anomalies', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;
    const { resolved, limit = 50 } = req.query;

    let query = `
      SELECT anomaly_id, detected_at, metric_type, metric_value,
             expected_range_min, expected_range_max, severity, level, is_resolved, notes
      FROM anomalies
      WHERE patient_id = $1
    `;

    const params = [userId];
    let paramCounter = 2;

    if (resolved !== undefined) {
      query += ` AND is_resolved = $${paramCounter++}`;
      params.push(resolved === 'true');
    }

    query += ` ORDER BY detected_at DESC LIMIT $${paramCounter}`;
    params.push(parseInt(limit));

    const result = await pool.query(query, params);

    res.json({
      success: true,
      anomalies: result.rows,
      count: result.rows.length
    });
  } catch (err) {
    console.error('Get anomalies error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Receive an anomaly report from device or client and store it
router.post('/users/:userId/anomalies', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;
    const {
      metric_type,
      metric_value,
      expected_min = null,
      expected_max = null,
      severity = 'medium',
      level = 'Warning',
      notes = null
    } = req.body;

    if (!metric_type || metric_value === undefined) {
      return res.status(400).json({ error: 'metric_type and metric_value are required' });
    }

    const insertQuery = `
      INSERT INTO anomalies (patient_id, metric_type, metric_value, expected_range_min, expected_range_max, severity, level, notes)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING anomaly_id, detected_at
    `;

    const params = [userId, metric_type, metric_value, expected_min, expected_max, severity, level, notes];

    const result = await pool.query(insertQuery, params);

    // Enrich anomaly with model scoring if scoring server available
    let scoreResult = null;
    try {
      const scoringUrl = process.env.SCORING_URL || 'http://localhost:5001/score';
      const resp = await axios.post(scoringUrl, { metric_type, value: metric_value }, { timeout: 3000 });
      if (resp?.data) scoreResult = resp.data;
    } catch (e) {
      console.warn('Scoring server unavailable or error:', e.message || e);
    }

    // Optionally create an emergency_alert for high/critical anomalies
    if (severity === 'high' || severity === 'critical') {
      const alertQuery = `
        INSERT INTO emergency_alerts (patient_id, alert_type, severity, level, heart_rate, blood_oxygen, notes)
        VALUES ($1, 'anomaly', $2, $3, $4, $5, $6)
      `;
      const hr = metric_type === 'heart_rate' ? metric_value : null;
      const spo2 = metric_type === 'spo2' ? metric_value : null;
      await pool.query(alertQuery, [userId, severity, level, hr, spo2, notes]);
    }

    res.json({ success: true, anomaly: { id: result.rows[0].anomaly_id, detected_at: result.rows[0].detected_at }, score: scoreResult });
  } catch (err) {
    console.error('Post anomaly error:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;