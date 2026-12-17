"use client";
import {
  useCallback,
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import { Languages } from "lucide-react";
export const languages = {
  en: "English",
  hi: "हिन्दी",
  hinglish: "Hinglish",
  kn: "ಕನ್ನಡ",
  bn: "বাংলা",
};
type Locale = keyof typeof languages;
const en = {
  workspace: "Workspace",
  learn: "Learn",
  exam: "Exam",
  settings: "Settings",
  welcome: "Welcome back",
  assistant: "Assistant",
  more: "More",
};
const copy: Record<Locale, Partial<typeof en>> = {
  en,
  hi: {
    workspace: "कार्यस्थल",
    learn: "सीखें",
    exam: "परीक्षा",
    settings: "सेटिंग्स",
    welcome: "फिर से स्वागत है",
    assistant: "सहायक",
    more: "और",
  },
  hinglish: {
    learn: "Seekho",
    exam: "Exam",
    welcome: "Phir se swagat hai",
    more: "Aur",
  },
  kn: {
    workspace: "ಕಾರ್ಯಕ್ಷೇತ್ರ",
    learn: "ಕಲಿಯಿರಿ",
    exam: "ಪರೀಕ್ಷೆ",
    settings: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು",
    welcome: "ಮತ್ತೆ ಸ್ವಾಗತ",
    assistant: "ಸಹಾಯಕ",
    more: "ಇನ್ನಷ್ಟು",
  },
  bn: {
    workspace: "কর্মক্ষেত্র",
    learn: "শিখুন",
    exam: "পরীক্ষা",
    settings: "সেটিংস",
    welcome: "স্বাগতম",
    assistant: "সহায়ক",
    more: "আরও",
  },
};
const Context = createContext({
  locale: "en" as Locale,
  t: en,
  change: (value: string) => {
    void value;
  },
});
export const useLanguage = () => useContext(Context);
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, set] = useState<Locale>("en");
  const change = useCallback((value: string) => {
    const next = Object.hasOwn(languages, value) ? (value as Locale) : "en";
    set(next);
    try {
      localStorage.setItem("cortex.locale", next);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("cortex.locale");
      if (saved && Object.hasOwn(languages, saved))
        queueMicrotask(() => set(saved as Locale));
    } catch {}
  }, []);
  return (
    <Context.Provider value={{ locale, t: { ...en, ...copy[locale] }, change }}>
      {children}
    </Context.Provider>
  );
}
export function Language({
  busy,
  save,
}: {
  busy: boolean;
  save: (value: string) => void;
}) {
  const { locale } = useLanguage();
  return (
    <label className="language">
      <Languages size={19} />
      <select
        aria-label="Interface language (preview)"
        value={locale}
        disabled={busy}
        onChange={(e) => save(e.target.value)}
      >
        {Object.entries(languages).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
            {k !== "en" ? " · Preview" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
