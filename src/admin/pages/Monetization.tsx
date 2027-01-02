import BlueprintActivation, {
  PlanEditor,
  type PlanTerms,
} from "../components/BlueprintActivation";
import BlueprintCoverage from "../components/BlueprintCoverage";
import EventPolicyEditor, { type EventPolicy } from "../components/EventPolicy";
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { Link, useRouter, useDirtyGuard } from "../router";
import { useStaffPermissions } from "../api/staff-session-context";
import MediaIcon from "../components/MediaIcon";
import LoadingState from "../components/LoadingState";
import "../components/Monetization.css";

type Area = {
  id: string;
  name: string;
  description: string;
  icon: string;
  path: string;
  permission: string;
  questions: string[];
  total: number;
  reviewed: number;
};
type Terms = {
  eventPolicy?: EventPolicy;
  plan?: PlanTerms;
  name: string;
  launchScope: string;
  commercialModel: string;
  owner: string;
  benefit: string;
  targetDate: string;
  currency: string;
  priceMinor: number | null;
  priceBasis: string;
  cadence: string;
  taxTreatment: string;
  partnerShareBps: number | null;
  shareBasis: string;
  answers: string[];
  example: string;
  openDecisions: string;
};
type Revision = {
  version: number;
  status: string;
  body: Terms;
  reason: string;
  created_at: string;
};
type Offer = {
  id: string;
  area: string;
  body: Terms;
  version: number;
  status: string;
  updated_at: string;
  history?: Revision[];
};
type Summary = {
  id: string;
  name: string;
  benefit: string;
  launchScope: string;
  commercialModel: string;
  status: string;
  version: number;
  updated_at: string;
};
const root = "/admin/monetization";
const fresh = (): Terms => ({
  name: "",
  launchScope: "undecided",
  commercialModel: "undecided",
  owner: "",
  benefit: "",
  targetDate: "",
  currency: "JMD",
  priceMinor: null,
  priceBasis: "",
  cadence: "undecided",
  taxTreatment: "undecided",
  partnerShareBps: null,
  shareBasis: "",
  answers: ["", "", "", "", ""],
  example: "",
  openDecisions: "",
});
const scopeOptions = {
  undecided: "To be decided",
  launch: "For launch",
  later: "Later",
  not_offered: "Not offered",
};
const modelOptions = {
  undecided: "To be decided",
  free: "Free access or service",
  fixed_fee: "Fixed fee",
  subscription: "Subscription",
  usage: "Usage based",
  licensing: "MGTV pays for rights",
  revenue_share: "Revenue sharing",
  hybrid: "Combination of arrangements",
  barter: "Goods or services in exchange",
  negotiated: "Negotiated per agreement",
};
const cadenceOptions = {
  undecided: "To be decided",
  once: "Once",
  calendar_month: "Calendar month",
  annual: "Year",
  per_delivery: "Per delivery",
  negotiated: "By agreement",
};
const taxOptions = {
  undecided: "To be decided",
  included: "Included in price",
  additional: "Added to price",
  not_applicable: "Not applicable",
};
const steps = [
  "Offer & benefits",
  "Money & timing",
  "Rules & decisions",
  "Review & history",
];
const display = (value: string, options: Record<string, string>) =>
  options[value] ?? value;
const amount = (body: Terms) =>
  body.priceMinor === null
    ? body.eventPolicy
      ? "Per ticket category"
      : "Price to be decided"
    : new Intl.NumberFormat("en-JM", {
        style: "currency",
        currency: body.currency,
        currencyDisplay: "code",
      }).format(body.priceMinor / 100);
const date = (value: string) =>
  new Date(value).toLocaleString("en-JM", {
    dateStyle: "medium",
    timeStyle: "short",
  });
