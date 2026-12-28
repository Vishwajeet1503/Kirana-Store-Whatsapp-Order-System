const { getDailySummary, getKpis } = require("./analytics");
const { todayIST } = require("./dateRange");
const { buildDailySummary } = require("./dailySummary");

function shiftDate(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00+05:30`);
  return new Date(d.getTime() + days * 86400000 + 5.5 * 3600000)
    .toISOString()
    .slice(0, 10);
}

function toIsoDate(word) {
  const w = (word || "today").toLowerCase();
  if (w === "today") return todayIST();
  if (w === "yesterday") return shiftDate(todayIST(), -1);
  const m = w.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

async function handleOwnerCommand(text) {
  const parts = text.trim().split(/\s+/);
  const cmd = parts[0].toLowerCase();

  if (cmd === "sales") {
    const date = toIsoDate(parts[1]);
    if (!date) return "Use: sales today | sales yesterday | sales DD-MM-YYYY";
    const s = await getDailySummary(date);
    if (!s) return "Invalid date. Use DD-MM-YYYY";
    let r = `📊 Sales ${date}\nTotal: Rs ${s.totalSales}\nOrders: ${s.orders}\nAvg order: Rs ${s.avgOrderValue}`;
    if (s.needsReview) r += `\n⚠️ ${s.needsReview} order(s) need review`;
    return r;
  }

  if (cmd === "report" && (parts[1] || "").toLowerCase() === "week") {
    const to = todayIST();
    const k = await getKpis(shiftDate(to, -6), to);
    const items = k.topItems.slice(0, 3).map((i) => `${i.item} (Rs ${i.revenue})`).join(", ") || "-";
    const custs = k.topCustomers.slice(0, 3).map((c) => `${c.customer} (Rs ${c.spend})`).join(", ") || "-";
    const trend = k.vsPreviousPeriodPercent === null ? "n/a" : `${k.vsPreviousPeriodPercent}%`;
    return `📈 Last 7 days\nTotal: Rs ${k.totalSales} (${trend} vs previous 7 days)\nOrders: ${k.orders}, avg Rs ${k.avgOrderValue}\nTop items: ${items}\nTop customers: ${custs}\nBest day: ${k.bestDay ? k.bestDay.date + " Rs " + k.bestDay.sales : "-"}\nNeeds review: ${k.dataQuality.ordersNeedingReview}`;
  }
    if (cmd === "summary") {
    const date = toIsoDate(parts[1]);
    if (!date) return "Use: summary | summary yesterday | summary DD-MM-YYYY";
    return await buildDailySummary(date);
  }

  return null; // not a command, treat as a normal order message
}

module.exports = { handleOwnerCommand };