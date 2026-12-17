import { notFound } from "next/navigation";
import { Section } from "@/components/shell";
import { sections } from "@/lib/sections";
export function generateStaticParams() {
  return Object.keys(sections).map((section) => ({ section }));
}
export default async function Page({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!Object.hasOwn(sections, section)) notFound();
  return <Section id={section as keyof typeof sections} />;
}
