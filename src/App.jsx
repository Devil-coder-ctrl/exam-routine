import { useEffect, useState } from "react";
import { auth, db } from "./firebase";
import {
  onAuthStateChanged,
  signOut,
  sendEmailVerification,
} from "firebase/auth";
import { collection, query, getDocs, limit } from "firebase/firestore";
import Login from "./Login";
import Search from "./Search";
import Mine from "./Mine";
import Upload from "./Upload";
import Footer from "./Footer";
import InstallApp from "./InstallApp";
import { Defs } from "./ExamCards";
import { loadFile, saveFile } from "./store";
import { touch, sessionExpired, forgetSession } from "./session";

const ADMIN_EMAIL = "rahidahmedrokon60@gmail.com"; // shudhu button dekhanor jonno, asol lock Firestore rules e
const AWAY_MESSAGE = "You were away for a while, so please log in again.";

function VerifyEmail({ user, onDone, onLogout }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const check = async () => {
    setBusy(true);
    setMsg("");
    try {
      await user.reload();
      await user.getIdToken(true);
      if (user.emailVerified) onDone();
      else
        setMsg(
          "Not verified yet. Open the link in the email, then press this button again.",
        );
    } catch {
      setMsg("Could not check. Try again.");
    }
    setBusy(false);
  };

  const resend = async () => {
    setMsg("");
    try {
      await sendEmailVerification(user);
      setMsg("Verification email sent. Check your inbox and spam folder.");
    } catch (err) {
      setMsg(
        err.code === "auth/too-many-requests"
          ? "Please wait a few minutes before asking again."
          : "Could not send the email. Try again.",
      );
    }
  };

  return (
    <div className="verify">
      <div className="vcard">
        <h2>Verify your email</h2>
        <p className="sub">
          We sent a link to <strong>{user.email}</strong>. Open it, then come
          back here.
        </p>
        {msg && (
          <p className="notice" role="status">
            {msg}
          </p>
        )}
        <div className="stack-gap">
          <button className="btn-go" onClick={check} disabled={busy}>
            {busy ? "Checking..." : "I have verified"}
          </button>
          <button className="btn-ghost" onClick={resend}>
            Send the email again
          </button>
          <button className="btn-ghost" onClick={onLogout}>
            Log out
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [local, setLocal] = useState(null); // user er upload kora file { name, rows }
  const [published, setPublished] = useState(null); // website e routine ache kina (null = dekhchi)
  const [notice, setNotice] = useState("");
  const [, setTick] = useState(0);

  // Site kholar shomoy: remember me er 5 minute shesh hoye thakle logout kore dao
  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      if (u && sessionExpired()) {
        forgetSession();
        setLocal(null);
        setNotice(AWAY_MESSAGE);
        await signOut(auth);
        return; // signOut er por abar eta null user diye cholbe
      }

      // Login page agey success animation dekhabe, tarpor app khulbe
      let celebrate = false;
      try {
        celebrate = !!u && sessionStorage.getItem("er_celebrate") === "1";
        if (celebrate) sessionStorage.removeItem("er_celebrate");
      } catch {
        /* ignore */
      }
      if (celebrate) await new Promise((r) => setTimeout(r, 1700));

      if (u) {
        touch();
        setNotice("");
      }
      setUser(u);
      setLoading(false);
    });
  }, []);

  // Site khola thakle "ekhon-o achi" shomoy update koro, ar fire ashle check koro
  useEffect(() => {
    if (!user) return;

    const beat = () => {
      if (document.visibilityState === "visible") touch();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        touch();
        return;
      }
      if (sessionExpired()) {
        forgetSession();
        setLocal(null);
        setNotice(AWAY_MESSAGE);
        signOut(auth);
      } else {
        touch();
      }
    };
    const onLeave = () => touch();

    const id = setInterval(beat, 15000);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onLeave);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [user]);

  // Login korle ei device e save kora file ta fire ashe
  useEffect(() => {
    setLocal(user ? loadFile(user.uid) : null);
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Website e admin er routine publish kora ache kina (1 ta read)
  useEffect(() => {
    if (!user || !user.emailVerified) return undefined;
    let alive = true;
    getDocs(query(collection(db, "routines"), limit(1)))
      .then((s) => alive && setPublished(!s.empty))
      .catch(() => alive && setPublished(true)); // error hole dhore nei ache, jate bhoy na pay
    return () => {
      alive = false;
    };
  }, [user?.uid, user?.emailVerified]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <p style={{ padding: 24 }}>Loading...</p>;
  if (!user) return <Login notice={notice} />;

  // user er file ar device e save kore rakhe (logout e muche na, shudhu "Remove this file" e muche)
  const setLocalSaved = (v) => {
    setLocal((prev) => {
      const next = typeof v === "function" ? v(prev) : v;
      saveFile(user.uid, next);
      return next;
    });
  };

  // Log out button = puro logout, auto login hobe na
  const logout = () => {
    forgetSession();
    setNotice("");
    setLocal(null);
    signOut(auth);
  };

  if (!user.emailVerified) {
    return (
      <VerifyEmail
        user={user}
        onDone={() => setTick((t) => t + 1)}
        onLogout={logout}
      />
    );
  }

  const isAdmin =
    (user.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();

  // website e routine nai, ar user nijeo file dey ni: prothome file chai
  const needsFile = published === false && !local;

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="logo">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="17" rx="3" />
              <path d="M8 2v4M16 2v4M3 10h18M9 15l2 2 4-4" />
            </svg>
          </span>
          <span>Exam Routine</span>
        </div>
        <div className="who">
          <InstallApp />
          <span className="email">{user.email}</span>
          <span className="avatar" aria-hidden="true">
            {user.email[0].toUpperCase()}
          </span>
          <button className="ghost-btn" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <main className="page">
        <Defs />
        {needsFile ? (
          <Upload
            featured
            isAdmin={isAdmin}
            local={local}
            setLocal={setLocalSaved}
            onPublished={() => setPublished(true)}
          />
        ) : (
          <>
            <Search local={local} clearLocal={() => setLocalSaved(null)} />
            <Mine uid={user.uid} local={local} />
            <Upload
              isAdmin={isAdmin}
              local={local}
              setLocal={setLocalSaved}
              onPublished={() => setPublished(true)}
            />
          </>
        )}
      </main>

      <Footer />
    </>
  );
}
