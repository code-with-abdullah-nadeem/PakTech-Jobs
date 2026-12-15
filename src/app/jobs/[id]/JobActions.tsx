"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import EasyApplyModal from "@/components/EasyApplyModal";

interface Props {
  jobId: string;
  title: string;
  open: boolean;
  requiredFields: string[];
  /** When set, Apply leaves for the employer's or source's page. */
  externalUrl: string | null;
  externalLabel: string | null;
}

const STAGE_LABEL: Record<string, string> = {
  APPLIED: "Applied", SEEN: "Viewed by employer", SHORTLISTED: "Shortlisted",
  INTERVIEW: "Interviewing", OFFER: "Offer", REJECTED: "Not selected", EXPIRED: "Expired",
};

export default function JobActions({ jobId, title, open, requiredFields, externalUrl, externalLabel }: Props) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showApply, setShowApply] = useState(false);
  const [stage, setStage] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    fetch("/api/saved-jobs")
      .then((r) => r.json())
      .then((data: { jobPost: { id: string } }[]) => Array.isArray(data) && setSaved(data.some((s) => s.jobPost.id === jobId)))
      .catch(() => {});
    if (session.user.role === "APPLICANT" && !externalUrl) {
      fetch("/api/applications")
        .then((r) => r.json())
        .then((apps: { stage: string; jobPost: { id: string } }[]) => {
          const mine = Array.isArray(apps) ? apps.find((a) => a.jobPost.id === jobId) : null;
          if (mine) setStage(mine.stage);
        })
        .catch(() => {});
    }
  }, [session, jobId, externalUrl]);

  async function toggleSave() {
    if (!session) return router.push(`/login?callbackUrl=/jobs/${jobId}`);
    setSaving(true);
    if (saved) await fetch(`/api/saved-jobs?jobPostId=${jobId}`, { method: "DELETE" });
    else await fetch("/api/saved-jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobPostId: jobId }) });
    setSaved(!saved);
    setSaving(false);
  }

  if (!open) {
    return <p className="rounded-lg bg-surface px-4 py-3 text-[15px] text-muted">This role is closed and no longer taking applications.</p>;
  }

  return (
    <div className="space-y-3">
      {externalUrl ? (
        <a href={externalUrl} target="_blank" rel="noopener" className="btn btn-primary h-11 w-full text-[16px]">
          Apply on {externalLabel ?? "employer site"}
        </a>
      ) : stage ? (
        <p className="rounded-lg bg-primary-light px-4 py-3 text-[15px]" role="status">
          You applied. Status: <span className="font-semibold">{STAGE_LABEL[stage] ?? stage}</span>
        </p>
      ) : (
        <button
          className="btn btn-primary h-11 w-full text-[16px] disabled:opacity-60"
          disabled={status === "loading"}
          onClick={() => (session ? setShowApply(true) : router.push(`/login?callbackUrl=/jobs/${jobId}`))}
        >
          Apply now
        </button>
      )}
      <button onClick={toggleSave} disabled={saving} className="btn btn-quiet h-10 w-full disabled:opacity-60" aria-pressed={saved}>
        {saved ? "Saved" : "Save for later"}
      </button>
      {!session && status !== "loading" && !externalUrl && (
        <p className="text-[13px] text-muted">You&apos;ll sign in first. It takes a minute and your details are reused for every application.</p>
      )}
      {showApply && (
        <EasyApplyModal
          job={{ id: jobId, title, requiredFields }}
          onClose={() => setShowApply(false)}
          onSuccess={() => { setShowApply(false); setStage("APPLIED"); }}
        />
      )}
    </div>
  );
}
