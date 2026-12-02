import { ui } from "@/config/ui";
export default function Privacy() {
  return (
    <article className="narrow stack">
      <h1>{ui.privacyInformation}</h1>
      <p>{ui.thisServiceHelpsTravelAgentsShareTheir}</p>
      <p>{ui.useAClientReferenceOrAliasOnly}</p>
      <p>{ui.savingAClientSharesTheirPreferencesAnd}</p>
      <p className="notice">
        {ui.preLaunchNoticeFinalControllerDetailsRetention}
      </p>
    </article>
  );
}
