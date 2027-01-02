import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import MediaIcon from "./MediaIcon";
import "./BlueprintActivation.css";

export type PlanTerms = {
  tierId: string;
  maxProfiles: number;
  maxVideoHeight: number;
  streamLimit: number;
  adPolicy: string;
  earlyEventNotices: boolean;
};
type Tier = Omit<PlanTerms, "tierId"> & { name: string; id: string };
const ads = {
  standard: "Standard ads",
  reduced: "Pre-roll only",
  none: "No campaign ads",
};
const names: Record<string, string> = {
  regularMinor: "General admission",
  earlyMinor: "Early Bird",
  earlyPlaces: "Early Bird places",
  earlyPercent: "Early Bird allocation",
  vipPercent: "VIP allocation",
  vipBenefits: "VIP benefits",
  vipMinor: "VIP price",
  vipPlaces: "VIP places",
  custom: "Custom categories",
  goldLimit: "Gold presale places",
  agreementId: "Agreement reference",
  priceMinor: "Price",
  maxProfiles: "Profiles",
  streamLimit: "Simultaneous streams",
  maxVideoHeight: "Video quality",
  adPolicy: "Advertising",
  earlyEventNotices: "Early event notices",
  mode: "Agreement type",
  partnerShareBps: "Partner share",
  revenueBasis: "Revenue basis",
};
const destinations = {
  event: "Event policy",
  plan: "Monthly plan",
  option: "Retail price",
  offering: "New agreements",
};
type Value = number | string | boolean | null;
const format = (key: string, value: Value): string => {
  if (Array.isArray(value))
    return (
      value
        .map(
          (c) =>
            c.label +
            " × " +
            c.places +
            " · " +
            format("priceMinor", c.priceMinor),
        )
        .join(", ") || "None"
    );
  if (value == null || value === "") return "Unset";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (key.endsWith("At") && typeof value === "string") return jamaica(value);
  if (key.endsWith("Percent")) return value + "%";
  if (key.endsWith("Minor"))
    return (
      "JMD " +
      (Number(value) / 100).toLocaleString("en-JM", {
        maximumFractionDigits: 2,
      })
    );
  if (key === "partnerShareBps") return Number(value) / 100 + "%";
  if (key === "maxVideoHeight") return value + "p";
  if (key === "adPolicy") return ads[value as keyof typeof ads];
  return String(value).replace(/_/g, " ");
};

