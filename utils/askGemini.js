const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callOnce(model, system, userText) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": process.env.LLM_API_KEY,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) {
    const err = new Error(`Gemini ${res.status} (${model}): ${await res.text()}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  let text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  text = text.replace(/^```(?:json)?|```$/gim, "").trim();
  return JSON.parse(text);
}

async function geminiJson(system, userText) {
  if (!process.env.LLM_API_KEY || !process.env.LLM_MODEL) {
    throw new Error("LLM_API_KEY / LLM_MODEL not set");
  }
  const models = [process.env.LLM_MODEL, process.env.LLM_FALLBACK_MODEL].filter(Boolean);
  let lastErr;

  for (const model of models) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await callOnce(model, system, userText);
      } catch (err) {
        lastErr = err;
        const retryable = err.status === 503 || err.status === 429 || err.status === 500;
        if (!retryable) throw err;
        await sleep(1000 * (attempt + 1)); // 1s, 2s, 3s
      }
    }
  }
  throw lastErr;
}

module.exports = { geminiJson };