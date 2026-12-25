"use client";

export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="catalogue-page">
      <section className="catalogue-empty-state page-width" role="alert">
        <p className="eyebrow">A temporary interruption</p>
        <h1>We could not load the store data.</h1>
        <p>
          The store service is temporarily unavailable. This is different from an
          empty catalogue. Your bag is not cleared by this error; please retry.
        </p>
        <button className="button button-dark" type="button" onClick={reset}>
          Try again
        </button>
      </section>
    </main>
  );
}
