const Order = require("../models/Order");
const Audit = require("../models/Audit");

const WEEK_MS = 7 * 86400000;

// Find recent active orders for a customer (newest first)
async function findOrders(customer) {
  const safe = customer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Order.find({
    customer: { $regex: `^${safe}$`, $options: "i" },
    status: { $ne: "cancelled" },
    createdAt: { $gte: new Date(Date.now() - WEEK_MS) },
  })
    .sort({ createdAt: -1 })
    .limit(5);
}

// Set the amount of one item (or the only item) and recalc total
async function applyEditAmount(orderId, itemName, newAmount, by) {
  const order = await Order.findById(orderId);
  if (!order || order.status === "cancelled") return null;

  const before = { items: order.items.toObject(), total: order.total };

  let item;
  if (itemName) {
    item = order.items.find((i) => i.name.toLowerCase() === itemName.toLowerCase());
  } else if (order.items.length === 1) {
    item = order.items[0];
  }
  if (!item) return null;

  item.amount = Number(newAmount);
  order.total = order.items.reduce((s, i) => s + i.amount, 0);
  order.needsReview = order.items.some((i) => !i.amount);
  await order.save();

  await Audit.create({
    orderId, action: "edit_amount", before,
    after: { items: order.items.toObject(), total: order.total }, by,
  });
  return order;
}

// Soft delete: mark cancelled, never remove
async function applyCancel(orderId, by) {
  const order = await Order.findById(orderId);
  if (!order || order.status === "cancelled") return null;

  const before = { status: order.status, total: order.total };
  order.status = "cancelled";
  await order.save();

  await Audit.create({ orderId, action: "cancel", before, after: { status: "cancelled" }, by });
  return order;
}

module.exports = { findOrders, applyEditAmount, applyCancel };
