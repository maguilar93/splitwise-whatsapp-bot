import type { Message, MessageMedia } from "whatsapp-web.js";
import { parseExpenseFromImage, parseExpenseFromText } from "../ai/parser.js";
import { transcribeVoiceMessage } from "../ai/transcribe.js";
import { config } from "../config.js";
import { createExpense, getCategories, getGroups } from "../splitwise/client.js";
import type { ParsedExpense } from "../types.js";

const HELP_TEXT = `Splitwise expense bot

Send me:
• a voice message describing an expense
• a receipt photo (optional caption)
• plain text like "dinner 42.50 with roommates"

Commands:
• help — show this message
• groups — list your Splitwise groups`;

function normalizePhone(number: string): string {
  return number.replace(/\D/g, "");
}

function isAllowedSender(message: Message): boolean {
  const allowed = config.allowedNumbers();
  if (allowed.size === 0) {
    return message.fromMe;
  }

  const sender = normalizePhone(message.from.split("@")[0] ?? "");
  return allowed.has(sender);
}

async function downloadMedia(message: Message): Promise<Buffer> {
  const media = await message.downloadMedia();
  if (!media?.data) {
    throw new Error("Could not download media from WhatsApp");
  }
  return Buffer.from(media.data, "base64");
}

function formatConfirmation(expense: ParsedExpense, splitwiseId: number): string {
  const currency = expense.currency_code ?? config.defaultCurrency();
  return [
    "Expense logged in Splitwise",
    `• ${expense.description}`,
    `• ${currency} ${expense.cost}`,
    `• ID: ${splitwiseId}`,
    expense.raw_summary ? `• ${expense.raw_summary}` : undefined,
  ]
    .filter(Boolean)
    .join("\n");
}

async function processParsedExpense(
  parsed: ParsedExpense,
  reply: (text: string) => Promise<unknown>,
): Promise<void> {
  if (parsed.confidence === "low" || parsed.missing_fields.length > 0) {
    await reply(
      [
        "I understood this, but I'm not fully confident:",
        parsed.raw_summary,
        parsed.missing_fields.length
          ? `Missing: ${parsed.missing_fields.join(", ")}`
          : undefined,
        "",
        `Parsed amount: ${parsed.cost}`,
        `Parsed description: ${parsed.description}`,
        "",
        "Reply with corrected details or send a clearer message.",
      ]
        .filter(Boolean)
        .join("\n"),
    );
    return;
  }

  const created = await createExpense(parsed);
  await reply(formatConfirmation(parsed, created.id));
}

export function registerMessageHandlers(
  client: { on: (event: "message", listener: (message: Message) => Promise<void>) => void },
): void {
  client.on("message", async (message: Message) => {
    if (message.isStatus || !isAllowedSender(message)) {
      return;
    }

    const reply = async (text: string) => message.reply(text);

    try {
      const body = message.body?.trim().toLowerCase();

      if (body === "help" || body === "/help") {
        await reply(HELP_TEXT);
        return;
      }

      if (body === "groups" || body === "/groups") {
        const groups = await getGroups();
        const lines = groups.map((group) => `• ${group.id}: ${group.name}`);
        await reply(lines.length ? lines.join("\n") : "No groups found.");
        return;
      }

      const [groups, categories] = await Promise.all([getGroups(), getCategories()]);

      if (message.hasMedia && message.type === "ptt") {
        await reply("Transcribing voice message...");
        const audio = await downloadMedia(message);
        const transcript = await transcribeVoiceMessage(audio);
        await reply(`Heard: "${transcript}"`);
        const parsed = await parseExpenseFromText(transcript, groups, categories);
        await processParsedExpense(parsed, reply);
        return;
      }

      if (message.hasMedia && message.type === "image") {
        await reply("Reading receipt...");
        const image = await downloadMedia(message);
        const media = (await message.downloadMedia()) as MessageMedia;
        const mimeType = media.mimetype || "image/jpeg";
        const parsed = await parseExpenseFromImage(
          image.toString("base64"),
          mimeType,
          message.body,
          groups,
          categories,
        );
        await processParsedExpense(parsed, reply);
        return;
      }

      if (message.body?.trim()) {
        const parsed = await parseExpenseFromText(message.body.trim(), groups, categories);
        await processParsedExpense(parsed, reply);
      }
    } catch (error) {
      const messageText = error instanceof Error ? error.message : String(error);
      console.error("Failed to handle message:", error);
      await reply(`Sorry, something went wrong: ${messageText}`);
    }
  });
}
