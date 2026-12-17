import Link from "next/link";
import Image from "next/image";
export function Brand() {
  return (
    <Link className="brand" href="/">
      <Image alt="" src="/icon.svg" width={37} height={37} />
      CORTEX
    </Link>
  );
}
