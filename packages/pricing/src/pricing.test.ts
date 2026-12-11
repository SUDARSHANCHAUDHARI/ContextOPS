import { describe, expect, it } from "vitest";
import { estimateSessionCost } from "./index.js";
import type { ParsedSession } from "@contextops/core";

const sessionWith = (model?: string): ParsedSession => ({
  id: "session-1",
  toolId: "claude-code",
  startedAt: "2026-05-09T10:00:00.000Z",
  sourcePath: "fixture.jsonl",
  sourceFormat: "jsonl",
  messages: [
    {
      id: "m1",
      role: "assistant",
      content: "",
      createdAt: "2026-05-09T10:00:00.000Z",
      model,
      tokenEstimate: {
        inputTokens: 1_000_000,
        outputTokens: 1_000_000,
        totalTokens: 2_000_000,
        confidence: 1,
        source: "reported",
      },
    },
  ],
  replayEvents: [],
  warnings: [],
  tokenEstimate: {
    inputTokens: 1_000_000,
    outputTokens: 1_000_000,
    totalTokens: 2_000_000,
    confidence: 1,
    source: "reported",
  },
});

describe("estimateSessionCost", () => {
  it.each([
    ["claude-3-5-sonnet-20241022", 18],
    ["claude-sonnet-4-5-20250929", 18],
    ["claude-opus-4-5-20251101", 30],
    ["anthropic/claude-3.5-sonnet", 18],
    ["gpt-4o-2024-08-06", 12.5],
    ["gpt-4.1-mini-2025-04-14", 2],
  ])("prices versioned model id %s", (model, usd) => {
    const [cost] = estimateSessionCost(sessionWith(model));
    expect(cost?.estimatedUsd).toBeCloseTo(usd);
    expect(cost?.unpriced).toBeUndefined();
  });

  it("reports an unknown model as unpriced instead of guessing", () => {
    const [cost] = estimateSessionCost(sessionWith("some-new-model-2030"));
    expect(cost).toMatchObject({ estimatedUsd: 0, unpriced: true });
  });

  it("reports a session with no model as unpriced", () => {
    const [cost] = estimateSessionCost(sessionWith(undefined));
    expect(cost).toMatchObject({ model: "unknown", estimatedUsd: 0, unpriced: true });
  });

  it("matches custom pricing against normalised ids", () => {
    const [cost] = estimateSessionCost(sessionWith("my-model-20250101"), {
      "my-model": { model: "my-model", inputPerMillion: 1, outputPerMillion: 2, currency: "USD" },
    });
    expect(cost?.estimatedUsd).toBeCloseTo(3);
  });
});
