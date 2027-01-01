import { Gate } from "@/components/student";
import { AssistantHost } from "@/components/assistant";
import "@fontsource-variable/dm-sans";
import "@fontsource/instrument-serif";
import "./base.css";
import "./field-theme.css";
import "./snow.css";
import { LanguageProvider } from "@/components/language";
export const metadata = {
  title: "CORTEX — Academic workspace",
  description: "Beyond Conversation. Beyond Language.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(() => {
          const system = matchMedia("(prefers-color-scheme: dark)");
          const apply = () => {
            let saved, snow;
            try {
              saved = localStorage.getItem("cortex-theme");
              snow = localStorage.getItem("cortex-snow");
            } catch {}
            document.documentElement.dataset.snow = snow === "on" ? "on" : "off";
            document.documentElement.dataset.theme = saved === "light" || saved === "dark"
              ? saved : system.matches ? "dark" : "light";
            dispatchEvent(new Event("cortex-theme-change"));
          };
          apply();
          system.addEventListener("change", apply);
          addEventListener("storage", (event) => {
            if (event.key === "cortex-theme" || event.key === "cortex-snow" || event.key === null) apply();
          });
        })();`,
          }}
        />
      </head>
      <body>
        <LanguageProvider>
          <Gate>
            <AssistantHost>{children}</AssistantHost>
          </Gate>
        </LanguageProvider>
      </body>
    </html>
  );
}
