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
      <Link href="/agent/clients">{ui.backToMyClients}</Link>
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
