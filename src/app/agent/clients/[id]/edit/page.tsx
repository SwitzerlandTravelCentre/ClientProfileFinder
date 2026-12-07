import { ui } from "@/config/ui";
import Link from "next/link";
import { getClientProfile } from "@/features/client-profiles/services/profiles";
import { ProfileEditor } from "@/features/client-profiles/components/ProfileEditor";
export default async function Edit({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ focus?: string }>;
}) {
  const p = await getClientProfile((await params).id);
  return (
    <>
      <Link className="back-link" href={"/agent/clients/" + p.id}>
        <span aria-hidden="true">← </span>
        {ui.backTo} {p.display_name}
      </Link>
      <h1>
        {ui.edit}
        {p.display_name}
      </h1>
      <ProfileEditor
        profile={p}
        focusName={(await searchParams).focus === "name"}
      />
    </>
  );
}
