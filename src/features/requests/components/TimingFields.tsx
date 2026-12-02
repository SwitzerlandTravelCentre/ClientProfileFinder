"use client";
import { ui } from "@/config/ui";
import { useState } from "react";
import {
  timingIds,
  timingLabels,
  travellerCountIds,
  travellerCountLabels,
} from "../config/options";
export function TimingFields({
  initial = "unsure",
  details = {},
  count = "unsure",
}: {
  initial?: string;
  details?: Record<string, string>;
  count?: string;
}) {
  const [timing, setTiming] = useState(initial);
  return (
    <>
      <label>
        {ui.when}
        <select
          aria-label={ui.when}
          name="timing"
          value={timing}
          onChange={(e) => setTiming(e.target.value)}
        >
          {timingIds.map((x) => (
            <option key={x} value={x}>
              {timingLabels[x]}
            </option>
          ))}
        </select>
      </label>
      {timing === "dates" && (
        <div className="grid">
          <label>
            {ui.startDate}
            <input
              type="date"
              name="start"
              required
              defaultValue={details.start}
            />
          </label>
          <label>
            {ui.endDate}
            <input type="date" name="end" required defaultValue={details.end} />
          </label>
        </div>
      )}
      {timing === "month" && (
        <label>
          {ui.monthAndYear}
          <input
            type="month"
            name="month"
            required
            defaultValue={details.month}
          />
        </label>
      )}
      {["spring", "summer", "autumn", "winter"].includes(timing) && (
        <label>
          {ui.yearOptional}
          <input
            name="year"
            inputMode="numeric"
            pattern="20[0-9]{2}"
            maxLength={4}
            defaultValue={details.year}
          />
        </label>
      )}
      <label>
        {ui.travellers3}
        <select aria-label={ui.travellers3} name="count" defaultValue={count}>
          {travellerCountIds.map((x) => (
            <option key={x} value={x}>
              {travellerCountLabels[x]}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
export function timingPayload(f: FormData) {
  return {
    timing: f.get("timing"),
    count: f.get("count"),
    details: Object.fromEntries(
      ["start", "end", "month", "year"]
        .filter((k) => f.get(k))
        .map((k) => [k, String(f.get(k))]),
    ),
  };
}
