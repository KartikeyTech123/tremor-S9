// client/src/components/PasswordInput.jsx
// A password box with an eye button that shows or hides what was typed.
// Use it like <input>, without "type". label = what the box is for, read out by screen readers.

import { useState } from 'react';

export default function PasswordInput({ label = 'Password', ...props }) {
  const [shown, setShown] = useState(false);
  const what = label.toLowerCase();
  return (
    <span className="pw-box">
      <input {...props} type={shown ? 'text' : 'password'} aria-label={label} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      {/* onMouseDown: the cursor stays in the box */}
      <button type="button" className="pw-eye" onMouseDown={(e) => e.preventDefault()} onClick={() => setShown((s) => !s)}
        aria-label={shown ? `Hide ${what}` : `Show ${what}`} title={shown ? `Hide ${what}` : `Show ${what}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </span>
  );
}
