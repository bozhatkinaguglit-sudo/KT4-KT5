import * as Sentry from "@sentry/nextjs";
import { redirect } from "next/navigation";
import { MyFlatsScreen } from "@/components/my-flats-screen";
import { PhoneShell } from "@/components/phone-shell";
import { createClient } from "@/lib/supabase/server";
import { homePathForRole, isRole } from "@/lib/auth";
import { resolveLlmUiState } from "@/lib/ai-check";
import {
  latestDocumentsByFlat,
  type DocumentRecord,
  type ParsedDocument,
} from "@/lib/documents";
import type { FlatRecord } from "@/lib/flat-records";

type PageState = "success" | "loading" | "empty" | "error";

interface MyFlatsPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

function resolveState(value: string | string[] | undefined): PageState {
  if (value === "loading" || value === "empty" || value === "error" || value === "success") {
    return value;
  }
  return "success";
}

export default async function MyFlatsPage({ searchParams }: MyFlatsPageProps) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = isRole(profile?.role) ? profile.role : "tenant";
  if (role !== "landlord") {
    redirect(homePathForRole(role));
  }

  const params = await searchParams;
  const state = resolveState(params.state);
  const llmState = resolveLlmUiState(params.llm);

  let flats: FlatRecord[] = [];
  if (state === "success") {
    const { data } = await supabase
      .from("flats")
      .select("id,owner_id,title,address,price_rub,description,created_at")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false });

    flats = (data ?? []) as FlatRecord[];
  }

  let initialDocuments: Record<string, ParsedDocument> = {};
  if (state === "success" && flats.length > 0) {
    const { data, error } = await supabase
      .from("documents")
      .select("flat_id,contract_text,ai_hints,ai_checked_at,created_at")
      .in(
        "flat_id",
        flats.map((flat) => flat.id),
      )
      .order("created_at", { ascending: false });

    if (error) {
      Sentry.captureException(error);
    } else {
      initialDocuments = latestDocumentsByFlat(
        (data ?? []) as DocumentRecord[],
      );
    }
  }

  return (
    <PhoneShell activeTab="profile">
      <MyFlatsScreen
        initialFlats={flats}
        ownerId={user.id}
        state={state}
        initialDocuments={initialDocuments}
        llmState={llmState}
      />
    </PhoneShell>
  );
}
