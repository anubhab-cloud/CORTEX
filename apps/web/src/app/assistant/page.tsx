import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import { Conversation } from "@/components/assistant";
export default function Page() {
  return (
    <main className="assistant-page">
      <header className="assistant-page-header">
        <Brand />
        <div className="assistant-header-actions">
          <Link className="btn secondary" href="/workspace">
            <ArrowLeft size={16} /> Workspace
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <div className="assistant-page-body">
        <Conversation />
      </div>
    </main>
  );
}
