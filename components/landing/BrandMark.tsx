import Link from "next/link";

const focus =
  "rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-400";

export function BrandMark({ href = "/" }: { href?: string }) {
  const mark = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-purple-600 to-pink-500 text-sm font-bold text-white shadow-lg shadow-purple-600/20">
        F
      </span>
      <span className="min-w-0">
        <span className="block text-lg font-extrabold tracking-wider bg-gradient-to-r from-white to-white/55 bg-clip-text text-transparent">
          FLONEX
        </span>
        <span className="block truncate text-[11px] font-medium leading-tight text-white/55">
          Autonomous AI Content Studio
        </span>
      </span>
    </>
  );

  if (!href) {
    return <div className="flex items-center gap-3">{mark}</div>;
  }

  return (
    <Link href={href} className={`flex items-center gap-3 ${focus}`}>
      {mark}
    </Link>
  );
}
