import { StarIcon } from './Icons';

export function OrnamentDivider({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`ornament-divider ${compact ? 'ornament-divider--compact' : ''}`} aria-hidden="true">
      <span className="ornament-line" />
      <span className="ornament-star">
        <StarIcon size={13} />
      </span>
      <span className="ornament-line" />
    </div>
  );
}
