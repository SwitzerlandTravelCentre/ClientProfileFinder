# Customization

| Change                                                                    | Exact file                                                |
| ------------------------------------------------------------------------- | --------------------------------------------------------- |
| Colours, fonts, radii, spacing, focus and shadow tokens                   | src/styles/tokens.css                                     |
| Buttons, inputs, cards, sliders                                           | src/styles/theme.css                                      |
| Responsive layout and shared utility styles                               | src/styles/globals.css                                    |
| Landing/workspace copy, contact invitation and privacy hint               | src/config/content.ts                                     |
| Slider labels, order, featured/enabled flags and interpretation templates | src/features/preference-finder/config/sliders.ts          |
| Strongest-three interpretation algorithm                                  | src/features/preference-finder/services/description.ts    |
| Shared slider interaction                                                 | src/features/preference-finder/components/Sliders.tsx     |
| Workspace layout                                                          | src/app/agent/clients/page.tsx                            |
| Profile editor                                                            | src/features/client-profiles/components/ProfileEditor.tsx |
| Request form options                                                      | src/features/requests/config/options.ts                   |
| Request validation contracts                                              | src/lib/validation/index.ts                               |
| Agent-facing status labels/explanations                                   | src/domain/statuses.ts                                    |
| Status/database enum constraints                                          | supabase/migrations/202612010001_core.sql                 |
| Email wording                                                             | src/lib/email/templates.ts                                |
| Auth email template                                                       | supabase/templates/otp.html                               |
| Sales lists/details/actions                                               | src/app/sales and src/features/sales                      |
| Local-only adapters and security conditions                               | src/lib/security/requests.ts                              |
| Anonymous funnel adapter                                                  | src/lib/analytics/index.ts                                |

A label/order change should require only configuration plus a focused test. Adding an actual dimension requires updating the database's valid_answers contract and versioning; do not change historical meaning in place.

Descriptions have independent configuration versions. Keep existing custom text until the agent explicitly refreshes it. The disclosure version is mirrored in the migration; legal wording changes require a new version and migration.

The palette follows the [Hagicode BMW Light preview](https://design.hagicode.com/previews/bmw/light): white content surfaces, dark header and footer, and blue interactive elements. The app uses system fonts and no large external assets. Start palette changes in `src/styles/tokens.css`. The small staff sign-in link in the root footer uses the existing Sales login route.

No dormant scheduling/CRM/agency-sharing modules are present. Add approved features through new cohesive modules and refer to the migration path in ARCHITECTURE.md.

UI refinements centralize static labels in `src/config/ui.ts`, flow-specific copy in `src/config/content.ts`, and email-code length/cooldown in `src/config/auth.ts`. Keep the latter consistent with the hosted Supabase Auth setting and `supabase/config.toml`. Request presentation is shared by UI and notification emails through `src/features/requests/services/presentation.ts`.
