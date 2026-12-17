import { Gate } from "@/components/student";
import { AssistantHost } from "@/components/assistant";
import "@fontsource-variable/dm-sans";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./base.css";
import { LanguageProvider } from "@/components/language";
export const metadata = {
  title: "CORTEX — Academic workspace",
  description: "Beyond Conversation. Beyond Language.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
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
