import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { Alert, Brand, Button, Field, Input, Language } from "../components/ui";
import { ApiError } from "../api";
import { hosted, localDemo, useSession } from "./session";
export function Login() {
  const { t } = useTranslation(),
    s = useSession(),
    [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ account: string; password: string }>();
  if (s.token) return <Navigate to="/" replace />;
  return (
    <main className="login">
      <section className="login-art">
        <Brand />
        <div>
          <p>{t("tag")}</p>
        </div>
      </section>
      <section className="login-panel">
        <div className="login-top">
          <span className="mobile-brand">
            <Brand />
          </span>
          <Language />
        </div>
        <form
          noValidate
          onSubmit={handleSubmit(async (data) => {
            setError("");
            try {
              await s.login(data.account, data.password);
            } catch (e) {
              setError(
                e instanceof ApiError && e.status === 401
                  ? "auth:invalid"
                  : "errors:network",
              );
            }
          })}
        >
          <span className="tile-icon">
            <LockKeyhole />
          </span>
          <h1>{t("auth:title")}</h1>
          <p>{t("auth:lead")}</p>
          {s.expired && <Alert>{t("auth:expired")}</Alert>}
          {error && <Alert>{t(error)}</Alert>}
          <Field
            id="account"
            label={t(hosted ? "auth:email" : "auth:account")}
            error={errors.account?.message && t(errors.account.message)}
          >
            <Input
              id="account"
              autoComplete="username"
              type={hosted ? "email" : "text"}
              aria-required
              aria-invalid={!!errors.account}
              aria-describedby={errors.account ? "account-error" : undefined}
              {...register("account", {
                required: "auth:required",
                ...(hosted
                  ? {
                      pattern: {
                        value: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
                        message: "auth:invalidEmail",
                      },
                    }
                  : {}),
              })}
            />
          </Field>
          <Field
            id="password"
            label={t("auth:password")}
            error={errors.password?.message && t(errors.password.message)}
          >
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              aria-required
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-error" : undefined}
              {...register("password", { required: "auth:required" })}
            />
          </Field>
          <Button
            className="primary"
            type="submit"
            busy={isSubmitting}
            disabled={!hosted && !localDemo}
          >
            {t(isSubmitting ? "auth:busy" : "auth:title")}{" "}
            <ArrowRight size={18} />
          </Button>
          {!hosted && !localDemo && <Alert>{t("auth:unconfigured")}</Alert>}
        </form>
      </section>
    </main>
  );
}
