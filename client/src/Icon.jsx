import { useState } from "react";

const EXT = "png"; // change to "svg" if your icon files are SVG

// Simple built-in icons, shown until your own file is found in client/public/icons/
const FALLBACK = {
  dashboard: <path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z" />,
  tasks: <path d="M9 6h11M9 12h11M9 18h11M3.5 6l1.5 1.5L7 5M3.5 12l1.5 1.5L7 11M3.5 18l1.5 1.5L7 17" />,
  reports: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6" />,
  logout: <path d="M10 4H4v16h6M16 8l4 4-4 4M20 12H9" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
};

export default function Icon({ name }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {FALLBACK[name]}
      </svg>
    );
  }
  return <img className="icon" src={`/icons/${name}.${EXT}`} alt="" onError={() => setFailed(true)} />;
}