const { parseOrders } = require("./parseOrder");
const { aiParseOrders } = require("./aiParse");

async function parseSmart(message) {
  const rules = parseOrders(message);

  const unsure =
    rules.errors.length > 0 ||
    rules.orders.length === 0 ||
    rules.orders.some((o) => o.needsReview);

  if (!unsure) return { ...rules, method: "rules" };

  try {
    const ai = await aiParseOrders(message);
    if (ai.orders.length) return { orders: ai.orders, errors: [], method: "ai" };
  } catch (err) {
    console.error("AI parse failed:", err.message);
  }

  return { ...rules, method: "rules" };
}

module.exports = { parseSmart };