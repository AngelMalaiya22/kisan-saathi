"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Header from "@/components/Header";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";

const FEATURES = ["featureCrop", "featureScan", "featureRisk", "featureMarket", "featureSchemes"];

export default function Home() {
  const { t } = useLang();
  const { status, farmer } = useAuth();
  const router = useRouter();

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

  return (
    <>
      <Header />
      <main className="page">
        <section className="hero">
          <p className="eyebrow">{t("welcome")}</p>
          <h1>{farmer.name}</h1>
          <p>
            {t("yourId")}: <strong>{farmer.farmer_code}</strong>
          </p>
        </section>

        {!farmer.profile_complete && (
          <section className="card warn">
            <div>
              <strong>{t("completeTitle")}</strong>
              <p className="muted small">{t("completeBody")}</p>
            </div>
            <Link className="btn" href="/profile">
              {t("completeBtn")}
            </Link>
          </section>
        )}

        <section className="grid">
          {FEATURES.map((f) => (
            <div key={f} className="tile">
              <strong>{t(f)}</strong>
              <span className="pill">{t("comingSoon")}</span>
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
