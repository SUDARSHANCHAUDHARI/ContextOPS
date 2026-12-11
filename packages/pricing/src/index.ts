import type { CostEstimate, ModelPricing, ParsedSession } from "@contextops/core";

const usd = (model: string, inputPerMillion: number, outputPerMillion: number): ModelPricing => ({
  model,
  inputPerMillion,
  outputPerMillion,
  currency: "USD",
});

// Public list prices per million tokens. A model missing here is reported as unpriced, never guessed.
export const defaultPricing: Record<string, ModelPricing> = Object.fromEntries(
  [
    usd("claude-opus-4-5", 5, 25),
    usd("claude-opus-4-1", 15, 75),
    usd("claude-opus-4", 15, 75),
    usd("claude-sonnet-4-5", 3, 15),
    usd("claude-sonnet-4", 3, 15),
    usd("claude-haiku-4-5", 1, 5),
    usd("claude-3-7-sonnet", 3, 15),
    usd("claude-3-5-sonnet", 3, 15),
    usd("claude-3-5-haiku", 0.8, 4),
    usd("claude-3-opus", 15, 75),
    usd("claude-3-haiku", 0.25, 1.25),
    usd("gpt-5", 1.25, 10),
    usd("gpt-5-mini", 0.25, 2),
    usd("gpt-5-nano", 0.05, 0.4),
    usd("gpt-4.1", 2, 8),
    usd("gpt-4.1-mini", 0.4, 1.6),
    usd("gpt-4.1-nano", 0.1, 0.4),
    usd("gpt-4o", 2.5, 10),
    usd("gpt-4o-mini", 0.15, 0.6),
    usd("o3", 2, 8),
    usd("o4-mini", 1.1, 4.4),
    usd("gemini-2.5-pro", 1.25, 10),
    usd("gemini-2.5-flash", 0.3, 2.5),
    usd("gemini-1.5-pro", 1.25, 5),
  ].map((pricing) => [pricing.model, pricing]),
);

// "anthropic/claude-3.5-sonnet-20241022" and "claude-3-5-sonnet-latest" both become "claude-3-5-sonnet".
export const normalizeModelId = (model: string) =>
  model
    .trim()
    .toLowerCase()
    .replace(/^.*\//, "")
    .replace(/\./g, "-")
    .replace(/-(\d{8}|\d{4}-\d{2}-\d{2}|latest)$/, "");

export const estimateSessionCost = (
  session: ParsedSession,
  customPricing: Record<string, ModelPricing> = {},
): CostEstimate[] => {
  const pricing = new Map(
    Object.entries({ ...defaultPricing, ...customPricing }).map(([model, rate]) => [
      normalizeModelId(model),
      rate,
    ]),
  );
  const byModel = new Map<string, { input: number; output: number; confidence: number[] }>();

  for (const message of session.messages) {
    const model = message.model ?? "unknown";
    const current = byModel.get(model) ?? { input: 0, output: 0, confidence: [] };
    current.input += message.tokenEstimate.inputTokens;
    current.output += message.tokenEstimate.outputTokens;
    current.confidence.push(message.tokenEstimate.confidence);
    byModel.set(model, current);
  }

  if (byModel.size === 0) {
    byModel.set("unknown", {
      input: session.tokenEstimate.inputTokens,
      output: session.tokenEstimate.outputTokens,
      confidence: [session.tokenEstimate.confidence],
    });
  }

  return [...byModel.entries()].map(([model, usage]) => {
    const rate = pricing.get(normalizeModelId(model));
    const estimatedUsd = rate
      ? (usage.input / 1_000_000) * rate.inputPerMillion +
        (usage.output / 1_000_000) * rate.outputPerMillion
      : 0;
    return {
      sessionId: session.id,
      model,
      inputTokens: usage.input,
      outputTokens: usage.output,
      estimatedUsd,
      confidence: average(usage.confidence),
      ...(rate ? {} : { unpriced: true as const }),
    };
  });
};

const average = (values: number[]) =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
