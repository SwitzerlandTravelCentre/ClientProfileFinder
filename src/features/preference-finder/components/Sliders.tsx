"use client";
import { memo, useState } from "react";
import { sliders, type Answers } from "../config/sliders";
import { track } from "@/lib/analytics";
const Slider = memo(function Slider({
  id,
  value,
  answered,
  onChange,
}: {
  id: string;
  value: number;
  answered: boolean;
  onChange: (id: string, value: number, answered: boolean) => void;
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
        aria-valuetext={
          answered
            ? value < 35
              ? s.left
              : value > 65
                ? s.right
                : "Balanced"
            : "Not answered"
        }
        onChange={(e) => onChange(id, Number(e.target.value), true)}
      />
      <div className="actions">
        <small className="muted">
          {answered
            ? value < 35
              ? s.left
              : value > 65
                ? s.right
                : "Balanced"
            : "Not answered"}
        </small>
        {!answered && (
          <button
            type="button"
            className="secondary small"
            onClick={() => onChange(id, 50, true)}
          >
            Choose balanced
          </button>
        )}
        {answered && (
          <button
            type="button"
            className="secondary small"
            onClick={() => onChange(id, 50, false)}
          >
            Reset to unanswered
          </button>
        )}
      </div>
    </div>
  );
});
export function Sliders({
  answers,
  onChange,
}: {
  answers: Answers;
  onChange: (id: string, value: number, answered: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="stack">
      <div className="grid">
        {sliders
          .filter((s) => s.enabled && (s.featured || expanded))
          .sort((a, b) => a.order - b.order)
          .map((s) => (
            <Slider
              key={s.id}
              id={s.id}
              value={answers[s.id]?.value ?? 50}
              answered={answers[s.id]?.answered ?? false}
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
        {expanded ? "Show Core Preferences" : "Explore More Preferences"}
      </button>
    </div>
  );
}
