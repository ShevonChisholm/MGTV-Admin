import "./SubscriptionRefunds.css";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import { Modal } from "../ui";
import AccessTable, { Identity } from "./AccessVisual";
import MediaIcon from "./MediaIcon";
import { money } from "./partnership-model";

type Review = {
  id: string;
  plan: string;
  amountMinor: number;
  paymentReference: string;
  paymentStatus: string;
  startsAt: string;
  endsAt: string;
  requestedAt: string | null;
  reason: string | null;
  decision: string | null;
  decisionNote: string | null;
  canReview: boolean;
  version: number;
};
const reasons: Record<string, string> = {
  prepaid: "Unused renewal",
  duplicate: "Duplicate charge",
  unavailable: "Access unavailable",
  outage: "Major outage",
};
const outcomes: Record<string, string> = {
  refunded: "Full refund confirmed",
  disputed: "Dispute open",
  upheld: "Payment upheld",
  reversed: "Payment reversed",
  partial_review: "Partial refund · investigate",
  refund_pending: "Provider processing",
  refund_failed: "Refund failed",
  conflict_review: "Check with provider",
};
const decisions: Record<string, string> = {
  requested: "Awaiting review",
  approved: "Approved · awaiting provider",
  declined: "Declined",
  bank_review: "Bank review",
};
const when = (value: string) =>
  new Date(value).toLocaleString("en-GB", {
    timeZone: "America/Jamaica",
    dateStyle: "medium",
    timeStyle: "short",
  });
const status = (row: Review) =>
  row.canReview
    ? "Awaiting review"
    : (outcomes[row.paymentStatus] ??
      decisions[row.decision ?? ""] ??
      "Check payment");
const path = "/admin/subscription-refunds";
export default function SubscriptionRefunds() {
  const [rows, setRows] = useState<Review[]>([]),
    [next, setNext] = useState<string | null>(null),
    [selected, select] = useState<Review | null>(null),
    [verified, verify] = useState(false),
    [note, setNote] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [filter, setFilter] = useState("all"),
    [error, setError] = useState("");
  async function load(cursor?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await api(
        path + (cursor ? "?before=" + encodeURIComponent(cursor) : ""),
      );
      setRows((previous) =>
        cursor ? [...previous, ...result.items] : result.items,
      );
      setNext(result.next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load requests.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function decide(row: Review, decision: "approved" | "declined") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(
        path + "/" + row.id,
        "PATCH",
        { decision, verified, note: note.trim() },
        row.version,
      );
      select(null);
      setNotice(
        decision === "approved"
          ? "Full refund approved. Payment and access remain unchanged until the provider confirms the refund."
          : "Request declined. The original payment stays in place.",
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the decision.");
    } finally {
      setBusy(false);
    }
  }
  const visible = rows.filter(
    (r) =>
      filter === "all" ||
      (filter === "review"
        ? r.canReview
        : [
            "disputed",
            "conflict_review",
            "partial_review",
            "refund_failed",
          ].includes(r.paymentStatus)),
  );
  return (
    <section className="av-workspace" aria-label="Subscription payment reviews">
      <div className="av-callout refund-toolbar">
        <MediaIcon name="review" />
        <div>
          <strong>Refunds &amp; disputes</strong>
          <p>
            Only the original payment can be refunded in full. Leave bank
            disputes to the provider.
          </p>
        </div>
        <div className="refund-tools">
          <select
            aria-label="Filter loaded payments"
            className="input"
            style={{ width: "auto", maxWidth: "100%" }}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All cases</option>
            <option value="review">Awaiting review</option>
            <option value="followup">Investigate</option>
          </select>
          <button className="btn" disabled={busy} onClick={() => void load()}>
            Refresh
          </button>
        </div>
      </div>
      {error && !selected && <p role="alert">{error}</p>}
      {notice && (
        <p className="people-notice" role="status">
          {notice}
        </p>
      )}
      {busy && !rows.length ? (
        <p role="status">Checking payments…</p>
      ) : (
        <AccessTable
          key={filter}
          label="Subscription payments"
          scope="loaded cases"
          rows={visible}
          rowKey={(r) => r.id}
          empty="No subscription cases in this view."
          columns={[
            {
              key: "plan",
              label: "Month",
              render: (r) => (
                <Identity
                  icon="calendar"
                  name={r.plan}
                  detail={when(r.startsAt).split(",")[0]}
                />
              ),
            },
            {
              key: "amount",
              label: "Payment",
              render: (r) => money(r.amountMinor),
            },
            {
              key: "reason",
              label: "Issue",
              render: (r) => reasons[r.reason ?? ""] ?? "Provider update",
            },
            {
              key: "state",
              label: "Status",
              render: (r) => <strong>{status(r)}</strong>,
            },
            {
              key: "case",
              label: "Details",
              render: (r) => (
                <button
                  className="btn av-link"
                  disabled={busy}
                  onClick={() => {
                    select(r);
                    verify(false);
                    setNote("");
                    setError("");
                    setNotice("");
                  }}
                >
                  {r.canReview ? "Review" : "View"}
                </button>
              ),
            },
          ]}
        />
      )}
      {next && (
        <button className="btn" disabled={busy} onClick={() => void load(next)}>
          Load more cases
        </button>
      )}
      {selected && (
        <Modal
          title={selected.plan + " · " + money(selected.amountMinor)}
          onClose={() => {
            if (!busy) {
              select(null);
              setError("");
            }
          }}
        >
          <div
            className="av-workspace pt-workspace access-stack"
            style={{ overflowWrap: "anywhere" }}
          >
            <Identity
              icon="review"
              name={status(selected)}
              detail={reasons[selected.reason ?? ""] ?? "Provider update"}
            />
            <dl className="pt-facts">
              <div>
                <dt>Original payment</dt>
                <dd>{selected.paymentReference}</dd>
              </div>
              <div>
                <dt>Access period · Jamaica time</dt>
                <dd>
                  {when(selected.startsAt)} – {when(selected.endsAt)}
                </dd>
              </div>
              {selected.requestedAt && (
                <div>
                  <dt>Requested · Jamaica time</dt>
                  <dd>{when(selected.requestedAt)}</dd>
                </div>
              )}
              {selected.decisionNote && (
                <div>
                  <dt>Staff review</dt>
                  <dd>{selected.decisionNote}</dd>
                </div>
              )}
            </dl>
            {selected.canReview ? (
              <>
                <p className="av-callout">
                  Approval records your decision. Confirm any transfer
                  separately through the original provider. Never issue a second
                  refund during a bank dispute.
                </p>
                <label className="pt-field">
                  Internal review note
                  <textarea
                    className="input"
                    value={note}
                    maxLength={500}
                    placeholder="Record what you checked. Leave out card details."
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <label className="refund-verification">
                  <input
                    type="checkbox"
                    checked={verified}
                    onChange={(e) => verify(e.target.checked)}
                  />{" "}
                  I verified the charge, eligibility and absence of a bank
                  dispute.
                </label>
                {error && <p role="alert">{error}</p>}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    className="btn btn-primary"
                    disabled={busy || !verified || note.trim().length < 5}
                    onClick={() => void decide(selected, "approved")}
                  >
                    Approve full refund
                  </button>
                  <button
                    className="btn"
                    disabled={busy || note.trim().length < 5}
                    onClick={() => void decide(selected, "declined")}
                  >
                    Decline request
                  </button>
                </div>
              </>
            ) : (
              <p className="av-callout">
                This case has no pending staff decision. Only verified provider
                updates can change access.
              </p>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
