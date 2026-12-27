const { geminiJson } = require("./askGemini");
const SYSTEM = `You extract grocery (kirana) store orders from WhatsApp messages written by shop employees.
The text may be Hindi, English or Hinglish, with typos and random formatting.
Return ONLY JSON in exactly this shape:
{"orders":[{"customer":"string","paymentStatus":"paid|credit","paymentMode":"cash|upi|null","items":[{"name":"string","qty":"string","amount":number}]}]}
Rules:
- One entry in "orders" per customer. A customer can have several items.
- "qty" is the quantity with its unit, e.g. "2KG", "1L", "6 pcs". Use "" if missing.
- "amount" is the price in rupees as a number. Use 0 if missing. Never guess.
- Item names in English letters if obvious (chawal -> Rice), otherwise keep the original word.
- paymentStatus is "credit" if the message says udhar/credit/baki, otherwise "paid". paymentMode is "cash" or "upi" only if stated, else null.
- If there is no customer name or no order, return {"orders":[]}.`;

async function aiParseOrders(message) {
  const parsed = await geminiJson(SYSTEM, message);

  const orders = (parsed.orders || [])
    .filter((o) => o.customer && Array.isArray(o.items) && o.items.length)
    .map((o) => {
      const items = o.items.map((i) => ({
        name: String(i.name || "").trim(),
        qty: String(i.qty || "").trim(),
        amount: Number(i.amount) || 0,
      }));
      return {
        customer: String(o.customer).trim(),
        items,
        total: items.reduce((s, i) => s + i.amount, 0),
        needsReview: items.some((i) => !i.amount),
        paymentStatus: o.paymentStatus === "credit" ? "credit" : "paid",
        paymentMode:
          o.paymentMode === "cash" || o.paymentMode === "upi"
            ? o.paymentMode
            : null,
      };
    });

  return { orders };
}

module.exports = { aiParseOrders };
