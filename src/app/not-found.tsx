import { ui } from "@/config/ui";
import Link from "next/link";
export default function NotFound() {
  return (
    <section>
      <h1>{ui.thisRecordCouldNotBeFound}</h1>
      <p>{ui.itMayBeUnavailableOrBelongTo}</p>
      <Link href="/agent/clients">{ui.myClients}</Link>
    </section>
  );
}
