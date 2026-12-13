function Svg({ children, size = 18, className }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

export function BrandMark({ size = 22 }) {
  return (
    <Svg size={size}>
      <path d="M4 7.5 12 4l8 3.5-8 3.5L4 7.5Z" />
      <path d="M7 10.5v5.2c0 1.4 2.2 2.8 5 2.8s5-1.4 5-2.8v-5.2" />
      <path d="M20 8v6" />
    </Svg>
  );
}

export function DashboardIcon() {
  return (
    <Svg>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </Svg>
  );
}

export function RecordsIcon() {
  return (
    <Svg>
      <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
      <path d="M14 3v5h5" />
      <path d="M9.5 13h5" />
      <path d="M9.5 17h5" />
    </Svg>
  );
}

export function CoursesIcon() {
  return (
    <Svg>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
      <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" />
    </Svg>
  );
}

export function RequestsIcon() {
  return (
    <Svg>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M8 9h8" />
      <path d="M8 13h5" />
      <path d="M8 17h3" />
    </Svg>
  );
}

export function BellIcon() {
  return (
    <Svg>
      <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5" />
      <path d="M10.3 20a1.9 1.9 0 0 0 3.4 0" />
    </Svg>
  );
}

export function CommunityChatIcon() {
  return (
    <Svg>
      <path d="M5.5 8H14a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2H9l-3.5 3v-3a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z" />
      <path d="M8.5 8V6.2A2.2 2.2 0 0 1 10.7 4h7.6a2.2 2.2 0 0 1 2.2 2.2v4.6a2.2 2.2 0 0 1-1.5 2.1l.7 2.6-2.8-2.5H16" />
    </Svg>
  );
}

export function UserProfileIcon() {
  return (
    <Svg>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c.8-3.2 3.5-5 7-5s6.2 1.8 7 5" />
    </Svg>
  );
}

export function GradeIcon() {
  return (
    <Svg>
      <path d="M4 19h16" />
      <path d="M7 15v-4" />
      <path d="M12 15V7" />
      <path d="M17 15v-6" />
    </Svg>
  );
}

export function ShieldIcon() {
  return (
    <Svg>
      <path d="M12 3 5 6v5.5c0 4.6 3 8.2 7 9.5 4-1.3 7-4.9 7-9.5V6l-7-3Z" />
      <path d="m9.5 12 1.8 1.8L15 10" />
    </Svg>
  );
}

export function SignOutIcon() {
  return (
    <Svg>
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H3" />
      <path d="M15 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
    </Svg>
  );
}

export function MenuIcon() {
  return (
    <Svg size={20}>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </Svg>
  );
}

export function CloseIcon() {
  return (
    <Svg size={20}>
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </Svg>
  );
}

export function RefreshIcon() {
  return (
    <Svg size={16}>
      <path d="M20 6v5h-5" />
      <path d="M4 18v-5h5" />
      <path d="M6.5 9A7 7 0 0 1 18.8 7.4L20 11" />
      <path d="M17.5 15A7 7 0 0 1 5.2 16.6L4 13" />
    </Svg>
  );
}

export function CheckCircleIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 12 2 2 4-4" />
    </Svg>
  );
}

export function ClockIcon() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 1.8" />
    </Svg>
  );
}

export function CalendarIcon() {
  return (
    <Svg size={16}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4" />
      <path d="M8 3v4" />
      <path d="M3 10h18" />
    </Svg>
  );
}

export function CampusBannerIllustration() {
  return (
    <svg
      className="hero-banner__art"
      viewBox="0 0 220 144"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="152" cy="72" r="56" fill="#E0F2FE" />
      <circle cx="96" cy="52" r="34" fill="#EDE9FE" />
      <circle cx="176" cy="108" r="22" fill="#FEF0D5" />
      <rect x="52" y="42" width="116" height="74" rx="12" fill="#FFFFFF" stroke="#C7D7EC" strokeWidth="1.5" />
      <rect x="64" y="54" width="54" height="8" rx="4" fill="#0F1E36" />
      <rect x="64" y="68" width="88" height="6" rx="3" fill="#CBD5E1" />
      <rect x="64" y="79" width="70" height="6" rx="3" fill="#E2E8F0" />
      <rect x="64" y="94" width="38" height="12" rx="6" fill="#DCFCE7" stroke="#86EFAC" strokeWidth="1" />
      <rect x="108" y="94" width="46" height="12" rx="6" fill="#EDE9FE" stroke="#C4B5FD" strokeWidth="1" />
      <g transform="translate(132 22)">
        <rect width="48" height="36" rx="10" fill="#0F1E36" />
        <path d="M14 17 24 12.5 34 17 24 21.5 14 17Z" stroke="#FFFFFF" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M18 19.5v4.8c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4v-4.8" stroke="#93C5FD" strokeWidth="1.7" strokeLinecap="round" />
      </g>
    </svg>
  );
}
