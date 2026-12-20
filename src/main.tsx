import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import { Authenticator, ThemeProvider, createTheme, useAuthenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import './index.css';
import './styles/components.css';
import './styles/auth.css';
import App from './App.tsx';
import './styles/cursor.css';
import { Atmosphere } from './components/Atmosphere.tsx';
import { GiftIcon, HeartWishIcon, LockIcon, SantaSleighIcon, ShieldCheckIcon } from './components/Icons.tsx';
import { OrnamentDivider } from './components/OrnamentDivider.tsx';
import { StarCursorTrail } from './components/StarCursorTrail.tsx';
import outputs from '../amplify_outputs.json';

Amplify.configure(outputs);

function ConfirmSignUpFooter() {
  const { toSignIn, resendCode } = useAuthenticator();
  return (
    <footer className="confirm-footer">
      <button type="button" className="confirm-link" onClick={() => resendCode()}>
        Resend code
      </button>
      <button type="button" className="confirm-link" onClick={() => toSignIn()}>
        Back to sign in
      </button>
    </footer>
  );
}

function AuthEditorialPanel() {
  return (
    <section className="auth-editorial" aria-label="About SantaCircle">
      <span className="auth-brand-pill">
        <GiftIcon size={15} />
        <span>Holiday Edition</span>
      </span>

      <div className="auth-headline-row">
        <h1 className="auth-headline">
          Santa<em className="auth-headline-accent">Circle</em>
        </h1>
        <span className="auth-sleigh-badge" aria-hidden="true">
          <SantaSleighIcon size={64} />
        </span>
      </div>
      <OrnamentDivider compact />
      <p className="auth-promise">
        A Christmas gift exchange for friends across cities — set a budget, share private wishlists, and draw names with zero spoilers.
      </p>

      <ul className="auth-features">
        <li className="auth-feature">
          <span className="auth-feature-icon" aria-hidden="true">
            <HeartWishIcon size={18} />
          </span>
          <div>
            <div className="auth-feature-title">Private wishlists</div>
            <div className="auth-feature-desc">Only the friend drawing your name ever sees what you are hoping for.</div>
          </div>
        </li>
        <li className="auth-feature">
          <span className="auth-feature-icon" aria-hidden="true">
            <ShieldCheckIcon size={18} />
          </span>
          <div>
            <div className="auth-feature-title">Smart off-limits draws</div>
            <div className="auth-feature-desc">Mark pairs who shouldn&apos;t match and get a valid draw every time.</div>
          </div>
        </li>
        <li className="auth-feature">
          <span className="auth-feature-icon" aria-hidden="true">
            <LockIcon size={18} />
          </span>
          <div>
            <div className="auth-feature-title">Quiet dropout protection</div>
            <div className="auth-feature-desc">Even if someone leaves late, pairings rebalance behind the scenes without spoilers.</div>
          </div>
        </li>
      </ul>
    </section>
  );
}

function AuthGate() {
  const { authStatus } = useAuthenticator((context) => [context.authStatus]);
  const isAuthed = authStatus === 'authenticated';

  return (
    <div className={isAuthed ? 'auth-pass-through' : 'auth-page'}>
      {!isAuthed && <Atmosphere scene="auth" />}
      <div className={isAuthed ? 'auth-pass-through' : 'auth-shell'}>
        {!isAuthed && <AuthEditorialPanel />}
        <div className={isAuthed ? 'auth-pass-through' : 'auth-card-column'}>
          <Authenticator
            loginMechanisms={['email']}
            components={{
              ConfirmSignUp: { Footer: ConfirmSignUpFooter },
            }}
          >
            <App />
          </Authenticator>
        </div>
      </div>
    </div>
  );
}

const blackRedSnowTheme = createTheme({
  name: 'black-red-snow-theme',
  tokens: {
    colors: {
      primary: {
        10: '#FDECEF',
        20: '#F8B4BD',
        40: '#E5384B',
        60: '#C81E2F',
        80: '#A81625',
        90: '#8A101C',
        100: '#640912',
      },
      neutral: {
        10: '#FFFFFF',
        20: '#F5F5F7',
        40: '#525866',
        60: '#2E323C',
        80: '#111317',
        90: '#0D0E12',
        100: '#070709',
      },
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={blackRedSnowTheme}>
      <Authenticator.Provider>
        <AuthGate />
        <StarCursorTrail />
      </Authenticator.Provider>
    </ThemeProvider>
  </StrictMode>,
);
