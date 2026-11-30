import { useEffect, useRef, useState } from "react";
import { auth } from "./firebase";
import {
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
} from "firebase/auth";
import Footer from "./Footer";
import InstallApp from "./InstallApp";
import { rememberOn, forgetSession } from "./session";
import "./NeonLogin.css";

const MSG = {
  "auth/invalid-credential":
    "Email or password is wrong. If you are new, create an account first.",
  "auth/email-already-in-use":
    "This email already has an account. Log in instead.",
  "auth/weak-password": "Use at least 8 characters for the password.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/too-many-requests":
    "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "No internet connection. Try again.",
};

const COPY = {
  login: {
    title: "Welcome back",
    sub: "Log in to see your exam dates.",
    go: "Log in",
    alt: "New here?",
    toggle: "Create an account",
    pw: "current-password",
  },
  signup: {
    title: "Create account",
    sub: "Sign up once, search any time.",
    go: "Create account",
    alt: "Already registered?",
    toggle: "Log in",
    pw: "new-password",
  },
};

const REMEMBER_HINT =
  "You stay signed in for 5 minutes after you leave. Avoid this on shared computers.";

const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const prefersReduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* three neon bands; rendered twice, the blurred copy is the glow */
function Orbit({ glow }) {
  return (
    <div className={"nl-orbit" + (glow ? " nl-glow" : "")} aria-hidden="true">
      <span className="nl-band nl-b1">
        <span className="nl-sweep" />
      </span>
      <span className="nl-band nl-b2">
        <span className="nl-sweep" />
      </span>
      <span className="nl-band nl-b3">
        <span className="nl-sweep" />
      </span>
    </div>
  );
}

/* text that fades out, changes, and fades back in */
function SwapText({ as: Tag = "span", text, className = "", ...rest }) {
  const [shown, setShown] = useState(text);
  const [phase, setPhase] = useState("");

  useEffect(() => {
    if (text === shown) {
      setPhase("");
      return undefined;
    }
    if (prefersReduced()) {
      setShown(text);
      return undefined;
    }
    setPhase("out");
    let raf = 0;
    const t = setTimeout(() => {
      setShown(text);
      setPhase("in");
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(() => setPhase(""));
      });
    }, 160);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Tag
      className={`nl-swap ${className} ${phase ? "nl-swap-" + phase : ""}`}
      {...rest}
    >
      {shown}
    </Tag>
  );
}

const EyeOn = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const EyeOff = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.7A16.6 16.6 0 0 0 2 12s3.6 6 10 6c1.4 0 2.7-.3 3.8-.8M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
);

