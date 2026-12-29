import Link from "next/link";
import { Conversation } from "@/components/assistant";
import { ThemeToggle } from "@/components/theme";
export default function Page() {
  return (
    <main className="p-6">
      <div className="flex items-center justify-between">
        <Link className="btn secondary" href="/workspace">
          ← Workspace
        </Link>
        <ThemeToggle />
      </div>
      <Conversation />
    </main>
  );
}
