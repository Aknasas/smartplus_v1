const express = require('express');
const router = express.Router();
const axios = require('axios');

// Proxy route: forward scoring requests to the Python scoring server
router.post('/score', async (req, res) => {
  try {
    const scoringUrl = process.env.SCORING_URL || 'http://localhost:5001/score';
    const resp = await axios.post(scoringUrl, req.body, { timeout: 5000 });
    res.json({ success: true, data: resp.data });
  } catch (err) {
    console.error('ML proxy error:', err.message || err);
    res.status(500).json({ success: false, error: err.message || String(err) });
  }
});

module.exports = router;
