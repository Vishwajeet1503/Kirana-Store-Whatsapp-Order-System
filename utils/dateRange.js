// India has no daylight saving, so a fixed +05:30 offset is safe.
const DAY_MS = 24 * 60 * 60 * 1000;

function todayIST() {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// "2026-12-08" -> { start, end } as real UTC Dates covering that IST day
function istRange(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const start = new Date(`${dateStr}T00:00:00+05:30`);
  if (isNaN(start)) return null;
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

module.exports = { todayIST, istRange };
