"use client";
import { memo, useState } from "react";
import { sliders, isKnown, type Answers } from "../config/sliders";
import { content } from "@/config/content";
import { track } from "@/lib/analytics";
const Slider = memo(function Slider({
  id,
  value,
  isUnknown,
  onChange,
}: {
  id: string;
  value: number;
  isUnknown: boolean;
  onChange: (id: string, value: number, isUnknown: boolean) => void;
}) {
  const s = sliders.find((s) => s.id === id)!;
  return (
    <div className="card">
      <label htmlFor={id}>{s.label}</label>
      <div className="slider-labels">
        <span>{s.left}</span>
        <span>{s.right}</span>
      </div>
      <input
        id={id}
        type="range"
        min="0"
        max="100"
        value={value}
        disabled={isUnknown}
        aria-valuetext={
          isUnknown
            ? content.unknown
            : value < 35
              ? s.left
              : value > 65
                ? s.right
                : "Balanced"
        }
        onChange={(e) => onChange(id, Number(e.target.value), false)}
      />
      <label className="muted">
        <input
          type="checkbox"
          checked={isUnknown}
          onChange={(e) => onChange(id, value, e.target.checked)}
        />
        {content.unknown}
      </label>
    </div>
  );
});
export function Sliders({
  answers,
  onChange,
}: {
  answers: Answers;
  onChange: (id: string, value: number, isUnknown: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="stack">
      <div className="grid card-grid">
        {sliders
          .filter((s) => s.enabled && (s.featured || expanded))
          .map((s) => (
            <Slider
              key={s.id}
              id={s.id}
              value={answers[s.id]?.value ?? 50}
              isUnknown={!isKnown(answers[s.id])}
              onChange={onChange}
            />
          ))}
      </div>
      <button
        type="button"
        className="secondary"
        aria-expanded={expanded}
        onClick={() => {
          if (!expanded) track("expanded");
          setExpanded(!expanded);
        }}
      >
        {expanded ? content.lessPreferences : content.morePreferences}
      </button>
    </div>
  );
}
