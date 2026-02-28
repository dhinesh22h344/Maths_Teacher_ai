import { useRef } from "react";

const MATH_BUTTONS: { label: string; insert: string; title: string }[] = [
  { label: "x²", insert: "^2", title: "Square (x^2)" },
  { label: "xⁿ", insert: "^", title: "Exponent" },
  { label: "√", insert: "sqrt()", title: "Square root" },
  { label: "∫", insert: "∫", title: "Integral" },
  { label: "π", insert: "π", title: "Pi" },
  { label: "½", insert: "1/2", title: "Fraction 1/2" },
  { label: "×", insert: "×", title: "Multiply" },
  { label: "÷", insert: "÷", title: "Divide" },
  { label: "≤", insert: "≤", title: "Less or equal" },
  { label: "≥", insert: "≥", title: "Greater or equal" },
  { label: "≠", insert: "≠", title: "Not equal" },
  { label: "∞", insert: "∞", title: "Infinity" },
];

const MATH_TEMPLATES: { label: string; insert: string; title: string }[] = [
  { label: "Quadratic", insert: "x^2 + bx + c = 0", title: "Quadratic equation" },
  { label: "Linear", insert: "ax + b = 0", title: "Linear equation" },
  { label: "Integral", insert: "∫ x dx", title: "Integral" },
  { label: "Derivative", insert: "d/dx (x^2)", title: "Derivative" },
  { label: "Fraction", insert: "(a+b)/(c+d)", title: "Fraction" },
  { label: "Pythagoras", insert: "a^2 + b^2 = c^2", title: "Pythagorean theorem" },
  { label: "Quadratic formula", insert: "x = (-b ± sqrt(b^2-4ac))/(2a)", title: "Quadratic formula" },
];

type MathInputProps = {
  value: string;
  onChange: (v: string) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  onSubmit: () => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  showSubmit?: boolean;
};

export function MathInput({
  value,
  onChange,
  onKeyDown,
  onSubmit,
  disabled,
  placeholder,
  className = "",
  inputClassName = "",
  showSubmit = true,
}: MathInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const insertAtCursor = (text: string) => {
    const input = inputRef.current;
    if (!input) {
      onChange(value + text);
      return;
    }
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const newValue = before + text + after;
    onChange(newValue);
    requestAnimationFrame(() => {
      input.focus();
      const pos = start + text.length;
      input.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <div className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className={`input-3d flex-1 px-4 py-3 rounded-xl text-white placeholder-slate-500 font-mono text-base ${inputClassName}`}
        />
        {showSubmit && (
          <button
            onClick={onSubmit}
            disabled={disabled || !value.trim()}
            className="btn-3d px-6 py-3 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Send
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5 items-center">
        <span className="text-xs text-slate-500 mr-1">Symbols:</span>
        {MATH_BUTTONS.map((b) => (
          <button
            key={b.label}
            type="button"
            title={b.title}
            onClick={() => insertAtCursor(b.insert)}
            disabled={disabled}
            className="px-2.5 py-1.5 rounded-lg bg-slate-700/80 text-slate-300 hover:bg-teal-900/50 hover:text-teal-400 border border-slate-600 hover:border-teal-600/50 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {b.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5 items-center">
        <span className="text-xs text-slate-500 mr-1">Templates:</span>
        {MATH_TEMPLATES.map((b) => (
          <button
            key={b.label}
            type="button"
            title={b.title}
            onClick={() => insertAtCursor(b.insert)}
            disabled={disabled}
            className="px-2.5 py-1 rounded-lg bg-slate-600/60 text-slate-300 hover:bg-teal-900/40 hover:text-teal-400 border border-slate-600/80 hover:border-teal-600/50 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {b.label}
          </button>
        ))}
        <span className="text-xs text-slate-500 ml-2">
          Tip: x^2, 1/2, sqrt(x), or $LaTeX$
        </span>
      </div>
    </div>
  );
}
