import dotenv from 'dotenv';
dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
console.log("Loaded API Key:", apiKey ? "YES (length: " + apiKey.length + ")" : "NO");

const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const prompt = `Given this room listing: {"title":"Cozy Room","location":"Bandra, Mumbai","rent":25000} and this tenant profile: {"preferred_location":"Bandra, Mumbai","budget_min":20000,"budget_max":30000}, compute a score 0-100 and brief explanation. Return ONLY JSON: { "score": number, "explanation": string }.`;

try {
  const res = await fetch(url, {
    method: "POST",
    headers: { 
      "content-type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" }
    })
  });
  console.log("HTTP Status:", res.status);
  const data = await res.json();
  console.log("Response Data:", JSON.stringify(data, null, 2));
} catch (e) {
  console.error("Fetch error:", e);
}
