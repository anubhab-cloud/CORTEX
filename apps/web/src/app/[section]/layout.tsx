import { Shell } from "@/components/shell";
import { sections } from "@/lib/sections";
export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ section: string }>;
}) {
  if (!Object.hasOwn(sections, (await params).section)) return children;
  return <Shell>{children}</Shell>;
}
