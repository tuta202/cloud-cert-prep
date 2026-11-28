type P = { className?: string };
const svg = (path: React.ReactNode, { className }: P) => (
  <svg
    viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}
  >
    {path}
  </svg>
);

export const IconDashboard = (p: P) => svg(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>, p);
export const IconBook = (p: P) => svg(<><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5M9 7h6" /></>, p);
export const IconNote = (p: P) => svg(<><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>, p);
export const IconMenu = (p: P) => svg(<path d="M4 7h16M4 12h16M4 17h16" />, p);
export const IconClose = (p: P) => svg(<path d="M6 6l12 12M18 6L6 18" />, p);
export const IconSignOut = (p: P) => svg(<><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M16 8l4 4-4 4M20 12H9" /></>, p);
export const IconChevronRight = (p: P) => svg(<path d="M9 6l6 6-6 6" />, p);
export const IconChevronLeft = (p: P) => svg(<path d="M15 6l-6 6 6 6" />, p);
export const IconCheck = (p: P) => svg(<path d="M5 12.5l4.5 4.5L19 7.5" />, p);
export const IconX = (p: P) => svg(<path d="M6 6l12 12M18 6L6 18" />, p);
export const IconBookmark = ({ filled, ...p }: P & { filled?: boolean }) =>
  svg(<path d="M6 3h12v18l-6-4.5L6 21z" fill={filled ? "currentColor" : "none"} />, p);
export const IconFlag = ({ filled, ...p }: P & { filled?: boolean }) =>
  svg(<><path d="M5 21V4" /><path d="M5 4h12l-2 4 2 4H5" fill={filled ? "currentColor" : "none"} /></>, p);
export const IconGrid = (p: P) => svg(<><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>, p);
export const IconClock = (p: P) => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, p);
export const IconArrowRight = (p: P) => svg(<path d="M5 12h14M13 6l6 6-6 6" />, p);
export const IconArrowLeft = (p: P) => svg(<path d="M19 12H5M11 6l-6 6 6 6" />, p);
export const IconSearch = (p: P) => svg(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>, p);
export const IconArrowUpRight = (p: P) => svg(<path d="M7 17L17 7M8 7h9v9" />, p);
export const IconCap = (p: P) => svg(<><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" /></>, p);
export const IconPlay = (p: P) => svg(<path d="M8 5l11 7-11 7z" />, p);
export const IconTarget = (p: P) => svg(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>, p);
export const IconCloud = (p: P) => svg(<path d="M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9.5a4.2 4.2 0 0 1-.5 8.5z" />, p);
export const IconChevronDown = (p: P) => svg(<path d="M6 9l6 6 6-6" />, p);
export const IconMinus = (p: P) => svg(<path d="M5 12h14" />, p);
export const IconPlus = (p: P) => svg(<path d="M12 5v14M5 12h14" />, p);
