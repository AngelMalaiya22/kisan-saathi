"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import FileUpload from "@/components/FileUpload";
import Header from "@/components/Header";
import { api, ApiError, getToken } from "@/lib/api";
import { useAuth, type Farmer } from "@/lib/auth";
import { useLang } from "@/lib/i18n";
import { STATES } from "@/lib/states";

export default function ProfilePage() {
  const { t, lang } = useLang();
  const { status, farmer, setFarmer, signOut } = useAuth();
  const router = useRouter();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [acres, setAcres] = useState("");
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  if (status !== "in" || !farmer) {
    return (
      <>
        <Header />
        <main className="page">
          <p className="muted center">{t("loading")}</p>
        </main>
      </>
    );
  }

  function startEdit() {
    if (!farmer) return;
    setName(farmer.name);
    setAge(String(farmer.age));
    setAcres(String(farmer.acres));
    setState(farmer.state);
    setDistrict(farmer.district);
    setError("");
    setSaved(false);
    setEditing(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const me = await api<Farmer>("/me", {
        method: "PATCH",
        token: getToken(),
        body: { name: name.trim(), age: Number(age), acres: Number(acres), state, district: district.trim() },
      });
      setFarmer(me);
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setError(t(`err_${err instanceof ApiError ? err.code : "unknown"}`));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await signOut();
    router.replace("/login");
  }

  const stateLabel = STATES.find((s) => s.en === farmer.state);

  return (
    <>
      <Header />
      <main className="page">
        <section className="hero">
          <p className="eyebrow">{t("myProfile")}</p>
          <h1>{farmer.name}</h1>
          <p>
            {t("yourId")}: <strong>{farmer.farmer_code}</strong>
          </p>
        </section>

        {saved && <p className="notice">{t("savedOk")}</p>}

        {!editing ? (
          <section className="card col">
            <dl className="facts">
              <dt>{t("phone")}</dt>
              <dd>+91 {farmer.phone}</dd>
              <dt>{t("age")}</dt>
              <dd>{farmer.age}</dd>
              <dt>{t("acres")}</dt>
              <dd>{farmer.acres}</dd>
              <dt>{t("state")}</dt>
              <dd>{lang === "hi" && stateLabel ? stateLabel.hi : farmer.state}</dd>
              <dt>{t("district")}</dt>
              <dd>{farmer.district}</dd>
              <dt>{t("location")}</dt>
              <dd>{farmer.location_source === "gps" ? t("locGps") : t("locDefault")}</dd>
            </dl>
            <button className="btn ghost" onClick={startEdit}>
              {t("edit")}
            </button>
          </section>
        ) : (
          <form className="card col" onSubmit={save}>
            <label className="field">
              <span>{t("name")}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} />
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
            {error && <p className="error">{error}</p>}
            <div className="row">
              <button className="btn" disabled={busy || name.trim().length < 2 || Number(age) < 14 || Number(acres) <= 0 || district.trim().length < 2}>
                {busy ? t("saving") : t("save")}
              </button>
              <button type="button" className="btn ghost" onClick={() => setEditing(false)}>
                {t("cancel")}
              </button>
            </div>
          </form>
        )}

        <section className="card col">
          <h2>{t("docsTitle")}</h2>
          <FileUpload kind="soil_health_card" current={farmer.soil_health_card} label={t("soilCard")} required />
          <FileUpload kind="crop_insurance" current={farmer.crop_insurance} label={t("insurance")} />
        </section>

        <button className="btn danger" onClick={logout}>
          {t("logoutBtn")}
        </button>
      </main>
    </>
  );
}
