import { LockIcon } from './Icons';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <LockIcon size={14} className="footer-lock" />
        <span>The host cannot see assignments.</span>
      </div>
    </footer>
  );
}
