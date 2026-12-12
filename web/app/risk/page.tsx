"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Header from "@/components/Header";
import { api, ApiError, getToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";

type L = { en: string; hi: string };
type Crop = { id: number; en: string; hi: string };
type Level = "low" | "medium" | "high";
type Risk = {
  key: string; name: L; crop: L; score: number; level: Level;
  factors: { id: string; points: number; value: number | null }[]; tips: L[];
};
type Day = { date: string; temp_avg: number; hum_avg: number; rain_mm: number };
type Check = {
  weather: { source: string; fallback: boolean; current: { temp: number; humidity: number }; days: Day[]; summary: { temp_avg: number; hum_avg: number; rain_days: number; rain_total: number } };
  used_soil: boolean; risks: Risk[];
};

const fmt = (tpl: string, vars: Record<string, string | number | null>) => tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
const levelClass = (l: Level) => (l === "high" ? "down" : l === "medium" ? "warnp" : "ok");

export default function RiskPage() {
  const { t, lang } = useLang();
  const { status } = useAuth();
  const router = useRouter();
  const resultRef = useRef<HTMLDivElement>(null);

  const [crops, setCrops] = useState<Crop[]>([]);
  const [cropId, setCropId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<Check | null>(null);

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  useEffect(() => {
    if (status !== "in") return;
    api<Crop[]>("/risk/crops").then(setCrops).catch((e) => setError(t(`err_${e instanceof ApiError ? e.code : "unknown"}`)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      setData(await api<Check>("/risk/check", { token: getToken(), body: { crop_id: Number(cropId) } }));
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setError(t(`err_${err instanceof ApiError ? err.code : "unknown"}`));
    } finally {
      setBusy(false);
    }
  }

  const pick = (x: L) => (lang === "hi" ? x.hi : x.en);

  if (status !== "in") {
    return (
      <>
        <Header />
        <main className="page"><p className="muted center">{t("loading")}</p></main>
      </>
    );
  }

  return (
    <>
      <Header />
      <main className="page">
        <section className="hero">
          <p className="eyebrow">{t("featureRisk")}</p>
          <h1>{t("riskTitle")}</h1>
          <p>{t("riskIntro")}</p>
        </section>

        <form className="card col" onSubmit={check}>
          <label className="field">
            <span>{t("riskCrop")}</span>
            <select value={cropId} onChange={(e) => setCropId(e.target.value)}>
              <option value="">{t("chooseCrop")}</option>
              {crops.map((c) => <option key={c.id} value={c.id}>{lang === "hi" ? c.hi : c.en}</option>)}
            </select>
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn" disabled={!cropId || busy}>{busy ? t("pleaseWait") : t("checkRisk")}</button>
          {busy && <p className="muted small">{t("wakingServer")}</p>}
        </form>

        {data && (
          <section ref={resultRef} className="col gap">
            <article className="card col">
              <div className="doc-head">
                <strong>{t("weatherWeek")}</strong>
                <span className={`pill ${data.weather.fallback || data.weather.source === "mock" ? "warnp" : "ok"}`}>
                  {data.weather.fallback || data.weather.source === "mock" ? t("wxSample") : t("wxLive")}
                </span>
              </div>
              <dl className="facts">
                <dt>{t("avgTemp")}</dt><dd>{data.weather.summary.temp_avg}°C</dd>
                <dt>{t("avgHum")}</dt><dd>{data.weather.summary.hum_avg}%</dd>
                <dt>{t("rainyDays")}</dt><dd>{data.weather.summary.rain_days}</dd>
                <dt>{t("rainTotal")}</dt><dd>{data.weather.summary.rain_total} mm</dd>
              </dl>
            </article>

            {data.risks.map((r) => (
              <article key={r.key} className="card col">
                <div className="doc-head">
                  <div>
                    <strong className="crop-name">{pick(r.name)}</strong>
                    <p className="muted small">{pick(r.crop)}</p>
                  </div>
                  <span className={`pill ${levelClass(r.level)}`}>{t(`risk_${r.level}`)}</span>
                </div>
                <div className="bar"><span style={{ width: `${Math.max(3, Math.min(100, r.score))}%`, background: r.level === "high" ? "var(--bad)" : r.level === "medium" ? "#E5A52D" : undefined }} /></div>
                <details>
                  <summary>{t("whyRisk")} ({r.score}/100)</summary>
                  {r.factors.length === 0 ? (
                    <p className="muted small">{t("noFactors")}</p>
                  ) : (
                    <ul className="steps-list">
                      {r.factors.map((f) => (
                        <li key={f.id}>
                          {fmt(t(`rf_${f.id}`), { value: f.value })} <span className="muted">(+{f.points} {t("pts")})</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
                {r.level !== "low" && (
                  <>
                    <strong>{t("whatToDo")}</strong>
                    <ul className="steps-list">{r.tips.map((x, i) => <li key={i}>{pick(x)}</li>)}</ul>
                    <Link className="btn ghost" href="/scan">{t("scanLeafCta")}</Link>
                  </>
                )}
              </article>
            ))}

            {!data.used_soil && <p className="notice">{t("addSoilHint")}</p>}
            <p className="notice">{t("riskNote")}</p>
          </section>
        )}
      </main>
    </>
  );
}
