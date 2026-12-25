import { X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { themes } from "../lib/themes";
import type { AppSettings, InterfaceSize, PageWidth } from "../types";
import { AppMark } from "./AppMark";
import { useDialogFocus } from "./useDialogFocus";

export type PreferencesSection = "appearance" | "reading" | "editor" | "privacy" | "about";

export type UpdateState =
  | { status: "idle" | "checking" }
  | { status: "message"; text: string }
  | { status: "available"; version: string; installing: boolean; note?: string };

type PreferencesDialogProps = {
  settings: AppSettings;
  section: PreferencesSection;
  version: string;
  update: UpdateState;
  onSectionChange: (section: PreferencesSection) => void;
  onChange: (update: Partial<AppSettings>) => void;
  onCheckForUpdates: () => void;
  onInstallUpdate: () => void;
  onOpenReleases: () => void;
  onClose: () => void;
};

const sections: Array<{ value: PreferencesSection; label: string }> = [
  { value: "appearance", label: "Appearance" },
  { value: "reading", label: "Reading" },
  { value: "editor", label: "Editor" },
  { value: "privacy", label: "Privacy" },
  { value: "about", label: "About" }
];

const pageWidths: Array<{ value: PageWidth; label: string }> = [
  { value: "narrow", label: "Narrow" },
  { value: "standard", label: "Standard" },
  { value: "wide", label: "Wide" },
  { value: "full", label: "Full" }
];

const interfaceSizes: Array<{ value: InterfaceSize; label: string }> = [
  { value: "compact", label: "Compact" },
  { value: "default", label: "Default" },
  { value: "large", label: "Large" }
];

export function PreferencesDialog(props: PreferencesDialogProps) {
  const { settings, section, onChange, onClose } = props;
  const dialogRef = useRef<HTMLDivElement>(null);
  const onKeyDown = useDialogFocus(true, dialogRef, dialogRef, onClose);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} role="presentation">
      <div aria-labelledby="settings-title" aria-modal="true" className="dialog settings-panel" onKeyDown={onKeyDown} ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="dialog-header">
          <h2 id="settings-title">Preferences</h2>
          <button aria-label="Close preferences" className="icon-button" onClick={onClose} title="Close" type="button"><X size={17} /></button>
        </header>
        <div className="settings-body">
          <nav aria-label="Preference categories" className="settings-nav">
            {sections.map(({ value, label }) => (
              <button aria-current={section === value ? "page" : undefined} key={value} onClick={() => props.onSectionChange(value)} type="button">{label}</button>
            ))}
          </nav>
          <div className="settings-content" key={section}>
            {section === "appearance" ? (
              <>
                <h3>Theme</h3>
                <ThemeGrid settings={settings} onChange={onChange} />
                <h3>Interface</h3>
                <Choice
                  detail="Size of menus, tabs, and toolbars"
                  label="Interface size"
                  onChange={(interfaceSize) => onChange({ interfaceSize })}
                  options={interfaceSizes}
                  value={settings.interfaceSize}
                />
              </>
            ) : null}
            {section === "reading" ? (
              <>
                <h3>Page</h3>
                <Choice
                  detail="How wide the text column can grow"
                  label="Page width"
                  onChange={(pageWidth) => onChange({ pageWidth })}
                  options={pageWidths}
                  value={settings.pageWidth}
                />
                <Toggle checked={settings.codeWrap} detail="Turn off to scroll long code sideways" label="Wrap long lines in code blocks" onChange={(codeWrap) => onChange({ codeWrap })} />
                <Toggle checked={settings.outlineOpen} detail="List the document's headings beside the page" label="Show outline" onChange={(outlineOpen) => onChange({ outlineOpen })} />
              </>
            ) : null}
            {section === "editor" ? (
              <>
                <h3>Source</h3>
                <Toggle checked={settings.wordWrap} detail="Turn off to scroll long lines sideways" label="Wrap long source lines" onChange={(wordWrap) => onChange({ wordWrap })} />
                <Toggle checked={settings.syncScroll} detail="Align source and reader panes" label="Sync Scroll" onChange={(syncScroll) => onChange({ syncScroll })} />
              </>
            ) : null}
            {section === "privacy" ? (
              <>
                <h3>Content</h3>
                <Toggle checked={settings.allowRemoteImages} detail="Load external images embedded in Markdown" label="Remote Images" onChange={(allowRemoteImages) => onChange({ allowRemoteImages })} />
                <p className="settings-note">
                  Raw HTML is always sanitized, diagrams always run in strict mode, and web links ask before they open your browser.
                </p>
              </>
            ) : null}
            {section === "about" ? <About {...props} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function ThemeGrid({ settings, onChange }: Pick<PreferencesDialogProps, "settings" | "onChange">) {
  return (
    <div aria-label="Theme" className="theme-grid" role="radiogroup">
      {themes.map(({ value, label, tone }) => (
        <button
          aria-checked={settings.theme === value}
          className="theme-card"
          key={value}
          onClick={() => onChange({ theme: value })}
          role="radio"
          type="button"
        >
          {/* The preview is painted from the theme's own tokens. */}
          <span aria-hidden="true" className="theme-preview" data-theme={value === "system" ? "light" : value}>
            <ThemePreviewPage />
            {value === "system" ? <span className="theme-preview is-half" data-theme="dark"><ThemePreviewPage /></span> : null}
          </span>
          <span className="theme-card-label">{label}</span>
          <span className="theme-card-tone">{tone === "auto" ? "Follows system" : tone === "light" ? "Light" : "Dark"}</span>
        </button>
      ))}
    </div>
  );
}

function ThemePreviewPage() {
  return (
    <>
      <span className="theme-preview-bar" />
      <span className="theme-preview-page"><i /><i /><i /><i /></span>
    </>
  );
}

function About({ version, update, onCheckForUpdates, onInstallUpdate, onOpenReleases }: PreferencesDialogProps) {
  const busy = update.status === "checking" || (update.status === "available" && update.installing);
  return (
    <>
      <div className="about-heading">
        <AppMark large />
        <div>
          <strong>mdview</strong>
          <span>{version.replace(/^v/, "Version ")}</span>
        </div>
      </div>
      <h3>Updates</h3>
      <div className="setting-row">
        <div>
          <span className="setting-label">Check for updates</span>
          <span aria-live="polite" className="setting-detail">
            {update.status === "checking" ? "Checking for updates..."
              : update.status === "message" ? update.text
                : update.status === "available" ? (update.installing ? `Installing ${update.version}...` : update.note ?? `Version ${update.version} is available.`)
                  : "Looks for the latest signed GitHub release"}
          </span>
        </div>
        {update.status === "available" ? (
          <button className="button is-accent" disabled={busy} onClick={onInstallUpdate} type="button">Install and restart</button>
        ) : (
          <button className="button" disabled={busy} onClick={onCheckForUpdates} type="button">Check for updates</button>
        )}
      </div>
      <div className="setting-row">
        <div>
          <span className="setting-label">Releases</span>
          <span className="setting-detail">Installers and release notes on GitHub</span>
        </div>
        <button className="button" onClick={onOpenReleases} type="button">View releases</button>
      </div>
      <p className="settings-note">MIT license. Interface type is Source Sans 3 and Source Code Pro, both under the SIL Open Font License.</p>
    </>
  );
}

function Toggle({ label, detail, checked, onChange }: { label: string; detail: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button aria-checked={checked} className="setting-row is-toggle" onClick={() => onChange(!checked)} role="switch" type="button">
      <span>
        <span className="setting-label">{label}</span>
        <span className="setting-detail">{detail}</span>
      </span>
      <span aria-hidden="true" className="switch-control"><span className="switch-thumb" /></span>
    </button>
  );
}

type ChoiceProps<T extends string> = {
  label: string;
  detail: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
};

function Choice<T extends string>({ label, detail, value, options, onChange }: ChoiceProps<T>): ReactNode {
  const id = useId();
  return (
    <div className="setting-row">
      <div>
        <span className="setting-label" id={id}>{label}</span>
        <span className="setting-detail">{detail}</span>
      </div>
      <div aria-labelledby={id} className="segmented" role="radiogroup">
        {options.map((option) => (
          <button aria-checked={value === option.value} key={option.value} onClick={() => onChange(option.value)} role="radio" type="button">{option.label}</button>
        ))}
      </div>
    </div>
  );
}
