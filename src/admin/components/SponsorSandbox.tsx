import { useEffect, useId, useState } from "react";
import { api } from "../api/client";
import MediaIcon from "./MediaIcon";

const route = "/admin/monetization/sponsor-sandbox";
const messages = {
  starting: "Opening the Powertranz hosted page…",
  hosted: "Waiting for card authentication",
  authenticated: "Card authenticated. Complete the test payment before the session expires.",
  completing: "Waiting for the final Powertranz response…",
  paid: "Sandbox payment verified. Check the published sponsor placements.",
  declined: "Powertranz declined the test payment.",
  auth_failed: "Card authentication did not pass.",
  setup_failed: "The hosted page could not open. Check the Powertranz test account settings.",
  expired: "This checkout expired.",
  cancelled: "This checkout was cancelled.",
  review: "Payment outcome needs reconciliation in the Powertranz test portal.",
} as const;
type State = keyof typeof messages;
type Attempt = {
  id: string;
  orderReference: string;
  state: State;
  expiresAt: string;
  responseCode: string | null;
};
type Summary = {
  enabled: boolean;
  package: { show: string; offer: string; sponsor: string; episodes: string[]; days: number; amountMinor: number; currency: string };
  attempt: Attempt | null;
};
const pendingGateway = new Set<State>(["starting", "hosted", "completing"]);
const canCancel = new Set<State>(["starting", "hosted", "authenticated"]);
const money = new Intl.NumberFormat("en-JM", { maximumFractionDigits: 2 });
const expiry = new Intl.DateTimeFormat("en-JM", {
  timeZone: "America/Jamaica", dateStyle: "medium", timeStyle: "short",
});

export default function SponsorSandbox() {
  const heading = useId();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [checkout, setCheckout] = useState<{ id: string; html: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [readError, setReadError] = useState("");
  const [actionError, setActionError] = useState("");
  const error = actionError || readError;
  const [refresh, setRefresh] = useState(0);
  const state = summary?.attempt?.state;
  const poll = !!state && pendingGateway.has(state);

  useEffect(() => {
    if (busy) return;
    let active = true;
    let timer: number | undefined;
    async function read() {
      try {
        const result = await api(route);
        if (active) {
          setSummary(result);
          setReadError("");
        }
      } catch (error) {
        if (active) setReadError(error instanceof Error ? error.message : "Could not check the sandbox status.");
      }
      if (active && poll) timer = window.setTimeout(read, 2500);
    }
    void read();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [busy, poll, refresh]);

  async function command(action: "start" | "complete" | "cancel") {
    if (!summary || busy) return;
    setBusy(true);
    setActionError("");
    try {
      const target = action === "start" ? "/start" : "/" + summary.attempt?.id + "/" + action;
      const result: { attempt: Attempt; redirectHtml?: string } = await api(route + target, "POST");
      setSummary({ ...summary, attempt: result.attempt });
      setCheckout(result.redirectHtml ? { id: result.attempt.id, html: result.redirectHtml } : null);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not update the sandbox checkout.");
    } finally {
      setBusy(false);
    }
  }

  const fixture = summary?.package;
  const attempt = summary?.attempt;
  const showFrame = attempt?.state === "hosted" && checkout?.id === attempt.id;
  const open = !!state && (pendingGateway.has(state) || state === "authenticated" || state === "review");

  return (
    <section className="mn-sandbox" aria-labelledby={heading}>
      <header>
        <span className="mn-icon"><MediaIcon name="ticket" /></span>
        <div>
          <h3 id={heading}>Powertranz sponsor sandbox</h3>
          {fixture && <p>{fixture.show} · {fixture.offer} · {fixture.days} days</p>}
        </div>
        {fixture && <strong>{fixture.currency} {money.format(fixture.amountMinor / 100)}</strong>}
      </header>
      {fixture && (
        <p className="mn-sandbox-details">
          {fixture.sponsor} · {fixture.episodes.join(" and ")} · GCT pending
        </p>
      )}
      {!summary && !error && <p role="status">Checking sandbox availability…</p>}
      {error && <p role="alert">{error}</p>}
      {summary && !summary.enabled && <p role="status">Waiting for Powertranz test merchant access.</p>}
      {summary?.enabled && (
        <>
          {attempt && (
            <div className="mn-sandbox-status">
              <p role="status">{messages[attempt.state]}</p>
              <small>{attempt.orderReference}</small>
              {canCancel.has(attempt.state) && <small>Checkout expires {expiry.format(new Date(attempt.expiresAt))} Jamaica time.</small>}
              {attempt.state === "hosted" && !showFrame && <p>Cancel this attempt to open a fresh hosted page.</p>}
            </div>
          )}
          <div className="mn-header-links">
            {!open && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void command("start")}>Open test checkout</button>}
            {state === "authenticated" && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void command("complete")}>Complete JMD 15,000 test payment</button>}
            {state && canCancel.has(state) && <button type="button" className="btn" disabled={busy} onClick={() => void command("cancel")}>Cancel attempt</button>}
            <button type="button" className="btn" disabled={busy} onClick={() => setRefresh((n) => n + 1)}>Refresh status</button>
          </div>
          {showFrame && checkout && (
            <iframe
              className="mn-powertranz-frame"
              title="Powertranz hosted test checkout"
              srcDoc={checkout.html}
              sandbox="allow-scripts allow-forms"
              referrerPolicy="no-referrer"
            />
          )}
        </>
      )}
      {!summary && error && <button type="button" className="btn" onClick={() => setRefresh((n) => n + 1)}>Retry status</button>}
    </section>
  );
}
