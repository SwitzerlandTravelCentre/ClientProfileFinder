import {
  getClientProfile,
  getAgentWorkspace,
} from "@/features/client-profiles/services/profiles";
import { RequestForm } from "@/features/requests/components/RequestForm";
import Link from "next/link";
export default async function New({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  const p = await getClientProfile((await params).id);
  const { agent } = await getAgentWorkspace();
  if (p.status === "archived")
    return (
      <p>
        Unarchive this profile before creating another request.{" "}
        <Link href={"/agent/clients/" + p.id + "/edit"}>Edit profile</Link>
      </p>
    );
  return (
    <>
      <h1>Let&apos;s Plan Something Exceptional for Your Client.</h1>
      <RequestForm
        profile={p}
        agent={agent}
        consultation={(await searchParams).type === "consultation"}
      />
    </>
  );
}
