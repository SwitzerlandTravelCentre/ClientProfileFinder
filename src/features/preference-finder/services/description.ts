import { sliders, type Answers } from "../config/sliders";
export const fallback =
  "Your client's Switzerland journey can take many forms. Share their preferences and our travel experts will help you explore the possibilities.";
export function generateProfileDescription(answers: Answers) {
  return (
    sliders
      .filter((s) => s.enabled && answers[s.id]?.answered)
      .sort(
        (a, b) =>
          Math.abs(answers[b.id].value - 50) -
            Math.abs(answers[a.id].value - 50) || a.order - b.order,
      )
      .slice(0, 3)
      .map(
        (s) =>
          s.templates[
            answers[s.id].value < 35 ? 0 : answers[s.id].value > 65 ? 2 : 1
          ],
      )
      .join(" ") || fallback
  );
}
