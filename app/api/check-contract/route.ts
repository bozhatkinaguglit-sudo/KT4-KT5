import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import {
  checkContract,
  LLM_COOLDOWN_MS,
  LlmError,
} from "@/lib/llm/check-contract";
import {
  MAX_CONTRACT_CHARS,
  MIN_CONTRACT_CHARS,
  NOT_CONTRACT_MARKER,
} from "@/lib/llm/schema";
import { createClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const GENERIC_ERROR_MESSAGE =
  "Не удалось проверить договор, попробуйте ещё раз";

function errorResponse(
  status: number,
  message: string,
  code: "error" | "timeout" = "error",
) {
  return NextResponse.json({ code, message }, { status });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json().catch(() => null);

    if (
      !isRecord(body) ||
      typeof body.flat_id !== "string" ||
      typeof body.contract_text !== "string"
    ) {
      return errorResponse(400, "Некорректный запрос");
    }

    const flatId = body.flat_id.trim();
    if (!UUID_PATTERN.test(flatId)) {
      return errorResponse(400, "Некорректный идентификатор квартиры");
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return errorResponse(401, "Войдите, чтобы проверять договор");
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      Sentry.captureException(profileError);
      return errorResponse(502, GENERIC_ERROR_MESSAGE);
    }

    if (profile?.role !== "landlord") {
      return errorResponse(403, "Проверять договор может только арендодатель");
    }

    const { data: flat, error: flatError } = await supabase
      .from("flats")
      .select("id")
      .eq("id", flatId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (flatError) {
      Sentry.captureException(flatError);
      return errorResponse(502, GENERIC_ERROR_MESSAGE);
    }

    if (!flat) {
      return errorResponse(403, "Это не ваша квартира");
    }

    const contractText = body.contract_text.trim();

    if (contractText.length < MIN_CONTRACT_CHARS) {
      return errorResponse(400, "Вставьте текст договора");
    }

    if (contractText.length > MAX_CONTRACT_CHARS) {
      return errorResponse(
        400,
        "Текст договора слишком длинный (до 20 000 символов)",
      );
    }

    const { data: existing, error: existingError } = await supabase
      .from("documents")
      .select("id,ai_checked_at")
      .eq("flat_id", flatId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingError) {
      Sentry.captureException(existingError);
      return errorResponse(502, GENERIC_ERROR_MESSAGE);
    }

    if (existing?.ai_checked_at) {
      const checkedAt = Date.parse(String(existing.ai_checked_at));
      if (Number.isFinite(checkedAt) && Date.now() - checkedAt < LLM_COOLDOWN_MS) {
        return errorResponse(429, "Подождите немного и повторите");
      }
    }

    const result = await checkContract(contractText);
    const aiCheckedAt = new Date().toISOString();
    const hints = result.is_rental_contract
      ? result.points
      : NOT_CONTRACT_MARKER;

    if (existing) {
      const { error: updateError } = await supabase
        .from("documents")
        .update({
          contract_text: contractText,
          ai_hints: hints,
          ai_checked_at: aiCheckedAt,
        })
        .eq("id", existing.id);

      if (updateError) {
        Sentry.captureException(updateError);
        return errorResponse(502, GENERIC_ERROR_MESSAGE);
      }
    } else {
      const { error: insertError } = await supabase.from("documents").insert({
        flat_id: flatId,
        owner_id: user.id,
        title: "Договор аренды",
        contract_text: contractText,
        ai_hints: hints,
        ai_checked_at: aiCheckedAt,
      });

      if (insertError) {
        Sentry.captureException(insertError);
        return errorResponse(502, GENERIC_ERROR_MESSAGE);
      }
    }

    if (!result.is_rental_contract) {
      return NextResponse.json({
        is_rental_contract: false,
        points: [],
      });
    }

    return NextResponse.json(result);
  } catch (error) {
    Sentry.captureException(error);

    if (error instanceof LlmError) {
      return errorResponse(
        error.code === "timeout" ? 504 : 502,
        error.message,
        error.code,
      );
    }

    return errorResponse(500, GENERIC_ERROR_MESSAGE);
  }
}
