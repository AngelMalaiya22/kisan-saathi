"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import { api, ApiError, getDeviceId } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";

type Mode = "login" | "otp" | "reset";
type Session = { token: string };

export default function LoginPage() {
  const { t } = useLang();
  const { status, signIn } = useAuth();
  const router = useRouter();

  const [mode, setMode] = useState<Mode>("login");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [otp, setOtp] = useState("");
  const [newPin, setNewPin] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === "in") router.replace("/");
  }, [status, router]);

  function fail(e: unknown) {
    setError(t(`err_${e instanceof ApiError ? e.code : "unknown"}`));
  }

  async function sendOtp(purpose: "login" | "reset") {
    const r = await api<{ sent: boolean; demo_otp?: string }>("/auth/otp/request", { body: { phone, purpose } });
    setDemoOtp(r.demo_otp || "");
    setOtpSent(true);
  }

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<Session>("/auth/login", {
        body: { phone, pin, device_id: getDeviceId(), otp: mode === "otp" ? otp : undefined },
      });
      await signIn(r.token);
      router.replace("/");
    } catch (err) {
      if (err instanceof ApiError && err.code === "otp_required") {
        try {
          await sendOtp("login");
          setMode("otp");
        } catch (e2) {
          fail(e2);
        }
      } else {
        fail(err);
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!otpSent) {
        await sendOtp("reset");
      } else {
        const r = await api<Session>("/auth/pin/reset", { body: { phone, otp, new_pin: newPin, device_id: getDeviceId() } });
        await signIn(r.token);
        router.replace("/");
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const phoneField = (
    <label className="field">
      <span>{t("phone")}</span>
      <input inputMode="numeric" autoComplete="tel" maxLength={10} placeholder="9876543210" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} />
    </label>
  );

  const otpField = (
    <>
      {demoOtp && (
        <p className="notice">
          {t("demoOtp")}: <strong>{demoOtp}</strong>
        </p>
      )}
      <label className="field">
        <span>{t("otp")}</span>
        <input inputMode="numeric" maxLength={6} placeholder="123456" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
      </label>
    </>
  );

  return (
    <>
      <Header />
      <main className="page">
        {mode !== "reset" ? (
          <form className="card col" onSubmit={submitLogin}>
            <h2>{mode === "otp" ? t("newDeviceTitle") : t("loginTitle")}</h2>
            {mode === "otp" && <p className="muted">{t("newDeviceBody")}</p>}
            {phoneField}
            <label className="field">
              <span>{t("pin")}</span>
              <input type="password" inputMode="numeric" autoComplete="current-password" maxLength={4} placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
            </label>
            {mode === "otp" && otpField}
            {error && <p className="error">{error}</p>}
            <button className="btn" disabled={busy || phone.length !== 10 || pin.length !== 4 || (mode === "otp" && otp.length !== 6)}>
              {busy ? t("pleaseWait") : mode === "otp" ? t("verifyLogin") : t("loginBtn")}
            </button>
            {busy && <p className="muted small">{t("wakingServer")}</p>}
            <button type="button" className="link" onClick={() => { setMode("reset"); setError(""); setOtpSent(false); setOtp(""); setDemoOtp(""); }}>
              {t("forgotPin")}
            </button>
            <p className="muted center">
              {t("newHere")} <Link href="/register">{t("registerLink")}</Link>
            </p>
          </form>
        ) : (
          <form className="card col" onSubmit={submitReset}>
            <h2>{t("resetTitle")}</h2>
            {phoneField}
            {otpSent && (
              <>
                {otpField}
                <label className="field">
                  <span>{t("newPin")}</span>
                  <input type="password" inputMode="numeric" maxLength={4} placeholder="••••" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))} />
                </label>
              </>
            )}
            {error && <p className="error">{error}</p>}
            <button className="btn" disabled={busy || phone.length !== 10 || (otpSent && (otp.length !== 6 || newPin.length !== 4))}>
              {busy ? t("pleaseWait") : otpSent ? t("resetBtn") : t("sendOtp")}
            </button>
            {busy && <p className="muted small">{t("wakingServer")}</p>}
            <button type="button" className="link" onClick={() => { setMode("login"); setError(""); }}>
              {t("backToLogin")}
            </button>
          </form>
        )}
      </main>
    </>
  );
}
