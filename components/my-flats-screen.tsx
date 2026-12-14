"use client";

import Image from "next/image";
import * as Sentry from "@sentry/nextjs";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ContractCheck } from "@/components/contract-check";
import { LogoutButton } from "@/components/logout-button";
import { createClient } from "@/lib/supabase/client";
import { formatPriceRub, type FlatDraft, type FlatRecord } from "@/lib/flat-records";
import { contractDocument } from "@/lib/document-details";
import type { LlmUiState } from "@/lib/ai-check";
import type { ParsedDocument } from "@/lib/documents";
import {
  validateFlatDraft,
  type FlatFormErrors,
} from "@/lib/flat-validation";
import flatPhoto from "@/docs/design/photos/flat-1-79000.jpg";

type PageState = "success" | "loading" | "empty" | "error";

interface Props {
  initialFlats: FlatRecord[];
  ownerId: string;
  state: PageState;
  initialDocuments: Record<string, ParsedDocument>;
  llmState: LlmUiState | null;
}

const emptyDraft: FlatDraft = {
  title: "",
  address: "",
  price: "",
  description: "",
};

function draftFromFlat(flat: FlatRecord): FlatDraft {
  return {
    title: flat.title,
    address: flat.address,
    price: String(flat.price_rub),
    description: flat.description,
  };
}

