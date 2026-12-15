const WA_MESSAGE = encodeURIComponent(
  "Hi! I'd like my CV reviewed by a Pakistani tech recruiter. (via PakTechJobs)"
);

export default function ResumeReviewCTA({ className = "" }: { className?: string }) {
  return (
    <section className={`panel flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8 ${className}`}>
      <div className="max-w-xl">
        <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">Get your CV reviewed by a recruiter</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          Send your CV on WhatsApp and a Pakistani tech recruiter replies with honest, specific feedback. It&apos;s free.
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:items-end">
        <a href={`https://wa.me/923161404891?text=${WA_MESSAGE}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
          Send CV on WhatsApp
        </a>
        <a href="mailto:paktechhjobs@gmail.com" className="text-[13px] text-muted hover:text-foreground">or email paktechhjobs@gmail.com</a>
      </div>
    </section>
  );
}