export default function Login({ notice = "" }) {
  const [reduced] = useState(prefersReduced);
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState({ email: "", password: "" });
  const [msg, setMsg] = useState(
    notice ? { text: notice, kind: "info" } : { text: "", kind: "" },
  );
  const [busy, setBusy] = useState(false);
  const [ringState, setRingState] = useState("idle");
  const [shaking, setShaking] = useState(false);
  const [done, setDone] = useState(null);

  const ringRef = useRef(null);
  const formRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const busyRef = useRef(false);
  const failTimer = useRef(0);
  const lastErr = useRef({ email: "", password: "" });
  const motion = useRef({ speed: reduced ? 0 : 9, target: 1, impulse: 0 });

  const c = COPY[mode];

  useEffect(() => {
    if (notice) setMsg({ text: notice, kind: "info" });
  }, [notice]);

  /* dark page background also behind the phone's overscroll area */
  useEffect(() => {
    const prev = document.documentElement.style.background;
    document.documentElement.style.background = "#05060f";
    return () => {
      document.documentElement.style.background = prev;
      clearTimeout(failTimer.current);
    };
  }, []);

  /* the spinning ring */
  useEffect(() => {
    const ring = ringRef.current;
    const sweeps = [...ring.querySelectorAll(".nl-sweep")]; // 3 glow + 3 crisp
    const glow = ring.querySelector(".nl-glow");
    const base = [54, -38, 24]; // degrees per second
    const angle = [20, 140, 250];
    const m = motion.current;
    let last = performance.now();
    let raf = 0;

    const paint = () => {
      for (let i = 0; i < sweeps.length; i++) {
        sweeps[i].style.transform = `rotate(${angle[i % 3]}deg)`;
      }
    };
    const size = () => {
      ring.style.setProperty(
        "--nl-sw",
        Math.hypot(ring.offsetWidth, ring.offsetHeight) * 1.1 + "px",
      );
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(ring);

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      m.speed +=
        (m.target + m.impulse * 2.4 - m.speed) * (1 - Math.exp(-dt * 4));
      m.impulse *= Math.exp(-dt * 3.2);
      for (let i = 0; i < 3; i++)
        angle[i] = (angle[i] + base[i] * m.speed * dt) % 360;
      paint();
      const energy = Math.min(1, Math.max(0, (m.speed - 1) / 4));
      glow.style.opacity = (
        0.55 +
        0.35 * energy +
        0.06 * Math.sin(now / 650)
      ).toFixed(3);
      raf = requestAnimationFrame(frame);
    };

    paint();
    if (reduced) glow.style.opacity = "0.7";
    else raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [reduced]);

  /* helpers */
  const bump = (v) => {
    motion.current.impulse = Math.min(1, motion.current.impulse + v);
  };

  const setFieldError = (name, text) => {
    lastErr.current[name] = text;
    setErrors((x) => ({ ...x, [name]: text }));
  };
  const clearErrors = () => setErrors({ email: "", password: "" });
  const clearMsg = () => setMsg({ text: "", kind: "" });

  const typed = (field) => {
    bump(0.3);
    if (field) setErrors((x) => ({ ...x, [field]: "" }));
    setRingState((s) => (s === "error" ? "idle" : s));
    setMsg((m) => (m.kind === "bad" ? { text: "", kind: "" } : m));
  };

  const fail = () => {
    setRingState("error");
    motion.current.target = 1.4;
    motion.current.impulse = 1;
    if (!reduced) {
      setShaking(false);
      requestAnimationFrame(() => setShaking(true));
    }
    clearTimeout(failTimer.current);
    failTimer.current = setTimeout(
      () => setRingState((s) => (s === "error" ? "idle" : s)),
      1800,
    );
  };

  const handleAuthError = (err) => {
    const code = err && err.code;
    if (code === "auth/email-already-in-use" || code === "auth/invalid-email") {
      setFieldError("email", MSG[code]);
    } else if (code === "auth/weak-password") {
      setFieldError("password", MSG[code]);
    } else {
      setMsg({
        text: MSG[code] || "Something went wrong. Try again.",
        kind: "bad",
      });
    }
  };

  const toggleMode = () => {
    setMode((m) => (m === "login" ? "signup" : "login"));
    clearErrors();
    clearMsg();
    bump(0.8);
  };

  const onRemember = (e) => {
    const on = e.target.checked;
    setRemember(on);
    setMsg((m) =>
      on
        ? { text: REMEMBER_HINT, kind: "info" }
        : m.text === REMEMBER_HINT
          ? { text: "", kind: "" }
          : m,
    );
  };

  const forgot = async () => {
    clearErrors();
    clearMsg();
    const v = email.trim();
    if (!validEmail(v)) {
      setFieldError(
        "email",
        "Enter your email first, then press Forgot password.",
      );
      emailRef.current?.focus();
      fail();
      return;
    }
    try {
      await sendPasswordResetEmail(auth, v);
    } catch (err) {
      if (err.code === "auth/too-many-requests") {
        setMsg({ text: MSG[err.code], kind: "bad" });
        fail();
        return;
      }
    }
    setMsg({
      text: "If an account exists, we sent a reset link. Check spam too.",
      kind: "ok",
    });
    bump(0.8);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busyRef.current) return;
    clearErrors();
    clearMsg();

    const em = email.trim();
    let bad = false;
    if (!validEmail(em)) {
      setFieldError("email", "Enter a valid email, like name@gmail.com.");
      bad = true;
    }
    if (!password) {
      setFieldError("password", "Enter your password.");
      bad = true;
    } else if (mode === "signup" && password.length < 8) {
      setFieldError("password", "Use at least 8 characters.");
      bad = true;
    }
    if (bad) {
      (validEmail(em) ? passwordRef : emailRef).current?.focus();
      fail();
      return;
    }

    busyRef.current = true;
    setBusy(true);
    motion.current.target = 6;
    // tells App to wait for the success animation before opening the app
    try {
      sessionStorage.setItem("er_celebrate", "1");
    } catch {
      /* ignore */
    }

    try {
      await setPersistence(
        auth,
        remember ? browserLocalPersistence : browserSessionPersistence,
      );
      if (remember) rememberOn();
      else forgetSession();

      if (mode === "signup") {
        const cred = await createUserWithEmailAndPassword(auth, em, password);
        try {
          await sendEmailVerification(cred.user);
        } catch {
          /* resend button is on the next screen */
        }
      } else {
        await signInWithEmailAndPassword(auth, em, password);
      }

      setRingState("success");
      motion.current.target = 4;
      setDone(
        mode === "login"
          ? { title: "You're in.", sub: "Opening your exam dates." }
          : {
              title: "Account created.",
              sub: "Check your email to verify it.",
            },
      );
    } catch (err) {
      try {
        sessionStorage.removeItem("er_celebrate");
      } catch {
        /* ignore */
      }
      forgetSession();
      handleAuthError(err);
      fail();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="nl-page">
      <main className="nl-stage">
        <div
          className={"nl-shaker" + (shaking ? " nl-shake" : "")}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget) setShaking(false);
          }}
        >
          <div className="nl-ring" ref={ringRef} data-state={ringState}>
            <Orbit glow />
            <Orbit />

            <div className={"nl-panel" + (done ? " nl-is-done" : "")}>
              <form
                className="nl-content"
                ref={formRef}
                noValidate
                onSubmit={submit}
                onFocus={() => {
                  if (!busyRef.current) motion.current.target = 2.2;
                }}
                onBlur={() =>
                  setTimeout(() => {
                    if (
                      formRef.current &&
                      !formRef.current.contains(document.activeElement) &&
                      !busyRef.current
                    ) {
                      motion.current.target = 1;
                    }
                  }, 0)
                }
              >
                <SwapText as="h1" className="nl-title" text={c.title} />
                <SwapText as="p" className="nl-sub" text={c.sub} />

                <div className={"nl-field" + (errors.email ? " nl-bad" : "")}>
                  <input
                    id="nl-email"
                    ref={emailRef}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="off"
                    spellCheck="false"
                    placeholder=" "
                    value={email}
                    aria-invalid={errors.email ? "true" : undefined}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      typed("email");
                    }}
                  />
                  <label htmlFor="nl-email">Email</label>
                  <span className="nl-line" />
                  <div className="nl-err-wrap">
                    <div>
                      <p
                        className="nl-err"
                        role="alert"
                        aria-hidden={!errors.email}
                      >
                        {errors.email || lastErr.current.email}
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className={"nl-field" + (errors.password ? " nl-bad" : "")}
                >
                  <input
                    id="nl-password"
                    ref={passwordRef}
                    type={showPw ? "text" : "password"}
                    autoComplete={c.pw}
                    placeholder=" "
                    value={password}
                    aria-invalid={errors.password ? "true" : undefined}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      typed("password");
                    }}
                  />
                  <label htmlFor="nl-password">Password</label>
                  <button
                    type="button"
                    className="nl-eye"
                    aria-label={showPw ? "Hide password" : "Show password"}
                    aria-pressed={showPw}
                    onClick={() => setShowPw((s) => !s)}
                  >
                    {showPw ? <EyeOff /> : <EyeOn />}
                  </button>
                  <span className="nl-line" />
                  <div className="nl-err-wrap">
                    <div>
                      <p
                        className="nl-err"
                        role="alert"
                        aria-hidden={!errors.password}
                      >
                        {errors.password || lastErr.current.password}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="nl-row">
                  <label className="nl-switch">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={onRemember}
                    />
                    <span className="nl-track">
                      <span className="nl-thumb" />
                    </span>
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    className={"nl-link" + (mode === "signup" ? " nl-off" : "")}
                    onClick={forgot}
                  >
                    Forgot password?
                  </button>
                </div>

                <p
                  className={"nl-msg" + (msg.kind ? " nl-" + msg.kind : "")}
                  role="status"
                  aria-live="polite"
                >
                  {msg.text}
                </p>

                <button
                  className={"nl-go" + (busy ? " nl-busy" : "")}
                  type="submit"
                  disabled={busy}
                >
                  <span className="nl-label">{c.go}</span>
                  <span className="nl-spinner" aria-hidden="true" />
                </button>

                <p className="nl-alt">
                  <SwapText as="span" text={c.alt} />{" "}
                  <SwapText
                    as="button"
                    type="button"
                    className="nl-link"
                    onClick={toggleMode}
                    text={c.toggle}
                  />
                </p>
              </form>

              <div className="nl-done" aria-live="polite">
                <svg viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="28" pathLength="1" />
                  <path d="M20 33l8 8 16-17" pathLength="1" />
                </svg>
                <h2>{done ? done.title : ""}</h2>
                <p>{done ? done.sub : ""}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="nl-below">
          <div className="nl-install">
            <InstallApp />
          </div>
          <Footer />
        </div>
      </main>
    </div>
  );
}
