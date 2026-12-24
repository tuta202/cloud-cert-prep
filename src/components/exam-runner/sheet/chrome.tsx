/** The window around the grid, laid out as a spreadsheet in the browser. Two things work: the app launcher leaves the view, and
 *  the strikethrough button crosses out an option. The rest is there to look right. No product's own logo or name. */

const PATHS = {
  shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9.8 9.5a2.2 2.2 0 1 1 3.2 2c-.7.4-1 .8-1 1.6M12 16h.01",
  cloud: "M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9.5 4.5 4.5 0 0 1 17 18z",
  search: "M13.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM8.500 15.500L4 20",
  gear: "M10.3 3h3.4l.5 2.4 1.6.9 2.3-.8 1.7 3-1.8 1.6v1.8l1.8 1.6-1.7 3-2.3-.8-1.6.9-.5 2.4h-3.4l-.5-2.4-1.6-.9-2.3.8-1.7-3L6 12.900v-1.8L4.200 9.500l1.700-3 2.3.8 1.6-.9zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  comment: "M4 5h16v11H10l-4 4v-4H4z",
  pulse: "M3 12h4l3-6 4 12 3-6h4",
  pencil: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
  people: "M9 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 20c0-7 12-7 12 0zM16 5a2.500 2.500 0 1 1 0 5M17 13c3 0 4.500 2 4.500 5h-4",
  undo: "M9 5L4 10l5 5M4 10h10a6 6 0 0 1 6 6v2",
  paste: "M8 5H6v15h12V5h-2M9 3h6v4H9z",
  brush: "M6 3h12v6H6zM6 9v3h12V9M11 12v9h2v-9",
  color: "M6 16L12 4l6 12M8 12h8",
  align: "M4 6h16M4 10h10M4 14h16M4 18h10",
  wrap: "M4 5h16M4 12h13a3.5 3.5 0 0 1 0 7h-4M15 16l-3 3 3 3M4 19h4",
  merge: "M3 5h18v14H3zM7 12h10M9 9l-3 3 3 3M15 9l3 3-3 3",
  styles: "M7 3v18M17 3v18M3 7h18M3 17h18",
  table: "M4 5h16v14H4zM4 10h16M10 10v9M15 10v9",
  sigma: "M18 6V4H6l7 8-7 8h12v-2",
  addins: "M3 2h18a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM13 13h6v6h-6z",
  chevron: "M6 9l6 6 6-6",
  keyboard: "M3 7h18v11H3zM7 11h.01M11 11h.01M15 11h.01M8 15h8",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7M12 17h.01",
  fit: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  list: "M5 7h14M5 12h14M5 17h14",
} as const;

const cross = "M8.500 4h5v4.500H18v5h-4.500V18h-5v-4.500H4v-5h4.500z";
const badged = (fill: string, mark: string) => (
  <>
    <path d={cross} stroke="#1267b4" />
    <circle cx="17.500" cy="17.500" r="5.500" fill={fill} stroke="none" />
    <path d={mark} stroke="#fff" />
  </>
);
const letter = { stroke: "none", fontFamily: '"Segoe UI", system-ui, sans-serif' };
const decimals = (top: string, arrow: string) => (
  <>
    <text x="3" y="12" fontSize="11" fill="#242424" {...letter}>{top}</text>
    <circle cx="16" cy="17" r="5.500" fill="#1267b4" stroke="none" />
    <path d={arrow} stroke="#fff" />
  </>
);

