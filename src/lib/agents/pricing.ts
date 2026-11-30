// Tarifs estimés en $ par million de tokens (entrée / sortie).
// À ajuster selon https://www.anthropic.com/pricing — sert uniquement au suivi des coûts.
const PRICES: Record<string, { in: number; out: number }> = {
  "claude-haiku-5-5": { in: 1, out: 5 },
  "claude-sonnet-5-5": { in: 3, out: 15 },
  "claude-opus-5-5": { in: 5, out: 25 },
};
const USD_TO_EUR = 0.92;

export function estimateCostEur(model: string, tokensIn: number, tokensOut: number) {
  const p = PRICES[model] ?? PRICES["claude-sonnet-5-5"];
  return ((tokensIn * p.in + tokensOut * p.out) / 1_000_000) * USD_TO_EUR;
}
