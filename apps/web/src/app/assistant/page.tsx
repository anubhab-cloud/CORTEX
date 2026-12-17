import Link from "next/link";
import { Conversation } from "@/components/assistant";
export default function Page() {
  return (
    <main className="p-6">
      <Link className="btn secondary" href="/workspace">
        ← Workspace
      </Link>
      <Conversation />
    </main>
  );
}
