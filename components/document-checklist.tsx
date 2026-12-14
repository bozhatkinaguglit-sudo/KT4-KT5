"use client";

import Image from "next/image";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";
import { useState } from "react";
import { AiHintCards, type AiBlockState } from "@/components/ai-hint-cards";
import { createClient } from "@/lib/supabase/client";
import { formatPriceRub, type FlatRecord } from "@/lib/flat-records";
import type { LlmUiState } from "@/lib/ai-check";
import type { ParsedDocument } from "@/lib/documents";
import {
  acknowledgeLabel,
  attentionTitle,
  backToHomeLabel,
  contractDocument,
} from "@/lib/document-details";

interface DocumentChecklistProps {
  flat: FlatRecord;
  userId: string;
  initialAcknowledged: boolean;
  document: ParsedDocument | null;
  documentLoadFailed: boolean;
  llmState: LlmUiState | null;
}

export function DocumentChecklist({
  flat,
  userId,
  initialAcknowledged,
  document,
  documentLoadFailed,
  llmState,
}: DocumentChecklistProps) {
  const [acknowledged, setAcknowledged] = useState(initialAcknowledged);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aiState: AiBlockState =
    llmState === "loading"
      ? "loading"
      : llmState === "error" || documentLoadFailed
        ? "error"
        : llmState === "timeout"
          ? "timeout"
          : document?.notContract
            ? "not_contract"
            : document && document.hints.length > 0
              ? "hints"
              : "empty";
  const aiHints = document?.hints ?? [];

  async function handleToggle(nextValue: boolean) {
    const previousValue = acknowledged;
    setAcknowledged(nextValue);
    setError(null);
    setSaving(true);

    const supabase = createClient();

    try {
      if (nextValue) {
        const { error: insertError } = await supabase.from("flat_acks").upsert(
          { user_id: userId, flat_id: flat.id },
          { onConflict: "user_id,flat_id", ignoreDuplicates: true },
        );

        if (insertError) {
          Sentry.captureException(insertError);
          setAcknowledged(previousValue);
          setError("Не получилось сохранить отметку. Попробуйте ещё раз.");
          return;
        }
      } else {
        const { error: deleteError } = await supabase
          .from("flat_acks")
          .delete()
          .eq("user_id", userId)
          .eq("flat_id", flat.id);

        if (deleteError) {
          Sentry.captureException(deleteError);
          setAcknowledged(previousValue);
          setError("Не получилось сохранить отметку. Попробуйте ещё раз.");
          return;
        }
      }
    } catch (error) {
      Sentry.captureException(error);
      setAcknowledged(previousValue);
      setError("Не получилось сохранить отметку. Попробуйте ещё раз.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex-1 px-screen pb-8 pt-5">
      <article className="rounded-card border border-muted/40 bg-surface p-5">
        <p className="text-card font-semibold text-muted">Квартира для проверки</p>
        <h2 className="mt-2 text-section font-bold text-text">{flat.title}</h2>
        {flat.address ? (
          <p className="mt-2 text-subtitle text-muted">{flat.address}</p>
        ) : null}
        <p className="mt-3 text-price font-bold text-text">{formatPriceRub(flat.price_rub)}</p>
      </article>

      <section className="mt-5" aria-labelledby="contract-title">
        <div className="rounded-card border border-muted/50 bg-surface p-card">
          <div className="flex gap-3">
            <Image
              src={contractDocument.preview}
              alt={contractDocument.previewAlt}
              width={72}
              height={102}
              className="h-auto shrink-0 rounded-photo border border-muted/30 object-cover"
            />
            <div className="min-w-0 py-1">
              <h2 id="contract-title" className="text-price font-bold leading-tight text-text">
                {contractDocument.title}
              </h2>
              <p className="mt-2 text-card leading-snug text-muted-2">
                {contractDocument.meta}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-7" aria-labelledby="attention-title">
        <h2 id="attention-title" className="text-section font-bold text-text">
          {attentionTitle}
        </h2>

        <div className="mt-4">
          <AiHintCards state={aiState} hints={aiHints} />
        </div>
      </section>

      <label className="mt-6 flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => handleToggle(event.target.checked)}
          disabled={saving}
          className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
        />
        <span className="text-subtitle leading-snug text-text">
          {acknowledgeLabel}
        </span>
      </label>

      {error ? (
        <p className="mt-3 text-card text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <Link
        href="/"
        className="mt-6 flex w-full items-center justify-center rounded-card bg-accent px-4 py-3 text-subtitle font-bold text-text"
      >
        {backToHomeLabel}
      </Link>
    </div>
  );
}
