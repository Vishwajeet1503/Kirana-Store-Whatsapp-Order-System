const SYSTEM = `You extract grocery (kirana) store orders from WhatsApp messages written by shop employees.
The text may be Hindi, English or Hinglish, with typos and random formatting.
Return ONLY JSON in exactly this shape:
{"orders":[{"customer":"string","items":[{"name":"string","qty":"string","amount":number}]}]}
Rules:
- One entry in "orders" per customer. A customer can have several items.
- "qty" is the quantity with its unit, e.g. "2KG", "1L", "6 pcs". Use "" if missing.
- "amount" is the price in rupees as a number. Use 0 if missing. Never guess.
- Item names in English letters if obvious (chawal -> Rice), otherwise keep the original word.
- If there is no customer name or no order, return {"orders":[]}.`;

async function aiParseOrders(message) {
  const key = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL;
  if (process.env.LLM_PROVIDER !== "gemini" || !key || !model) {
    throw new Error("LLM_PROVIDER/LLM_API_KEY/LLM_MODEL not set correctly");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: message }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    }),
  });

  if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);

  const data = await res.json();
  let text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  text = text.replace(/^```(?:json)?|```$/gim, "").trim();
  const parsed = JSON.parse(text);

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
      };
    });

  return { orders };
}

module.exports = { aiParseOrders };