import Link from "next/link";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="CORTEX">
      <svg className="brand-fold" viewBox="0 0 48 48" width={37} height={37} aria-hidden="true">
        <path fill="currentColor" d="M5 15 23 4l18 10v8L24 12 13 18v12l11 6 17-10v8L23 45 5 34Z" />
        <path fill="#729b69" d="m17 20 7-4 13 8-13 8-7-4 8-4Z" />
        <path fill="#a9cc76" d="m23 4 18 10v8L24 12l-1-8Z" />
      </svg>
      <span>CORTEX<span className="brand-period" aria-hidden="true">.</span></span>
    </Link>
  );
}