function LoadingBlock({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-card bg-track/40 ${className}`} aria-hidden="true" />;
}

export function MyFlatsScreen({
  initialFlats,
  ownerId,
  state,
  initialDocuments,
  llmState,
}: Props) {
  const router = useRouter();
  const [flats, setFlats] = useState<FlatRecord[]>(initialFlats);
  const [mode, setMode] = useState<"idle" | "create" | "edit">("idle");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<FlatDraft>(emptyDraft);
  const [errors, setErrors] = useState<FlatFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  function openCreate() {
    setMode("create");
    setEditingId(null);
    setDraft(emptyDraft);
    setErrors({});
    setListError(null);
  }

  function openEdit(flat: FlatRecord) {
    setMode("edit");
    setEditingId(flat.id);
    setDraft(draftFromFlat(flat));
    setErrors({});
    setListError(null);
  }

  function closeForm() {
    setMode("idle");
    setEditingId(null);
    setDraft(emptyDraft);
    setErrors({});
  }

  function updateDraft(field: keyof FlatDraft, value: string) {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (field === "title") return { ...prev, title: undefined, form: undefined };
      if (field === "price") return { ...prev, price: undefined, form: undefined };
      return { ...prev, form: undefined };
    });
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setListError(null);
    const nextErrors = validateFlatDraft(draft);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    const supabase = createClient();
    const payload = {
      title: draft.title.trim(),
      address: draft.address.trim(),
      price_rub: Number(draft.price.trim()),
      description: draft.description.trim(),
    };

    try {
      if (mode === "create") {
        const { data, error } = await supabase
          .from("flats")
          .insert({ ...payload, owner_id: ownerId })
          .select("id,owner_id,title,address,price_rub,description,created_at")
          .single();

        if (error || !data) {
          if (error) Sentry.captureException(error);
          setErrors({ form: "Не получилось сохранить, попробуйте ещё раз." });
          return;
        }

        setFlats((prev) => [data as FlatRecord, ...prev]);
        closeForm();
        router.refresh();
        return;
      }

      if (mode === "edit" && editingId) {
        const { data, error } = await supabase
          .from("flats")
          .update(payload)
          .eq("id", editingId)
          .eq("owner_id", ownerId)
          .select("id,owner_id,title,address,price_rub,description,created_at")
          .single();

        if (error || !data) {
          if (error) Sentry.captureException(error);
          setErrors({ form: "Не получилось сохранить, попробуйте ещё раз." });
          return;
        }

        setFlats((prev) => prev.map((flat) => (flat.id === editingId ? (data as FlatRecord) : flat)));
        closeForm();
        router.refresh();
      }
    } catch (error) {
      Sentry.captureException(error);
      setErrors({ form: "Не получилось сохранить, попробуйте ещё раз." });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(flatId: string) {
    setDeletingId(flatId);
    setListError(null);
    const supabase = createClient();

    try {
      const { error } = await supabase
        .from("flats")
        .delete()
        .eq("id", flatId)
        .eq("owner_id", ownerId);

      if (error) {
        Sentry.captureException(error);
        setListError("Не получилось удалить, попробуйте ещё раз.");
        return;
      }

      setFlats((prev) => prev.filter((flat) => flat.id !== flatId));
      setConfirmDeleteId(null);
      router.refresh();
    } catch (error) {
      Sentry.captureException(error);
      setListError("Не получилось удалить, попробуйте ещё раз.");
    } finally {
      setDeletingId(null);
    }
  }

  const showRealList = state === "success";
  const isEmpty = showRealList && flats.length === 0 && mode !== "create";

  return (
    <>
      <header className="bg-surface pb-6 pt-12 text-center">
        <h1 className="text-screen-title font-bold">Ваши публикации</h1>
      </header>

      <div className="flex-1 bg-bg px-screen pb-8 pt-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-section font-bold text-text">Лист проверки:</h2>
          <LogoutButton />
        </div>

        {state === "loading" ? (
          <div className="mt-5" aria-label="Загрузка публикаций" role="status">
            <LoadingBlock className="h-28 w-full" />
            <LoadingBlock className="mt-5 h-28 w-full" />
            <LoadingBlock className="mt-5 h-12 w-full" />
            <p className="mt-6 text-center text-subtitle text-muted">Загружаем публикации...</p>
          </div>
        ) : null}

        {state === "empty" ? (
          <div className="mt-5 rounded-card border border-muted/40 bg-surface px-5 py-6 text-center">
            <h2 className="text-section font-bold text-text">У вас пока нет публикаций</h2>
            <p className="mt-3 text-subtitle leading-snug text-muted">
              Добавьте первую квартиру, чтобы арендатор мог её проверить.
            </p>
            <a
              href="/my-flats?state=success"
              className="mt-5 inline-flex w-full items-center justify-center rounded-card bg-primary px-4 py-3 text-subtitle font-bold text-surface"
            >
              Добавить квартиру
            </a>
          </div>
        ) : null}

        {state === "error" ? (
          <div className="mt-5 rounded-card border border-muted/40 bg-surface px-5 py-6 text-center">
            <h2 className="text-section font-bold text-text">Не удалось загрузить публикации</h2>
            <p className="mt-3 text-subtitle leading-snug text-muted">
              Проверьте подключение и попробуйте ещё раз.
            </p>
            <a
              href="/my-flats?state=success"
              className="mt-5 inline-flex w-full items-center justify-center rounded-card bg-primary px-4 py-3 text-subtitle font-bold text-surface"
            >
              Попробовать снова
            </a>
          </div>
        ) : null}

        {showRealList ? (
          <>
            {mode === "idle" && !isEmpty ? (
              <button
                type="button"
                onClick={openCreate}
                className="mt-5 inline-flex w-full items-center justify-center rounded-card bg-primary px-4 py-3 text-subtitle font-bold text-surface"
              >
                Добавить квартиру
              </button>
            ) : null}

            {listError ? (
              <p className="mt-4 text-subtitle text-danger" role="alert">
                {listError}
              </p>
            ) : null}

            {mode !== "idle" ? (
              <form
                className="mt-5 rounded-card border border-muted/40 bg-surface p-5"
                onSubmit={handleSave}
                noValidate
              >
                <h2 className="text-section font-bold text-text">
                  {mode === "create" ? "Новая квартира" : "Изменить квартиру"}
                </h2>

                <div className="mt-4 flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-card font-semibold text-text" htmlFor="flat-title">
                      Название
                    </label>
                    <input
                      id="flat-title"
                      className={errors.title ? "login-input login-input-error" : "login-input"}
                      value={draft.title}
                      onChange={(e) => updateDraft("title", e.target.value)}
                      placeholder="Например, Студия у метро"
                      aria-invalid={errors.title ? true : undefined}
                      aria-describedby={errors.title ? "flat-title-error" : undefined}
                    />
                    {errors.title ? (
                      <p id="flat-title-error" className="login-field-error" role="alert">
                        {errors.title}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-card font-semibold text-text" htmlFor="flat-address">
                      Адрес
                    </label>
                    <input
                      id="flat-address"
                      className="login-input"
                      value={draft.address}
                      onChange={(e) => updateDraft("address", e.target.value)}
                      placeholder="Город, улица, дом"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-card font-semibold text-text" htmlFor="flat-price">
                      Цена в месяц (₽)
                    </label>
                    <input
                      id="flat-price"
                      className={errors.price ? "login-input login-input-error" : "login-input"}
                      value={draft.price}
                      onChange={(e) => updateDraft("price", e.target.value)}
                      placeholder="50000"
                      inputMode="numeric"
                      aria-invalid={errors.price ? true : undefined}
                      aria-describedby={errors.price ? "flat-price-error" : undefined}
                    />
                    {errors.price ? (
                      <p id="flat-price-error" className="login-field-error" role="alert">
                        {errors.price}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-card font-semibold text-text" htmlFor="flat-description">
                      Описание
                    </label>
                    <textarea
                      id="flat-description"
                      className="login-input min-h-24 resize-y"
                      value={draft.description}
                      onChange={(e) => updateDraft("description", e.target.value)}
                      placeholder="Коротко о квартире"
                    />
                  </div>
                </div>

                {errors.form ? (
                  <p className="mt-4 text-subtitle text-danger" role="alert">
                    {errors.form}
                  </p>
                ) : null}

                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    onClick={closeForm}
                    className="inline-flex flex-1 items-center justify-center rounded-card border border-muted/40 bg-surface px-4 py-3 text-subtitle font-bold text-text"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex flex-1 items-center justify-center rounded-card bg-primary px-4 py-3 text-subtitle font-bold text-surface disabled:opacity-70"
                  >
                    {saving ? "Сохраняем..." : "Сохранить"}
                  </button>
                </div>
              </form>
            ) : null}

            {isEmpty ? (
              <div className="mt-5 rounded-card border border-muted/40 bg-surface px-5 py-6 text-center">
                <h2 className="text-section font-bold text-text">У вас пока нет публикаций</h2>
                <p className="mt-3 text-subtitle leading-snug text-muted">
                  Добавьте первую квартиру, чтобы арендатор мог её проверить.
                </p>
                <button
                  type="button"
                  onClick={openCreate}
                  className="mt-5 inline-flex w-full items-center justify-center rounded-card bg-primary px-4 py-3 text-subtitle font-bold text-surface"
                >
                  Добавить квартиру
                </button>
              </div>
            ) : null}

            <div className="mt-5 flex flex-col gap-5">
              {flats.map((flat, index) => (
                <section key={flat.id} aria-label={flat.title} className="flex flex-col gap-3">
                  <article className="flex items-center gap-3 rounded-card border border-muted/50 bg-surface p-card">
                    <Image
                      src={flatPhoto}
                      alt="Фото квартиры"
                      width={93}
                      height={93}
                      className="h-photo w-photo shrink-0 rounded-photo object-cover"
                    />
                    <div className="min-w-0 flex-1 py-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-price font-bold text-text">
                          {formatPriceRub(flat.price_rub)} / мес.
                        </p>
                        <span className="shrink-0 text-muted" aria-hidden="true">
                          <svg viewBox="0 0 24 24" className="h-5 w-5">
                            <path d="M9 6.5 14.5 12 9 17.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </span>
                      </div>
                      <p className="mt-1 text-card leading-snug text-muted-2">
                        {flat.title}
                      </p>
                      <p className="mt-1 text-card leading-snug text-muted-2">
                        {flat.address || flat.description || "Адрес не указан"}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className="badge badge--verified">проверено</span>
                        <span className="badge badge--ai">ИИ рекомендует</span>
                      </div>
                    </div>
                  </article>

                  <article className="rounded-card border border-muted/50 bg-surface p-card">
                    <div className="flex gap-3">
                      <Image
                        src={contractDocument.preview}
                        alt={contractDocument.previewAlt}
                        width={72}
                        height={102}
                        className="h-auto shrink-0 rounded-photo border border-muted/30 object-cover"
                      />
                      <div className="min-w-0 py-1">
                        <h2 className="text-price font-bold leading-tight text-text">
                          {contractDocument.title}
                        </h2>
                        <p className="mt-2 text-card leading-snug text-muted-2">
                          {contractDocument.meta}
                        </p>
                      </div>
                    </div>

                    {confirmDeleteId === flat.id ? (
                      <div className="mt-4 rounded-card border border-muted/40 bg-bg px-4 py-4">
                        <p className="text-subtitle text-text">Удалить публикацию? Это нельзя отменить.</p>
                        <div className="mt-3 flex gap-3">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex flex-1 items-center justify-center rounded-card border border-muted/40 bg-surface px-3 py-3 text-subtitle font-bold text-text"
                            disabled={deletingId === flat.id}
                          >
                            Отмена
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(flat.id)}
                            className="inline-flex flex-1 items-center justify-center rounded-card bg-danger/10 px-3 py-3 text-subtitle font-bold text-danger disabled:opacity-70"
                            disabled={deletingId === flat.id}
                          >
                            {deletingId === flat.id ? "Удаляем..." : "Да, удалить"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => openEdit(flat)}
                          className="inline-flex items-center justify-center rounded-card bg-badge-ok-bg px-3 py-3 text-subtitle font-bold text-primary"
                        >
                          Изменить
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(flat.id);
                            setListError(null);
                          }}
                          className="inline-flex items-center justify-center rounded-card bg-danger/10 px-3 py-3 text-subtitle font-bold text-danger"
                        >
                          Удалить
                        </button>
                      </div>
                    )}
                  </article>

                  <ContractCheck
                    flatId={flat.id}
                    initialDocument={initialDocuments[flat.id]}
                    demoState={index === 0 ? llmState : null}
                  />
                </section>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}