export function PlanEditor({
  plan,
  change,
}: {
  plan?: PlanTerms;
  change: (plan?: PlanTerms) => void;
}) {
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api("/catalog/subscription-tiers")
      .then((rows) => {
        if (active) setTiers(rows);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="mn-activation">
      <h4>
        <MediaIcon name="link" size={17} /> Plan benefits
      </h4>
      <p>
        Choose a tier to start with its current benefits. Edit these values
        before review. The monthly price comes from the offer above.
      </p>
      {error && (
        <p role="alert">Plans could not load. Reopen this step to retry.</p>
      )}
      <div className="mn-activation-inputs">
        <label className="mn-field">
          Subscription tier
          <select
            className="input"
            value={plan?.tierId ?? ""}
            disabled={!tiers.length}
            onChange={(e) => {
              const tier = tiers.find((t) => t.id === e.target.value);
              change(
                tier
                  ? {
                      tierId: tier.id,
                      maxProfiles: tier.maxProfiles,
                      maxVideoHeight: tier.maxVideoHeight,
                      streamLimit: tier.streamLimit,
                      adPolicy: tier.adPolicy,
                      earlyEventNotices: tier.earlyEventNotices,
                    }
                  : undefined,
              );
            }}
          >
            <option value="">Document only</option>
            {tiers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        {plan && (
          <>
            {(["maxProfiles", "streamLimit", "maxVideoHeight"] as const).map(
              (k) => (
                <label key={k} className="mn-field">
                  {names[k]}
                  <select
                    className="input"
                    value={plan[k]}
                    onChange={(e) =>
                      change({ ...plan, [k]: Number(e.target.value) })
                    }
                  >
                    {(k === "maxProfiles"
                      ? [1, 2, 3, 4, 5]
                      : k === "streamLimit"
                        ? [1, 2, 3]
                        : [720, 1080, 2160]
                    ).map((v) => (
                      <option key={v} value={v}>
                        {format(k, v)}
                      </option>
                    ))}
                  </select>
                </label>
              ),
            )}
            <label className="mn-field">
              Advertising
              <select
                className="input"
                value={plan.adPolicy}
                onChange={(e) => change({ ...plan, adPolicy: e.target.value })}
              >
                {Object.entries(ads).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="mn-field">
              Early event notices
              <select
                className="input"
                value={String(plan.earlyEventNotices)}
                onChange={(e) =>
                  change({
                    ...plan,
                    earlyEventNotices: e.target.value === "true",
                  })
                }
              >
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </label>
          </>
        )}
      </div>
    </section>
  );
}

type Target = {
  kind: keyof typeof destinations;
  targetId: string;
  label: string;
  before: Record<string, Value>;
  settings: Record<string, Value>;
  comparison: string;
  pending: boolean;
  unchanged: boolean;
  linked?: boolean;
  canSchedule: boolean;
};
type History = Target & {
  id: string;
  status: string;
  effectiveAt: string;
  version: number;
  reason: string;
};
type Data = {
  history: History[];
  targets: Target[];
  version: number;
  canSchedule: boolean;
};
function Comparison({ target }: { target: Target }) {
  return (
    <table className="mn-compare">
      <thead>
        <tr>
          <th>Setting</th>
          <th>Before</th>
          <th>After</th>
        </tr>
      </thead>
      <tbody>
        {Object.entries(target.settings)
          .filter(([key]) => key !== "agreementId")
          .map(([k, v]) => (
            <tr key={k}>
              <th scope="row">
                {names[k] ??
                  k
                    .replace(/Minor$/, "")
                    .replace(/([A-Z])/g, " $1")
                    .replace(/^./, (s) => s.toUpperCase())}
              </th>
              <td>{format(k, target.before[k])}</td>
              <td
                className={
                  format(k, target.before[k]) !== format(k, v)
                    ? "mn-different"
                    : ""
                }
              >
                {format(k, v)}
              </td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}
const jamaica = (iso: string) =>
  new Date(iso).toLocaleString("en-JM", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Jamaica",
  });
const inputTime = (offset: number) =>
  new Date(Date.now() + offset - 5 * 3600000 + 60000)
    .toISOString()
    .slice(0, 16);
export default function BlueprintActivation({
  id,
  area,
  version,
  reviewed,
  disabled,
}: {
  id: string;
  area: string;
  version: number;
  reviewed: boolean;
  disabled: boolean;
}) {
  const path = "/admin/monetization/offers/" + id + "/activation";
  const [data, setData] = useState<Data>(),
    [selection, select] = useState(""),
    [reason, setReason] = useState(""),
    [time, setTime] = useState(""),
    [confirmed, confirm] = useState(false),
    [saving, save] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [reload, refresh] = useState(0);
  const retry = useRef<{ key: string; signature: string } | null>(null);
  useEffect(() => {
    let active = true;
    setData(undefined);
    setError("");
    api(path)
      .then((r) => {
        if (active) setData(r);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, reload]);
  const target = data?.targets.find((t) => t.comparison === selection);
  const blocked =
    !reviewed ||
    disabled ||
    !data?.canSchedule ||
    !target?.canSchedule ||
    saving ||
    data?.version !== version;
  const min = inputTime(target?.kind === "plan" ? 30 * 86400000 : 0);
  const ready =
    target &&
    !blocked &&
    !target.pending &&
    !target.unchanged &&
    confirmed &&
    time >= min &&
    reason.trim().length >= 5;
  const reset = () => {
    confirm(false);
    setReason("");
    setTime("");
    select("");
  };
  async function submit() {
    if (!ready || !target) return;
    const payload = {
      targetId: target.targetId,
      kind: target.kind,
      comparison: target.comparison,
      effectiveAt: new Date(time + ":00-05:00").toISOString(),
      reason: reason.trim(),
    };
    const signature = JSON.stringify(payload);
    if (retry.current?.signature !== signature)
      retry.current = { signature, key: crypto.randomUUID() };
    save(true);
    setError("");
    setSuccess("");
    try {
      await api(path, "POST", payload, version, retry.current.key);
      reset();
      setSuccess(
        target.label +
          " scheduled for " +
          jamaica(payload.effectiveAt) +
          " Jamaica time.",
      );
      refresh((n) => n + 1);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The change could not be scheduled.",
      );
    } finally {
      save(false);
    }
  }
  return (
    <section className="mn-activation" aria-label="Operational settings">
      <div className="mn-activation-heading">
        <h4>
          <MediaIcon name="link" size={18} /> Operational settings
        </h4>
        <button
          type="button"
          className="btn"
          disabled={saving}
          onClick={() => {
            reset();
            refresh((n) => n + 1);
          }}
        >
          Refresh
        </button>
      </div>
      {success && <p role="status">{success}</p>}
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Checking settings…</p>}
      {data && (
        <>
          {data.history.length > 0 && (
            <div className="mn-activity">
              {data.history.map((a) => (
                <details key={a.id}>
                  <summary>
                    <b>{a.status}</b> · {a.label} · Revision {a.version}
                    <small>{jamaica(a.effectiveAt)} Jamaica time</small>
                  </summary>
                  <Comparison target={a} />
                  <p>{a.reason}</p>
                </details>
              ))}
            </div>
          )}
          {data.version !== version ? (
            <p role="alert">
              This revision changed. Reload the offer to compare again.
            </p>
          ) : disabled ? (
            <p>
              Save your edits or finish the review to compare the saved terms.
            </p>
          ) : !data.targets.length ? (
            <p>
              No compatible destination is available with your permissions.{" "}
              {area === "subscriptions"
                ? "Choose a tier in Money & timing and enter a monthly JMD subscription price for launch."
                : area === "events"
                  ? "For variable ticket prices, link a current event and accepted organiser agreement under Money & timing. The agreement must cover the event and match the share. Keep sales paused."
                  : "Use a launch offer in JMD with a one-time price or share and a compatible published product or offering."}
            </p>
          ) : (
            <>
              <p>
                {!reviewed
                  ? "Preview only. Mark this revision reviewed before scheduling."
                  : !data.canSchedule
                    ? "You can compare these settings. Scheduling requires activation permission."
                    : "Choose what to change. Existing orders, paid and prepaid months, and agreements keep their terms."}
              </p>
              <label className="mn-field">
                Destination
                <select
                  className="input"
                  disabled={saving}
                  value={selection}
                  onChange={(e) => {
                    reset();
                    select(e.target.value);
                    setError("");
                    setSuccess("");
                  }}
                >
                  <option value="">
                    Choose where to apply revision {version}
                  </option>
                  {data.targets.map((t) => (
                    <option key={t.comparison} value={t.comparison}>
                      {destinations[t.kind]} · {t.label}
                    </option>
                  ))}
                </select>
              </label>
              {target && (
                <>
                  <Comparison target={target} />
                  {target.pending ? (
                    <p>A change is already scheduled for this destination.</p>
                  ) : target.unchanged ? (
                    <p>These settings already match.</p>
                  ) : (
                    <>
                      <p>
                        {target.kind === "event"
                          ? "Schedule the approved event policy before sales close. Existing purchases and agreements stay unchanged. This action keeps checkout closed."
                          : target.kind === "plan"
                            ? "Allow 30 full days for in-app notice. The new terms apply to future purchases and renewals."
                            : target.kind === "option"
                              ? "This sets the price for new orders. Future price changes for this option will require a reviewed revision."
                              : "Only new agreements using this published template version receive these terms. No money moves automatically."}
                      </p>
                      {target.linked === false && (
                        <p>
                          This will link the destination to the Blueprint for
                          the first time.
                        </p>
                      )}
                      {reviewed && data.canSchedule && !target.canSchedule && (
                        <p>
                          Your permissions allow comparison only for this
                          destination.
                        </p>
                      )}
                      {reviewed && target.canSchedule && (
                        <>
                          <div className="mn-activation-inputs">
                            <label className="mn-field">
                              Effective date and time · Jamaica
                              <input
                                className="input"
                                type="datetime-local"
                                min={min}
                                value={time}
                                disabled={saving}
                                onChange={(e) => {
                                  setTime(e.target.value);
                                  confirm(false);
                                }}
                              />
                            </label>
                            <label className="mn-field">
                              Reason for activation
                              <input
                                className="input"
                                value={reason}
                                maxLength={1000}
                                disabled={saving}
                                onChange={(e) => setReason(e.target.value)}
                              />
                            </label>
                          </div>
                          {time && time < min && (
                            <p role="alert">
                              Choose a time on or after{" "}
                              {jamaica(min + ":00-05:00")} Jamaica time.
                            </p>
                          )}
                          <label className="mn-confirm">
                            <input
                              type="checkbox"
                              checked={confirmed}
                              disabled={saving || !time || time < min}
                              onChange={(e) => confirm(e.target.checked)}
                            />
                            <span>
                              I confirm revision {version} for {target.label}
                              {time
                                ? " from " +
                                  jamaica(time + ":00-05:00") +
                                  " Jamaica time"
                                : ""}
                              . This schedule is final.
                            </span>
                          </label>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={!ready}
                            onClick={() => void submit()}
                          >
                            {saving ? "Scheduling…" : "Schedule change"}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
