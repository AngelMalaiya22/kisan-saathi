"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import FileUpload from "@/components/FileUpload";
import Header from "@/components/Header";
import { api, ApiError, getDeviceId } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";
import { STATES } from "@/lib/states";

type Session = { token: string };
type Source = "default" | "gps";

const JHANSI = { lat: 25.4484, lng: 78.5685 };

export default function RegisterPage() {
  const { t, lang } = useLang();
  const { status, farmer, signIn } = useAuth();
  const router = useRouter();
  const justCreated = useRef(false);

  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [acres, setAcres] = useState("");
  const [state, setState] = useState("Uttar Pradesh");
  const [district, setDistrict] = useState("Jhansi");
  const [coords, setCoords] = useState(JHANSI);
  const [source, setSource] = useState<Source>("default");
  const [locMsg, setLocMsg] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === "in" && !justCreated.current) router.replace("/");
  }, [status, router]);

  function fail(e: unknown) {
    setError(t(`err_${e instanceof ApiError ? e.code : "unknown"}`));
  }

  function getLocation() {
    setLocMsg("");
    if (!navigator.geolocation) {
      setLocMsg(t("locFail"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({ lat: Number(p.coords.latitude.toFixed(5)), lng: Number(p.coords.longitude.toFixed(5)) });
        setSource("gps");
        setLocMsg(t("locGps"));
      },
      () => {
        setCoords(JHANSI);
        setSource("default");
        setLocMsg(t("locFail"));
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  const step1Ok = name.trim().length >= 2 && Number(age) >= 14 && Number(age) <= 100 && /^[6-9]\d{9}$/.test(phone) && Number(acres) > 0 && district.trim().length >= 2;

  async function sendOtp() {
    setError("");
    setBusy(true);
    try {
      const r = await api<{ sent: boolean; demo_otp?: string }>("/auth/otp/request", { body: { phone, purpose: "register" } });
      setDemoOtp(r.demo_otp || "");
      setOtpSent(true);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (pin !== pin2) {
      setError(t("pinMismatch"));
      return;
    }
    setBusy(true);
    try {
      const r = await api<Session>("/auth/register", {
        body: {
          name: name.trim(),
          age: Number(age),
          phone,
          acres: Number(acres),
          state,
          district: district.trim(),
          lat: coords.lat,
          lng: coords.lng,
          location_source: source,
          language: lang,
          pin,
          otp,
          device_id: getDeviceId(),
        },
      });
      justCreated.current = true;
      await signIn(r.token);
      setStep(3);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header />
      <main className="page">
        <ol className="steps" aria-label="steps">
          {[1, 2, 3].map((n) => (
            <li key={n} className={step === n ? "on" : step > n ? "done" : ""}>
              {t(`step${n}`)}
            </li>
          ))}
        </ol>

        {step === 1 && (
          <form
            className="card col"
            onSubmit={(e) => {
              e.preventDefault();
              setStep(2);
            }}
          >
            <h2>{t("regTitle")}</h2>
            <label className="field">
              <span>{t("name")}</span>
              <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="two">
              <label className="field">
                <span>{t("age")}</span>
                <input inputMode="numeric" maxLength={3} value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, ""))} />
              </label>
              <label className="field">
                <span>{t("acres")}</span>
                <input inputMode="decimal" value={acres} onChange={(e) => setAcres(e.target.value.replace(/[^\d.]/g, ""))} />
              </label>
            </div>
            <label className="field">
              <span>{t("phone")}</span>
              <input inputMode="numeric" autoComplete="tel" maxLength={10} placeholder="9876543210" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} />
            </label>
            <div className="two">
              <label className="field">
                <span>{t("state")}</span>
                <select value={state} onChange={(e) => setState(e.target.value)}>
                  {STATES.map((s) => (
                    <option key={s.en} value={s.en}>
                      {lang === "hi" ? s.hi : s.en}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{t("district")}</span>
                <input value={district} onChange={(e) => setDistrict(e.target.value)} />
              </label>
            </div>
            <div className="loc">
              <p className="small">
                <strong>{t("location")}:</strong> {source === "gps" ? t("locGps") : t("locDefault")}
              </p>
              <button type="button" className="btn ghost" onClick={getLocation}>
                {t("locUseGps")}
              </button>
              {locMsg && <p className="muted small">{locMsg}</p>}
            </div>
            <button className="btn" disabled={!step1Ok}>
              {t("next")}
            </button>
          </form>
        )}

        {step === 2 && (
          <form className="card col" onSubmit={createAccount}>
            <h2>{t("verifyTitle")}</h2>
            <p className="muted">
              {t("verifyBody")} <strong>+91 {phone}</strong>
            </p>
            {!otpSent ? (
              <button type="button" className="btn" disabled={busy} onClick={sendOtp}>
                {busy ? t("pleaseWait") : t("sendOtp")}
              </button>
            ) : (
              <>
                {demoOtp && (
                  <p className="notice">
                    {t("demoOtp")}: <strong>{demoOtp}</strong>
                  </p>
                )}
                <label className="field">
                  <span>{t("otp")}</span>
                  <input inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
                </label>
                <label className="field">
                  <span>{t("setPin")}</span>
                  <input type="password" inputMode="numeric" maxLength={4} placeholder="••••" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
                  <small className="muted">{t("pinHint")}</small>
                </label>
                <label className="field">
                  <span>{t("confirmPin")}</span>
                  <input type="password" inputMode="numeric" maxLength={4} placeholder="••••" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} />
                </label>
                <button className="btn" disabled={busy || otp.length !== 6 || pin.length !== 4 || pin2.length !== 4}>
                  {busy ? t("pleaseWait") : t("createAccount")}
                </button>
              </>
            )}
            {error && <p className="error">{error}</p>}
            {busy && <p className="muted small">{t("wakingServer")}</p>}
            <button type="button" className="link" onClick={() => { setStep(1); setError(""); }}>
              {t("back")}
            </button>
          </form>
        )}

        {step === 3 && farmer && (
          <section className="card col">
            <h2>{t("docsTitle")}</h2>
            <p className="muted">{t("docsBody")}</p>
            <FileUpload kind="soil_health_card" current={farmer.soil_health_card} label={t("soilCard")} required />
            <FileUpload kind="crop_insurance" current={farmer.crop_insurance} label={t("insurance")} />
            <button className="btn" disabled={!farmer.soil_health_card} onClick={() => router.replace("/")}>
              {t("finish")}
            </button>
          </section>
        )}
      </main>
    </>
  );
}
