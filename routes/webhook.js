const express = require("express");
const Order = require("../models/Order");
const { parseSmart } = require("../utils/parseSmart");
const { sendReply } = require("../utils/sendReply");
const { handleOwnerCommand } = require("../utils/ownerCommands");
const { looksLikeQuestion, answerOwnerQuestion } = require("../utils/ownerAI");
const { handleCorrectionFlow } = require("../utils/correctAI");
const router = express.Router();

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
    const { orders, errors, method } = await parseSmart(text);

    for (const o of orders) {
      await Order.create({ ...o, sender, rawText: text, parseMethod: method });
    }

    console.log(`Saved ${orders.length} order(s) from ${sender}`);
    if (errors.length) console.log("Errors:", errors);

    let reply = "";
    if (orders.length) {
      const summary = orders
        .map((o) => {
          const items = o.items
            .map((i) => `${i.name} ${i.qty}`.trim())
            .join(", ");
          return `${o.customer}: ${items} - Rs ${o.total}${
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
