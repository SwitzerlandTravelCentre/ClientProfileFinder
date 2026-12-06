"use client";
import Image from "next/image";
import { memo, useState } from "react";
import { sliders, isKnown, type Answers } from "../config/sliders";
import { content } from "@/config/content";
import { track } from "@/lib/analytics";
const Slider = memo(function Slider({
  labels,
  id,
  value,
  isUnknown,
  onChange,
}: {
  labels: typeof content.finderLabels;
  id: string;
  value: number;
  isUnknown: boolean;
  onChange: (id: string, value: number, isUnknown: boolean) => void;
}) {
  const s = sliders.find((s) => s.id === id)!;
  const selection = value < 35 ? "left" : value > 65 ? "right" : "balanced";
  return (
    <div className="card slider-card">
      <Image
        className="slider-image"
        src={`/sliders/${id}.webp`}
        alt=""
        width={1200}
        height={400}
        sizes="(max-width: 639px) 100vw, (max-width: 959px) 50vw, 33vw"
      />
      <div className="actions slider-heading">
        <label htmlFor={id}>{s.label}</label>
        {!isUnknown && selection === "balanced" && (
          <small className="muted">{labels.balanced}</small>
        )}
      </div>
      <div className="slider-labels">
        <span data-selected={!isUnknown && selection === "left"}>{s.left}</span>
        <span data-selected={!isUnknown && selection === "right"}>
          {s.right}
        </span>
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
            ? labels.unknown
            : selection === "left"
              ? s.left
              : selection === "right"
                ? s.right
                : labels.balanced
        }
        onChange={(e) => onChange(id, Number(e.target.value), false)}
      />
      <label className="muted">
        <input
          type="checkbox"
          checked={isUnknown}
          onChange={(e) => onChange(id, value, e.target.checked)}
        />
        {labels.unknown}
      </label>
    </div>
  );
});
export function Sliders({
  labels = content,
  answers,
  onChange,
}: {
  labels?: typeof content.finderLabels;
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
              labels={labels}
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
        <span aria-hidden="true">{expanded ? "−" : "+"}</span>
        {expanded ? content.lessPreferences : content.morePreferences}
      </button>
    </div>
  );
}
