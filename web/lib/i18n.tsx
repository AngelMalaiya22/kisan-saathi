"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";

export type Lang = "en" | "hi";
type Key = keyof typeof en;

const dictionaries: Record<Lang, Record<string, string>> = { en, hi };

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: Key) => string };
const LangContext = createContext<Ctx | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  // Load the saved language after the page opens
  useEffect(() => {
    try {
      const saved = localStorage.getItem("lang");
      if (saved === "en" || saved === "hi") setLangState(saved);
    } catch {}
  }, []);

  // Keep the <html lang> in sync (helps fonts and screen readers)
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem("lang", l);
    } catch {}
  };

  const t = (key: Key) => dictionaries[lang][key] ?? dictionaries.en[key] ?? String(key);

  return <LangContext.Provider value={{ lang, setLang, t }}>{children}</LangContext.Provider>;
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used inside LangProvider");
  return ctx;
}
