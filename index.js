require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");

const app = express();
app.use(express.json());
app.use("/webhook", require("./routes/webhook"));
app.use("/api", require("./routes/api"));

app.get("/", (req, res) => res.send("Kirana WhatsApp server is running"));

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected");
    require("./utils/scheduler").startScheduler();
    app.listen(process.env.PORT, () =>
      console.log(`Server running on port ${process.env.PORT}`),
    );
  })
  .catch((err) => console.error("MongoDB connection error:", err.message));
