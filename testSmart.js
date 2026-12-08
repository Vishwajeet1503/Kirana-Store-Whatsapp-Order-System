require("dotenv").config();
const { parseSmart } = require("./utils/parseSmart");

const messages = [
  "Ramesh - Rice 2KG, 500 RS",
  "Neel Sugar 1KG 200",
  "Amit ko 2 kilo chawal aur 1 litre tel diya, 350 rupay",
];

(async () => {
  for (const m of messages) {
    console.log("\nMESSAGE:", m);
    console.log(JSON.stringify(await parseSmart(m), null, 2));
  }
})();