/** The icons that need more than one outline in one colour. */
const ART = {
  insert: badged("#107c41", "M14.500 17.500h6M17.500 14.500v6"),
  remove: badged("#c4262e", "M15.500 15.500l4 4M19.500 15.500l-4 4"),
  format: badged("#107c41", "M14.800 17.500l2 2 3.500-4"),
  border: (
    <>
      <path d="M4 4h16M4 4v16M20 4v16M12 4v16M4 12h16" stroke="#b4b4b4" strokeDasharray="1 3" />
      <path d="M4 20h16" />
    </>
  ),
  sort: (
    <>
      <path d="M10 5h11l-4.500 6v7l-2.500 2v-9z" />
      <text x="2" y="11" fontSize="9" fill="#1267b4" {...letter}>A</text>
      <text x="2" y="21" fontSize="9" fill="#1267b4" {...letter}>Z</text>
    </>
  ),
  tag: (
    <>
      <path d="M3 14l7-7 7 7-7 7z" fill="#9cc7ee" stroke="#424242" />
      <path d="M13.500 10.500L17 7a2.500 2.500 0 0 1 3.500 3.500L17 14" />
    </>
  ),
  decUp: decimals(".0", "M19 17h-6M15.500 14.500L13 17l2.500 2.500"),
  decDown: decimals(".00", "M13 17h6M16.500 14.500L19 17l-2.500 2.500"),
  grow: (
    <>
      <path d="M3 20L9.500 5 16 20M5.500 15h8" />
      <path d="M16 8l3-3.500L22 8" stroke="#1267b4" />
    </>
  ),
  shrink: (
    <>
      <path d="M4 20L9.500 8 15 20M6 16h7" />
      <path d="M16 5l3 3.500L22 5" stroke="#1267b4" />
    </>
  ),
  caseChange: (
    <>
      <path d="M2 20L8.500 4 15 20M4.500 14.500h8" />
      <text x="15" y="11" fontSize="11" fill="#1267b4" {...letter}>a</text>
    </>
  ),
  eraser: (
    <>
      <path d="M9 20L4 15 15 4l5 5-11 11zM9 20h11" />
      <path d="M4 15l5-5 5 5-5 5z" fill="#c566bd" stroke="#8e2f86" />
    </>
  ),
  cond: (
    <>
      <path d="M4 4h16v16H4zM4 9h16M4 15h16M10 4v16" />
      <path d="M10 4h10v5H10zM4 9h6v6H4zM10 15h6v5h-6z" fill="#d9545b" stroke="none" />
    </>
  ),
  fill: (
    <>
      <path d="M4 12l8-8 7 7-8 8zM4 12h14" />
      <path d="M20.500 14.500c1.300 2 1.800 3 0 3.300s-1.300-1.300 0-3.300z" />
    </>
  ),
  feedback: (
    <>
      <path d="M8 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM2.500 21c0-6 11-6 11 0" />
      <path d="M13 3h9v7h-4l-2.500 2.500V10H13z" />
    </>
  ),
  bold: <path d="M7 4h5.500a4 4 0 0 1 0 8H7zM7 12h6.500a4 4 0 0 1 0 8H7z" strokeWidth="2.200" />,
  italic: <path d="M11 4h7M6 20h7M14.500 4l-5 16" strokeWidth="1.200" />,
  find: <path d="M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20 20" />,
  cross: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M4 13l5 5L20 6" />,
};

export function Icon({ name, size = 20, accent }: { name: keyof typeof PATHS | keyof typeof ART; size?: number; accent?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={accent ?? "currentColor"} strokeWidth={name === "chevron" ? 1.8 : 1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {name in ART ? ART[name as keyof typeof ART] : <path d={PATHS[name as keyof typeof PATHS]} />}
    </svg>
  );
}

const Down = () => <Icon name="chevron" size={14} />;

/** A sheet of cells on two green layers, drawn here. */
const AppMark = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
    <rect x="6" y="3" width="16" height="18" rx="2" fill="#21a366" />
    <rect x="6" y="3" width="16" height="6" rx="2" fill="#33c481" />
    <rect x="2" y="7" width="12" height="12" rx="2" fill="#107c41" />
    <path d="M5 10.5h6M5 13h6M5 15.5h6M8 10.5v5" stroke="#fff" strokeWidth="1.1" />
  </svg>
);

export function TitleBar({ onClose }: { onClose: () => void }) {
  return (
    <div className="xl-title">
      <button type="button" className="xl-waffle" onClick={onClose} title="Close (Ctrl+`)" aria-label="Leave the sheet view">
        {Array.from({ length: 9 }, (_, i) => (
          <i key={i} />
        ))}
      </button>
      <AppMark />
      <span className="xl-name">Book1</span>
      <Icon name="shield" />
      <span className="xl-saved">
        <span className="xl-cloud">
          <Icon name="cloud" />
          <b>✓</b>
        </span>
        Saved
      </span>
      <span className="xl-search" aria-hidden>
        <Icon name="search" /> Search for tools, help, and more (Alt + Q)
      </span>
      <span className="xl-gear">
        <Icon name="gear" />
      </span>
      <span className="xl-avatar" aria-hidden>
        TT
      </span>
    </div>
  );
}

const TABS = ["File", "Home", "Insert", "Share", "Page Layout", "Formulas", "Data", "Review", "View", "Automate", "Help", "Draw"];

