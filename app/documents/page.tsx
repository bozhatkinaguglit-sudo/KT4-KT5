import Link from "next/link";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { DocumentChecklist } from "@/components/document-checklist";
import { PhoneShell } from "@/components/phone-shell";
import { createClient } from "@/lib/supabase/server";
import { resolveLlmUiState } from "@/lib/ai-check";
import {
  parseDocumentRow,
  type DocumentRecord,
  type ParsedDocument,
} from "@/lib/documents";
import type { FlatRecord } from "@/lib/flat-records";

type PageState = "success" | "loading" | "empty" | "error";

interface DocumentsPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

function resolveState(value: string | string[] | undefined): PageState {
  if (value === "loading" || value === "empty" || value === "error" || value === "success") {
    return value;
  }
  return "success";
}

function getSingleParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string" && value.trim() !== "") {
    return value;
  }
  return undefined;
}

function StateCard({
  title,
  text,
  actionLabel,
  actionHref,
}: {
  title: string;
  text: string;
  actionLabel: string;
  actionHref: string;
}) {
  return (
    <div className="mx-screen mt-6 rounded-card border border-muted/40 bg-surface px-5 py-6 text-center">
      <h2 className="text-section font-bold text-text">{title}</h2>
      <p className="mt-3 text-subtitle leading-snug text-muted">{text}</p>
      <Link
        href={actionHref}
        className="mt-5 inline-flex w-full items-center justify-center rounded-card bg-primary px-4 py-3 text-subtitle font-bold text-surface"
      >
        {actionLabel}
      </Link>
    </div>
  );
}

function LoadingBlock({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-card bg-track/40 ${className}`} aria-hidden="true" />;
}

export default async function DocumentsPage({ searchParams }: DocumentsPageProps) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;
  const state = resolveState(params.state);
  const llmState = resolveLlmUiState(params.llm);
  const flatId = getSingleParam(params.flat);

  let flat: FlatRecord | null = null;
  let acknowledged = false;
  let loadFailed = false;
  let aiDocument: ParsedDocument | null = null;
  let documentLoadFailed = false;

  if (state === "success") {
    if (flatId) {
      const { data, error } = await supabase
        .from("flats")
        .select("id,owner_id,title,address,price_rub,description,created_at")
        .eq("id", flatId)
        .maybeSingle();

      if (error) {
        Sentry.captureException(error);
        loadFailed = true;
      } else {
        flat = (data as FlatRecord | null) ?? null;
      }
    } else {
      const { data, error } = await supabase
        .from("flats")
        .select("id,owner_id,title,address,price_rub,description,created_at")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        Sentry.captureException(error);
        loadFailed = true;
      } else {
        flat = (data as FlatRecord | null) ?? null;
      }
    }

    if (flat && !loadFailed) {
      const { data: documentRow, error: documentError } = await supabase
        .from("documents")
        .select("flat_id,contract_text,ai_hints,ai_checked_at,created_at")
        .eq("flat_id", flat.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (documentError) {
        Sentry.captureException(documentError);
        documentLoadFailed = true;
      } else if (documentRow) {
        aiDocument = parseDocumentRow(documentRow as DocumentRecord);
      }

      const { data: ack } = await supabase
        .from("flat_acks")
        .select("flat_id")
        .eq("user_id", user.id)
        .eq("flat_id", flat.id)
        .maybeSingle();

      acknowledged = Boolean(ack);
    }
  }

  const isLoading = state === "loading";
  const isError = !isLoading && (state === "error" || loadFailed);
  const isEmpty = !isLoading && !isError && (state === "empty" || (state === "success" && !flat));
  const showContent = !isLoading && !isError && !isEmpty && flat !== null;

  return (
    <PhoneShell activeTab="home">
      <header className="bg-surface pb-6 pt-12 text-center">
        <h1 className="text-screen-title font-bold">Документы</h1>
      </header>

      {isLoading ? (
        <div className="flex-1 px-screen pb-8 pt-5" aria-label="Загрузка документов" role="status">
          <LoadingBlock className="h-28 w-full" />
          <LoadingBlock className="mt-5 h-28 w-full" />
          <LoadingBlock className="mt-5 h-20 w-full" />
          <LoadingBlock className="mt-3 h-20 w-full" />
          <p className="mt-6 text-center text-subtitle text-muted">Загружаем документы...</p>
        </div>
      ) : null}

      {isEmpty ? (
        <div className="flex-1 pb-8">
          <StateCard
            title="Пока нет квартир для проверки"
            text="Когда арендодатель опубликует квартиру, она появится здесь."
            actionLabel="Вернуться на главную"
            actionHref="/"
          />
        </div>
      ) : null}

      {isError ? (
        <div className="flex-1 pb-8">
          <StateCard
            title="Не удалось загрузить документы"
            text="Что-то пошло не так. Попробуйте открыть страницу ещё раз."
            actionLabel="Попробовать снова"
            actionHref="/documents?state=success"
          />
        </div>
      ) : null}

      {showContent && flat ? (
        <DocumentChecklist
          flat={flat}
          userId={user.id}
          initialAcknowledged={acknowledged}
          document={aiDocument}
          documentLoadFailed={documentLoadFailed}
          llmState={llmState}
        />
      ) : null}
    </PhoneShell>
  );
}
