export function LobbySkeleton() {
  return (
    <section className="page-section" aria-label="Loading game">
      <div className="page-heading-block">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-pill-row" />
      </div>
      <div className="card-grid card-grid--two">
        <div className="card skeleton-card">
          <div className="skeleton skeleton-line skeleton-line--short" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-bar" />
          <div className="skeleton skeleton-btn" />
        </div>
        <div className="card skeleton-card">
          <div className="skeleton skeleton-line skeleton-line--short" />
          <div className="skeleton skeleton-ticket" />
          <div className="skeleton skeleton-btn" />
        </div>
      </div>
    </section>
  );
}
