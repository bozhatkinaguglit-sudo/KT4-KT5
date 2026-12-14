import { parseStoredHints, type AiHintPoint } from "@/lib/llm/schema";

export interface DocumentRecord {
  flat_id: string;
  contract_text: string;
  ai_hints: unknown;
  ai_checked_at: string | null;
  created_at?: string | null;
}

export interface ParsedDocument {
  flatId: string;
  contractText: string;
  hints: AiHintPoint[];
  notContract: boolean;
  checkedAt: string | null;
}

export function parseDocumentRow(row: DocumentRecord): ParsedDocument {
  const stored = parseStoredHints(row.ai_hints);

  return {
    flatId: row.flat_id,
    contractText: row.contract_text,
    hints: stored.hints,
    notContract: stored.notContract,
    checkedAt: row.ai_checked_at,
  };
}

export function latestDocumentsByFlat(
  rows: DocumentRecord[],
): Record<string, ParsedDocument> {
  const sorted = [...rows].sort((a, b) =>
    String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")),
  );
  const result: Record<string, ParsedDocument> = {};

  for (const row of sorted) {
    if (result[row.flat_id]) continue;
    result[row.flat_id] = parseDocumentRow(row);
  }

  return result;
}
