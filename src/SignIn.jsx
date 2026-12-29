import { useState } from "react";
import { ArrowRight, CircleAlert, Eye, EyeOff, KeyRound, LoaderCircle } from "lucide-react";
import { authenticate, authEndpoint } from "./auth";
import wallet from "./modern/wallet-art.svg";
import "./SignIn.css";

const configured = authEndpoint(import.meta.env.VITE_AUTH_API_URL?.trim());
const endpoint = configured && import.meta.env.DEV
  ? new URL("/__ghanchi/auth", window.location.origin).href
  : configured;

export default function SignIn({ onSuccess }) {
  const [visible, show] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (pending || !endpoint) return;
    const field = event.currentTarget.elements.passphrase;
    if (!field.value.trim()) {
      setError("Enter your passphrase.");
      field.focus();
      return;
    }
    setPending(true);
    setError("");
    show(false);
    const accepted = await authenticate(endpoint, field.value).catch(() => false);
    field.value = "";
    if (accepted) {
      onSuccess();
      return;
    }
    setError("Access denied.");
    setPending(false);
    field.focus();
  }

  return <main className="signin">
    <div className="signin-panel">
      <div className="signin-cover">
        <div className="signin-brand">
          <svg viewBox="0 0 32 32" width="29" height="29" fill="currentColor" aria-hidden="true">
            <path d="M2 17A16 16 0 0 1 29 6L18 17ZM2 20H17L6 31Q2 27 2 20ZM12 30L29 13Q31 17 30 21Q27 31 12 30Z"/>
            <circle cx="29" cy="12" r="3" fill="#ffcb70"/>
          </svg>GhanChi
        </div>
        <img src={wallet} alt="" />
      </div>
      <form onSubmit={submit} noValidate>
        <h1>Sign in</h1>
        <p>Enter your passphrase.</p>
        <label htmlFor="passphrase">Passphrase</label>
        <div className="signin-field">
          <KeyRound size={19} aria-hidden="true"/>
          <input id="passphrase" name="passphrase" type={visible?"text":"password"} required
            autoComplete="current-password" autoCapitalize="none" spellCheck={false} readOnly={pending}
            aria-invalid={!!error} aria-describedby={error?"signin-error":undefined}
            onChange={()=>setError("")}/>
          <button type="button" aria-label={visible?"Hide passphrase":"Show passphrase"}
            onClick={()=>show(!visible)} disabled={pending}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button>
        </div>
        {(!endpoint || error) && <div id="signin-error" role="alert"><CircleAlert size={18}/>
          {endpoint ? error : "Sign-in unavailable."}
        </div>}
        <button className="signin-submit" disabled={pending || !endpoint} type="submit">
          {pending ? <>Signing in… <LoaderCircle size={19}/></> : <>Sign in <ArrowRight size={19}/></>}
        </button>
      </form>
    </div>
  </main>;
}
