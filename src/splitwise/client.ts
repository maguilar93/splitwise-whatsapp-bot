import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { config } from "../config.js";
import type { ParsedExpense, SplitwiseCategory, SplitwiseGroup } from "../types.js";

const API_BASE = "https://secure.splitwise.com/api/v3.0";
const TOKEN_PATH = path.join("data", "splitwise-token.json");

interface TokenStore {
  access_token: string;
}

async function loadToken(): Promise<string> {
  const apiKey = config.splitwiseApiKey();
  if (apiKey) return apiKey;

  try {
    const raw = await readFile(TOKEN_PATH, "utf8");
    const parsed = JSON.parse(raw) as TokenStore;
    if (!parsed.access_token) {
      throw new Error("No access_token in token file");
    }
    return parsed.access_token;
  } catch {
    throw new Error(
      "No Splitwise credentials found. Set SPLITWISE_API_KEY or run `npm run auth:splitwise`.",
    );
  }
}

export async function saveOAuthToken(accessToken: string): Promise<void> {
  await mkdir(path.dirname(TOKEN_PATH), { recursive: true });
  await writeFile(
    TOKEN_PATH,
    JSON.stringify({ access_token: accessToken }, null, 2),
    "utf8",
  );
}

async function splitwiseRequest<T>(
  endpoint: string,
  init: RequestInit = {},
): Promise<T> {
  const token = await loadToken();
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  const body = (await response.json()) as T & { errors?: Record<string, string> };

  if (!response.ok) {
    const message =
      body.errors && typeof body.errors === "object"
        ? Object.values(body.errors).join(", ")
        : response.statusText;
    throw new Error(`Splitwise API error (${response.status}): ${message}`);
  }

  if (body.errors && Object.keys(body.errors).length > 0) {
    throw new Error(
      `Splitwise rejected the request: ${Object.values(body.errors).join(", ")}`,
    );
  }

  return body;
}

export async function getGroups(): Promise<SplitwiseGroup[]> {
  const data = await splitwiseRequest<{ groups: Array<{ id: number; name: string }> }>(
    "/get_groups",
  );
  return data.groups.map((group) => ({ id: group.id, name: group.name }));
}

export async function getCategories(): Promise<SplitwiseCategory[]> {
  const data = await splitwiseRequest<{
    categories: Array<{ id: number; name: string }>;
  }>("/get_categories");
  return data.categories.map((category) => ({
    id: category.id,
    name: category.name,
  }));
}

export async function createExpense(expense: ParsedExpense): Promise<{
  id: number;
  description: string;
  cost: string;
}> {
  const groupId = expense.group_id ?? config.defaultGroupId();
  if (!groupId) {
    throw new Error(
      "No group_id provided. Set SPLITWISE_DEFAULT_GROUP_ID or mention the group in your message.",
    );
  }

  const payload = {
    cost: expense.cost,
    description: expense.description,
    details: expense.details ?? "",
    date: expense.date ?? new Date().toISOString(),
    currency_code: expense.currency_code ?? config.defaultCurrency(),
    category_id: expense.category_id,
    group_id: groupId,
    split_equally: expense.split_equally ?? true,
  };

  const data = await splitwiseRequest<{
    expenses: Array<{ id: number; description: string; cost: string }>;
  }>("/create_expense", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  const created = data.expenses[0];
  if (!created) {
    throw new Error("Splitwise did not return the created expense");
  }

  return created;
}
