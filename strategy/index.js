const SYMBOLS=['CBBTC','FARTCOIN','JITOSOL','POPCAT','RAY','SOL','WETH','WIF'];
const GRID=1000000;
const tz=(w)=>{const q=Math.trunc(w*GRID);return q===0?0:q/GRID;};

const W168=1,W336=2,REB_H=168,BAND=0.0;
export function createStrategy() {
 const closes = new Map(SYMBOLS.map(s => [s, []]));
 let book = {}; let lastReb = -1e15;
 const lret = (h, n) => { if (h.length <= n) return null; return Math.log(h[h.length-1] / h[h.length-1-n]); };
 const dem = (win) => {
   const rets = {}; let tot = 0, n = 0;
   for (const s of SYMBOLS) { const r = lret(closes.get(s), win); if (r !== null) { rets[s] = r; tot += r; n++; } }
   if (n < 2) return null;
   const c = tot / n; const out = {};
   for (const s in rets) out[s] = rets[s] - c;
   return out;
 };
 return { onBar(hour) {
  for (const s of SYMBOLS) { const b = hour.bars[s]; if (!b) continue; const h = closes.get(s); h.push(b.c); if (h.length > 400) h.shift(); }
  const t = hour.t;
  if (t - lastReb >= REB_H * 3600000) {
   const sc = {}; for (const s of SYMBOLS) sc[s] = 0;
   const d168 = dem(168), d336 = dem(336);
   if (d168) for (const s in d168) sc[s] += W168 * d168[s];
   if (d336) for (const s in d336) sc[s] += W336 * d336[s];
   let g = 0; for (const k in sc) g += Math.abs(sc[k]);
   if (g > 0) {
     const nb = {}; for (const k in sc) { const w = tz(sc[k]/g); if (w) nb[k] = w; }
     let diff = 0; for (const k of SYMBOLS) diff += Math.abs((nb[k]||0) - (book[k]||0));
     if (diff >= BAND || Object.keys(book).length === 0) { book = nb; lastReb = t; }
   }
  }
  return { ...book };
 } };
}
