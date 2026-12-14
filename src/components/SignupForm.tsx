"use client";

import { useId, useState } from "react";
import { Roll } from "./Btn";
import { EMAIL_RE, MAILCHEAP_FORM_URL } from "@/lib/waitlist";
import { track } from "@/lib/analytics";
import InboxPopup, { shouldShowInboxPopup } from "./InboxPopup";

type Props = {
  label?: string;
  hint?: string;
};

/** Newsletter signup, posted to MailCheap (Hybridman list).
 *  Works without JavaScript (plain form POST); with JavaScript it stays on the page. */
export default function SignupForm({
  label = "Get the newsletter",
  hint = "Free. 2 emails a week. Unsubscribe in 1 click.",
}: Props) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "pending" | "error">("idle");
  const [error, setError] = useState("");
  const [popup, setPopup] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!EMAIL_RE.test(email.trim())) {
      setState("error");
      setError("Enter a valid email address.");
      return;
    }
    setState("loading");
    try {
      const body = new URLSearchParams();
      body.set("email", email.trim());
      body.set("website", (form.elements.namedItem("website") as HTMLInputElement | null)?.value ?? "");
      const res = await fetch(MAILCHEAP_FORM_URL, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; pending?: boolean; error?: string };
      if (data.ok) {
        setState(data.pending ? "pending" : "done");
        track("newsletter_signup");
        if (shouldShowInboxPopup()) setPopup(true);
      } else {
        setState("error");
        setError(data.error || "Something went wrong. Try again.");
      }
    } catch {
      // The request was blocked in the browser (often a privacy or ad-block extension).
      // Fall back to a normal form post: MailCheap's own page confirms the signup.
      form.submit();
    }
  }

  if (state === "done" || state === "pending") {
    return (
      <>
      {popup && <InboxPopup onClose={() => setPopup(false)} />}
      <p className="signup__done" role="status">
        <span className="signup__check" aria-hidden="true">✓</span>
        {state === "pending"
          ? "Almost there. Check your inbox and confirm your email."
          : "You’re in. Your first newsletter lands in your inbox this week."}
      </p>
      </>
    );
  }

  return (
    <form className="signup" action={MAILCHEAP_FORM_URL} method="post" onSubmit={onSubmit} noValidate>
      <label htmlFor={`${id}-email`} className="sr-only">
        Email address
      </label>
      <input
        id={`${id}-email`}
        className="field__input"
        type="email"
        name="email"
        required
        inputMode="email"
        autoComplete="email"
        placeholder="you@email.com"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (state === "error") setState("idle");
        }}
        aria-invalid={state === "error"}
        aria-describedby={`${id}-msg`}
      />
      {/* Honeypot: only bots fill it in */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="signup__hp" defaultValue="" />
      <button type="submit" className="btn" disabled={state === "loading"}>
        <Roll>{state === "loading" ? "Joining…" : label}</Roll>
      </button>
      <p id={`${id}-msg`} className={`signup__msg ${state === "error" ? "is-error" : ""}`} role={state === "error" ? "alert" : undefined}>
        {state === "error" ? error : hint}
      </p>
    </form>
  );
}
