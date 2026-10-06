'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="error-page" role="alert">
      <h1>Something interrupted this page.</h1>
      <p>Please try again. Your scan won’t be replaced with a demo result.</p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
