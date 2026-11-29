import { Button, Icon, Navbar, NavbarGroup, NavbarHeading } from "@blueprintjs/core";

interface NavigationProps {
  theme: "solarized" | "slate";
  onThemeToggle: () => void;
  onLogout: () => void;
}

function ThemeIcon({ theme }: Pick<NavigationProps, "theme">) {
  if (theme === "solarized") {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="8" cy="8" r="3" />
        <path d="M8 1.5v1.25M8 13.25v1.25M1.5 8h1.25M13.25 8h1.25M3.4 3.4l.9.9M11.7 11.7l.9.9M12.6 3.4l-.9.9M4.3 11.7l-.9.9" />
      </svg>
    );
  }

  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M13.5 10.2A5.75 5.75 0 0 1 5.8 2.5a5.75 5.75 0 1 0 7.7 7.7Z" />
    </svg>
  );
}

export default function Navigation({ theme, onThemeToggle, onLogout }: NavigationProps) {
  return (
    <Navbar className="app-navbar">
      <NavbarGroup className="app-navbar-brand">
        <span className="app-navbar-brand-mark" aria-hidden="true">
          <Icon icon="search" size={13} />
        </span>
        <NavbarHeading className="app-navbar-heading">
          Clinical Search v1.1.0
        </NavbarHeading>
      </NavbarGroup>
      <NavbarGroup align="right" className="app-navbar-actions">
        <Button
          className="app-navbar-icon-button"
          minimal
          small
          aria-pressed={theme === "slate"}
          aria-label={theme === "solarized" ? "Switch to the Slate Gray theme" : "Switch to the Solarized Light theme"}
          icon={<ThemeIcon theme={theme} />}
          title={theme === "solarized" ? "Switch to the Slate Gray theme" : "Switch to the Solarized Light theme"}
          onClick={onThemeToggle}
        />
        <Button
          className="app-navbar-icon-button"
          minimal
          small
          icon="log-out"
          aria-label="Sign out"
          onClick={onLogout}
          title="Sign out"
        />
      </NavbarGroup>
    </Navbar>
  );
}
