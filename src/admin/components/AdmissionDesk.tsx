import { useRef, useState } from "react";
import { api } from "../api/client";
import MediaIcon from "./MediaIcon";
import "./AdmissionDesk.css";

export default function AdmissionDesk({
  id,
  data,
  reload,
}: {
  id: string;
  data: any;
  reload: () => void;
}) {
  const [mode, setMode] = useState(""),
    [reason, setReason] = useState(""),
    [reference, setReference] = useState(""),
    [category, setCategory] = useState(""),
    [feedback, setFeedback] = useState(""),
    [busy, setBusy] = useState(false);
  const attempt = useRef({ payload: "", key: "" });
  const s = data.inventory;
  const change = (next: string) => {
    setMode(next);
    setReference("");
    setReason("");
    setCategory("");
    setFeedback("");
  };
  async function submit() {
    const input =
      mode === "replace"
        ? { ticketId: reference.trim(), reason }
        : {
            activationId: data.policy.activationId,
            reason,
            ...(mode === "complimentary"
              ? { customerId: reference.trim(), optionId: category }
              : {}),
          };
    const payload = JSON.stringify([id, mode, input]);
    if (attempt.current.payload !== payload)
      attempt.current = { payload, key: crypto.randomUUID() };
    setBusy(true);
    setFeedback("");
    try {
      const result = await api(
        "/admin/events/" + id + "/ticketing/" + mode,
        "POST",
        input,
        undefined,
        attempt.current.key,
      );
      setFeedback(
        mode === "inventory"
          ? "Ticket categories prepared. Sales are paused."
          : mode === "replace"
            ? "The previous code is invalid. The new code is in My Orders."
            : "Complimentary admission issued in My Orders. Pass ID · " +
              result.id,
      );
      setMode("");
      setReason("");
      setReference("");
      setCategory("");
      attempt.current = { payload: "", key: "" };
      reload();
    } catch (e) {
      setFeedback((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const canIssue = s?.prepared && data.designated && s.phase !== "closed";
  return (
    <section className="ev-panel ev-stock">
      <div className="ev-list-head">
        <h3>
          <MediaIcon name="ticket" />
          Admission inventory
        </h3>
        <button className="btn" type="button" disabled={busy} onClick={reload}>
          Refresh
        </button>
      </div>
      {s && (
        <>
          <p className="cv-kicker">
            {s.phase === "gold"
              ? "Gold presale"
              : s.phase === "public"
                ? "Public window"
                : s.phase}{" "}
            {(s.phase === "gold" || s.phase === "upcoming") && (
              <> · {s.goldLeft} Gold places left within capacity</>
            )}
          </p>
          <div className="ev-counts">
            {[
              [s.remaining, "Remaining"],
              [s.held, "On hold"],
              [s.paid, "Paid"],
              [s.guests, "Complimentary"],
              ...(s.refundedAfterEntry
                ? [[s.refundedAfterEntry, "Refunded after entry"]]
                : []),
            ].map(([n, label]) => (
              <div key={label}>
                <strong>{n}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
          {s.rows.map((r: any) => (
            <div key={r.key} className="ev-stock-line">
              <div>
                <strong>{r.label}</strong>
                <span>
                  {new Intl.NumberFormat("en-JM", {
                    style: "currency",
                    currency: "JMD",
                  }).format(r.price / 100)}
                </span>
                <span>
                  {r.left} of {r.places} left
                </span>
              </div>
              <progress
                aria-label={r.label + " used"}
                value={Math.min(r.used, r.places)}
                max={r.places || 1}
              />
            </div>
          ))}
          <p className="ev-muted">
            All categories draw from the same capacity. Gold presales are
            included. Unsold Early Bird places move to General Admission.
          </p>
        </>
      )}
      <div className="ev-ticket-actions">
        {s && data.canPrepare && !s.prepared && s.phase !== "closed" && (
          <button
            type="button"
            className="btn"
            disabled={busy || data.enabled}
            onClick={() => change("inventory")}
          >
            Prepare categories
          </button>
        )}
        {canIssue && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => change("complimentary")}
          >
            Complimentary pass
          </button>
        )}
        {data.summary.issued > 0 && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => change("replace")}
          >
            Replace entry code
          </button>
        )}
      </div>
      {!!mode && (
        <div className="ev-stock-form">
          <p>
            {mode === "replace"
              ? "The old code will stop working immediately. The same customer receives the replacement."
              : mode === "inventory"
                ? "Create the reviewed categories in Commerce. Sales stay paused."
                : "Approve one free admission. This uses one place and earns no commission."}
          </p>
          {mode !== "inventory" && (
            <label className="library-field">
              {mode === "replace"
                ? "Pass ID from My Orders"
                : "Customer account ID"}
              <input
                className="input"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                disabled={busy}
              />
            </label>
          )}
          {mode === "complimentary" && (
            <label className="library-field">
              Category
              <select
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={busy}
              >
                <option value="">Choose a category</option>
                {s?.rows
                  .filter((r: any) => r.valid && r.left > 0)
                  .map((r: any) => (
                    <option value={r.optionId} key={r.key}>
                      {r.label} · {r.left} left
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label className="library-field">
            Reason
            <input
              className="input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              disabled={busy}
            />
          </label>
          <div className="ev-ticket-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={
                busy ||
                reason.trim().length < 5 ||
                (mode !== "inventory" && !reference.trim()) ||
                (mode === "complimentary" && !category)
              }
              onClick={submit}
            >
              {mode === "inventory"
                ? "Prepare inventory"
                : mode === "replace"
                  ? "Replace code"
                  : "Approve one pass"}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => change("")}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {feedback && (
        <p role="status" className="ev-notice">
          {feedback}
        </p>
      )}
    </section>
  );
}
