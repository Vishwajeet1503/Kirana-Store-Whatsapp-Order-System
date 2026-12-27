const express = require("express");
const { getDailySummary, getKpis } = require("../utils/analytics");
const { todayIST } = require("../utils/dateRange");

const router = express.Router();

// Simple API key protection
router.use((req, res, next) => {
  if (req.get("x-api-key") !== process.env.API_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
});

// GET /api/sales?date=2026-12-05   (date optional, defaults to today IST)
router.get("/sales", async (req, res) => {
  try {
    const date = req.query.date || todayIST();
    const summary = await getDailySummary(date);
    if (!summary) return res.status(400).json({ error: "Use date=YYYY-MM-DD" });
    res.json(summary);
  } catch (err) {
    console.error("API error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /api/kpis?from=2026-12-01&to=2026-12-07  (both optional, default today)
router.get("/kpis", async (req, res) => {
  try {
    const to = req.query.to || todayIST();
    const from = req.query.from || to;
    const kpis = await getKpis(from, to);
    if (!kpis) return res.status(400).json({ error: "Use from/to=YYYY-MM-DD, from <= to" });
    res.json(kpis);
  } catch (err) {
    console.error("API error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;