import Link from "next/link";
import { content } from "@/config/content";
import { Finder } from "@/features/preference-finder/components/Finder";
export default async function New({
  searchParams,
}: {
  searchParams: Promise<{ resume?: string }>;
}) {
  const p = await searchParams;
  return (
    <>
      <Link className="back-link" href="/agent/clients">
        {content.back}
      </Link>
      <Finder
        authenticated
        resume={p.resume === "1"}
        fresh={p.resume !== "1"}
      />
    </>
  );
}
