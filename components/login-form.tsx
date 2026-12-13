"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { homePathForRole, isRole, type Role } from "@/lib/auth";

type Mode = "login" | "register";
type Step = "role" | "form";

interface LoginFormProps {
  role: Role;
  state?: "default" | "error" | "success";
}

interface FormErrors {
  email?: string;
  password?: string;
  name?: string;
  form?: string;
}

function mapAuthError(message: string, mode: Mode): string {
  const normalized = message.toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return "Неверный email или пароль";
  }
  if (normalized.includes("user already registered") || normalized.includes("already been registered")) {
    return "Этот email уже зарегистрирован";
  }
  if (normalized.includes("password should be at least")) {
    return "Пароль не короче 8 символов";
  }
  if (normalized.includes("unable to validate email address") || normalized.includes("invalid email")) {
    return "Введите корректный email";
  }
  if (normalized.includes("email rate limit exceeded") || normalized.includes("too many requests")) {
    return "Не получилось, попробуйте ещё раз";
  }

  return "Не получилось, попробуйте ещё раз";
}

export function LoginForm(_props: LoginFormProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("role");
  const [mode, setMode] = useState<Mode>("register");
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);

  function validate(): FormErrors {
    const nextErrors: FormErrors = {};
    const trimmedEmail = email.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (mode === "register" && name.trim() === "") {
      nextErrors.name = "Введите имя";
    }

    if (trimmedEmail === "") {
      nextErrors.email = "Введите email";
    } else if (!emailPattern.test(trimmedEmail)) {
      nextErrors.email = "Введите корректный email";
    }

    if (password === "") {
      nextErrors.password = "Введите пароль";
    } else if (mode === "register" && password.length < 8) {
      nextErrors.password = "Пароль не короче 8 символов";
    }

    return nextErrors;
  }

  async function redirectByProfileRole(userId: string, fallbackRole?: Role) {
    const supabase = createClient();
    const { data } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    const resolvedRole = isRole(data?.role) ? data.role : fallbackRole ?? "tenant";
    const target = homePathForRole(resolvedRole);
    router.push(target);
    router.refresh();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (mode === "register" && !selectedRole) {
      setStep("role");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const trimmedEmail = email.trim();

    try {
      if (mode === "register") {
        const roleForSignUp = selectedRole as Role;
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              full_name: name.trim(),
              role: roleForSignUp,
            },
          },
        });

        if (error) {
          setErrors({ form: mapAuthError(error.message, mode) });
          return;
        }

        if (data.session && data.user) {
          await redirectByProfileRole(data.user.id, roleForSignUp);
          return;
        }

        setErrors({ form: "Не получилось, попробуйте ещё раз" });
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        setErrors({ form: mapAuthError(error.message, mode) });
        return;
      }

      if (data.user) {
        await redirectByProfileRole(data.user.id);
        return;
      }

      setErrors({ form: "Не получилось, попробуйте ещё раз" });
    } catch {
      setErrors({ form: "Не получилось, попробуйте ещё раз" });
    } finally {
      setLoading(false);
    }
  }

  function chooseRole(role: Role) {
    setSelectedRole(role);
    setMode("register");
    setErrors({});
    setStep("form");
  }

  function openLogin() {
    setMode("login");
    setErrors({});
    setStep("form");
  }

  function backToRole() {
    setSelectedRole(null);
    setErrors({});
    setStep("role");
  }

  function switchToLogin() {
    setMode("login");
    setErrors({});
  }

  function switchToRegister() {
    setMode("register");
    setErrors({});
    setSelectedRole(null);
    setStep("role");
  }

  if (step === "role") {
    return (
      <div className="app-frame">
        <div className="role-screen">
          <div className="role-screen-top">
            <div className="login-logo">
              <Image
                src="/login-bird.png"
                alt="Персонаж Карты переезда"
                width={140}
                height={140}
                className="login-logo-image"
                priority
              />
              <div className="login-badge" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="login-badge-icon">
                  <path d="M12 2.8 19 5.8v5.3c0 4.3-2.8 7.6-7 9.1-4.2-1.5-7-4.8-7-9.1V5.8l7-3Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                  <path d="m9 12 2 2 4.2-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
            <p className="login-tagline">Подбираем дом, в котором удобно всем</p>
          </div>

          <div className="role-actions">
            <button type="button" className="role-button" onClick={() => chooseRole("tenant")}>
              Ищу квартиру
            </button>
            <button type="button" className="role-button" onClick={() => chooseRole("landlord")}>
              Сдаю квартиру
            </button>
            <button type="button" className="role-link" onClick={openLogin}>
              Уже есть аккаунт? Войти
            </button>
          </div>
        </div>
      </div>
    );
  }

  const roleLabel = selectedRole === "landlord" ? "арендодатель" : "арендатор";

  return (
    <div className="app-frame">
      <div className="auth-screen">
        <div className="auth-screen-top">
          <p className="auth-hero">Безопасный переезд – шаг за шагом в одном приложении</p>
        </div>

        <div className="auth-bottom">
          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {mode === "register" && selectedRole ? (
              <p className="auth-role-note">
                Вы регистрируетесь как {roleLabel}{" "}
                <button type="button" className="auth-role-change" onClick={backToRole}>
                  Изменить
                </button>
              </p>
            ) : null}

            {mode === "register" ? (
              <div className="auth-field">
                <label className="auth-label" htmlFor="auth-name">Имя:</label>
                <input
                  id="auth-name"
                  type="text"
                  className={errors.name ? "auth-input auth-input-error" : "auth-input"}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? "auth-name-error" : undefined}
                  autoComplete="name"
                />
                {errors.name ? <p id="auth-name-error" className="auth-error" role="alert">{errors.name}</p> : null}
              </div>
            ) : null}

            <div className="auth-field">
              <label className="auth-label" htmlFor="auth-email">Email:</label>
              <input
                id="auth-email"
                type="email"
                className={errors.email ? "auth-input auth-input-error" : "auth-input"}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? "auth-email-error" : undefined}
                autoComplete="email"
              />
              {errors.email ? <p id="auth-email-error" className="auth-error" role="alert">{errors.email}</p> : null}
            </div>

            <div className="auth-field">
              <label className="auth-label" htmlFor="auth-password">Пароль:</label>
              <input
                id="auth-password"
                type="password"
                className={errors.password ? "auth-input auth-input-error" : "auth-input"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={errors.password ? "auth-password-error" : undefined}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />
              {errors.password ? <p id="auth-password-error" className="auth-error" role="alert">{errors.password}</p> : null}
            </div>

            {errors.form ? <p className="auth-error" role="alert">{errors.form}</p> : null}

            <button type="submit" className="auth-submit" disabled={loading}>
              {loading ? "Подождите..." : mode === "login" ? "Войти" : "Зарегистрироваться"}
            </button>

            {mode === "login" ? (
              <button type="button" className="auth-switch" onClick={switchToRegister}>
                Нет аккаунта? Зарегистрироваться
              </button>
            ) : (
              <button type="button" className="auth-switch" onClick={switchToLogin}>
                Уже есть аккаунт? Войти
              </button>
            )}
          </form>

          <div className="auth-bird-wrap" aria-hidden="true">
            <Image
              src="/login-bird.png"
              alt=""
              width={170}
              height={170}
              className="auth-bird"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
