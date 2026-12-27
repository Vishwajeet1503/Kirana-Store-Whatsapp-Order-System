// Examples: "Ramesh paid 300 upi", "Ramesh jama 300", "Ramesh ne 300 diye cash"
function parsePayment(text) {
  const t = text.trim();
  if (t.includes("\n")) return null; // payments are single-line messages

  const re = /^(.+?)\s+(?:paid|pay|jama|received|ne)\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)\s*(?:rs\.?|rupees?|₹)?(?:\s+diye)?(?:\s+(upi|gpay|phonepe|paytm|cash))?\s*$/i;
  const m = t.match(re);
  if (!m) return null;

  const customer = m[1].replace(/[-–:]\s*$/, "").trim();
  if (!customer || customer.length > 40) return null;

  const mode = m[3] ? (m[3].toLowerCase() === "cash" ? "cash" : "upi") : null;
  return { customer, amount: Number(m[2]), mode };
}

module.exports = { parsePayment };