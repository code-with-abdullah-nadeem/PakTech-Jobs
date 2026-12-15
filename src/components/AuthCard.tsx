/** Shared frame for sign-in, sign-up and password pages. */
export default function AuthCard({ title, lead, children }: { title: string; lead?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-12">
      <div className="panel w-full max-w-md p-7 sm:p-8">
        <h1 className="text-[24px] font-semibold tracking-[-0.01em]">{title}</h1>
        {lead && <p className="mt-1.5 text-[15px] text-muted">{lead}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function Notice({ tone, children }: { tone: "ok" | "error"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg px-3.5 py-2.5 text-[14px] ${tone === "ok" ? "bg-primary-light text-foreground" : "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200"}`}
    >
      {children}
    </p>
  );
}
