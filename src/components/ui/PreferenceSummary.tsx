import { ui } from "@/config/ui";
import {
  sliders,
  isKnown,
  type Answers,
} from "@/features/preference-finder/config/sliders";
export function PreferenceSummary({ answers }: { answers: Answers | null }) {
  const selected = sliders.filter((s) => isKnown(answers?.[s.id]));
  return selected.length ? (
    <ul>
      {selected.map((s) => (
        <li key={s.id}>
          <strong>{s.label}:</strong>{" "}
          {answers![s.id].value < 35
            ? s.left
            : answers![s.id].value > 65
              ? s.right
              : "Balanced"}
        </li>
      ))}
    </ul>
  ) : (
    <p className="muted">{ui.noPreferencesAddedYet}</p>
  );
}
