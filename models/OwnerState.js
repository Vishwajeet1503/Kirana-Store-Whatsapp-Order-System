const mongoose = require("mongoose");

const ownerStateSchema = new mongoose.Schema(
  {
    owner: { type: String, required: true, unique: true },
    lastInboundAt: { type: Date, default: null },
    pendingSummary: { type: String, default: null },
    pendingDate: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("OwnerState", ownerStateSchema);