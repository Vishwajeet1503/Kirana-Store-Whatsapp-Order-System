// Handles random formats, e.g.
//   Ramesh - Rice 2KG, 500 RS
//   Rahul - sugar , 200Rs , 1KG
//   Komal - Milk , 1ltr , 50Rs
//   Ramesh - Rice 2KG 500, Oil 1L 150

const NUM = "\\d+(?:\\.\\d+)?";

const AMOUNT_RE = new RegExp(
  `(?:₹|(?<![a-z])rs\\.?|rupees?|inr)\\s*(${NUM})|(${NUM})\\s*(?:₹|rs(?![a-z])\\.?|rupees?|inr|\\/-)`,
  "i",
);

const QTY_RE = new RegExp(
  `(${NUM})\\s*(kgs?|kilos?|grams?|gms?|g|ltrs?|litres?|liters?|l|ml|pcs?|pieces?|packets?|dozen)(?![a-z])`,
  "i",
);

function parseSegment(segment) {
  let text = segment.trim();
  if (!text) return null;

  let amount = null;
  let qty = "";

  const amtMatch = text.match(AMOUNT_RE);
  if (amtMatch) {
    amount = Number(amtMatch[1] || amtMatch[2]);
    text = text.replace(amtMatch[0], " ");
  }

  const qtyMatch = text.match(QTY_RE);
  if (qtyMatch) {
    qty = qtyMatch[0].replace(/\s+/g, "");
    text = text.replace(qtyMatch[0], " ");
  }

  // Leftover plain numbers: last one = amount, first one = quantity
  const nums = text.match(new RegExp(NUM, "g")) || [];
  text = text.replace(new RegExp(NUM, "g"), " ");
  if (amount === null && nums.length) amount = Number(nums.pop());
  if (!qty && nums.length) qty = nums[0];

  const name = text
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  return { name, qty, amount };
}

// Pull payment keywords out of a line and return the cleaned line
function extractPayment(line) {
  let paymentStatus = "paid";
  let paymentMode = null;
  let text = line;

  if (/\b(udhar|udhaar|credit|baki|baaki)\b/i.test(text)) {
    paymentStatus = "credit";
    text = text.replace(/\b(udhar|udhaar|credit|baki|baaki)\b/gi, " ");
  }
  const mode = text.match(/\b(upi|gpay|phonepe|paytm|cash)\b/i);
  if (mode) {
    paymentMode = mode[1].toLowerCase() === "cash" ? "cash" : "upi";
    text = text.replace(mode[0], " ");
  }
  return { text: text.replace(/\s+/g, " ").trim(), paymentStatus, paymentMode };
}

function parseLine(rawLine) {
  const split = rawLine.match(/^(.+?)\s*[-–:]\s*(.+)$/);
  if (!split) return { error: `Missing "-" in: ${rawLine}` };

  const { text: itemsPart, paymentStatus, paymentMode } = extractPayment(split[2]);
  const m = [null, split[1], itemsPart];
  const customer = m[1].trim();
  const items = [];

  for (const seg of m[2].split(",")) {
    const p = parseSegment(seg);
    if (!p) continue;

    if (p.name) {
      items.push({ name: p.name, qty: p.qty, amount: p.amount ?? 0 });
    } else if (items.length) {
      const cur = items[items.length - 1];
      if (p.qty && !cur.qty) cur.qty = p.qty;
      if (p.amount !== null && !cur.amount) cur.amount = p.amount;
    }
  }

  if (!customer || items.length === 0) {
    return { error: `Could not read: ${rawLine}` };
  }

  const total = items.reduce((sum, i) => sum + i.amount, 0);
  const needsReview = items.some((i) => !i.amount);
  return {
    order: {
      customer,
      items,
      total,
      needsReview,
      paymentStatus,
      paymentMode: paymentStatus === "credit" ? null : paymentMode,
    },
  };
}

function parseOrders(message) {
  const orders = [];
  const errors = [];
  const lines = message
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const r = parseLine(line);
    if (r.error) errors.push(r.error);
    else orders.push(r.order);
  }
  return { orders, errors };
}

module.exports = { parseOrders };
