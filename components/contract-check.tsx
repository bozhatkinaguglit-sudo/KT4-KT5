"use client";

import * as Sentry from "@sentry/nextjs";
import { useState } from "react";
import { AiHintCards, type AiBlockState } from "@/components/ai-hint-cards";
import {
  aiMessages,
  parseCheckResponse,
  type LlmUiState,
} from "@/lib/ai-check";
import type { ParsedDocument } from "@/lib/documents";
import {
  MAX_CONTRACT_CHARS,
  type AiHintPoint,
} from "@/lib/llm/schema";

type BlockState = AiBlockState | "idle";

interface ContractCheckProps {
  flatId: string;
  initialDocument?: ParsedDocument;
  demoState?: LlmUiState | null;
}

function initialBlockState(
  initialDocument: ParsedDocument | undefined,
  demoState: LlmUiState | null | undefined,
): BlockState {
  if (demoState) {
    return demoState;
  }

  if (!initialDocument) {
    return "idle";
  }

  if (initialDocument.notContract) {
    return "not_contract";
  }

  if (initialDocument.hints.length > 0) {
    return "hints";
  }

  if (initialDocument.checkedAt) {
    return "empty";
  }

  return "idle";
}

export function ContractCheck({
  flatId,
  initialDocument,
  demoState,
}: ContractCheckProps) {
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState(initialDocument?.contractText ?? "");
  const [hints, setHints] = useState<AiHintPoint[]>(
    initialDocument?.hints ?? [],
  );
  const [blockState, setBlockState] = useState<BlockState>(() =>
    initialBlockState(initialDocument, demoState),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [hasSavedText, setHasSavedText] = useState(
    Boolean(initialDocument?.contractText),
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = text.trim();

    if (value.length === 0) {
      setFormError("Вставьте текст договора");
      return;
    }

    if (value.length > MAX_CONTRACT_CHARS) {
      setFormError("Текст договора слишком длинный (до 20 000 символов)");
      return;
    }

    setFormError(null);
    setMessage(null);
    setSaving(true);

    try {
      const response = await fetch("/api/check-contract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flat_id: flatId, contract_text: text }),
      });
      const payload: unknown = await response.json().catch(() => null);
      const outcome = parseCheckResponse(response.status, payload);

      if (outcome.state === "hints") {
        setHints(outcome.hints);
        setBlockState("hints");
        setHasSavedText(true);
        setExpanded(false);
        return;
      }

      if (outcome.state === "empty") {
        setHints([]);
        setBlockState("empty");
        setHasSavedText(true);
        setExpanded(false);
        return;
      }

      if (outcome.state === "not_contract") {
        setHints([]);
        setBlockState("not_contract");
        setHasSavedText(true);
        return;
      }

      if (outcome.state === "timeout") {
        setBlockState("timeout");
        setMessage(outcome.message);
        return;
      }

      setBlockState("error");
      setMessage(outcome.message);
    } catch (error) {
      Sentry.captureException(error);
      setBlockState("error");
      setMessage(aiMessages.error);
    } finally {
      setSaving(false);
    }
  }

  const showBlock = saving || blockState !== "idle";

  return (
    <div className="rounded-card border border-muted/30 p-3">
      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          disabled={saving || demoState === "loading"}
          className="flex w-full items-center justify-center rounded-card bg-badge-ok-bg px-4 py-3 text-subtitle font-bold text-primary disabled:opacity-70"
        >
          {hasSavedText ? "Изменить договор" : "Добавить договор"}
        </button>
      ) : (
        <form className="flex flex-col gap-3" onSubmit={handleSubmit} noValidate>
          <div className="flex flex-col gap-1">
            <label
              className="text-card font-semibold text-text"
              htmlFor={`contract-text-${flatId}`}
            >
              Текст договора
            </label>
            <textarea
              id={`contract-text-${flatId}`}
              className="login-input min-h-40 resize-y"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setFormError(null);
              }}
              maxLength={MAX_CONTRACT_CHARS}
              disabled={saving}
              placeholder="Вставьте текст договора аренды"
              aria-describedby={`contract-counter-${flatId}`}
            />
            <p
              id={`contract-counter-${flatId}`}
              className="text-card text-muted"
            >
              {text.length} / 20 000
            </p>
            {formError ? (
              <p className="text-card text-danger" role="alert">
                {formError}
              </p>
            ) : null}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setExpanded(false)}
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center rounded-card border border-muted/40 bg-surface px-3 py-3 text-subtitle font-bold text-text disabled:opacity-70"
            >
              Свернуть
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center rounded-card bg-accent px-3 py-3 text-subtitle font-bold text-text disabled:opacity-70"
            >
              Попросить ИИ проверить
            </button>
          </div>
        </form>
      )}

      {showBlock ? (
        <div className="mt-3">
          <AiHintCards
            state={saving ? "loading" : (blockState as AiBlockState)}
            hints={hints}
            message={message}
          />
        </div>
      ) : null}
    </div>
  );
}