function SelectField({
  label,
  value,
  options,
  change,
  disabled,
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  change: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="mn-field">
      {label}
      <select
        className="input"
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.target.value)}
      >
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
export default function Monetization() {
  const { route, navigate } = useRouter();
  const permissions = useStaffPermissions() ?? [];
  const canPlanEvents =
    permissions.includes("ticketing.manage") &&
    permissions.includes("events.read");
  const [eventChecks, setEventChecks] = useState<string[]>([]);
  const canManage = permissions.includes("partnerships.manage"),
    canReview = permissions.includes("partnerships.approve");
  const areaId = route.parts[0],
    offerId = route.parts[1],
    newOffer = offerId === "new";
  const [areas, setAreas] = useState<Area[]>([]),
    [items, setItems] = useState<Summary[]>([]),
    [record, setRecord] = useState<Offer | null>(null);
  const [terms, setTerms] = useState<Terms | null>(null),
    [reason, setReason] = useState(""),
    [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0),
    [filter, setFilter] = useState(""),
    [stateFilter, setStateFilter] = useState("");
  const [historyVersion, setHistoryVersion] = useState(""),
    [reviewReason, setReviewReason] = useState("");
  const initial = useRef(""),
    createKey = useRef<{ signature: string; key: string } | null>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const scope = route.path,
    scopeRef = useRef(scope);
  scopeRef.current = scope;
  const dirty =
    !!terms && (JSON.stringify(terms) !== initial.current || !!reason);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty || !!reviewReason;
  useDirtyGuard(() => dirtyRef.current);
  const area = areas.find((a) => a.id === areaId);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setBusy(false);
    createKey.current = null;
    setError("");
    setNotice("");
    setRecord(null);
    setTerms(null);
    setEventChecks([]);
    setReason("");
    setStep(0);
    setHistoryVersion("");
    setReviewReason("");
    setFilter("");
    setStateFilter("");
    setItems([]);
    const load = async () => {
      const catalog = await api(root);
      if (!active) return;
      setAreas(catalog.areas);
      if (areaId && !catalog.areas.some((a: Area) => a.id === areaId))
        throw Error("Choose a monetization area from the overview.");
      if (areaId) {
        const list = await api(root + "/areas/" + areaId);
        if (!active) return;
        setItems(list.items);
      }
      if (offerId) {
        const saved = newOffer ? null : await api(root + "/offers/" + offerId);
        if (!active) return;
        if (saved && saved.area !== areaId)
          throw Error("This offer belongs to another monetization area.");
        const value = saved?.body ?? fresh();
        initial.current = JSON.stringify(value);
        setRecord(saved);
        setTerms(value);
      }
    };
    void load()
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          heading.current?.focus();
        }
      });
    return () => {
      active = false;
    };
  }, [scope, reload]);
  const change = (patch: Partial<Terms>) =>
    setTerms((old) => (old ? { ...old, ...patch } : old));
  async function save() {
    if (!terms || !area || !canManage || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    const requested = scope;
    try {
      const body = { ...terms, reason };
      const signature = JSON.stringify([area.id, body]);
      if (createKey.current?.signature !== signature)
        createKey.current = { signature, key: crypto.randomUUID() };
      const result = record
        ? await api(root + "/offers/" + record.id, "PUT", body, record.version)
        : await api(
            root + "/areas/" + area.id,
            "POST",
            body,
            undefined,
            createKey.current.key,
          );
      if (scopeRef.current !== requested) return;
      initial.current = JSON.stringify(result.body);
      dirtyRef.current = false;
      setTerms(result.body);
      setEventChecks([]);
      setRecord(result);
      setReason("");
      createKey.current = null;
      setNotice(
        "Draft saved. Existing prices, access and agreements are unchanged.",
      );
      if (newOffer) {
        initial.current = JSON.stringify(result.body);
        navigate(root + "/" + area.id + "/" + result.id);
      } else {
        const detail = await api(root + "/offers/" + result.id);
        if (scopeRef.current === requested) setRecord(detail);
      }
    } catch (e) {
      if (scopeRef.current === requested)
        setError(
          e instanceof Error ? e.message : "The draft could not be saved.",
        );
    } finally {
      if (scopeRef.current === requested) setBusy(false);
    }
  }
  async function review() {
    if (!record || dirty || !canReview || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    const requested = scope;
    try {
      const next = record.status === "reviewed" ? "draft" : "reviewed";
      const result = await api(
        root + "/offers/" + record.id + "/review",
        "POST",
        {
          status: next,
          reason: reviewReason,
          ...(record.body.eventPolicy && next === "reviewed"
            ? { eventChecks }
            : {}),
        },
        record.version,
      );
      if (scopeRef.current !== requested) return;
      setReviewReason("");
      setEventChecks([]);
      setRecord(result);
      const detail = await api(root + "/offers/" + record.id);
      if (scopeRef.current !== requested) return;
      setRecord(detail);
      setNotice(
        next === "reviewed"
          ? "Review recorded. Compare eligible settings and choose when they take effect."
          : "Offer returned to draft.",
      );
    } catch (e) {
      if (scopeRef.current === requested)
        setError(
          e instanceof Error ? e.message : "The review could not be saved.",
        );
    } finally {
      if (scopeRef.current === requested) setBusy(false);
    }
  }
  const history = record?.history?.find(
    (r) => String(r.version) === historyVersion,
  );
  const shown = history?.body ?? terms;
  const readOnly = !canManage || busy || !!history;
  const progress = terms
    ? [
        terms.name,
        terms.benefit,
        terms.owner,
        ...terms.answers,
        terms.example,
      ].filter((value) => value.trim()).length
    : 0;
  const visible = items.filter(
    (item) =>
      (!stateFilter || item.status === stateFilter) &&
      (item.name + " " + item.benefit)
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  return (
    <div className="page-pad mn-workspace" aria-busy={loading || busy}>
      <header className="mn-intro">
        <div>
          <p className="people-eyebrow">MGTV · commercial planning</p>
          <h2 ref={heading} tabIndex={-1}>
            {area?.name ?? "Commercial overview"}
          </h2>
          <p>
            {area?.description ??
              (loading
                ? "Loading saved offers…"
                : "Offers saved in " +
                  areas.filter((a) => a.total > 0).length +
                  " of " +
                  areas.length +
                  " areas. Open an area to see which rules MGTV applies and what staff handle.")}
          </p>
        </div>
        <div className="mn-header-links">
          {area && (
            <Link className="btn" to={root}>
              <MediaIcon name="grid" size={16} />
              All areas
            </Link>
          )}
          {permissions.includes("partnerships.read") && (
            <Link className="btn" to="/admin/partnerships/services">
              <MediaIcon name="brand" size={16} />
              Service catalog
            </Link>
          )}
        </div>
      </header>
      {error && (
        <div role="alert" className="access-error">
          <p>{error}</p>
          {!terms && (
            <button className="btn" onClick={() => setReload((n) => n + 1)}>
              Retry
            </button>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="people-notice">
          {notice}
        </p>
      )}
      {loading ? (
        <LoadingState
          label="Opening the monetization blueprint…"
          variant="table"
        />
      ) : !areaId ? (
        <>
          <section className="mn-summary" aria-label="Blueprint progress">
            <div>
              <MediaIcon name="grid" />
              <strong>{areas.length}</strong>
              <span>Commercial areas</span>
            </div>
            <div>
              <MediaIcon name="file" />
              <strong>{areas.reduce((n, a) => n + a.total, 0)}</strong>
              <span>Saved offers</span>
            </div>
            <div>
              <MediaIcon name="check" />
              <strong>{areas.reduce((n, a) => n + a.reviewed, 0)}</strong>
              <span>Reviewed blueprints</span>
            </div>
          </section>
          <div className="mn-notice">
            <MediaIcon name="review" />
            <p>
              Review the terms, then choose a destination and activation date.
              Only the settings you confirm will change. Existing purchases and
              agreements keep their terms.
            </p>
          </div>
          <section className="mn-areas" aria-label="Monetization areas">
            {areas.map((a) => (
              <Link key={a.id} to={root + "/" + a.id} className="mn-area">
                <span className="mn-icon">
                  <MediaIcon name={a.icon} size={26} />
                </span>
                <h3>{a.name}</h3>
                <p>{a.description}</p>
                <footer>
                  <span>
                    {a.total
                      ? a.total +
                        (a.total === 1 ? " offer" : " offers") +
                        " · " +
                        a.reviewed +
                        " reviewed"
                      : "Ready to define"}
                  </span>
                  <MediaIcon name="arrow" size={17} />
                </footer>
              </Link>
            ))}
          </section>
        </>
      ) : area && !offerId ? (
        <section className="mn-offers">
          <div className="mn-toolbar">
            <label className="mn-search">
              <MediaIcon name="search" size={18} />
              <input
                aria-label="Find an offer"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Find an offer…"
              />
            </label>
            <SelectField
              label="Review status"
              value={stateFilter}
              options={{
                "": "All offers",
                draft: "Draft",
                reviewed: "Reviewed",
              }}
              change={setStateFilter}
            />
            {canManage && (
              <Link
                className="btn btn-primary"
                to={root + "/" + area.id + "/new"}
              >
                <MediaIcon name="plus" size={17} />
                Create offer
              </Link>
            )}
          </div>
          {visible.length ? (
            <div className="mn-offer-list">
              {visible.map((item) => (
                <Link
                  className="mn-offer-row"
                  key={item.id}
                  to={root + "/" + area.id + "/" + item.id}
                >
                  <span className="mn-icon">
                    <MediaIcon name={area.icon} />
                  </span>
                  <div>
                    <h3>{item.name}</h3>
                    <p>
                      {item.benefit ||
                        "Define the benefit this offer provides."}
                    </p>
                    <small>
                      {display(item.launchScope, scopeOptions)} ·{" "}
                      {display(item.commercialModel, modelOptions)}
                    </small>
                  </div>
                  <span className={"mn-status " + item.status}>
                    {item.status === "reviewed" ? "Reviewed" : "Draft"}
                  </span>
                  <MediaIcon name="arrow" size={17} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="mn-empty">
              <MediaIcon name={area.icon} size={40} />
              <h3>
                {items.length
                  ? "No offers match"
                  : "Start with one clear offer"}
              </h3>
              <p>
                {items.length
                  ? "Adjust the search or status filter."
                  : "Create a draft and work through the benefits, financial terms and rules."}
              </p>
            </div>
          )}
          <BlueprintCoverage
            area={area.id}
            readPlans={permissions.includes("subscriptions.read")}
          />
          {permissions.includes(area.permission) && (
            <Link className="btn mn-operational-link" to={area.path}>
              Open {area.name} management
              <MediaIcon name="arrow" size={16} />
            </Link>
          )}
        </section>
      ) : area && shown ? (
        <div className="mn-editor">
          <aside className="mn-steps">
            <Link className="mn-back" to={root + "/" + area.id}>
              <MediaIcon name="back" size={16} />
              Offers
            </Link>
            <h3>{terms?.name || "New offer"}</h3>
            <p className={"mn-status " + (record?.status ?? "draft")}>
              {history
                ? "Viewing revision " + history.version
                : record?.status === "reviewed"
                  ? "Reviewed blueprint"
                  : "Working draft"}
            </p>
            <nav aria-label="Offer setup">
              {steps.map((name, index) => (
                <button
                  key={name}
                  className={step === index ? "selected" : ""}
                  type="button"
                  aria-current={step === index ? "step" : undefined}
                  onClick={() => setStep(index)}
                >
                  <MediaIcon
                    name={["brand", "ticket", "review", "archive"][index]}
                    size={18}
                  />
                  {name}
                </button>
              ))}
            </nav>
            <label className="mn-progress">
              {progress} of 9 core answers
              <progress max={9} value={progress} />
            </label>
            <p>
              Save a partial draft whenever you need. Revisions return to draft
              for another review.
            </p>
          </aside>
          <div className="mn-editor-main">
            <div className="mn-step-heading">
              <h3>{steps[step]}</h3>
              {record && <span>Revision {record.version}</span>}
            </div>
            {history && (
              <div className="mn-notice">
                <MediaIcon name="archive" />
                <p>
                  Revision {history.version} · {date(history.created_at)}.
                  Select Current revision to continue editing.
                </p>
              </div>
            )}
            <fieldset disabled={readOnly} className="mn-fields">
              {step === 0 && (
                <>
                  <label className="mn-field">
                    Offer name
                    <input
                      className="input"
                      maxLength={180}
                      value={shown.name}
                      onChange={(e) => change({ name: e.target.value })}
                      placeholder="Give this offer a clear name"
                    />
                  </label>
                  <label className="mn-field">
                    What does the customer or partner get?
                    <textarea
                      className="input"
                      maxLength={3000}
                      value={shown.benefit}
                      onChange={(e) => change({ benefit: e.target.value })}
                      placeholder="Describe the services, access, exposure or goods they receive."
                    />
                  </label>
                  <div className="mn-form-grid">
                    <SelectField
                      label="Launch scope"
                      value={shown.launchScope}
                      options={scopeOptions}
                      change={(launchScope) => change({ launchScope })}
                    />
                    <SelectField
                      label="Commercial arrangement"
                      value={shown.commercialModel}
                      options={modelOptions}
                      change={(commercialModel) => change({ commercialModel })}
                    />
                    <label className="mn-field">
                      Decision owner
                      <input
                        className="input"
                        maxLength={180}
                        value={shown.owner}
                        onChange={(e) => change({ owner: e.target.value })}
                      />
                    </label>
                    <label className="mn-field">
                      Decision due
                      <input
                        className="input"
                        type="date"
                        value={shown.targetDate}
                        onChange={(e) => change({ targetDate: e.target.value })}
                      />
                    </label>
                  </div>
                </>
              )}
              {step === 1 && (
                <>
                  <div className="mn-money-card">
                    <MediaIcon name="ticket" size={25} />
                    <div>
                      <span>Proposed price</span>
                      <strong>{amount(shown)}</strong>
                      <small>{display(shown.cadence, cadenceOptions)}</small>
                    </div>
                  </div>
                  <div className="mn-form-grid">
                    <SelectField
                      label="Currency"
                      value={shown.currency}
                      options={{
                        JMD: "JMD · Jamaican dollar",
                        USD: "USD · US dollar",
                      }}
                      change={(currency) => change({ currency })}
                    />
                    <label className="mn-field">
                      {shown.eventPolicy
                        ? "Price set per category below"
                        : "Price · leave blank if undecided"}
                      <input
                        disabled={!!shown.eventPolicy}
                        className="input"
                        type="number"
                        min="0"
                        max="1000000"
                        step=".01"
                        value={
                          shown.priceMinor === null
                            ? ""
                            : shown.priceMinor / 100
                        }
                        onChange={(e) =>
                          change({
                            priceMinor:
                              e.target.value === ""
                                ? null
                                : Math.round(Number(e.target.value) * 100),
                          })
                        }
                      />
                    </label>
                    <SelectField
                      label="Charge period"
                      value={shown.cadence}
                      options={cadenceOptions}
                      change={(cadence) => change({ cadence })}
                    />
                    <SelectField
                      label="Tax treatment"
                      value={shown.taxTreatment}
                      options={taxOptions}
                      change={(taxTreatment) => change({ taxTreatment })}
                    />
                  </div>
                  <label className="mn-field">
                    What is that price for?
                    <input
                      className="input"
                      maxLength={500}
                      value={shown.priceBasis}
                      onChange={(e) => change({ priceBasis: e.target.value })}
                      placeholder="For example, one month of distribution or 1,000 billable impressions."
                    />
                  </label>
                  <div className="mn-form-grid">
                    <label className="mn-field">
                      Partner share % · optional
                      <input
                        className="input"
                        type="number"
                        min="0"
                        max="100"
                        step=".01"
                        value={
                          shown.partnerShareBps === null
                            ? ""
                            : shown.partnerShareBps / 100
                        }
                        onChange={(e) =>
                          change({
                            partnerShareBps:
                              e.target.value === ""
                                ? null
                                : Math.round(Number(e.target.value) * 100),
                          })
                        }
                      />
                    </label>
                    <label className="mn-field">
                      Which earnings and deductions determine the share?
                      <textarea
                        className="input"
                        maxLength={1000}
                        value={shown.shareBasis}
                        onChange={(e) => change({ shareBasis: e.target.value })}
                      />
                    </label>
                  </div>
                  {area.id === "subscriptions" && (
                    <PlanEditor
                      plan={shown.plan}
                      change={(plan) => change({ plan })}
                    />
                  )}
                  {area.id === "events" &&
                    canPlanEvents &&
                    (shown.eventPolicy ||
                      (!history &&
                        canManage &&
                        shown.priceMinor === null &&
                        ["undecided", "revenue_share"].includes(
                          shown.commercialModel,
                        ))) && (
                      <EventPolicyEditor
                        policy={shown.eventPolicy}
                        share={shown.partnerShareBps}
                        tax={shown.taxTreatment}
                        change={(eventPolicy) =>
                          change({
                            eventPolicy,
                            ...(!shown.eventPolicy
                              ? {
                                  commercialModel: "revenue_share",
                                  cadence: "once",
                                  currency: "JMD",
                                  partnerShareBps:
                                    shown.partnerShareBps ?? 9000,
                                  shareBasis:
                                    shown.shareBasis ||
                                    "Eligible ticket revenue after refunds, excluding optional promotion.",
                                }
                              : {}),
                          })
                        }
                      />
                    )}
                </>
              )}
              {step === 2 && (
                <>
                  {area.questions.map((question, index) => (
                    <label className="mn-field" key={question}>
                      {question}
                      <textarea
                        className="input"
                        maxLength={5000}
                        value={shown.answers[index]}
                        onChange={(e) =>
                          change({
                            answers: shown.answers.map((answer, i) =>
                              i === index ? e.target.value : answer,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                  <label className="mn-field">
                    Worked example
                    <textarea
                      className="input"
                      maxLength={5000}
                      value={shown.example}
                      onChange={(e) => change({ example: e.target.value })}
                      placeholder="Use your proposed numbers. Show what each party receives and what happens after a cancellation or refund."
                    />
                  </label>
                  <label className="mn-field">
                    Open decisions
                    <textarea
                      className="input"
                      maxLength={3000}
                      value={shown.openDecisions}
                      onChange={(e) =>
                        change({ openDecisions: e.target.value })
                      }
                      placeholder="Record the question, decision owner and target date."
                    />
                  </label>
                </>
              )}
            </fieldset>
            {step === 3 && (
              <>
                <div className="mn-review-grid">
                  <div>
                    <small>Offer</small>
                    <strong>{shown.name || "Name to be decided"}</strong>
                    <p>{shown.benefit || "Benefit to be decided"}</p>
                  </div>
                  <div>
                    <small>Arrangement</small>
                    <strong>
                      {display(shown.commercialModel, modelOptions)}
                    </strong>
                    <p>
                      {amount(shown)} · {display(shown.cadence, cadenceOptions)}
                    </p>
                  </div>
                  <div>
                    <small>Launch scope</small>
                    <strong>{display(shown.launchScope, scopeOptions)}</strong>
                    <p>{shown.owner || "Owner to be decided"}</p>
                  </div>
                  <div>
                    <small>Partner share</small>
                    <strong>
                      {shown.partnerShareBps === null
                        ? "By agreement"
                        : shown.partnerShareBps / 100 + "%"}
                    </strong>
                    <p>
                      {shown.shareBasis ||
                        "Define the revenue basis in the agreement."}
                    </p>
                  </div>
                </div>
                {shown.eventPolicy && canPlanEvents && (
                  <EventPolicyEditor
                    review
                    policy={shown.eventPolicy}
                    share={shown.partnerShareBps}
                    tax={shown.taxTreatment}
                    canSign={
                      !!record &&
                      !history &&
                      canReview &&
                      record.status === "draft"
                    }
                    disabled={busy || dirty}
                    checks={eventChecks}
                    onChecks={setEventChecks}
                  />
                )}
                {record && !history && (
                  <BlueprintActivation
                    key={record.id + ":" + record.version}
                    id={record.id}
                    version={record.version}
                    reviewed={record.status === "reviewed"}
                    disabled={busy || dirty || !!reviewReason}
                    area={area.id}
                  />
                )}
                <BlueprintCoverage
                  area={area.id}
                  proposal={shown}
                  readPlans={permissions.includes("subscriptions.read")}
                />
                <div className="mn-notice">
                  <MediaIcon name="link" />
                  <div>
                    <h4>Where these rules take effect</h4>
                    <p>
                      Schedule structured changes above. Staff still handle
                      written obligations, rights, partner payments and
                      settlements separately.
                    </p>
                    <div className="mn-header-links">
                      {permissions.includes(area.permission) && (
                        <Link className="btn" to={area.path}>
                          Open {area.name} settings
                        </Link>
                      )}
                      <Link className="btn" to="/admin/partnerships/offerings">
                        Offering templates
                      </Link>
                      <Link className="btn" to="/admin/partnerships/agreements">
                        Agreements
                      </Link>
                    </div>
                  </div>
                </div>
                {record && (
                  <>
                    <SelectField
                      label="Revision history"
                      value={historyVersion}
                      options={{
                        "": "Current revision",
                        ...Object.fromEntries(
                          (record.history ?? []).map((r) => [
                            String(r.version),
                            "Revision " +
                              r.version +
                              " · " +
                              r.status +
                              " · " +
                              date(r.created_at),
                          ]),
                        ),
                      }}
                      change={setHistoryVersion}
                    />
                    {history && (
                      <p className="mn-history-reason">{history.reason}</p>
                    )}
                    {canReview && !history && (
                      <div className="mn-review-action">
                        <h4>
                          {record.status === "reviewed"
                            ? "Return for more work"
                            : "Mark the blueprint reviewed"}
                        </h4>
                        <p>
                          Complete all core answers and resolve open decisions
                          before review. A review leaves existing schedules in
                          place.
                        </p>
                        <label className="mn-field">
                          Review reason
                          <input
                            className="input"
                            maxLength={1000}
                            value={reviewReason}
                            onChange={(e) => setReviewReason(e.target.value)}
                            disabled={busy}
                          />
                        </label>
                        <button
                          className="btn"
                          disabled={
                            busy ||
                            dirty ||
                            reviewReason.trim().length < 5 ||
                            (!!shown.eventPolicy &&
                              record.status === "draft" &&
                              eventChecks.length !== 6)
                          }
                          onClick={() => void review()}
                        >
                          {record.status === "reviewed"
                            ? "Return to draft"
                            : "Mark reviewed"}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
            {!history && canManage && (
              <div className="mn-save">
                <label className="mn-field">
                  Reason for this revision
                  <input
                    className="input"
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    disabled={busy}
                    placeholder="Explain what you added or changed."
                  />
                </label>
                <button
                  className="btn btn-primary"
                  disabled={
                    busy || !terms?.name.trim() || reason.trim().length < 5
                  }
                  onClick={() => void save()}
                >
                  <MediaIcon name="check" size={17} />
                  {busy ? "Saving…" : "Save draft"}
                </button>
              </div>
            )}
            <div className="mn-step-footer">
              <button
                className="btn"
                disabled={step === 0}
                onClick={() => setStep((n) => n - 1)}
              >
                Previous
              </button>
              <span>
                {step + 1} / {steps.length}
              </span>
              <button
                className="btn"
                disabled={step === 3}
                onClick={() => setStep((n) => n + 1)}
              >
                Next
                <MediaIcon name="arrow" size={15} />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
