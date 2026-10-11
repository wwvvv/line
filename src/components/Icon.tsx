interface IconProps { name: string; size?: number; className?: string }

export function Icon({ name, size = 16, className = '' }: IconProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={`icon ${className}`}><use href={`/reference/icons.svg#i-${name}`} /></svg>;
}
