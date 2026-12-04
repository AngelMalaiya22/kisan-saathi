"use client";

import { useLang } from "@/lib/i18n";

export default function Header() {
  const { lang, setLang, t } = useLang();

  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden="true">
          K
        </span>
        <span className="brand-name">{t("appName")}</span>
      </div>

      <div className="topbar-right">
        <div className="seg" role="group" aria-label={t("language")}>
          <button type="button" className={lang === "en" ? "on" : ""} aria-pressed={lang === "en"} onClick={() => setLang("en")}>
            EN
          </button>
          <button type="button" className={lang === "hi" ? "on" : ""} aria-pressed={lang === "hi"} onClick={() => setLang("hi")}>
            हिं
          </button>
        </div>
        <button type="button" className="profile-btn" aria-label={t("profile")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
          </svg>
        </button>
      </div>
    </header>
  );
}
