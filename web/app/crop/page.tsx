"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Header from "@/components/Header";
import { api, ApiError, getToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";

type Opt = { id: string; en: string; hi: string };
type Options = { soil_types: Opt[]; crop_types: Opt[]; seasons: Opt[]; default_season: string };
type Factor = { key: string; effect: number };
type Result = { id: number; name_en: string; name_hi: string; probability: number; base: number; factors: Factor[] };
type Inputs = { soil_type: string | null; crop_type: string | null; season: string; ph: number; n: number; p: number; k: number; temp: number; humidity: number };
type Reco = { report_id: string; inputs: Inputs; results: Result[] };
type SoilRow = { ph: number; nitrogen: number; phosphorus: number; potassium: number } | null;
type Weather = { temp: number; humidity: number; source: string };

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));

export default function CropPage() {
  const { t, lang } = useLang();
  const { status } = useAuth();
  const router = useRouter();
  const resultsRef = useRef<HTMLDivElement>(null);

  const [opts, setOpts] = useState<Options | null>(null);
  const [loadError, setLoadError] = useState("");
  const [soilType, setSoilType] = useState("");
  const [cropType, setCropType] = useState("");
  const [season, setSeason] = useState("");
  const [ph, setPh] = useState("");
  const [n, setN] = useState("");
  const [p, setP] = useState("");
  const [k, setK] = useState("");
  const [temp, setTemp] = useState("");
  const [humidity, setHumidity] = useState("");
  const [weatherNote, setWeatherNote] = useState("");
  const [saveSoil, setSaveSoil] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reco, setReco] = useState<Reco | null>(null);

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  useEffect(() => {
    if (status !== "in") return;
    const token = getToken();
    (async () => {
      const [o, s, w] = await Promise.allSettled([
        api<Options>("/crop/options"),
        api<SoilRow>("/me/soil", { token }),
        api<Weather>("/weather/current", { token }),
      ]);
      if (o.status === "fulfilled") {
        setOpts(o.value);
        setSeason(o.value.default_season);
      } else {
        setLoadError(t(`err_${o.reason instanceof ApiError ? o.reason.code : "unknown"}`));
      }
      if (s.status === "fulfilled" && s.value) {
        setPh(String(s.value.ph));
        setN(String(s.value.nitrogen));
        setP(String(s.value.phosphorus));
        setK(String(s.value.potassium));
      }
      if (w.status === "fulfilled") {
        setTemp(String(w.value.temp));
        setHumidity(String(w.value.humidity));
        if (w.value.source === "mock") setWeatherNote(t("weatherMock"));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const valid =
    !!season &&
    num(ph) >= 3 && num(ph) <= 10 &&
    num(n) >= 0 && num(p) >= 0 && num(k) >= 0 &&
    num(temp) >= -5 && num(temp) <= 50 &&
    num(humidity) >= 0 && num(humidity) <= 100;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<Reco>("/crop/recommend", {
        token: getToken(),
        body: {
          soil_type: soilType || null,
          crop_type: cropType || null,
          season,
          ph: num(ph), n: num(n), p: num(p), k: num(k),
          temp: num(temp), humidity: num(humidity),
          save_soil: saveSoil,
        },
      });
      setReco(r);
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setError(t(`err_${err instanceof ApiError ? err.code : "unknown"}`));
    } finally {
      setBusy(false);
    }
  }

  const label = (o: Opt) => (lang === "hi" ? o.hi : o.en);
  const optLabel = (list: Opt[] | undefined, id: string | null) => {
    const f = list?.find((x) => x.id === id);
    return f ? label(f) : "";
  };

  function factorValue(key: string, inp: Inputs): string {
    switch (key) {
      case "ph": return String(inp.ph);
      case "temp": return `${inp.temp}°C`;
      case "humidity": return `${inp.humidity}%`;
      case "n": return `${inp.n} kg/ha`;
      case "p": return `${inp.p} kg/ha`;
      case "k": return `${inp.k} kg/ha`;
      case "crop_type": return optLabel(opts?.crop_types, inp.crop_type);
      case "season": return optLabel(opts?.seasons, inp.season);
      case "soil_type": return optLabel(opts?.soil_types, inp.soil_type);
      default: return "";
    }
  }

  if (status !== "in") {
    return (
      <>
        <Header />
        <main className="page"><p className="muted center">{t("loading")}</p></main>
      </>
    );
  }

  const maxEffect = reco ? Math.max(0.0001, ...reco.results.flatMap((r) => r.factors.map((f) => Math.abs(f.effect)))) : 1;

  return (
    <>
      <Header />
      <main className="page">
        <section className="hero">
          <p className="eyebrow">{t("featureCrop")}</p>
          <h1>{t("cropTitle")}</h1>
          <p>{t("cropIntro")}</p>
        </section>

        {loadError && <p className="error">{loadError}</p>}

        {opts && (
          <form className="card col" onSubmit={submit}>
            <h2>{t("yourLand")}</h2>

            <label className="field">
              <span>{t("soilType")}</span>
              <select value={soilType} onChange={(e) => setSoilType(e.target.value)}>
                <option value="">{t("notSure")}</option>
                {opts.soil_types.map((o) => <option key={o.id} value={o.id}>{label(o)}</option>)}
              </select>
            </label>

            <label className="field">
              <span>{t("cropType")}</span>
              <select value={cropType} onChange={(e) => setCropType(e.target.value)}>
                <option value="">{t("notSure")}</option>
                {opts.crop_types.map((o) => <option key={o.id} value={o.id}>{label(o)}</option>)}
              </select>
            </label>

            <div className="field">
              <span>{t("season")}</span>
              <div className="chips">
                {opts.seasons.map((o) => (
                  <button type="button" key={o.id} className={`chip ${season === o.id ? "on" : ""}`} aria-pressed={season === o.id} onClick={() => setSeason(o.id)}>
                    {label(o)}
                  </button>
                ))}
              </div>
            </div>

            <h2>{t("soilValues")}</h2>
            <p className="muted small">{t("soilValuesHint")}</p>
            <div className="two">
              <label className="field"><span>{t("phLabel")}</span><input inputMode="decimal" value={ph} onChange={(e) => setPh(e.target.value.replace(/[^\d.]/g, ""))} /></label>
              <label className="field"><span>{t("nLabel")}</span><input inputMode="decimal" value={n} onChange={(e) => setN(e.target.value.replace(/[^\d.]/g, ""))} /></label>
              <label className="field"><span>{t("pLabel")}</span><input inputMode="decimal" value={p} onChange={(e) => setP(e.target.value.replace(/[^\d.]/g, ""))} /></label>
              <label className="field"><span>{t("kLabel")}</span><input inputMode="decimal" value={k} onChange={(e) => setK(e.target.value.replace(/[^\d.]/g, ""))} /></label>
            </div>
            <label className="check">
              <input type="checkbox" checked={saveSoil} onChange={(e) => setSaveSoil(e.target.checked)} />
              <span>{t("saveSoil")}</span>
            </label>

            <h2>{t("weatherNow")}</h2>
            {weatherNote && <p className="muted small">{weatherNote}</p>}
            <div className="two">
              <label className="field"><span>{t("tempLabel")}</span><input inputMode="decimal" value={temp} onChange={(e) => setTemp(e.target.value.replace(/[^\d.-]/g, ""))} /></label>
              <label className="field"><span>{t("humidityLabel")}</span><input inputMode="decimal" value={humidity} onChange={(e) => setHumidity(e.target.value.replace(/[^\d.]/g, ""))} /></label>
            </div>

            {error && <p className="error">{error}</p>}
            <button className="btn" disabled={busy || !valid}>{busy ? t("pleaseWait") : t("getAdvice")}</button>
            {busy && <p className="muted small">{t("wakingServer")}</p>}
          </form>
        )}

        {reco && (
          <section ref={resultsRef} className="col gap">
            <h2>{t("resultsTitle")}</h2>
            <p className="muted small">{t("resultsHint")}</p>

            {reco.results.map((r, i) => (
              <article key={r.id} className="card col result">
                <div className="result-head">
                  <span className="rank">{i + 1}</span>
                  <strong className="crop-name">{lang === "hi" ? r.name_hi : r.name_en}</strong>
                  <span className="score">{Math.round(r.probability * 100)}%</span>
                </div>
                <div className="bar"><span style={{ width: `${Math.max(2, Math.round(r.probability * 100))}%` }} /></div>

                <details>
                  <summary>{t("whyThis")}</summary>
                  <ul className="why">
                    {r.factors.map((f) => {
                      const pts = Math.round(f.effect * 1000) / 10;
                      const up = f.effect >= 0;
                      return (
                        <li key={f.key}>
                          <div className="why-text">
                            <strong>{t(`f_${f.key}`)}</strong>
                            <span className="muted"> {factorValue(f.key, reco.inputs)}</span>
                          </div>
                          <div className="why-bar">
                            <span className={up ? "up" : "down"} style={{ width: `${Math.max(4, (Math.abs(f.effect) / maxEffect) * 100)}%` }} />
                          </div>
                          <div className={`why-note ${up ? "upt" : "downt"}`}>
                            {up ? t("raised") : t("lowered")} ({up ? "+" : ""}{pts} {t("points")})
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </details>
                <Link className="btn ghost" href={`/fertilizer?crop=${r.id}`}>{t("fertForCrop")}</Link>
              </article>
            ))}

            <p className="notice">{t("adviceNote")}</p>
          </section>
        )}
      </main>
    </>
  );
}
