import { ui } from "@/config/ui";
import type { RequestUpdate } from "@/domain/models";
import { updateLines } from "../services/presentation";
export function RequestHistory({ updates }: { updates: RequestUpdate[] }) {
  return (
    <section>
      <h2>{ui.updateHistory}</h2>
      {updates.length ? (
        updates.map((u) => (
          <article className="card" key={u.id}>
            <p>
              <strong>
                {u.update_type === "note_added"
                  ? "Note from travel agent"
                  : "Changed by travel agent"}
              </strong>{" "}
              · {new Date(u.created_at).toLocaleString("en-GB")}
            </p>
            {updateLines(u).map((line, i) => (
              <p className="preserve" key={i}>
                {line}
              </p>
            ))}
          </article>
        ))
      ) : (
        <p>{ui.noUpdatesYet}</p>
      )}
    </section>
  );
}
