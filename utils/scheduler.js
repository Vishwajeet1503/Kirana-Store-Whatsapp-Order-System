const cron = require("node-cron");
const OwnerState = require("../models/OwnerState");
const { buildDailySummary } = require("./dailySummary");
const { sendReply } = require("./sendReply");
const { todayIST } = require("./dateRange");

const WINDOW_MS = 23.5 * 60 * 60 * 1000; // stay safely inside Meta's 24h window

async function runClosingSummary() {
  const owners = (process.env.OWNER_NUMBERS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const date = todayIST();
  const summary = await buildDailySummary(date);
  if (!summary) return;

  for (const owner of owners) {
    const state = await OwnerState.findOneAndUpdate(
      { owner },
      { $setOnInsert: { owner } },
      { upsert: true, new: true }
    );
    const open = state.lastInboundAt && Date.now() - state.lastInboundAt.getTime() < WINDOW_MS;

    if (open) {
      await sendReply(owner, summary);
      await OwnerState.updateOne({ owner }, { $set: { pendingSummary: null, pendingDate: null } });
      console.log(`Closing summary sent to ${owner}`);
    } else {
      await OwnerState.updateOne({ owner }, { $set: { pendingSummary: summary, pendingDate: date } });
      console.log(`Window closed for ${owner}, summary saved for next message`);
    }
  }
}

function startScheduler() {
  cron.schedule("30 21 * * *", () => {
    runClosingSummary().catch((e) => console.error("Closing summary error:", e.message));
  }, { timezone: "Asia/Kolkata" });
  console.log("Scheduler started: closing summary at 21:30 IST");
}

module.exports = { startScheduler, runClosingSummary };