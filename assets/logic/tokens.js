// אומדן טוקנים ועלות — בלי לקרוא ל-API
export const PRICING = {
  "gemini-helium": { in: 1.5, out: 7.5, free: true, label: "Gemini Helium" },
  "gemini-4-hydrogen": { in: 1.5, out: 7.5, free: true, label: "Gemini 4 Hydrogen" },
  "gemini-4-neon": { in: 3.0, out: 15.0, free: false, label: "Gemini 4 Neon" },
  "gemini-4-carbon": { in: 4.0, out: 20.0, free: false, label: "Gemini 4 Carbon" },
};

/** אומדן גס: אנגלית ~4 תווים לטוקן, עברית ~2.5 תווים לטוקן (עברית "יקרה" יותר בטוקנים) */
export function estimateTokens(text) {
  const s = String(text);
  const hebrew = (s.match(/[\u0590-\u05FF]/g) || []).length;
  const rest = s.length - hebrew;
  return Math.ceil(hebrew / 2.5 + rest / 4);
}

export function estimateCost({ inputTokens, outputTokens, model = "gemini-helium" }) {
  const p = PRICING[model];
  if (!p) throw new Error("מודל לא מוכר לחישוב עלות");
  const inputUsd = (inputTokens / 1_000_000) * p.in;
  const outputUsd = (outputTokens / 1_000_000) * p.out;
  return { inputUsd, outputUsd, totalUsd: inputUsd + outputUsd, free: p.free, label: p.label };
}
