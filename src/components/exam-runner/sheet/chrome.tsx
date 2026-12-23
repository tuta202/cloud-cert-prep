/** The window around the grid: title bar and ribbon. Only the close button does anything; the rest is there to look right. */

const PATHS = {
  save: "M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-6h8v6",
  undo: "M9 6L5 10l4 4M5 10h9a5 5 0 0 1 0 10h-3",
  redo: "M15 6l4 4-4 4M19 10h-9a5 5 0 0 0 0 10h3",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4",
  paste: "M8 5H5v16h14V5h-3M9 3h6v4H9z",
  cut: "M6 18a2.5 2.5 0 1 0 0-.1M18 18a2.5 2.5 0 1 0 0-.1M8 16L18 4M16 16L6 4",
  copy: "M9 9h11v11H9zM15 9V4H4v11h5",
  brush: "M5 4h14v5H5zM12 9v4M9 13h6v7H9z",
  fill: "M5 12l7-7 7 7-7 7zM5 12h14M20 17v3",
  border: "M4 4h16v16H4zM12 4v16M4 12h16",
  left: "M4 6h16M4 10h10M4 14h16M4 18h10",
  center: "M4 6h16M7 10h10M4 14h16M7 18h10",
  right: "M4 6h16M10 10h10M4 14h16M10 18h10",
  wrap: "M4 6h16M4 12h12a3 3 0 0 1 0 6h-4M14 16l-2 2 2 2M4 18h4",
  merge: "M4 5h16v14H4zM8 12h8M10 10l-2 2 2 2M14 10l2 2-2 2",
  cond: "M4 4h16v16H4zM4 9h16M4 15h16M10 4v16",
  table: "M4 5h16v14H4zM4 10h16M10 10v9M15 10v9",
  styles: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  insert: "M4 4h16v6H4zM12 14v7M8.5 17.5h7",
  remove: "M4 4h16v6H4zM9 15l6 6M15 15l-6 6",
  format: "M4 8h16v12H4zM4 8V4h16v4M9 14h6",
  sigma: "M17 5H7l6 7-6 7h10",
  sort: "M7 4v16M4 17l3 3 3-3M14 6h6M14 11h5M14 16h3",
  analyze: "M5 20V10M10 20V4M15 20v-8M20 20V7",
} as const;

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

export function TitleBar({ onClose }: { onClose: () => void }) {
  return (
    <div className="xl-title">
      <span className="xl-waffle" aria-hidden>
        {Array.from({ length: 9 }, (_, i) => (
          <i key={i} />
        ))}
      </span>
      <span aria-hidden>AutoSave</span>
      <span className="xl-toggle" aria-hidden />
      <Icon name="save" />
      <Icon name="undo" />
      <Icon name="redo" />
      <span>Book1 - Saved</span>
      <span className="xl-search" aria-hidden>
        <Icon name="search" size={14} /> Search (Alt + Q)
      </span>
      <span className="xl-avatar" aria-hidden>
        TT
      </span>
      <span className="xl-window">
        <span aria-hidden>─</span>
        <span aria-hidden>☐</span>
        <button type="button" onClick={onClose} title="Close (Ctrl+`)" aria-label="Leave the sheet view">
          ✕
        </button>
      </span>
    </div>
  );
}

const TABS = ["File", "Home", "Insert", "Page Layout", "Formulas", "Data", "Review", "View", "Automate", "Help"];

const Ic = ({ children }: { children: React.ReactNode }) => <span className="xl-ic">{children}</span>;
const Big = ({ icon, label }: { icon: keyof typeof PATHS; label: string }) => (
  <span className="xl-big">
    <Icon name={icon} size={26} />
    {label} ▾
  </span>
);
function Group({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="xl-group">
      <div className="xl-row">{children}</div>
      <small>{name}</small>
    </div>
  );
}

/** `strike`: the one button of the ribbon that works, for the option the cursor is on (null when it is on none). */
export function Ribbon({ strike }: { strike: { on: boolean; toggle: () => void } | null }) {
  return (
    <div>
      <div className="xl-tabs" aria-hidden>
        {TABS.map((t) => (
          <span key={t} className={t === "Home" ? "on" : undefined}>
            {t}
          </span>
        ))}
        <span className="xl-share">Share ▾</span>
      </div>
      <div className="xl-ribbon">
        <Group name="Clipboard">
          <Big icon="paste" label="Paste" />
          <div className="xl-rows">
            <Ic><Icon name="cut" /></Ic>
            <Ic><Icon name="copy" /></Ic>
          </div>
          <Ic><Icon name="brush" /></Ic>
        </Group>
        <Group name="Font">
          <div className="xl-rows">
            <div className="xl-row">
              <span className="xl-field" style={{ width: 128 }}>Calibri <span>▾</span></span>
              <span className="xl-field" style={{ width: 52 }}>11 <span>▾</span></span>
              <Ic>A↑</Ic>
              <Ic>A↓</Ic>
            </div>
            <div className="xl-row">
              <Ic><b>B</b></Ic>
              <Ic><i>I</i></Ic>
              <Ic><u>U</u></Ic>
              <button type="button" className="xl-ic" onClick={strike?.toggle} aria-pressed={!!strike?.on} aria-label="Strikethrough" title="Strikethrough (Shift + letter)">
                <s>ab</s>
              </button>
              <Ic><Icon name="border" /></Ic>
              <Ic><Icon name="fill" /></Ic>
              <Ic><span style={{ borderBottom: "3px solid #c00000", lineHeight: 1 }}>A</span></Ic>
            </div>
          </div>
        </Group>
        <Group name="Alignment">
          <div className="xl-rows">
            <div className="xl-row">
              <Ic><Icon name="left" /></Ic>
              <Ic><Icon name="center" /></Ic>
              <Ic><Icon name="right" /></Ic>
              <Ic><Icon name="wrap" /> Wrap Text</Ic>
            </div>
            <div className="xl-row">
              <Ic><Icon name="left" /></Ic>
              <Ic><Icon name="center" /></Ic>
              <Ic><Icon name="right" /></Ic>
              <Ic><Icon name="merge" /> Merge &amp; Center ▾</Ic>
            </div>
          </div>
        </Group>
        <Group name="Number">
          <div className="xl-rows">
            <span className="xl-field" style={{ width: 128 }}>General <span>▾</span></span>
            <div className="xl-row">
              <Ic>$ ▾</Ic>
              <Ic>%</Ic>
              <Ic>,</Ic>
              <Ic>.0→</Ic>
              <Ic>←.00</Ic>
            </div>
          </div>
        </Group>
        <Group name="Styles">
          <Big icon="cond" label="Conditional" />
          <Big icon="table" label="Table" />
          <Big icon="styles" label="Styles" />
        </Group>
        <Group name="Cells">
          <Big icon="insert" label="Insert" />
          <Big icon="remove" label="Delete" />
          <Big icon="format" label="Format" />
        </Group>
        <Group name="Editing">
          <Big icon="sigma" label="AutoSum" />
          <Big icon="sort" label="Sort" />
          <Big icon="search" label="Find" />
        </Group>
        <Group name="Analysis">
          <Big icon="analyze" label="Analyze" />
        </Group>
      </div>
    </div>
  );
}