const Ic = ({ children }: { children: React.ReactNode }) => <span className="xl-ic">{children}</span>;
const Menu = ({ icon, label }: { icon: keyof typeof PATHS | "border" | "sort" | "find"; label?: string }) => (
  <span className="xl-ic">
    <Icon name={icon} />
    {label}
    <Down />
  </span>
);
const Sep = () => <span className="xl-sep" />;

/** `strike`: the one button of the toolbar that works, for the option the cursor is on (null when it is on none). */
export function Ribbon({ strike }: { strike: { on: boolean; toggle: () => void } | null }) {
  return (
    <div>
      <div className="xl-tabs" aria-hidden>
        {TABS.map((t) => (
          <span key={t} className={t === "Home" ? "on" : undefined}>
            {t}
          </span>
        ))}
        <span className="xl-pill first">
          <Icon name="comment" size={16} /> Comments
        </span>
        <span className="xl-pill">
          <Icon name="pulse" size={16} /> Catch up
        </span>
        <span className="xl-pill">
          <Icon name="pencil" size={16} /> Editing <Down />
        </span>
        <span className="xl-pill share">
          <Icon name="people" size={16} /> Share <Down />
        </span>
      </div>
      <div className="xl-ribbon">
        <div className="xl-tools">
          <span className="xl-ic off">
            <Icon name="undo" />
            <Down />
          </span>
          <Menu icon="paste" />
          <Ic><Icon name="brush" accent="#c87f0a" size={18} /></Ic>
          <Sep />
          <span className="xl-field" style={{ width: 124 }}>Calibri (Body) <Down /></span>
          <span className="xl-field" style={{ width: 52 }}>11 <Down /></span>
          <Ic><Icon name="grow" /></Ic>
          <Ic><Icon name="shrink" /></Ic>
          <Ic><Icon name="bold" size={18} /></Ic>
          <Ic><Icon name="italic" /></Ic>
          <Ic><u>U</u></Ic>
          <button type="button" className="xl-ic" onClick={strike?.toggle} aria-pressed={!!strike?.on} aria-label="Strikethrough" title="Strikethrough (Shift + letter)">
            <s>ab</s>
          </button>
          <Ic><span style={{ textDecoration: "underline double" }}>D</span></Ic>
          <Menu icon="border" />
          <span className="xl-ic">
            <span className="xl-swatch" style={{ borderColor: "#ffe600" }}><Icon name="fill" size={17} /></span>
            <Down />
          </span>
          <span className="xl-ic">
            <span className="xl-swatch" style={{ borderColor: "#e00000" }}><Icon name="color" size={17} /></span>
            <Down />
          </span>
          <Ic><Icon name="caseChange" /></Ic>
          <Sep />
          <Menu icon="align" />
          <Ic><Icon name="wrap" accent="#1267b4" /> Wrap</Ic>
          <span className="xl-ic">
            <Icon name="merge" accent="#1267b4" /> Merge <Down />
          </span>
          <Sep />
          <span className="xl-field" style={{ width: 124 }}>General <Down /></span>
          <span className="xl-ic">$€ <Down /></span>
          <Ic><Icon name="decUp" /></Ic>
          <Ic><Icon name="decDown" /></Ic>
          <Sep />
          <span className="xl-ic"><Icon name="cond" /> Conditional Formatting <Down /></span>
          <span className="xl-ic"><Icon name="styles" accent="#1267b4" /> Cell Styles <Down /></span>
          <span className="xl-ic"><Icon name="table" accent="#1267b4" /> Format As Table <Down /></span>
          <Sep />
          <span className="xl-ic"><Icon name="insert" /> Insert <Down /></span>
          <span className="xl-ic"><Icon name="remove" /> Delete <Down /></span>
          <span className="xl-ic"><Icon name="format" /> Format <Down /></span>
          <Sep />
          <Menu icon="sigma" />
          <span className="xl-ic">
            <Icon name="eraser" />
            <Down />
          </span>
          <Menu icon="sort" />
          <Menu icon="find" />
          <Sep />
          <span className="xl-ic"><Icon name="tag" /> Sensitivity <Down /></span>
          <Sep />
          <span className="xl-ic"><Icon name="addins" accent="#c4461f" /> Add-ins <Down /></span>
          <Sep />
          <Ic><b style={{ fontSize: 20 }}>⋯</b></Ic>
          <Sep />
        </div>
        <span className="xl-collapse" aria-hidden>
          <Icon name="chevron" size={16} />
        </span>
      </div>
    </div>
  );
}
