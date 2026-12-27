const Order = require("../models/Order");
const Payment = require("../models/Payment");

// Returns Map: lowercase customer -> { credit, paid, balance }
// balance > 0 means the customer owes money; < 0 means advance paid.
async function getAllBalances() {
  const credit = await Order.aggregate([
    { $match: { paymentStatus: "credit", status: { $ne: "cancelled" } } },
    { $group: { _id: { $toLower: "$customer" }, credit: { $sum: "$total" } } },
  ]);
  const pays = await Payment.aggregate([
    { $match: { status: { $ne: "cancelled" } } },
    { $group: { _id: { $toLower: "$customer" }, paid: { $sum: "$amount" } } },
  ]);

  const map = new Map();
  for (const c of credit) map.set(c._id, { credit: c.credit, paid: 0 });
  for (const p of pays) {
    const e = map.get(p._id) || { credit: 0, paid: 0 };
    e.paid = p.paid;
    map.set(p._id, e);
  }
  for (const e of map.values()) e.balance = e.credit - e.paid;
  return map;
}

async function getBalance(name) {
  const map = await getAllBalances();
  return map.get(name.trim().toLowerCase()) || { credit: 0, paid: 0, balance: 0 };
}

async function getDebtors(limit = 5) {
  const map = await getAllBalances();
  const rows = [...map.entries()]
    .filter(([, v]) => v.balance > 0)
    .map(([customer, v]) => ({ customer, ...v }))
    .sort((a, b) => b.balance - a.balance);
  return {
    totalOutstanding: rows.reduce((s, r) => s + r.balance, 0),
    count: rows.length,
    top: rows.slice(0, limit),
  };
}

module.exports = { getBalance, getDebtors };