import { Sun, Moon } from 'lucide-react';

export default function ThemeToggle({ theme, onToggle, showLabel = false, className = '' }) {
  const isDark = theme === 'dark';
  const label = isDark ? 'Chuyển sang giao diện sáng dịu' : 'Chuyển sang giao diện tối dịu';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={label}
      aria-pressed={isDark}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-subtle text-ink-secondary hover:bg-hover hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        showLabel ? 'px-3 py-1.5 text-xs font-medium' : 'p-2'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-warn shrink-0" />
      ) : (
        <Moon className="w-4 h-4 text-accent shrink-0" />
      )}
      {showLabel && <span>{isDark ? 'Chế độ sáng' : 'Chế độ tối'}</span>}
    </button>
  );
}
