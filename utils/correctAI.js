const { geminiJson } = require("./askGemini");
const { findOrders, applyEditAmount, applyCancel } = require("./corrections");

const pending = new Map(); // ownerNumber -> { action, orderId, itemName, newAmount, expires }
const TTL = 10 * 60 * 1000;

const SYSTEM = `You convert a shop owner's correction message (English, Hindi or Hinglish) into JSON.
Return ONLY JSON: {"intent":"edit_amount|cancel|unknown","customer":"string or null","item":"string or null","amount":number or null}
- edit_amount: owner says an item's price/amount was wrong. Set customer, item (if named), and the NEW correct amount.
- cancel: owner wants a customer's order cancelled/deleted. Set customer.
- unknown: anything else, or if unsure.
Never invent values. If the new amount is not stated, use null.`;

function looksLikeCorrection(text) {
  return /\b(correct|correction|wrong|galat|not|nahi|cancel|delete|remove|change|fix|update|hai)\b/i.test(text) &&
    !/\?/.test(text);
}

function isYes(t) { return /^(yes|y|haan|ha|ok|confirm)$/i.test(t.trim()); }
function isNo(t) { return /^(no|n|nahi|cancel it|stop)$/i.test(t.trim()); }

async function handleCorrectionFlow(owner, text) {
  const p = pending.get(owner);

  // 1) Reply to an existing proposal
  if (p && p.expires > Date.now()) {
    if (isYes(text)) {
      pending.delete(owner);
      const res = p.action === "cancel"
        ? await applyCancel(p.orderId, owner)
        : await applyEditAmount(p.orderId, p.itemName, p.newAmount, owner);
      return res ? "✅ Done. The change is saved (audit log kept)." : "Could not apply the change. The order may have changed.";
    }
    if (isNo(text)) {
      pending.delete(owner);
      return "Okay, no changes made.";
    }
  } else if (p) {
    pending.delete(owner);
  }

  // 2) New correction request
  if (!looksLikeCorrection(text)) return null;

  let q;
  try {
    q = await geminiJson(SYSTEM, text);
  } catch (err) {
    console.error("Correction AI failed:", err.message);
    return null; // fall through to normal handling
  }
  if (!q || q.intent === "unknown" || !q.customer) return null;

  const orders = await findOrders(q.customer);
  if (!orders.length) return `No active order for ${q.customer} in the last 7 days.`;

  const order = orders[0]; // most recent
  const when = order.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

  if (q.intent === "cancel") {
    pending.set(owner, { action: "cancel", orderId: order._id, expires: Date.now() + TTL });
    return `Cancel ${order.customer}'s order of ${when} (Rs ${order.total})?\nReply YES to confirm or NO to stop.`;
  }

  if (q.intent === "edit_amount") {
    const newAmount = Number(q.amount);
    if (!isFinite(newAmount) || newAmount < 0) return "What is the correct amount? Example: Radha rice amount is 1000";

    let item;
    if (q.item) item = order.items.find((i) => i.name.toLowerCase() === String(q.item).toLowerCase());
    else if (order.items.length === 1) item = order.items[0];
    if (!item) return `Which item? ${order.customer}'s order has: ${order.items.map((i) => i.name).join(", ")}`;

    pending.set(owner, { action: "edit_amount", orderId: order._id, itemName: item.name, newAmount, expires: Date.now() + TTL });
    return `Change ${order.customer}'s ${item.name} (${when}) from Rs ${item.amount} to Rs ${newAmount}?\nReply YES to confirm or NO to stop.`;
  }

  return null;
}

module.exports = { handleCorrectionFlow };