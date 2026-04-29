export default function BishopLogo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <g fill="#f0d9b5" stroke="#1a1a1a" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M32 10c-3.2 0-5.8 2.6-5.8 5.8 0 1.6.6 3 1.7 4-3.5 2.4-5.9 6.4-5.9 11 0 2.4.7 4.6 1.9 6.4H40.1c1.2-1.8 1.9-4 1.9-6.4 0-4.6-2.4-8.6-5.9-11 1.1-1 1.7-2.4 1.7-4C37.8 12.6 35.2 10 32 10z" />
        <path d="M22 37.5h20l-2 6.5H24l-2-6.5z" />
        <path d="M20 47h24v4H20z" />
        <path d="M18 54h28v4H18z" />
      </g>
      <path d="M29 22h6" stroke="#1a1a1a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M32 18v8" stroke="#1a1a1a" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
