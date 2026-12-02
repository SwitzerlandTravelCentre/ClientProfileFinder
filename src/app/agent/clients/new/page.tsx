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
      <Link href="/agent/clients">{content.back}</Link>
      <h1>{content.headline}</h1>
      <Finder
        authenticated
        resume={p.resume === "1"}
        fresh={p.resume !== "1"}
      />
    </>
  );
}
