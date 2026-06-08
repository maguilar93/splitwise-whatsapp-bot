import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name];
  return value?.trim() || undefined;
}

export const config = {
  anthropicApiKey: () => required("ANTHROPIC_API_KEY"),
  openaiApiKey: () => required("OPENAI_API_KEY"),
  splitwiseApiKey: () => optional("SPLITWISE_API_KEY"),
  splitwiseConsumerKey: () => optional("SPLITWISE_CONSUMER_KEY"),
  splitwiseConsumerSecret: () => optional("SPLITWISE_CONSUMER_SECRET"),
  splitwiseRedirectUri: () =>
    optional("SPLITWISE_REDIRECT_URI") ?? "http://localhost:3000/callback",
  defaultGroupId: () => {
    const raw = optional("SPLITWISE_DEFAULT_GROUP_ID");
    if (!raw) return undefined;
    const id = Number(raw);
    if (!Number.isFinite(id)) {
      throw new Error("SPLITWISE_DEFAULT_GROUP_ID must be a number");
    }
    return id;
  },
  defaultCurrency: () => optional("SPLITWISE_DEFAULT_CURRENCY") ?? "USD",
  allowedNumbers: () => {
    const raw = optional("ALLOWED_NUMBERS");
    if (!raw) return new Set<string>();
    return new Set(
      raw
        .split(",")
        .map((n) => n.trim().replace(/\D/g, ""))
        .filter(Boolean),
    );
  },
};
