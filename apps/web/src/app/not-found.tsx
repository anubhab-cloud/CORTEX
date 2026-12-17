import Link from "next/link";
export default function Missing() {
  return (
    <main className="p-10">
      <h1>Page not found</h1>
      <Link className="btn mt-8" href="/workspace">
        Return to workspace
      </Link>
    </main>
  );
}
