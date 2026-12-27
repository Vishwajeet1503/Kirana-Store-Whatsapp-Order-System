const Order = require("../models/Order");
const { istRange } = require("./dateRange");

async function getDailySummary(dateStr) {
  const range = istRange(dateStr);
  if (!range) return null;

  const [r] = await Order.aggregate([
    {
      $match: {
        createdAt: { $gte: range.start, $lt: range.end },
        status: { $ne: "cancelled" },
      },
    },
    {
      $group: {
        _id: null,
        totalSales: { $sum: "$total" },
        orders: { $sum: 1 },
        needsReview: { $sum: { $cond: ["$needsReview", 1, 0] } },
      },
    },
  ]);

  const orders = r?.orders || 0;
  const totalSales = r?.totalSales || 0;
  return {
    date: dateStr,
    totalSales,
    orders,
    avgOrderValue: orders ? Math.round(totalSales / orders) : 0,
    needsReview: r?.needsReview || 0,
  };
}

function runFacet(start, end) {
  const match = { createdAt: { $gte: start, $lt: end }, status: { $ne: "cancelled" } };
  return Order.aggregate([
    { $match: match },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalSales: { $sum: "$total" },
              orders: { $sum: 1 },
              needsReview: { $sum: { $cond: ["$needsReview", 1, 0] } },
            },
          },
        ],
        topItems: [
          { $unwind: "$items" },
          {
            $group: {
              _id: { $toLower: "$items.name" },
              revenue: { $sum: "$items.amount" },
              count: { $sum: 1 },
            },
          },
          { $sort: { revenue: -1 } },
          { $limit: 5 },
        ],
        topCustomers: [
          {
            $group: {
              _id: { $toLower: "$customer" },
              spend: { $sum: "$total" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { spend: -1 } },
          { $limit: 5 },
        ],
        byEmployee: [
          { $group: { _id: "$sender", sales: { $sum: "$total" }, orders: { $sum: 1 } } },
          { $sort: { sales: -1 } },
        ],
        daily: [
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "+05:30" } },
              sales: { $sum: "$total" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]).then((r) => r[0]);
}

async function getKpis(fromStr, toStr) {
  const a = istRange(fromStr);
  const b = istRange(toStr);
  if (!a || !b || b.start < a.start) return null;

  const start = a.start;
  const end = b.end;
  const length = end - start;

  const cur = await runFacet(start, end);
  const prev = await runFacet(new Date(start - length), start);

  const s = cur.summary[0] || { totalSales: 0, orders: 0, needsReview: 0 };
  const prevSales = prev.summary[0]?.totalSales || 0;
  const change = prevSales
    ? Math.round(((s.totalSales - prevSales) / prevSales) * 100)
    : null;

  const daily = cur.daily;
  const best = daily.length ? daily.reduce((x, y) => (y.sales > x.sales ? y : x)) : null;
  const worst = daily.length ? daily.reduce((x, y) => (y.sales < x.sales ? y : x)) : null;

  return {
    from: fromStr,
    to: toStr,
    totalSales: s.totalSales,
    vsPreviousPeriodPercent: change,
    orders: s.orders,
    avgOrderValue: s.orders ? Math.round(s.totalSales / s.orders) : 0,
    topItems: cur.topItems.map((i) => ({ item: i._id, revenue: i.revenue, count: i.count })),
    topCustomers: cur.topCustomers.map((c) => ({ customer: c._id, spend: c.spend, orders: c.orders })),
    byEmployee: cur.byEmployee.map((e) => ({ sender: e._id, sales: e.sales, orders: e.orders })),
    daily: daily.map((d) => ({ date: d._id, sales: d.sales, orders: d.orders })),
    bestDay: best && { date: best._id, sales: best.sales },
    worstDay: worst && { date: worst._id, sales: worst.sales },
    dataQuality: { ordersNeedingReview: s.needsReview },
  };
}

async function getCustomerTotal(name, fromStr, toStr) {
  const a = istRange(fromStr);
  const b = istRange(toStr);
  if (!a || !b || b.start < a.start) return null;

  const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const [r] = await Order.aggregate([
    {
      $match: {
        customer: { $regex: `^${safe}$`, $options: "i" },
        createdAt: { $gte: a.start, $lt: b.end },
        status: { $ne: "cancelled" },
      },
    },
    { $group: { _id: null, spend: { $sum: "$total" }, orders: { $sum: 1 } } },
  ]);
  return { spend: r?.spend || 0, orders: r?.orders || 0 };
}

module.exports = { getDailySummary, getKpis, getCustomerTotal };
