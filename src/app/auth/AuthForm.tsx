"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

const initialMessage = "";

export default function AuthForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(initialMessage);
  const [loading, setLoading] = useState(false);

  const handleSignUp = async () => {
    setLoading(true);
    setMessage("");
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Check your email to confirm your account.");
    }
    setLoading(false);
  };

  const handleSignIn = async () => {
    setLoading(true);
    setMessage("");
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      setMessage(error.message);
    }
    setLoading(false);
  };

  const handleSignOut = async () => {
    setLoading(true);
    setMessage("");
    const { error } = await supabase.auth.signOut();
    if (error) {
      setMessage(error.message);
    }
    setLoading(false);
  };

  const buttonBase =
    "rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100";

  return (
    <div className="flex w-full max-w-md flex-col gap-6 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-zinc-900">Kanbanflow</h1>
        <p className="text-sm text-zinc-600">
          Sign in with email to access your board.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <label className="text-sm font-medium text-zinc-700" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-11 rounded-md border border-zinc-300 px-3 text-sm"
          placeholder="you@example.com"
          autoComplete="email"
        />
      </div>

      <div className="flex flex-col gap-3">
        <label className="text-sm font-medium text-zinc-700" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-11 rounded-md border border-zinc-300 px-3 text-sm"
          placeholder="Your password"
          autoComplete="current-password"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={buttonBase}
          onClick={handleSignIn}
          disabled={loading}
        >
          Sign in
        </button>
        <button
          type="button"
          className={buttonBase}
          onClick={handleSignUp}
          disabled={loading}
        >
          Sign up
        </button>
        <button
          type="button"
          className={buttonBase}
          onClick={handleSignOut}
          disabled={loading}
        >
          Sign out
        </button>
      </div>


      {message ? (
        <p className="text-sm text-zinc-600">{message}</p>
      ) : null}
    </div>
  );
}
