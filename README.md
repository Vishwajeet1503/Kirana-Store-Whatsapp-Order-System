# Kirana WhatsApp Order Manager

A small-business system where shop employees record customer orders by sending a WhatsApp message, and the owner gets sales analytics, udhar (credit) tracking and a daily closing summary on WhatsApp.

Built with Node.js, Express, MongoDB and the WhatsApp Cloud API, with Google Gemini as an AI fallback for messy messages.

---

## Table of Contents

- [Features](#features)
- [How It Works](#how-it-works)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Message Formats](#message-formats)
- [Owner Commands](#owner-commands)
- [REST API](#rest-api)
- [Data Model](#data-model)
- [Design Decisions](#design-decisions)
- [Security](#security)
- [Testing](#testing)
- [Deployment Notes](#deployment-notes)
- [Known Limitations](#known-limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## Features

**For employees**
- Send orders in free-form WhatsApp messages, for example `Ramesh - Rice 2KG, 500 RS`
- Several customers in one message (one per line) and several items per customer
- Accepts random formats, English, Hindi and Hinglish
- Mark credit sales with `udhar` and payment mode with `cash` or `upi`
- Record payments with `Ramesh paid 300 upi` or `Ramesh jama 300`
- Instant confirmation reply showing what the bot understood

**For the owner**
- Ask for sales on any date: `sales today`, `sales 05-12-2026`
- Ask in plain language: `how much did we sell last Friday?`, `top 3 items this week`
- Udhar queries: `who owes me money?`, `how much does Ravi owe?`
- Correct a wrong amount or cancel an order with YES/NO confirmation
- Automatic daily closing summary (sales, cash vs UPI, udhar)
- Weekly report with trend versus the previous period

**Reliability**
- Rule-based parser first (free, instant), Gemini only when the rules are unsure
- Retry and backup-model support for AI calls
- Duplicate webhook protection, so Meta retries never double-count sales
- Full audit log for every correction, with soft delete (nothing is ever hard-deleted)

---

## How It Works

```
Employee WhatsApp message
        |
        v
WhatsApp Cloud API --> POST /webhook (Express)
        |
        +--> Sender allowed? ----no----> ignored
        |
        +--> Owner message?
        |        +--> Correction flow (YES/NO)
        |        +--> Fixed commands (sales, report week, summary)
        |        +--> AI question (analytics, udhar)
        |
        +--> Payment message? --> Payment saved, balance replied
        |
        +--> Order message --> Rule parser
                                   |
                         unsure? --+--> Gemini fallback
                                   |
                                   v
                            MongoDB (orders)
                                   |
                                   v
                         Confirmation reply to sender
```

The AI never writes to the database and never invents numbers. For owner questions it only converts the question into a structured query. The numbers always come from MongoDB aggregations.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js (v18+, tested on v24) |
| Web framework | Express |
| Database | MongoDB with Mongoose |
| Messaging | WhatsApp Cloud API (Meta) |
| AI fallback | Google Gemini API |
| Scheduler | node-cron |
| Dev tooling | nodemon, Cloudflare Tunnel (local webhook testing) |

---

## Project Structure

```
.
├── index.js                 # App entry point, DB connection, scheduler start
├── models/
│   ├── Order.js             # Orders (items, totals, payment status/mode)
│   ├── Payment.js           # Payments received against udhar
│   ├── Audit.js             # Audit log of corrections
│   └── OwnerState.js        # Owner's last message time, pending summary
├── routes/
│   ├── webhook.js           # WhatsApp webhook (verify + incoming messages)
│   └── api.js               # REST API for sales and KPIs
├── utils/
│   ├── parseOrder.js        # Rule-based order parser
│   ├── parsePayment.js      # Payment message parser
│   ├── parseSmart.js        # Rules first, AI fallback
│   ├── aiParse.js           # Gemini order extraction
│   ├── askGemini.js         # Gemini JSON helper with retry and fallback model
│   ├── sendReply.js         # Sends WhatsApp replies
│   ├── dateRange.js         # IST date handling
│   ├── analytics.js         # Sales and KPI aggregations
│   ├── ownerCommands.js     # Fixed owner commands
│   ├── ownerAI.js           # AI understanding of owner questions
│   ├── corrections.js       # Edit/cancel logic with audit log
│   ├── correctAI.js         # AI correction flow with confirmation
│   ├── ledger.js            # Udhar balances and debtors
│   ├── dailySummary.js      # Closing summary builder
│   └── scheduler.js         # Daily closing summary job
├── .env.example
└── package.json
```

---

## Getting Started

### Prerequisites

- Node.js 18 or newer
- MongoDB (local Community Server or a MongoDB Atlas cluster)
- A Meta developer account with the WhatsApp Cloud API set up (phone number ID and access token)
- A Google Gemini API key (optional, only for the AI fallback)
- A way to expose your local server for webhook testing, such as Cloudflare Tunnel or ngrok

### Installation

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git
cd YOUR_REPO
npm install
cp .env.example .env
```

Fill in `.env` (see the next section), then start the server:

```bash
npm run dev     # development, auto-restart with nodemon
npm start       # production
```

You should see:

```
MongoDB connected
Scheduler started: closing summary at 21:30 IST
Server running on port 3000
```

### Connect WhatsApp

1. Start a tunnel to your local server, for example:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
2. In the Meta developer dashboard, go to **WhatsApp > Configuration > Webhook**.
3. Set the **Callback URL** to `https://YOUR-TUNNEL-URL/webhook` and the **Verify token** to the `VERIFY_TOKEN` value from your `.env`.
4. Subscribe to the **messages** webhook field.
5. Send a test message from an allowed phone number.

Quick tunnels change URL on every restart, so update the callback URL when it changes.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in the values. Never commit `.env`.

| Variable | Description |
|---|---|
| `PORT` | Server port (default 3000) |
| `MONGO_URI` | MongoDB connection string, for example `mongodb://localhost:27017/kirana` |
| `VERIFY_TOKEN` | Any secret string you choose, used by Meta to verify the webhook |
| `WHATSAPP_TOKEN` | WhatsApp Cloud API access token (temporary tokens expire in about 24 hours) |
| `PHONE_NUMBER_ID` | The WhatsApp phone number ID shown in API Setup |
| `ALLOWED_SENDERS` | Comma-separated employee numbers with country code. Empty allows everyone |
| `OWNER_NUMBERS` | Comma-separated owner numbers with country code, no `+` |
| `API_KEY` | Secret for the REST API (`x-api-key` header). Use a long random value |
| `LLM_PROVIDER` | `gemini` |
| `LLM_API_KEY` | Gemini API key |
| `LLM_MODEL` | Primary Gemini model ID |
| `LLM_FALLBACK_MODEL` | Backup model used if the primary is overloaded |

Generate a strong API key:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Note: nodemon does not reload `.env`. Fully restart the server after changing it.

---

## Message Formats

**Orders** (one customer per line)

```
Ramesh - Rice 2KG, 500 RS
Rahul - sugar , 200Rs , 1KG
Komal - Milk , 1ltr , 50Rs
Sanket - Rice 2KG 500, Oil 1L 150
Neel Sugar 1KG 200
Amit ko 2 kilo chawal aur 1 litre tel diya, 350 rupay
```

The order of item, quantity and amount does not matter. Lines without a dash, or in Hinglish, are read by the AI fallback.

**Payment mode and credit**

```
Ramesh - Rice 2KG 500 upi        paid by UPI
Ramesh - Rice 2KG 500 cash       paid in cash
Ramesh - Rice 2KG 500 udhar      credit sale (nothing paid yet)
Ramesh - Rice 2KG 500            paid, mode unknown
```

Orders are paid by default. Add `udhar` only for credit sales.

**Payments received**

```
Ramesh paid 300 upi
Ramesh jama 300
```

Balance equals credit orders minus payments, per customer.

---

## Owner Commands

Only numbers listed in `OWNER_NUMBERS` can use these.

| Message | Result |
|---|---|
| `sales today` / `sales yesterday` / `sales 05-12-2026` | Daily total, order count, average |
| `report week` | Last 7 days with trend, top items and customers |
| `summary` / `summary 05-12-2026` | Closing summary for a date |
| `how much did we sell last Friday?` | AI-interpreted sales question |
| `top 3 items this week` | Best-selling items |
| `which customer spent the most this month?` | Top customers |
| `who owes me money?` / `top 3 debtors` | Udhar overview |
| `how much does Ravi owe?` | One customer's balance |
| `Radha rice amount was wrong, it is 1250` | Proposes a correction, reply `YES` or `NO` |
| `Cancel Radha's order` | Proposes cancellation, reply `YES` or `NO` |
| `OK` | Keeps the 24-hour window open for tomorrow's summary |

### Daily closing summary

Every day at 21:30 IST the server sends the owner a summary of sales, orders, top items, cash vs UPI received, new udhar and total udhar pending.

WhatsApp allows free-form messages only within 24 hours of the user's last message. If the window is closed, the summary is saved and delivered automatically the next time the owner sends any message. No message template is needed.

---

## REST API

All endpoints require the header `x-api-key: YOUR_API_KEY`.

### `GET /api/sales?date=YYYY-MM-DD`

Daily summary (date optional, defaults to today in IST).

```json
{ "date": "2026-12-05", "totalSales": 1800, "orders": 6, "avgOrderValue": 300, "needsReview": 1 }
```

### `GET /api/kpis?from=YYYY-MM-DD&to=YYYY-MM-DD`

Full KPI set for a date range: total sales, change versus the previous period, orders and average order value, top items, top customers, sales by employee, daily trend, best and worst day, and data quality.

### Webhook

- `GET /webhook` handles Meta's verification handshake.
- `POST /webhook` receives incoming WhatsApp messages.

---

## Data Model

| Collection | Purpose |
|---|---|
| `orders` | Customer, items (name, qty, amount), total, sender, raw text, payment status and mode, review flag, parse method, message ID |
| `payments` | Payments received (customer, amount, mode, sender) |
| `audits` | Before and after values for every correction |
| `ownerstates` | Owner's last message time and any pending summary |

Key indexes: a unique index on `messageId` + `lineNo` for orders and on `messageId` for payments, which provides duplicate protection.

---

## Design Decisions

- **Rules first, AI second.** The rule parser handles most messages for free. Gemini is called only for unclear messages, which keeps cost and latency low.
- **AI never writes data.** For corrections, the AI only proposes a change. The owner confirms with `YES`, and the code applies it.
- **Numbers come from the database.** The AI turns questions into queries. All figures are computed by MongoDB aggregations.
- **Soft delete only.** Cancelled orders are marked, not removed, and every change is audit-logged.
- **IST day boundaries.** Dates are stored in UTC but reports are calculated in India time (+05:30).
- **Flexible udhar ledger.** Balances are tracked per customer, not per bill, matching how shop owners think.
- **Idempotent webhook.** Meta may retry deliveries. Message IDs make repeats harmless.

---

## Security

- Never commit `.env`. It is listed in `.gitignore`.
- Use a long random `API_KEY` and keep it different from `VERIFY_TOKEN`.
- Set `ALLOWED_SENDERS` in production so unknown numbers cannot write data.
- Rotate any secret that has been shared in chat, screenshots or logs.
- Use a permanent System User token for WhatsApp in production, not the 24-hour test token.
- Restrict MongoDB Atlas network access instead of allowing every IP once deployed.

---

## Testing

There is no automated test suite yet. Manual test scripts used during development:

| Script | Purpose |
|---|---|
| `testParser.js` | Runs the rule parser on sample messages |
| `testSmart.js` | Tests the rules plus AI fallback |
| `testCorrect.js` | Tests the order correction logic |
| `testLedger.js` | Tests udhar balances (cleans up after itself) |
| `testClosing.js` | Triggers the closing summary immediately |
| `seed.js` | Inserts 500 sample orders for testing analytics |

Run any of them with `node <file>`. Run `seed.js` only once, and remove its data with the MongoDB filter `{ parseMethod: "seed" }`.

You can also simulate a WhatsApp message without Meta:

```bash
curl -X POST http://localhost:3000/webhook \
  -H "Content-Type: application/json" \
  -d @test-message.json
```

---

## Deployment Notes

- Use **MongoDB Atlas** (a host cannot reach a database on your laptop).
- Deploy to a Node host such as Render or Railway and set all environment variables there.
- Update the Meta webhook callback URL to your permanent domain.
- The scheduler runs inside the app process, so the server must be running at 21:30 IST. Choose a host plan that does not sleep.
- Use a permanent WhatsApp System User token.

---

## Known Limitations

- Item names and units are not normalized (`rice` and `chawal`, or `2KG` and `2 kg`, may be treated differently in reports).
- A message with one combined price for several items is flagged `needsReview` and the amount is assigned to one item.
- Customer names must be written consistently. `Ravi` and `Ravi Test` are different customers.
- A wrong payment can currently only be fixed directly in the database.
- Pending correction proposals are kept in memory and are lost if the server restarts.
- The daily summary needs the owner to have messaged within 24 hours, otherwise it is delivered on the next message.
- Employees' identical repeat messages are saved twice (different message IDs), since they could be genuine repeat orders.

---

## Roadmap

- Deployment with Atlas and a permanent System User token
- Payment correction (cancel last payment with confirmation)
- Normalized quantities (number plus unit) and item names, stock view
- Customer name merge and fuzzy matching
- Web dashboard for orders and reports
- Automated tests

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "feat: add your feature"`
4. Push the branch: `git push origin feature/your-feature`
5. Open a pull request

---

## License

This project is licensed under the ISC License. Add a `LICENSE` file if you plan to share the code publicly.
