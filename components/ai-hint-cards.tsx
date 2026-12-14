import { aiMessages } from "@/lib/ai-check";
import { aiDisclaimer } from "@/lib/document-details";
import type { AiHintPoint } from "@/lib/llm/schema";

export type AiBlockState =
  | "loading"
  | "error"
  | "timeout"
  | "hints"
  | "empty"
  | "not_contract";

interface AiHintCardsProps {
  state: AiBlockState;
  hints?: AiHintPoint[];
  message?: string | null;
}

export function AiHintCards({
  state,
  hints = [],
  message,
}: AiHintCardsProps) {
  if (state === "loading") {
    return (
      <p role="status" className="text-subtitle text-muted">
        {aiMessages.loading}
      </p>
    );
  }

  if (state === "error") {
    return (
      <p role="alert" className="text-subtitle leading-snug text-danger">
        {message ?? aiMessages.error}
      </p>
    );
  }

  if (state === "timeout") {
    return (
      <p role="alert" className="text-subtitle leading-snug text-danger">
        {message ?? aiMessages.timeout}
      </p>
    );
  }

  if (state === "empty") {
    return (
      <p className="text-subtitle leading-snug text-muted">
        {aiMessages.noRisks}
      </p>
    );
  }

  if (state === "not_contract") {
    return (
      <p className="text-subtitle leading-snug text-muted">
        {aiMessages.notContract}
      </p>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        {hints.map((hint, index) => (
          <article
            key={`${hint.clause}-${index}`}
            className="rounded-card bg-badge-ai-bg p-4"
          >
            <p className="text-subtitle font-bold leading-snug text-text">
              {hint.clause}
            </p>
            <p className="mt-2 text-card leading-snug text-text">
              <span className="font-semibold">{aiMessages.riskLabel} </span>
              {hint.issue}
            </p>
            <p className="mt-1 text-card leading-snug text-text">
              <span className="font-semibold">{aiMessages.adviceLabel} </span>
              {hint.advice}
            </p>
          </article>
        ))}
      </div>

      <p className="mt-3 text-card leading-snug text-muted">{aiDisclaimer}</p>
    </>
  );
}
