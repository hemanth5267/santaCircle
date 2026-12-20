import { GiftBox } from './GiftBox';
import { Reindeer } from './Reindeer';

export type SantaSleighProps = {
  deerCount?: 3 | 4;
  className?: string;
};

export function SantaSleigh({ deerCount = 4, className = '' }: SantaSleighProps) {
  const deerList = Array.from({ length: deerCount }, (_, i) => i);

  return (
    <div className={`santa-sleigh-rig ${className}`} aria-hidden="true">
      {/* Sparkle trail */}
      <svg className="sleigh-trail" viewBox="0 0 150 70" fill="none">
        <path
          d="M6 46c36 8 78 2 130-16"
          stroke="rgba(255,255,255,0.3)"
          strokeWidth="1.8"
          strokeDasharray="4 6"
          strokeLinecap="round"
        />
        <circle cx="24" cy="48" r="2" fill="#FFFFFF" fillOpacity="0.65" />
        <circle cx="48" cy="44" r="2.6" fill="#FF6B7A" fillOpacity="0.85" />
        <circle cx="76" cy="38" r="2" fill="#F0D9A0" fillOpacity="0.9" />
        <path
          d="M104 24l2.2 5.8 5.8 2.2-5.8 2.2-2.2 5.8-2.2-5.8-5.8-2.2 5.8-2.2 2.2-5.8Z"
          fill="#FFFFFF"
          fillOpacity="0.85"
        />
        <circle cx="128" cy="27" r="2.2" fill="#FF6B7A" fillOpacity="0.85" />
      </svg>

      {/* Sleigh, Santa & Gift Bag */}
      <div className="sleigh-body-wrap">
        <div className="sleigh-cargo">
          <GiftBox variant="snow" size={24} className="sleigh-gift sleigh-gift--1" />
          <GiftBox variant="evergreen" size={22} className="sleigh-gift sleigh-gift--2" />
          <GiftBox variant="gold" size={20} className="sleigh-gift sleigh-gift--3" />
        </div>

        <svg className="sleigh-svg" width="144" height="96" viewBox="0 0 166 110" fill="none">
          {/* Gift sack */}
          <path
            d="M24 54c-4-16 8-28 24-26 14 2 22 14 20 28H24Z"
            fill="#6E4427"
            stroke="#4B2D18"
            strokeWidth="1.5"
          />
          <path d="M32 30c4 5 10 6 15 3" stroke="#F0D9A0" strokeWidth="2.5" strokeLinecap="round" />

          {/* Santa */}
          <path d="M74 58c2-18 14-24 26-22 10 2 16 10 15 24H74Z" fill="#C81E2F" />
          <path d="M84 42c-7-9-11-16-8-21" stroke="#C81E2F" strokeWidth="9" strokeLinecap="round" />
          <circle cx="75" cy="20" r="4.5" fill="#FFFFFF" />
          <circle cx="94" cy="29" r="9.5" fill="#F8D2BA" />
          <circle cx="97" cy="27.5" r="1.4" fill="#141418" />
          <circle cx="92" cy="27.5" r="1.4" fill="#141418" />
          <circle cx="98.5" cy="30.5" r="2" fill="#FF6B7A" fillOpacity="0.6" />
          <path d="M84 31c0 10 6 16 12 16 6 0 10-5 10-12-4 2-14 2-22-4Z" fill="#FFFFFF" />
          <path d="M84 24c3-12 18-14 24-4l-14 5-10-1Z" fill="#C81E2F" />
          <rect x="83" y="22" width="21" height="5" rx="2.5" fill="#FFFFFF" />
          <circle cx="109" cy="21" r="3.4" fill="#FFFFFF" />

          {/* Cranberry Sleigh + Gold/Snow Trim */}
          <path
            d="M14 56c10 22 36 30 76 28 24-1 42-12 50-30h-20c-8 12-20 15-36 14-26-1-44-8-52-18-6-6-18-3-18 6Z"
            fill="#C81E2F"
            stroke="#9B1422"
            strokeWidth="1.5"
          />
          <path
            d="M17 55c12 14 34 20 69 19 20-1 36-7 47-20"
            stroke="#F0D9A0"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M10 92c28 8 92 8 134-3 10-3 16-10 12-18"
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path d="M40 81v12M104 79v12" stroke="#F0D9A0" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      </div>

      {/* Reins */}
      <svg className="sleigh-reins" viewBox="0 0 310 70" fill="none">
        <path d="M2 46 C95 39, 195 30, 295 21" stroke="#F0D9A0" strokeOpacity="0.65" strokeWidth="1.3" />
        <path d="M2 51 C95 44, 195 36, 295 26" stroke="#FFFFFF" strokeOpacity="0.42" strokeWidth="1" />
      </svg>

      {/* Team of Reindeer */}
      <div className="reindeer-team">
        {deerList.map((idx) => {
          const isLead = idx === deerCount - 1;
          return (
            <Reindeer
              key={idx}
              size={64 + idx * 3}
              hasRedNose={isLead}
              gallopDelay={`${(idx * 0.08).toFixed(2)}s`}
              className={`team-deer team-deer--${idx + 1}`}
            />
          );
        })}
      </div>
    </div>
  );
}
