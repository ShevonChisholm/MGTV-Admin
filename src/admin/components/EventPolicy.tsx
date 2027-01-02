import { useEffect, useState } from "react";
import { api } from "../api/client";
import MediaIcon from "./MediaIcon";
import "./EventPolicy.css";

type Link = {
  eventId: string;
  agreementId: string;
  eventVersion: number;
  partnerVersion: number;
  agreementVersion: number;
};
type Source = Link & {
  title: string;
  venue: string;
  startsAt: string;
  partner: string;
  agreement: string;
  share: number | null;
  ready: boolean;
  salesEnabled: boolean;
  status: string;
  agreementTax: string;
};
type Category = { label: string; priceMinor: number; places: number };
export type EventPolicy = {
  values: Record<string, number | null>;
  link: Link | null;
  custom: Category[];
  vipBenefits: string;
  exception: string;
};
type Field = [string, string, number | null, number, number];
type Options = {
  fields: Record<string, Field[]>;
  readiness: string[];
  sources: Source[];
  designated: boolean;
};
const icons = ["ticket", "calendar", "campaign", "chart"];
const format = (n: number) =>
  "JMD " + (n / 100).toLocaleString("en-JM", { maximumFractionDigits: 2 });
const when = (start: string, hours: number) =>
  new Date(Date.parse(start) - hours * 3600000).toLocaleString("en-JM", {
    timeZone: "America/Jamaica",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function link({
  eventId,
  eventVersion,
  agreementId,
  agreementVersion,
  partnerVersion,
}: Source): Link {
  return {
    eventId,
    eventVersion,
    agreementId,
    agreementVersion,
    partnerVersion,
  };
}
function Numeric({
  field,
  value,
  change,
}: {
  field: Field;
  value: number | null;
  change: (value: number | null) => void;
}) {
  const [key, label, initial, min, max] = field;
  const factor = key.endsWith("Minor") ? 100 : 1;
  return (
    <label className="mn-field">
      <span>
        {label}
        {initial !== null && value !== initial && (
          <small> · Default {initial / factor}</small>
        )}
      </span>
      <input
        className="input"
        type="number"
        min={min / factor}
        max={max / factor}
        step={1 / factor}
        value={value == null ? "" : value / factor}
        readOnly={min === max}
        onChange={(e) =>
          change(
            e.target.value === ""
              ? null
              : Math.round(e.target.valueAsNumber * factor),
          )
        }
      />
    </label>
  );
}

export default function EventPolicyEditor({
  policy,
  share,
  change,
  checks,
  onChecks,
  review = false,
  canSign = false,
  disabled = false,
  tax,
}: {
  tax: string;
  policy?: EventPolicy;
  share: number | null;
  change?: (next: EventPolicy) => void;
  checks?: string[];
  onChecks?: (v: string[]) => void;
  review?: boolean;
  canSign?: boolean;
  disabled?: boolean;
}) {
  const [data, setData] = useState<Options>();
  const [error, setError] = useState("");
  const [refresh, reload] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    setData(undefined);
    api("/admin/monetization/event-policy")
      .then((v) => {
        if (active) setData(v);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [refresh]);
  if (error)
    return (
      <div role="alert">
        {error}{" "}
        <button
          type="button"
          className="btn"
          onClick={() => reload((x) => x + 1)}
        >
          Reload event settings
        </button>
      </div>
    );
  if (!data) return <p role="status">Loading event settings…</p>;
  const fields = Object.values(data.fields).flat();
  if (!policy)
    return (
      <section className="mn-activation">
        <h4>
          <MediaIcon name="ticket" />
          In-person ticketing
        </h4>
        <p>
          Plan one event per offer. Set ticket prices, preview capacity and
          select an organiser agreement. You can save a draft before linking an
          event.
        </p>
        <button
          type="button"
          className="btn"
          onClick={() =>
            change?.({
              link: null,
              values: Object.fromEntries(
                fields.map(([k, , value]) => [k, value]),
              ),
              custom: [],
              vipBenefits: "",
              exception: "",
            })
          }
        >
          Use pilot defaults
        </button>
      </section>
    );
  const selected = data.sources.find(
    (x) =>
      policy.link &&
      Object.entries(link(x)).every(
        ([k, val]) => policy.link?.[k as keyof Link] === val,
      ),
  );
  const patch = (p: Partial<EventPolicy>) => change?.({ ...policy, ...p });
  const v = policy.values as Record<string, number>;
  const capacity = v.capacity || 0,
    early = Math.floor((capacity * v.earlyPercent) / 100),
    vip = Math.floor((capacity * v.vipPercent) / 100),
    gold = Math.floor((capacity * v.goldPercent) / 100);
  const ga =
    capacity - early - vip - policy.custom.reduce((n, t) => n + t.places, 0);
  const prices = [
    {
      label: "Early Bird",
      places: early,
      priceMinor: v.regularMinor
        ? Math.round((v.regularMinor * (100 - v.discountPercent)) / 100)
        : 0,
    },
    { label: "General", places: ga, priceMinor: v.regularMinor },
    { label: "VIP", places: vip, priceMinor: v.vipMinor },
    ...policy.custom,
  ];
  const total = prices.reduce((n, t) => n + t.places * t.priceMinor, 0);
  const canEstimate =
    capacity > 0 &&
    ga >= 0 &&
    prices.every((t) => !t.places || t.priceMinor > 0) &&
    share !== null;
  const organiserMinor =
    share === null ? 0 : Math.round((total / 10000) * share);
  const changed =
    fields.some(([k, , initial]) => initial !== null && initial !== v[k]) ||
    share !== 9000;
  const matchedTax = (
    {
      included: "inclusive",
      additional: "exclusive",
      not_applicable: "not_applicable",
    } as Record<string, string>
  )[tax];
  const sourceReady =
    !!selected?.ready && !selected.salesEnabled && selected.share === share;
  const editCustom = (index: number, value: Partial<Category>) =>
    patch({
      custom: policy.custom.map((t, i) =>
        i === index ? { ...t, ...value } : t,
      ),
    });
  const dates = [
    ["Gold alert", v.publicDays * 24 + v.goldNoticeHours],
    ["Gold presale", v.publicDays * 24 + v.goldPresaleHours],
    ["Public sales", v.publicDays * 24],
    ["Early Bird ends", (v.publicDays - v.earlyDays) * 24],
    ["Sales close", v.closeHours],
  ] as const;
  return (
    <section className="mn-activation mn-event" aria-label="Event policy">
      <div className="mn-activation-heading">
        <h4>
          <MediaIcon name="ticket" size={20} />
          In-person ticketing
        </h4>
        <span className="mn-event-badge">Sales closed</span>
      </div>
      {!review && (
        <>
          <label className="mn-field">
            Event and organiser agreement
            <select
              className="input"
              value={selected ? data.sources.indexOf(selected) : ""}
              onChange={(e) =>
                patch({
                  link:
                    e.target.value === ""
                      ? null
                      : link(data.sources[Number(e.target.value)]),
                })
              }
            >
              <option value="">Choose a linked agreement</option>
              {data.sources.map((s, i) => (
                <option key={s.eventId + s.agreementId} value={i}>
                  {s.title} · {s.partner} · {s.agreement} ({s.status})
                </option>
              ))}
            </select>
          </label>
          {!selected && (
            <p>
              In Partnerships, link an organiser agreement to the event using
              “Sells”. Publish the event and record acceptance before review.
            </p>
          )}
        </>
      )}
      {policy.link && !selected && (
        <p role="alert">
          Event or agreement changed. Select the current version in Money &amp;
          timing.
        </p>
      )}
      {selected && (
        <>
          <div className="mn-event-meta">
            <strong>{selected.title}</strong>
            <p>
              {selected.venue} · {when(selected.startsAt, 0)} Jamaica time
            </p>
            <p>
              {selected.partner} · {selected.agreement} · v
              {selected.agreementVersion} · {selected.status}
            </p>
          </div>
          {!sourceReady && (
            <p role="alert">
              {selected.salesEnabled
                ? "Pause ticket sales before linking."
                : selected.share !== share
                  ? "The organiser share must match the agreement."
                  : "Check event publication, artwork, rights, organiser status and accepted agreement dates."}
            </p>
          )}
        </>
      )}
      <div className="mn-event-box">
        <div className="mn-activation-heading">
          <h4>
            {capacity
              ? capacity.toLocaleString() + " places"
              : "Ticket allocation"}
          </h4>
          <strong>Gold ≤ {gold}</strong>
        </div>
        {capacity > 0 && ga >= 0 && (
          <div className="mn-event-strip" aria-hidden>
            {prices.map((t, i) => (
              <span key={i} style={{ flex: t.places }} />
            ))}
          </div>
        )}
        {prices.map((t, i) => (
          <div
            className="mn-event-row"
            key={i}
            style={
              {
                "--category": ["#58b69b", "#96a6be", "#d7b65e"][i] ?? "#9877c7",
              } as React.CSSProperties
            }
          >
            <span>{t.label || "Custom"}</span>
            <strong>{t.places}</strong>
            <span>{t.priceMinor ? format(t.priceMinor) : "Unset"}</span>
          </div>
        ))}
        {ga < 0 ? (
          <p role="alert">Reduce allocations by {-ga} places.</p>
        ) : (
          <p>
            Gold presales use these same places. Any places left after rounding
            go to General Admission.
          </p>
        )}
        {canEstimate && (
          <div className="mn-event-estimate">
            <small>Illustrative sell-out · before refunds, fees and tax</small>
            <strong>{format(total)}</strong>
            <p>
              Organiser {format(organiserMinor)} · MGTV{" "}
              {format(total - organiserMinor)}
            </p>
          </div>
        )}
      </div>
      {selected && (
        <div className="mn-event-dates">
          {dates.map(([label, hours]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{when(selected.startsAt, hours)}</strong>
            </div>
          ))}
        </div>
      )}
      {Object.entries(data.fields).map(([title, group], i) => (
        <details key={title} open={i === 0 && !review}>
          <summary>
            <MediaIcon name={icons[i]} size={17} />
            {title}
          </summary>
          <div className="mn-activation-inputs">
            {group.map((field) =>
              review ? (
                <div key={field[0]}>
                  <small>{field[1]}</small>
                  <strong>
                    {v[field[0]] == null
                      ? "Unset"
                      : field[0].endsWith("Minor")
                        ? format(v[field[0]])
                        : v[field[0]]}
                  </strong>
                </div>
              ) : (
                <Numeric
                  key={field[0]}
                  field={field}
                  value={v[field[0]]}
                  change={(n) => patch({ values: { ...v, [field[0]]: n } })}
                />
              ),
            )}
          </div>
          {i === 0 &&
            (review ? (
              <p>VIP benefits · {policy.vipBenefits || "None specified"}</p>
            ) : (
              <>
                <label className="mn-field">
                  VIP benefits
                  <input
                    className="input"
                    maxLength={600}
                    value={policy.vipBenefits}
                    onChange={(e) => patch({ vipBenefits: e.target.value })}
                  />
                </label>
                {policy.custom.map((t, j) => (
                  <div className="mn-activation-inputs" key={j}>
                    <label className="mn-field">
                      Ticket name
                      <input
                        className="input"
                        maxLength={80}
                        value={t.label}
                        onChange={(e) =>
                          editCustom(j, { label: e.target.value })
                        }
                      />
                    </label>
                    <Numeric
                      field={["places", "Places", null, 1, 1000000]}
                      value={t.places}
                      change={(n) => editCustom(j, { places: n ?? 0 })}
                    />
                    <Numeric
                      field={["priceMinor", "Price · JMD", null, 1, 100000000]}
                      value={t.priceMinor || null}
                      change={(n) => editCustom(j, { priceMinor: n ?? 0 })}
                    />
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        patch({
                          custom: policy.custom.filter((_, k) => k !== j),
                        })
                      }
                    >
                      Remove {t.label || "category"}
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn"
                  disabled={policy.custom.length >= 12}
                  onClick={() =>
                    patch({
                      custom: [
                        ...policy.custom,
                        { label: "", places: 1, priceMinor: 0 },
                      ],
                    })
                  }
                >
                  + Add ticket category
                </button>
              </>
            ))}
        </details>
      ))}
      {(changed || policy.exception) &&
        (review ? (
          <p>Exceptions · {policy.exception}</p>
        ) : (
          <label className="mn-field">
            Reason for exceptions to pilot defaults
            <textarea
              className="input"
              value={policy.exception}
              maxLength={1000}
              onChange={(e) => patch({ exception: e.target.value })}
            />
          </label>
        ))}
      {review && !selected && (
        <p>
          Choose the event and its organiser agreement under Money &amp; timing
          before review.
        </p>
      )}
      {review &&
        (!matchedTax || (selected && matchedTax !== selected.agreementTax)) && (
          <p role="status">
            Sign-off is on hold until the tax decision is confirmed and agrees
            with the organiser terms.
          </p>
        )}
      {review &&
        canSign &&
        (data.designated ? (
          <fieldset
            className="mn-event-checks"
            disabled={
              disabled ||
              !sourceReady ||
              !matchedTax ||
              matchedTax !== selected?.agreementTax
            }
          >
            <legend>Event and organiser checks</legend>
            {data.readiness.map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={checks?.includes(key) ?? false}
                  onChange={(e) =>
                    onChecks?.(
                      e.target.checked
                        ? [...(checks ?? []), key]
                        : (checks ?? []).filter((x) => x !== key),
                    )
                  }
                />
                {key}
              </label>
            ))}
          </fieldset>
        ) : (
          <p>
            Only the designated pilot approver can sign off. You can still
            compare this proposal.
          </p>
        ))}
    </section>
  );
}
