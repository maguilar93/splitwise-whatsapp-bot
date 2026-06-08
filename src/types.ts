export interface ParsedExpense {
  cost: string;
  description: string;
  details?: string;
  date?: string;
  currency_code?: string;
  category_id?: number;
  group_id?: number;
  split_equally?: boolean;
  confidence: "high" | "medium" | "low";
  missing_fields: string[];
  raw_summary: string;
}

export interface SplitwiseGroup {
  id: number;
  name: string;
}

export interface SplitwiseCategory {
  id: number;
  name: string;
}
