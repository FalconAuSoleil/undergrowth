export const Grass = () => (
  <svg viewBox="0 0 22 22" aria-hidden><path d="M11 21C10 14 7 9 3 6c5 2 8 6 8.600 11C12 10 13 5 12 1c3 5 3 11 1.400 16C15 13 17 10 20 9c-3 3-5 7-6 12z" fill="#6f7a1f" /></svg>
);
export const Tile = () => (
  <svg viewBox="0 0 22 22" aria-hidden><path d="M2 16h18v4H2z" fill="#17181a" /><path d="M2 16V8h1.500v8zM5.100 16V8h1.500v8zM8.200 16V8h1.500v8zM11.300 16V8h1.500v8zM14.400 16V8h1.500v8zM17.500 16V8H19v8z" fill="#05b863" /></svg>
);
export const Daisy = () => (
  <svg viewBox="0 0 22 22" aria-hidden>{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <ellipse key={a} cx="11" cy="5" rx="2.300" ry="4.300" fill="#fffdf6" stroke="#1f231230" strokeWidth=".6" transform={`rotate(${a} 11 11)`} />)}<circle cx="11" cy="11" r="3" fill="#f5a20a" /></svg>
);
