import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto mt-16 max-w-[460px] text-center">
      <h1 className="text-[22px] font-semibold">Page not found</h1>
      <p className="mt-2 text-[13px] text-muted">The link may be old, or the case may belong to another lender workspace.</p>
      <Link href="/cases" className="mt-5 inline-block text-[13px] underline">Go to cases</Link>
    </div>
  );
}
