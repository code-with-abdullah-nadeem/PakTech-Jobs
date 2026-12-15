"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";

interface Key { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null }

const when = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" }) : "Never");

export default function ApiKeyManager() {
  const { status } = useSession();
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<{ name: string; key: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    fetch("/api/developer/keys").then((r) => (r.ok ? r.json() : [])).then(setKeys).catch(() => setKeys([]));
  }, []);

  useEffect(() => {
    if (status === "authenticated") load();
  }, [status, load]);

  if (status === "loading") return <p className="text-[15px] text-muted">Loading…</p>;
  if (status !== "authenticated") {
    return (
      <p className="text-[15px] text-muted">
        <Link href="/login?callbackUrl=/developers" className="font-medium text-primary hover:underline">Sign in</Link> or{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">create a free account</Link> to get an API key.
      </p>
    );
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setCopied(false);
    try {
      const res = await fetch("/api/developer/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't create the key.");
      setFresh({ name: data.name, key: data.key });
      setName("");
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(k: Key) {
    if (!confirm(`Revoke "${k.name}"? Apps using it will stop working straight away.`)) return;
    const res = await fetch(`/api/developer/keys?id=${encodeURIComponent(k.id)}`, { method: "DELETE" });
    if (!res.ok) setError("Couldn't revoke the key. Try again.");
    load();
  }

  const active = keys?.filter((k) => !k.revokedAt) ?? [];

  return (
    <div className="space-y-4">
      {fresh && (
        <div role="status" className="rounded-lg border border-primary/40 bg-primary-light p-4">
          <p className="text-[15px] font-medium">Your key for {fresh.name}. Copy it now: you won&apos;t see it again.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <code className="min-w-0 flex-1 break-all rounded-md border border-border bg-card px-3 py-2 font-mono text-[13px]">{fresh.key}</code>
            <button className="btn btn-primary h-10" onClick={() => { navigator.clipboard.writeText(fresh.key); setCopied(true); }}>
              {copied ? "Copied" : "Copy key"}
            </button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-[14px] text-red-700 dark:text-red-300">{error}</p>}

      {active.length < 3 && (
        <form onSubmit={create} className="flex flex-wrap gap-2">
          <label htmlFor="key-name" className="sr-only">Key name</label>
          <input id="key-name" className="field max-w-xs" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name it, e.g. Claude Desktop" />
          <button className="btn btn-primary h-11" disabled={busy || !name.trim()}>{busy ? "Creating…" : "Create API key"}</button>
        </form>
      )}

      {keys && keys.length > 0 && (
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-border text-[13px] text-muted">
            <tr><th className="py-2 font-medium">Name</th><th className="py-2 font-medium">Key</th><th className="py-2 font-medium">Last used</th><th className="py-2" /></tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.id} className={`border-b border-rule last:border-0 ${k.revokedAt ? "text-muted" : ""}`}>
                <td className="py-2.5 pr-3">{k.name}</td>
                <td className="py-2.5 pr-3 font-mono text-[13px]">{k.prefix}…</td>
                <td className="py-2.5 pr-3">{k.revokedAt ? `Revoked ${when(k.revokedAt)}` : when(k.lastUsedAt)}</td>
                <td className="py-2.5 text-right">
                  {!k.revokedAt && <button className="text-[13px] text-red-700 hover:underline dark:text-red-300" onClick={() => revoke(k)}>Revoke</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
