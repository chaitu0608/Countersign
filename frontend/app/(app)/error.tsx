"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-[460px] text-center">
      <h1 className="text-[22px] font-semibold">Something went wrong</h1>
      <p className="mt-2 text-[13px] text-muted">Nothing was changed. Try again; if it keeps happening, the server may be restarting.</p>
      <button onClick={reset} className="mt-5 text-[13px] underline">Try again</button>
    </div>
  );
}
