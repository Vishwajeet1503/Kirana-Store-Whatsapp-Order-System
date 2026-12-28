const Order = require("../models/Order");
const Payment = require("../models/Payment");
const { istRange } = require("./dateRange");
const { getKpis } = require("./analytics");
const { getDebtors } = require("./ledger");

async function buildDailySummary(dateStr) {
  const r = istRange(dateStr);
  if (!r) return null;
  const range = { $gte: r.start, $lt: r.end };
  const notCancelled = { $ne: "cancelled" };

  const k = await getKpis(dateStr, dateStr);

  const paidOrders = await Order.aggregate([
    { $match: { createdAt: range, status: notCancelled, paymentStatus: { $ne: "credit" } } },
    { $group: { _id: "$paymentMode", amount: { $sum: "$total" } } },
  ]);
  const pays = await Payment.aggregate([
    { $match: { createdAt: range, status: notCancelled } },
    { $group: { _id: "$mode", amount: { $sum: "$amount" } } },
  ]);
  const [credit] = await Order.aggregate([
    { $match: { createdAt: range, status: notCancelled, paymentStatus: "credit" } },
    { $group: { _id: null, amount: { $sum: "$total" } } },
  ]);

  const money = { cash: 0, upi: 0, other: 0 };
  for (const x of [...paidOrders, ...pays]) {
    const key = x._id === "cash" || x._id === "upi" ? x._id : "other";
    money[key] += x.amount;
  }
  const received = money.cash + money.upi + money.other;
  const debt = await getDebtors(3);

  const trend = k.vsPreviousPeriodPercent === null ? "n/a" : `${k.vsPreviousPeriodPercent}%`;
  const items = k.topItems.slice(0, 3).map((i) => `${i.item} (Rs ${i.revenue})`).join(", ") || "-";

  let msg = `🌙 Closing summary ${dateStr}\n`;
  msg += `Sales: Rs ${k.totalSales} (${trend} vs yesterday)\n`;
  msg += `Orders: ${k.orders}, avg Rs ${k.avgOrderValue}\n`;
  msg += `Top items: ${items}\n\n`;
  msg += `💵 Money received: Rs ${received}\n`;
  msg += `Cash ${money.cash} | UPI ${money.upi} | Unspecified ${money.other}\n`;
  msg += `📒 New udhar today: Rs ${credit?.amount || 0}\n`;
  msg += `Total udhar pending: Rs ${debt.totalOutstanding} (${debt.count} customer${debt.count === 1 ? "" : "s"})`;
  if (debt.top.length) msg += `\nTop: ${debt.top.map((d) => `${d.customer} Rs ${d.balance}`).join(", ")}`;
  if (k.dataQuality.ordersNeedingReview) msg += `\n⚠️ ${k.dataQuality.ordersNeedingReview} order(s) need review`;
  msg += `\n\nReply OK to receive tomorrow's summary.`;
  return msg;
}

module.exports = { buildDailySummary };