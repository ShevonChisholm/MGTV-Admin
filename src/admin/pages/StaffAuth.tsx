import {
  SignField,
  Glyph,
  Resend,
  SixDigits,
} from "../components/SignInFields";
import LoadingState, { ErrorState } from "../components/LoadingState";
import { useStaffSessionVerified } from "../api/staff-session-context";
import React, { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../api/client";
type Action =
  "sign-in" | "accept-invite" | "forgot-password" | "reset-password";
export default function StaffAuth({
  onAuthenticated,
  action = "sign-in",
}: {
  onAuthenticated?: () => Promise<void>;
  action?: Action;
}) {
  const verified = useStaffSessionVerified();
  const [email, setEmail] = useState(""),
    [confirm, setConfirm] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [challenge, setChallenge] = useState<any>(null),
    [recovery, setRecovery] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "",
  );
  const errorRef = useRef<HTMLDivElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (window.location.hash)
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
  }, []);
  useEffect(() => {
    if (!challenge) heading.current?.focus();
  }, [challenge, recovery]);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (
        (action === "accept-invite" || action === "reset-password") &&
        password !== confirm
      )
        throw Error("The passwords do not match.");
      if (action === "sign-in") {
        const result = await api(
          challenge ? "/admin/mfa/verify" : "/admin/login",
          "POST",
          challenge
            ? { challengeToken: challenge.challengeToken, code }
            : { email, password },
        );
        setPassword("");
        setCode("");
        if (result.mfaRequired) {
          setChallenge(result);
          return;
        }
        setChallenge(null);
        if (result.recoveryCodes) {
          setRecovery(result.recoveryCodes);
          return;
        }
        await onAuthenticated?.();
      } else {
        const result = await api(
          "/admin/auth/" + action,
          "POST",
          action === "forgot-password" ? { email } : { token, password },
        );
        setPassword("");
        setNotice(result.message);
        setConfirm("");
      }
    } catch (e) {
      if (challenge) setCode("");
      setError(e instanceof Error ? e.message : "Authentication failed.");
      setTimeout(() => errorRef.current?.focus(), 0);
    } finally {
      setBusy(false);
    }
  }
  const emailCode = challenge?.delivery === "email";
  const [recoveryMode, setRecoveryMode] = useState(false);
  function resetStep() {
    setChallenge(null);
    setCode("");
    setError("");
    setNotice("");
    setRecoveryMode(false);
  }
  async function resend() {
    if (busy || !emailCode) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await api("/admin/auth/code/resend", "POST", {
        challengeToken: challenge.challengeToken,
      });
      setCode("");
      setChallenge(next);
      setNotice("A new code is on its way.");
    } catch (e) {
      if (e instanceof ApiError && e.payload?.code === "CODE_EXPIRED")
        resetStep();
      setError(e instanceof Error ? e.message : "Try again shortly.");
    } finally {
      setBusy(false);
    }
  }
  if (verified && action === "sign-in")
    return (
      <section className="entry-state">
        <LoadingState label="Loading your workspace…" variant="form" />
        {error && <ErrorState message={error} />}
        {onAuthenticated && (
          <button
            className="entry-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await onAuthenticated();
              } catch (e) {
                setError(e instanceof Error ? e.message : "Try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Retry workspace
          </button>
        )}
      </section>
    );
  const start = action === "sign-in";
  const forgot = action === "forgot-password";
  const create = action === "accept-invite" || action === "reset-password";
  const title = recovery.length
    ? "Save your recovery codes"
    : challenge
      ? emailCode
        ? "Check your email"
        : recoveryMode
          ? "Use a recovery code"
          : challenge.enrollmentSecret
            ? "Set up your authenticator"
            : "Enter your code"
      : start
        ? "Staff sign-in"
        : forgot
          ? "Reset your password"
          : action === "accept-invite"
            ? "Join your team"
            : "Choose a new password";
  return (
    <section className="entry-form" aria-labelledby="staff-title">
      {challenge && (
        <button
          type="button"
          className="entry-back"
          disabled={busy}
          onClick={resetStep}
        >
          <Glyph name="back" />
          Back to sign-in
        </button>
      )}
      <h1 ref={heading} tabIndex={-1} id="staff-title">
        {title}
      </h1>
      {recovery.length ? (
        <p>
          Keep these one-time codes somewhere private. You won’t see them again.
        </p>
      ) : challenge ? (
        emailCode ? (
          <p>
            Enter the six-digit code we sent to <strong>{email.trim()}</strong>.
          </p>
        ) : (
          <p>
            {recoveryMode
              ? "Enter one of your unused recovery codes."
              : challenge.enrollmentSecret
                ? "Add this key to your authenticator, then enter the six-digit code."
                : "Enter the six digits from your authenticator app."}
          </p>
        )
      ) : (
        !notice && (
          <p>
            {start
              ? "Use your staff account to access the workspace."
              : forgot
                ? "Enter your staff email to request a reset link."
                : "Choose a password with 15 to 128 characters."}
          </p>
        )
      )}
      {error && (
        <div className="entry-alert" role="alert" tabIndex={-1} ref={errorRef}>
          {error}
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {create && !token ? (
        <p role="alert">Open the complete link from your staff email.</p>
      ) : recovery.length ? (
        <div>
          <pre>{recovery.join("\n")}</pre>
          <button
            className="entry-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onAuthenticated?.();
                setRecovery([]);
              } catch (e) {
                setError(e instanceof Error ? e.message : "Try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            I’ve saved my codes
          </button>
        </div>
      ) : (
        (!notice || challenge) && (
          <form onSubmit={submit}>
            <fieldset disabled={busy}>
              {!challenge && (
                <>
                  {(start || forgot) && (
                    <SignField
                      id="staff-email"
                      label="Staff email"
                      type="email"
                      required
                      maxLength={254}
                      placeholder="you@company.com"
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  )}
                  {!forgot && (
                    <SignField
                      id="staff-password"
                      label={start ? "Password" : "New password"}
                      assist={
                        start && (
                          <a
                            className="entry-link"
                            href="/admin/auth/forgot-password"
                          >
                            Forgot password?
                          </a>
                        )
                      }
                      type="password"
                      required
                      autoComplete={start ? "current-password" : "new-password"}
                      placeholder={
                        start ? "Enter your password" : "15 to 128 characters"
                      }
                      minLength={start ? 12 : 15}
                      maxLength={start ? 256 : 128}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  )}
                  {create && (
                    <SignField
                      id="staff-confirm"
                      label="Confirm password"
                      type="password"
                      required
                      autoComplete="new-password"
                      minLength={15}
                      maxLength={128}
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                    />
                  )}
                </>
              )}
              {challenge && (
                <>
                  {challenge.enrollmentSecret && (
                    <code>{challenge.enrollmentSecret}</code>
                  )}
                  {recoveryMode ? (
                    <SignField
                      id="staff-recovery"
                      type="password"
                      label="Recovery code"
                      autoComplete="off"
                      required
                      minLength={6}
                      maxLength={64}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                    />
                  ) : (
                    <SixDigits
                      key={challenge.challengeToken}
                      label={
                        emailCode
                          ? "Six-digit email code"
                          : "Six-digit authenticator code"
                      }
                      value={code}
                      change={(v) => {
                        setCode(v);
                        setError("");
                        setNotice("");
                      }}
                      invalid={!!error}
                    />
                  )}
                  {emailCode && (
                    <p className="entry-expiry">
                      Your code expires in 5 minutes.
                    </p>
                  )}
                </>
              )}
              <button
                className="entry-primary"
                disabled={
                  busy || !!(challenge && !recoveryMode && code.length !== 6)
                }
              >
                {busy
                  ? "Please wait…"
                  : challenge
                    ? "Verify and sign in"
                    : start
                      ? "Continue"
                      : forgot
                        ? "Send reset link"
                        : "Save password"}
                {!busy && <Glyph name="next" />}
              </button>
              {challenge &&
                (emailCode ? (
                  <Resend
                    key={challenge.challengeToken}
                    challenge={challenge}
                    send={resend}
                  />
                ) : (
                  !challenge.enrollmentSecret && (
                    <button
                      type="button"
                      className="entry-link"
                      onClick={() => {
                        setRecoveryMode(!recoveryMode);
                        setCode("");
                        setError("");
                      }}
                    >
                      {recoveryMode
                        ? "Use authenticator instead"
                        : "Use a recovery code"}
                    </button>
                  )
                ))}
            </fieldset>
          </form>
        )
      )}
      {!start && (
        <div className="entry-after">
          <a className="entry-link" href="/admin/auth/sign-in">
            Back to sign-in
          </a>
        </div>
      )}
    </section>
  );
}
