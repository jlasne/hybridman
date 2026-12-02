"use client";

import { useId, useState } from "react";
import { EMAIL_RE, joinWaitlist, type WaitlistSource } from "@/lib/waitlist";
import { Roll } from "./Btn";

type Props = {
  source: WaitlistSource;
  label?: string;
  hint?: string;
  done?: string;
};

/** One email field + one button. Signs up to the newsletter (2 emails a week). */
export default function SignupForm({
  source,
  label = "Get the newsletter",
  hint = "Free. 2 emails a week. Unsubscribe in 1 click.",
  done = "You’re in. Your first newsletter lands in your inbox this week.",
}: Props) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setState("error");
      setError("Enter a valid email address.");
      return;
    }
    setState("loading");
    const res = await joinWaitlist({ email, source });
    if (res.ok) setState("done");
    else {
      setState("error");
      setError(res.error ?? "Something went wrong. Try again.");
    }
  }

  if (state === "done") {
    return (
      <p className="signup__done" role="status">
        <span className="signup__check" aria-hidden="true">✓</span>
        {done}
      </p>
    );
  }

  return (
    <form className="signup" onSubmit={onSubmit} noValidate>
      <label htmlFor={`${id}-email`} className="sr-only">
        Email address
      </label>
      <input
        id={`${id}-email`}
        className="field__input"
        type="email"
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
      <button type="submit" className="btn" disabled={state === "loading"}>
        <Roll>{state === "loading" ? "Joining…" : label}</Roll>
      </button>
      <p id={`${id}-msg`} className={`signup__msg ${state === "error" ? "is-error" : ""}`}>
        {state === "error" ? error : hint}
      </p>
    </form>
  );
}
