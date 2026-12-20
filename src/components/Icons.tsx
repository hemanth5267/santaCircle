import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & {
  size?: number;
};

function baseProps(size = 20, props: IconProps) {
  const { width, height, ...rest } = props;
  return {
    width: width ?? size,
    height: height ?? size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    ...rest,
  };
}

export function GiftIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <rect x="3" y="8" width="18" height="4" rx="1.2" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
      <path d="M12 8v13" />
      <path d="M12 8H8.5a2.5 2.5 0 1 1 0-5C11 3 12 8 12 8Z" />
      <path d="M12 8h3.5a2.5 2.5 0 1 0 0-5C13 3 12 8 12 8Z" />
    </svg>
  );
}

export function SparkleIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
      <path d="M19 3v3" />
      <path d="M20.5 4.5h-3" />
    </svg>
  );
}

export function StarIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)} fill="currentColor" stroke="none">
      <path d="M12 1.5l2.35 6.85L21.5 10l-7.15 1.65L12 18.5l-2.35-6.85L2.5 10l7.15-1.65L12 1.5Z" />
    </svg>
  );
}

export function LockIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <rect x="4" y="11" width="16" height="10" rx="2.2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export function LockGiftIcon({ size = 56, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, { strokeWidth: 1.5, ...props })}>
      <rect x="5" y="10" width="14" height="10" rx="2.2" />
      <path d="M12 10v10" />
      <path d="M5 14h14" />
      <path d="M8.5 10V7.2a3.5 3.5 0 0 1 7 0V10" />
      <circle cx="12" cy="14" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function PinIcon({ size = 14, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
      <circle cx="12" cy="11" r="2.2" />
    </svg>
  );
}

export function CheckIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

export function CopyIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function RefreshIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}

export function EditIcon({ size = 17, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
    </svg>
  );
}

export function TrashIcon({ size = 17, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export function AlertIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7.5v5.5" />
      <circle cx="12" cy="16.2" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ExternalLinkIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M14 5h5v5" />
      <path d="M10 14L19 5" />
      <path d="M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
    </svg>
  );
}

export function UsersIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function HeartWishIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M9 12h6" />
      <path d="M9 16h4" />
    </svg>
  );
}

export function GamepadIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M12 2l2.2 4.6L19 7.3l-3.5 3.4.8 4.8L12 13.2l-4.3 2.3.8-4.8L5 7.3l4.8-.7L12 2Z" />
      <path d="M5 20h14" />
    </svg>
  );
}

export function PlusIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

export function ShieldCheckIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M12 3l7 3v5c0 4.6-2.9 8.7-7 10-4.1-1.3-7-5.4-7-10V6l7-3Z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function CloseIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </svg>
  );
}

export function LogOutIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

export function SantaSleighIcon({
  size = 44,
  className,
  ...props
}: SVGProps<SVGSVGElement> & { size?: number }) {
  const height = Math.round(size * 0.52);
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 68 36"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {/* Air swooshes / stardust trail */}
      <path
        d="M2 27.5c6 1.5 12 1.2 17-0.5M4 32c5.5 1 11 0.6 15.5-0.8"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="9" cy="11" r="1.1" fill="#FFFFFF" fillOpacity="0.85" />
      <circle cx="31" cy="5" r="1" fill="#FF6B7A" />

      {/* Sleigh runners & body */}
      <path
        d="M8 25c5.5 3.2 18 3.2 24.5-0.6 1.6-0.9 2.4-2.5 1.5-4"
        stroke="#FFFFFF"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M11 19.5c2.2 4.6 12.2 5.4 18 2.2l3.4-5.4H21.2c-2 2.9-5.8 3.6-10.2 3.2Z"
        fill="#C81E2F"
        stroke="#FFFFFF"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Santa in sleigh */}
      <circle cx="19.5" cy="12" r="2.6" fill="#FFFFFF" />
      <path d="M16.4 11c1.1-2.8 5-3.2 6.5-1l-3.8 1h-2.7Z" fill="#FF5A6B" />
      <circle cx="23.2" cy="10" r="1" fill="#FFFFFF" />
      <path
        d="M16 16.5c1-2.6 6-2.6 7.2 0"
        fill="#C81E2F"
        stroke="#FFFFFF"
        strokeWidth="1.2"
      />

      {/* Reins */}
      <path
        d="M29 16.6c7.5-1.5 15.5-4.4 23-6.4"
        stroke="#FFFFFF"
        strokeOpacity="0.6"
        strokeWidth="1"
      />

      {/* Rear leaping reindeer */}
      <ellipse cx="42" cy="14.8" rx="4.6" ry="2.2" transform="rotate(-12 42 14.8)" fill="#FFFFFF" fillOpacity="0.82" />
      <path d="M45.5 13.4l2.8-3 1.7.8-1.5 3.1" fill="#FFFFFF" fillOpacity="0.85" />
      <path d="M38.8 16.6l-2.4 3.6M43.2 16.6l1.8 3.8" stroke="#FFFFFF" strokeOpacity="0.82" strokeWidth="1.3" strokeLinecap="round" />

      {/* Lead leaping reindeer (with red nose + antlers) */}
      <ellipse cx="54.5" cy="12" rx="5.2" ry="2.4" transform="rotate(-14 54.5 12)" fill="#FFFFFF" />
      <path d="M58.4 10.5l3.2-3.4 2 .9-1.8 3.4" fill="#FFFFFF" />
      <circle cx="64.2" cy="7.8" r="1.2" fill="#FF4D5E" />
      <path
        d="M60.8 6.8c-.6-2.4-2.5-3.4-4-3M61.6 6.6c.8-2.4 2.7-3.2 4.1-2.6"
        stroke="#FFFFFF"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path d="M50.8 14l-2.8 4.2M56 14l2.2 4.4" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function EyeIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </svg>
  );
}
