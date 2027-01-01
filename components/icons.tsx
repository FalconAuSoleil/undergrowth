const round = (n: number, r = 0) => Array.from({ length: n }, (_, i) => (i * 360) / n + r);
export const Sunflower = () => (
  <svg viewBox="0 0 22 22" aria-hidden>{round(12).map((a) => <ellipse key={a} cx="11" cy="4.300" rx="2" ry="4.100" fill="#f7a90a" stroke="#a5610033" strokeWidth=".5" transform={`rotate(${a} 11 11)`} />)}<circle cx="11" cy="11" r="4.200" fill="#5a3212" /></svg>
);
export const Tulip = () => (
  <svg viewBox="0 0 22 22" aria-hidden><path d="M10.300 11h1.400v10h-1.400z" fill="#3f7a34" /><path d="M11 20c-4-1-5.500-4-5.500-7.500C9 13.500 11 16 11 20zM11 20c4-1 5.500-4 5.500-7.500C13 13.500 11 16 11 20z" fill="#57983f" /><path d="M5.500 2.500 8.300 5 11 1.500 13.700 5l2.800-2.500V8a5.500 5 0 0 1-11 0z" fill="#e5432b" /></svg>
);
export const Daisy = () => (
  <svg viewBox="0 0 22 22" aria-hidden>{round(8).map((a) => <ellipse key={a} cx="11" cy="5" rx="2.300" ry="4.300" fill="#fffdf6" stroke="#1f231230" strokeWidth=".6" transform={`rotate(${a} 11 11)`} />)}<circle cx="11" cy="11" r="3" fill="#f5a20a" /></svg>
);
