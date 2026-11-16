import Link from "next/link";

const focus =
  "rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

const wordmark =
  "block [font-family:var(--font-logo)] text-2xl leading-[1.15] tracking-normal text-white sm:text-3xl";

export function BrandMark({
  href = "/",
  subtitle = "Autonomous AI Content Studio",
  titleAs = "span",
}: {
  href?: string | null;
  subtitle?: string;
  titleAs?: "span" | "h1";
}) {
  const Title = titleAs;

  const mark = (
    <span className="min-w-0">
      <Title className={wordmark}>Flonex</Title>
      <span className="mt-0.5 block truncate text-[11px] font-medium leading-tight text-zinc-500">
        {subtitle}
      </span>
    </span>
  );

  if (!href) {
    return <div className="flex items-center">{mark}</div>;
  }

  return (
    <Link href={href} className={`flex items-center ${focus}`}>
      {mark}
    </Link>
  );
}
