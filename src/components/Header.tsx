import type { ReactNode } from 'react';
import { HangingCandyCane } from './decor/HangingCandyCane';
import { GamepadIcon, GiftIcon, HeartWishIcon, LogOutIcon, SantaSleighIcon, UsersIcon } from './Icons';

export type GameTab = 'game' | 'players' | 'wishes' | 'person';

type HeaderProps = {
  inGame: boolean;
  activeTab: GameTab;
  onSelectTab: (tab: GameTab) => void;
  onSignOut: () => void;
};

const GAME_TABS: { id: GameTab; label: string; icon: ReactNode }[] = [
  { id: 'game', label: 'Game', icon: <GamepadIcon size={18} /> },
  { id: 'players', label: 'Players', icon: <UsersIcon size={18} /> },
  { id: 'wishes', label: 'My wishes', icon: <HeartWishIcon size={18} /> },
  { id: 'person', label: 'My person', icon: <GiftIcon size={18} /> },
];

const FAIRY_LIGHTS = Array.from({ length: 18 }, (_, i) => i);

export function Header({ inGame, activeTab, onSelectTab, onSignOut }: HeaderProps) {
  return (
    <>
      <header className="site-header">
        <div className="fairy-lights" aria-hidden="true">
          <span className="fairy-wire" />
          {FAIRY_LIGHTS.map((idx) => (
            <span
              key={idx}
              className={`fairy-dot fairy-dot--${idx % 3}`}
              style={{ ['--dot-delay' as string]: `${(idx * 0.45) % 4}s` }}
            />
          ))}
        </div>

        <div className="site-header-inner">
          <div className="brand" aria-label="SantaCircle">
            <span className="brand-name">
              Santa<em className="brand-name-accent">Circle</em>
            </span>
            <span className="brand-sleigh" aria-hidden="true">
              <SantaSleighIcon size={46} />
            </span>
          </div>

          {inGame && (
            <nav className="desktop-tabs" aria-label="Game navigation">
              <ul className="tab-list">
                {GAME_TABS.map((t) => {
                  const isActive = activeTab === t.id;
                  return (
                    <li key={t.id} className={`tab-item ${isActive ? 'is-active' : ''}`}>
                      <button
                        type="button"
                        className={`tab-btn ${isActive ? 'is-active' : ''}`}
                        onClick={() => onSelectTab(t.id)}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <span className="tab-btn-icon">{t.icon}</span>
                        <span>{t.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}

          <HangingCandyCane />

          <button type="button" className="btn-signout" onClick={onSignOut}>
            <LogOutIcon size={15} />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      {inGame && (
        <nav className="mobile-tabbar" aria-label="Mobile game navigation">
          {GAME_TABS.map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`mobile-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectTab(t.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="mobile-tab-icon">{t.icon}</span>
                <span className="mobile-tab-label">{t.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
