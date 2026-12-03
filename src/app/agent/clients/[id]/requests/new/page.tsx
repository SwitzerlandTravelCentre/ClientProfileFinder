import { ui } from "@/config/ui";
import {
  getClientProfile,
  getAgentWorkspace,
} from "@/features/client-profiles/services/profiles";
import { RequestForm } from "@/features/requests/components/RequestForm";
import { content } from "@/config/content";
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
  return (
    <div className="narrow stack">
      <Link href="/agent/clients">{content.back}</Link>
      {p.status === "archived" ? (
        <p>
          {ui.unarchiveThisClientToSendARequest}{" "}
          <Link href={"/agent/clients/" + p.id + "/edit"}>{content.edit}</Link>
        </p>
      ) : (
        <>
          <h1>{content.requestHeading}</h1>
          <p>{content.requestIntro}</p>
          <RequestForm
            profile={p}
            agent={agent}
            consultation={(await searchParams).type === "consultation"}
          />
        </>
      )}
    </div>
  );
}
