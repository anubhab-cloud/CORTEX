import { notFound } from "next/navigation";
import { Lab } from "@/components/lab";
export default async function Page({
  params,
}: {
  params: Promise<{ section: string; view: string }>;
}) {
  const { section, view } = await params;
  if (
    section !== "lab" ||
    !["search", "compare", "logic", "agents", "history", "inference"].includes(
      view,
    )
  )
    notFound();
  return <Lab />;
}
