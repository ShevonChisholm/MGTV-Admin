import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type InputHTMLAttributes,
} from "react";

const icons = {
  mail: "M3 5h18v14H3z M3 6l9 7 9-7",
  lock: "M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2 M7 10V7a5 5 0 0 1 10 0v3 M12 14v3",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  hidden:
    "M3 3l18 18 M9 5.4Q16 3 22 12l-3 3.8 M6 7Q3 9 2 12q6 9 14 6 M10 10a3 3 0 0 0 4 4",
  next: "M4 12h16M13 5l7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  key: "M14 13a5.5 5.5 0 1 0-3-3l-8 8v3h4v-3h3v-2z M17 7h.1",
};
export function Glyph({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
export function SignField({
  label,
  assist,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  assist?: ReactNode;
  id: string;
}) {
  const [shown, show] = useState(false);
  const secret = props.type === "password";
  return (
    <div className="entry-field">
      <div>
        <label htmlFor={id}>{label}</label>
        {assist}
      </div>
      <div className="entry-control">
        <Glyph name={secret ? "lock" : "mail"} />
        <input
          id={id}
          {...props}
          type={secret && shown ? "text" : props.type}
        />
        {secret && (
          <button
            type="button"
            aria-label={shown ? "Hide password" : "Show password"}
            aria-pressed={shown}
            onClick={() => show(!shown)}
          >
            <Glyph name={shown ? "hidden" : "eye"} />
          </button>
        )}
      </div>
    </div>
  );
}

export type EmailChallenge = {
  delivery: "email";
  challengeToken: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
};
export function SixDigits({
  value,
  change,
  invalid = false,
  label = "Six-digit code",
}: {
  value: string;
  change: (next: string) => void;
  invalid?: boolean;
  label?: string;
}) {
  const field = useRef<HTMLInputElement>(null);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    field.current?.focus();
  }, []);
  function update(raw: string) {
    const n = raw.replace(/[^0-9]/g, "").slice(0, 6);
    change(n);
    setIndex(Math.min(n.length, 5));
  }
  return (
    <div className="entry-digits" data-invalid={invalid}>
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} aria-hidden="true" data-current={index === i}>
          {value[i]}
        </span>
      ))}
      <input
        ref={field}
        aria-label={label}
        aria-invalid={invalid}
        value={value}
        autoComplete="one-time-code"
        inputMode="numeric"
        spellCheck={false}
        type="text"
        pattern="[0-9]{6}"
        required
        onFocus={(e) =>
          setIndex(Math.min(5, e.currentTarget.selectionStart ?? value.length))
        }
        onSelect={(e) =>
          setIndex(Math.min(5, e.currentTarget.selectionStart ?? 0))
        }
        onClick={(e) => {
          if (!e.detail) return;
          const r = e.currentTarget.getBoundingClientRect();
          const pos = Math.min(
            value.length,
            5,
            Math.max(0, Math.floor((6 * (e.clientX - r.left)) / r.width)),
          );
          e.currentTarget.setSelectionRange(
            pos,
            Math.min(value.length, pos + 1),
          );
          setIndex(pos);
        }}
        onKeyDown={(e) => {
          if (/^[0-9]$/.test(e.key) && value.length === 6) {
            const el = e.currentTarget;
            if (el.selectionStart === el.selectionEnd) {
              const pos = Math.min(5, el.selectionStart ?? 5);
              el.setSelectionRange(pos, pos + 1);
            }
          }
        }}
        onChange={(e) => update(e.target.value)}
        onPaste={(e) => {
          e.preventDefault();
          update(e.clipboardData.getData("text"));
        }}
      />
    </div>
  );
}
export function Resend({
  challenge,
  send,
}: {
  challenge: EmailChallenge;
  send: () => void;
}) {
  const [until] = useState(
    () => Date.now() + challenge.resendAfterSeconds * 1000,
  );
  const seconds = () => Math.max(0, Math.ceil((until - Date.now()) / 1000));
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const n = seconds();
      setLeft(n);
      if (n === 0) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [until]);
  return (
    <div className="entry-resend">
      Didn’t get a code?{" "}
      <button
        className="entry-link"
        type="button"
        onClick={send}
        disabled={left > 0}
      >
        {left
          ? "Resend in " +
            Math.floor(left / 60) +
            ":" +
            String(left % 60).padStart(2, "0")
          : "Resend code"}
      </button>
    </div>
  );
}
