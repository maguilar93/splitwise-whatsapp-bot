import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.js";
import type { ParsedExpense, SplitwiseCategory, SplitwiseGroup } from "../types.js";

const EXPENSE_SCHEMA = `{
  "cost": "decimal string with 2 places, e.g. 24.50",
  "description": "short title for the expense",
  "details": "optional extra notes",
  "date": "ISO 8601 datetime if mentioned, otherwise omit",
  "currency_code": "ISO 4217 code if mentioned, otherwise omit",
  "category_id": "number if you can match a category, otherwise omit",
  "group_id": "number if you can match a group, otherwise omit",
  "split_equally": true,
  "confidence": "high | medium | low",
  "missing_fields": ["list any required info you could not determine"],
  "raw_summary": "one sentence explaining what you understood"
}`;

function buildSystemPrompt(
  groups: SplitwiseGroup[],
  categories: SplitwiseCategory[],
): string {
  return `You extract structured expense data for Splitwise from user messages, receipt images, or transcribed voice notes.

Return ONLY valid JSON matching this schema:
${EXPENSE_SCHEMA}

Rules:
- cost and description are required. If amount or description is unclear, set confidence to low and list missing_fields.
- Prefer matching group_id and category_id from the provided lists when the user implies them.
- Use split_equally true unless the user clearly specifies unequal shares.
- For receipts, read totals carefully and ignore tax lines if a final total is shown.
- Today's date is ${new Date().toISOString()}.

Available groups:
${groups.map((g) => `- ${g.id}: ${g.name}`).join("\n") || "- none"}

Available categories:
${categories.map((c) => `- ${c.id}: ${c.name}`).join("\n") || "- none"}`;
}

export async function parseExpenseFromText(
  text: string,
  groups: SplitwiseGroup[],
  categories: SplitwiseCategory[],
): Promise<ParsedExpense> {
  const client = new Anthropic({ apiKey: config.anthropicApiKey() });

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    system: buildSystemPrompt(groups, categories),
    messages: [{ role: "user", content: text }],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Claude did not return text");
  }

  return parseJsonResponse(textBlock.text);
}

export async function parseExpenseFromImage(
  imageBase64: string,
  mimeType: string,
  caption: string | undefined,
  groups: SplitwiseGroup[],
  categories: SplitwiseCategory[],
): Promise<ParsedExpense> {
  const client = new Anthropic({ apiKey: config.anthropicApiKey() });

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    system: buildSystemPrompt(groups, categories),
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mimeType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
              data: imageBase64,
            },
          },
          {
            type: "text",
            text:
              caption?.trim() ||
              "Extract the expense from this receipt image and return JSON only.",
          },
        ],
      },
    ],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Claude did not return text");
  }

  return parseJsonResponse(textBlock.text);
}

function parseJsonResponse(text: string): ParsedExpense {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error(`Could not parse expense JSON from model response: ${text}`);
  }

  const parsed = JSON.parse(jsonMatch[0]) as ParsedExpense;

  if (!parsed.cost || !parsed.description) {
    throw new Error("Parsed expense is missing required fields");
  }

  return {
    ...parsed,
    confidence: parsed.confidence ?? "medium",
    missing_fields: parsed.missing_fields ?? [],
    raw_summary: parsed.raw_summary ?? parsed.description,
    split_equally: parsed.split_equally ?? true,
  };
}
