const { geminiJson } = require("./askGemini");
const { getKpis, getCustomerTotal } = require("./analytics");
const { todayIST, istRange } = require("./dateRange");
const { getBalance, getDebtors } = require("./ledger");

function looksLikeQuestion(text) {
  if (text.includes("?")) return true;
  // "Name - Item Qty Amount" style lines are orders, not questions
  if (/\s[-–:]\s.*\d/.test(text)) return false;
  return /^(how|what|which|who|show|give|tell|kitna|kitne|kaun|kya|top|best|total)\b|\b(sales|sold|sell|revenue|report|spend|spent|sale|bika|owe|owes|udhar|debt|debtors|baki|balance|outstanding)\b/i.test(
    text
  );
}

function buildSystem() {
  const today = todayIST();
  const weekday = new Date(`${today}T00:00:00+05:30`).toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "Asia/Kolkata",
  });
  return `You convert a shop owner's question (English, Hindi or Hinglish) into a JSON query.
Today is ${today} (${weekday}) in India. Weeks run Monday to Sunday.
Return ONLY JSON: {"intent":"sales|top_items|top_customers|customer|debtors|balance|unknown","from":"YYYY-MM-DD","to":"YYYY-MM-DD","customer":"string or null","limit":number}
Intents:
- sales: totals, orders, average, trend for the period
- top_items: best selling items
- top_customers: best customers
- customer: how much one named customer spent (set "customer")
- unknown: anything else, or if you are unsure
- debtors: who owes money / total udhar / outstanding credit / top debtors
- balance: how much one named customer owes (set "customer")
Rules: resolve relative dates ("yesterday", "last Friday", "this month", "last week") to exact dates. "from" and "to" are inclusive. If no period is given, use today for both. "limit" defaults to 5. Never answer the question yourself.`;
}

function fmtKpi(k, intent, limit) {
  const head = `📊 ${k.from}${k.from === k.to ? "" : " to " + k.to}`;
  if (intent === "top_items") {
    const rows = k.topItems.slice(0, limit).map((i, n) => `${n + 1}. ${i.item} - Rs ${i.revenue}`);
    return `${head}\nTop items:\n${rows.join("\n") || "No data"}`;
  }
  if (intent === "top_customers") {
    const rows = k.topCustomers.slice(0, limit).map((c, n) => `${n + 1}. ${c.customer} - Rs ${c.spend} (${c.orders} orders)`);
    return `${head}\nTop customers:\n${rows.join("\n") || "No data"}`;
  }
  const trend = k.vsPreviousPeriodPercent === null ? "n/a" : `${k.vsPreviousPeriodPercent}%`;
  let r = `${head}\nTotal: Rs ${k.totalSales} (${trend} vs previous period)\nOrders: ${k.orders}, avg Rs ${k.avgOrderValue}`;
  if (k.dataQuality.ordersNeedingReview) r += `\n⚠️ ${k.dataQuality.ordersNeedingReview} order(s) need review`;
  return r;
}

async function answerOwnerQuestion(text) {
  let q;
  try {
    q = await geminiJson(buildSystem(), text);
  } catch (err) {
    console.error("Owner AI failed:", err.message);
    return "Sorry, I couldn't process that right now. Try: sales today | sales yesterday | report week";
  }

    if (q.intent === "debtors") {
    const d = await getDebtors(Math.min(Math.max(Number(q.limit) || 5, 1), 10));
    if (!d.count) return "✅ Nobody owes you money right now.";
    const rows = d.top.map((r, n) => `${n + 1}. ${r.customer} - Rs ${r.balance}`);
    return `💰 Total udhar: Rs ${d.totalOutstanding} (${d.count} customer${d.count > 1 ? "s" : ""})\n${rows.join("\n")}`;
  }

  if (q.intent === "balance") {
    if (!q.customer) return "Which customer? Example: how much does Ravi owe?";
    const b = await getBalance(q.customer);
    if (b.balance > 0) return `👤 ${q.customer} owes Rs ${b.balance}\n(credit Rs ${b.credit}, paid back Rs ${b.paid})`;
    if (b.balance < 0) return `👤 ${q.customer} has paid Rs ${-b.balance} in advance`;
    return `👤 ${q.customer} owes nothing`;
  }

  const a = istRange(q.from);
  const b = istRange(q.to);
  const days = a && b ? (b.start - a.start) / 86400000 : 0;
  if (q.intent === "unknown" || !a || !b || b.start < a.start || days > 366) {
    return "I didn't understand that. Try: 'sales yesterday', 'top 3 items this week' or 'how much did Ramesh spend this month?'";
  }

  const limit = Math.min(Math.max(Number(q.limit) || 5, 1), 5);

  if (q.intent === "customer") {
    if (!q.customer) return "Which customer? Example: how much did Ramesh spend this month?";
    const c = await getCustomerTotal(q.customer, q.from, q.to);
    return `👤 ${q.customer}\n${q.from} to ${q.to}\nSpent: Rs ${c.spend} in ${c.orders} order(s)`;
  }

  const k = await getKpis(q.from, q.to);
  return fmtKpi(k, q.intent, limit);
}

module.exports = { looksLikeQuestion, answerOwnerQuestion };