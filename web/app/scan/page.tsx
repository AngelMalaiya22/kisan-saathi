"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Header from "@/components/Header";
import { api, ApiError, getToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";

type L = { en: string; hi: string };
type Plan = { cultural: L[]; biological: L[]; chemical: L[] };
type Result = {
  scan_id: string; mock: boolean;
  disease: { key: string; crop: L; name: L; symptoms: L; healthy: boolean };
  confidence: number; stage: "early" | "moderate" | "severe" | null;
  meets_threshold: boolean; ask_expert: boolean; plan: Plan; safety: L; reviewed: boolean;
};
type Info = { mode: string; threshold: number; crops: { id: number; en: string; hi: string }[] };
type Hist = { id: string; disease_key: string; confidence: number; stage: string | null; created_at: string; name: L | null; crop: L | null };

export default function ScanPage() {
  const { t, lang } = useLang();
  const { status } = useAuth();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const [info, setInfo] = useState<Info | null>(null);
  const [history, setHistory] = useState<Hist[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [crop, setCrop] = useState("");
  const [demo, setDemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  async function loadHistory() {
    try {
      setHistory(await api<Hist[]>("/scans", { token: getToken() }));
    } catch {}
  }

  useEffect(() => {
    if (status !== "in") return;
    api<Info>("/scan/info").then(setInfo).catch(() => {});
    loadHistory();
  }, [status]);

  function pick(f: File | undefined) {
    if (!f) return;
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setResult(null);
    setError("");
  }

  async function submit() {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      // Small photo = fast upload on a weak network
      const { default: compress } = await import("browser-image-compression");
      const small = await compress(file, { maxSizeMB: 0.3, maxWidthOrHeight: 1024, useWebWorker: true, fileType: "image/jpeg" });
      const form = new FormData();
      form.append("image", new File([small], "leaf.jpg", { type: "image/jpeg" }));
      if (crop) form.append("crop_hint", crop);
      if (demo) form.append("demo_confidence", demo);
      const r = await api<Result>("/scan", { form, token: getToken() });
      setResult(r);
      loadHistory();
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) {
      setError(t(`err_${e instanceof ApiError ? e.code : "unknown"}`));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview("");
    setResult(null);
    setError("");
  }

  const pick_ = (x: L) => (lang === "hi" ? x.hi : x.en);

  if (status !== "in") {
    return (
      <>
        <Header />
        <main className="page"><p className="muted center">{t("loading")}</p></main>
      </>
    );
  }

  const pct = result ? Math.round(result.confidence * 100) : 0;
  const ringColor = result?.meets_threshold ? "#1F8A5F" : "#E5A52D";
  const rungs: { key: keyof Plan; title: string; note?: string }[] = result
    ? result.disease.healthy
      ? [{ key: "cultural", title: t("rungHealthy") }]
      : [
          { key: "cultural", title: t("rung1") },
          { key: "biological", title: t("rung2") },
          { key: "chemical", title: t("rung3"), note: result.stage === "early" ? t("onlyIfSpreads") : undefined },
        ]
    : [];

  return (
    <>
      <Header />
      <main className="page">
        <section className="hero">
          <p className="eyebrow">{t("featureScan")}</p>
          <h1>{t("scanTitle")}</h1>
          <p>{t("scanIntro")}</p>
        </section>

        {!result && (
          <section className="card col">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="leaf-preview" src={preview} alt="" />
            ) : (
              <button type="button" className="drop" onClick={() => input.current?.click()}>
                <span aria-hidden="true">📷</span>
                {t("takePhoto")}
              </button>
            )}
            <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />

            {preview && (
              <button type="button" className="btn ghost" onClick={() => input.current?.click()}>{t("changePhoto")}</button>
            )}

            <label className="field">
              <span>{t("whichCrop")}</span>
              <select value={crop} onChange={(e) => setCrop(e.target.value)}>
                <option value="">{t("notSure")}</option>
                {info?.crops.map((c) => <option key={c.id} value={c.id}>{lang === "hi" ? c.hi : c.en}</option>)}
              </select>
            </label>

            {info?.mode === "mock" && (
              <label className="field demo">
                <span>{t("demoTitle")}</span>
                <select value={demo} onChange={(e) => setDemo(e.target.value)}>
                  <option value="">{t("demoAuto")}</option>
                  <option value="0.91">{t("demoSure")}</option>
                  <option value="0.62">{t("demoUnsure")}</option>
                </select>
              </label>
            )}

            {error && <p className="error">{error}</p>}
            <button className="btn" disabled={!file || busy} onClick={submit}>{busy ? t("scanning") : t("scanBtn")}</button>
            {busy && <p className="muted small">{t("wakingServer")}</p>}
          </section>
        )}

        {result && (
          <section ref={resultRef} className="col gap">
            {result.mock && <p className="notice warnbox">{t("mockBanner")}</p>}

            <article className="card col">
              <div className="ring-row">
                <div className="ring" style={{ background: `conic-gradient(${ringColor} ${pct * 3.6}deg, #ece9dc 0deg)` }}>
                  <span>{pct}%</span>
                </div>
                <div>
                  <p className="cap">{t("confidence")}</p>
                  <h2>{pick_(result.disease.name)}</h2>
                  {!result.disease.healthy && <p className="muted">{pick_(result.disease.crop)}</p>}
                  {result.stage && <span className="pill warnp">{t(`stage_${result.stage}`)}</span>}
                </div>
              </div>
              <p className={result.meets_threshold ? "muted" : "unsure"}>{result.meets_threshold ? t("sureMsg") : t("unsureMsg")}</p>
              {!result.disease.healthy && (
                <>
                  <strong>{t("symptomsTitle")}</strong>
                  <p className="muted small">{pick_(result.disease.symptoms)}</p>
                </>
              )}
            </article>

            <h2>{t("planTitle")}</h2>
            {rungs.map((r) => {
              const items = result.plan[r.key];
              if (!items.length) return null;
              return (
                <article key={r.key} className="card col rung">
                  <div className="doc-head">
                    <strong>{r.title}</strong>
                    {r.note && <span className="pill warnp">{r.note}</span>}
                  </div>
                  <ul className="steps-list">
                    {items.map((x, i) => <li key={i}>{pick_(x)}</li>)}
                  </ul>
                </article>
              );
            })}

            {!result.disease.healthy && (
              <article className="card col">
                <strong>{t("safetyTitle")}</strong>
                <p className="muted small">{pick_(result.safety)}</p>
              </article>
            )}

            {result.ask_expert && (
              <article className="card col expert">
                <strong>{t("expertTitle")}</strong>
                <p className="muted small">{t("expertBody")}</p>
                <div className="row">
                  <button className="btn ghost" disabled>{t("expertOnline")}</button>
                  <button className="btn ghost" disabled>{t("expertVisit")}</button>
                </div>
                <p className="muted small">{t("expertSoon")}</p>
              </article>
            )}

            {!result.reviewed && <p className="notice">{t("notReviewed")}</p>}
            <button className="btn" onClick={reset}>{t("scanAgain")}</button>
          </section>
        )}

        <section className="card col">
          <h2>{t("recentScans")}</h2>
          {history.length === 0 && <p className="muted small">{t("noScans")}</p>}
          <ul className="hist">
            {history.map((h) => (
              <li key={h.id}>
                <span>
                  <strong>{h.name ? pick_(h.name) : h.disease_key}</strong>
                  <br />
                  <span className="muted small">{new Date(h.created_at).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN")}</span>
                </span>
                <span className={`pill ${h.confidence >= 0.85 ? "ok" : "warnp"}`}>{Math.round(h.confidence * 100)}%</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
