import { useEffect, useState } from "react";
import { api } from "../api/client";
import MediaIcon from "./MediaIcon";

// Describe the module boundaries. No draft text is evaluated as a pricing or access rule.
const coverage: Record<string, [string, string]> = {
  sponsors: [
    "Published sponsor credits follow the status of the sponsor and the linked content.",
    "Check the two slots, category exclusivity, dates, quote holds and cleared funds before publishing. Calculate any credit or refund separately.",
  ],
  advertisers: [
    "Homepage campaigns require approval. The slot rotates up to two eligible advertisers, keeps one ad per visit and excludes ad-free plans.",
    "Confirm the fee, payment and creative deadlines. Staff arrange replacement days or calculate a refund for missed delivery.",
  ],
  artists: [
    "Verified digital orders retain their album version. The buyer’s order and payment status control repeat downloads.",
    "Agree on rights, set the Shop price and reconcile deductions, reversals and payee shares. Transfers require separate settlement.",
  ],
  shows: [
    "Published series, seasons and episodes control access together. Playback respects the earliest configured rights cutoff.",
    "Set episode access and exact dates per show. Confirm territories, premiere approval, sponsor delivery, reports, renewals and producer payments separately.",
  ],
  movies: [
    "Film access follows the published profile, plan and licence settings. A cleared trailer can have its own window.",
    "Check territorial clearance and set the dates. Staff handle premiere sign-off, featured placement, reporting, remedies, renewals and payouts.",
  ],
  subscriptions: [
    "Plan settings determine benefits, stream limits and renewal prices. Verified payments preserve purchased terms. Reminders and expiry follow the paid period.",
    "Schedule changes here or in Subscriptions. Review refunds against the original transaction. Provider confirmation controls changes to paid access.",
  ],
  events: [
    "Ticket options control capacity. Verified purchases issue individual admission codes with a single check-in per ticket.",
    "Use Money & timing to link the organiser agreement and preview the event policy. Scheduling preserves existing orders and agreements. Sales, refunds and payouts stay separate. Admission grants no streaming or replay access.",
  ],
  commerce: [
    "Product settings control prices and inventory. Verified orders control fulfilment and private downloads.",
    "Agree on commissions, fees, returns and settlements. Configure each product and confirm the applicable tax treatment separately.",
  ],
  sports: [
    "Published content and the viewer’s access settings control replay availability.",
    "Clear rights for each broadcast and replay. Confirm territories, commercial terms, sponsor obligations and settlement separately.",
  ],
  podcasts: [
    "Published series and episodes use the configured access and playback rules.",
    "Agree on distribution, paid access, sponsor reads, reporting, make-goods and host payments for each series.",
  ],
};

type Tier = {
  code: string;
  name: string;
  amountMinor: number;
  streamLimit: number;
  maxProfiles: number;
  maxVideoHeight: number;
  adPolicy: string;
  earlyEventNotices: boolean;
};
type Rates = {
  enabled: boolean;
  currency: string;
  period: string;
  items: { code: string; amountMinor: number }[];
};
type Proposal = { currency: string; priceMinor: number | null; cadence: string };

function CurrentPlans({ proposal }: { proposal?: Proposal }) {
  const [data, setData] = useState<{ tiers: Tier[]; billing: Rates }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([api("/catalog/subscription-tiers"), api("/catalog/subscription-billing")])
      .then(([tiers, billing]) => {
        if (active) setData({ tiers, billing });
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  if (!data) return <p role="status">{failed ? "Current settings unavailable. Check Subscriptions before relying on prices." : "Checking plan settings…"}</p>;
  const { tiers, billing } = data;
  const prices = new Intl.NumberFormat("en-JM", { style: "currency", currency: billing.currency, currencyDisplay: "code" });
  return (
    <section aria-label="Current subscription settings" className="mn-plans">
      <h4>Current plan settings <span>Checkout {billing.enabled ? "enabled" : "disabled"}</span></h4>
      {proposal && <p>Compare this offer with the current plans. Saving a draft leaves these settings unchanged.</p>}
      <ul>
        {[...tiers].sort((a,b) => a.amountMinor - b.amountMinor).map(tier => {
          const rate = billing.items.find(item => item.code === tier.code);
          const verified = rate && rate.amountMinor === tier.amountMinor;
          const matches = proposal && verified && proposal.priceMinor === tier.amountMinor &&
            proposal.currency === billing.currency && proposal.cadence === "calendar_month" && billing.period === "calendar-month";
          return <li key={tier.code}>
            <strong>{tier.name} · {prices.format(tier.amountMinor / 100)} per month</strong>
            <span>{tier.maxProfiles} {tier.maxProfiles === 1 ? "profile" : "profiles"} · {tier.streamLimit} {tier.streamLimit === 1 ? "stream" : "streams"} · {tier.maxVideoHeight}p</span>
            <span>{tier.adPolicy === "none" ? "No campaign ads" : tier.adPolicy === "reduced" ? "Pre-roll only" : "Standard ads"}{tier.earlyEventNotices ? " · Early event notices" : ""}</span>
            {!verified ? <b>Check billing price</b> : matches ? <b>Monthly price matches</b> : null}
          </li>;
        })}
      </ul>
    </section>
  );
}

export default function BlueprintCoverage({ area, proposal, readPlans }: {
  area: string; proposal?: Proposal; readPlans: boolean;
}) {
  const entry = coverage[area];
  if (!entry) return null;
  return (
    <section aria-label="How these rules work" className="mn-coverage">
      <div><h4><MediaIcon name="check" size={16} /> What MGTV applies</h4><p>{entry[0]}</p></div>
      <div><h4><MediaIcon name="review" size={16} /> What staff handle</h4><p>{entry[1]}</p></div>
      {area === "subscriptions" && readPlans && <CurrentPlans proposal={proposal} />}
    </section>
  );
}
