const express = require("express");
const Order = require("../models/Order");
const { parseSmart } = require("../utils/parseSmart");
const { sendReply } = require("../utils/sendReply");
const { handleOwnerCommand } = require("../utils/ownerCommands");
const { looksLikeQuestion, answerOwnerQuestion } = require("../utils/ownerAI");
const { handleCorrectionFlow } = require("../utils/correctAI");
const router = express.Router();
const Payment = require("../models/Payment");
const { parsePayment } = require("../utils/parsePayment");
const { getBalance } = require("../utils/ledger");
const OwnerState = require("../models/OwnerState");

// 1) Meta calls this once to verify your webhook
router.get("/", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === process.env.VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

// 2) Meta sends every incoming message here
router.post("/", async (req, res) => {
  // Always reply 200 quickly so Meta doesn't retry
  res.sendStatus(200);

  try {
    const value = req.body?.entry?.[0]?.changes?.[0]?.value;
    const message = value?.messages?.[0];
    if (!message || message.type !== "text") return;

    const sender = message.from;
    const allowed = (process.env.ALLOWED_SENDERS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowed.length && !allowed.includes(sender)) {
      console.log("Blocked sender:", sender);
      return;
    }

    const text = message.text.body;
    const owners = (process.env.OWNER_NUMBERS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (owners.includes(sender)) {
      const fixReply = await handleCorrectionFlow(sender, text);
      if (fixReply) {
        await sendReply(sender, fixReply);
        return;
      }
      await OwnerState.updateOne(
        { owner: sender },
        { $set: { lastInboundAt: new Date() } },
        { upsert: true },
      );
      const st = await OwnerState.findOne({ owner: sender });
      if (st?.pendingSummary) {
        await sendReply(
          sender,
          `📬 Missed summary (${st.pendingDate}):\n\n${st.pendingSummary}`,
        );
        await OwnerState.updateOne(
          { owner: sender },
          { $set: { pendingSummary: null, pendingDate: null } },
        );
      }
      if (/^(ok|okay|thanks|thank you|👍)$/i.test(text.trim())) {
        await sendReply(
          sender,
          "👍 Got it. You will get tomorrow's summary at 9:30 pm.",
        );
        return;
      }
      const cmdReply = await handleOwnerCommand(text);
      if (cmdReply) {
        await sendReply(sender, cmdReply);
        return;
      }
      if (looksLikeQuestion(text)) {
        await sendReply(sender, await answerOwnerQuestion(text));
        return;
      }
    }
    const pay = parsePayment(text);
    if (pay) {
      try {
        await Payment.create({
          ...pay,
          sender,
          rawText: text,
          messageId: message.id,
        });
      } catch (err) {
        if (err.code === 11000) {
          console.log("Duplicate payment ignored:", message.id);
          return;
        }
        throw err;
      }
      const bal = await getBalance(pay.customer);
      await sendReply(
        sender,
        `💰 Received Rs ${pay.amount}${pay.mode ? " (" + pay.mode + ")" : ""} from ${pay.customer}\nBalance due: Rs ${bal.balance}`,
      );
      console.log(`Payment Rs ${pay.amount} from ${pay.customer}`);
      return;
    }
    const { orders, errors, method } = await parseSmart(text);

    let saved = 0;
    for (let n = 0; n < orders.length; n++) {
      try {
        await Order.create({
          ...orders[n],
          sender,
          rawText: text,
          parseMethod: method,
          messageId: message.id,
          lineNo: n,
        });
        saved++;
      } catch (err) {
        if (err.code === 11000) continue; // duplicate, already saved
        throw err;
      }
    }
    if (saved === 0 && orders.length > 0) {
      console.log("Duplicate message ignored:", message.id);
      return; // no second reply to the employee
    }

    console.log(`Saved ${saved} order(s) from ${sender}`);
    if (errors.length) console.log("Errors:", errors);

    let reply = "";
    if (orders.length) {
      const summary = orders
        .map((o) => {
          const items = o.items
            .map((i) => `${i.name} ${i.qty}`.trim())
            .join(", ");
          return `${o.customer}: ${items} - Rs ${o.total}${o.paymentStatus === "credit" ? " (udhar)" : ""}${
            o.needsReview ? " ⚠️ check amount" : ""
          }`;
        })
        .join("\n");
      reply += `✅ Saved ${orders.length} order(s)\n${summary}`;
    }
    if (errors.length) {
      reply += `${reply ? "\n\n" : ""}⚠️ Could not read:\n${errors.join("\n")}\n\nFormat: Name - Item Qty Amount, Item Qty Amount`;
    }
    if (reply) await sendReply(sender, reply);
  } catch (err) {
    console.error("Webhook error:", err.message);
  }
});

module.exports = router;
