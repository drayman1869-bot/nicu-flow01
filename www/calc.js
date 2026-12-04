// Fluids, TPN, dextrose mixing and GIR — pure arithmetic, no clinical limits applied.
// Every input and output is shown to the doctor; this only does the sums.

export const STOCKS = {
  aa: [['10%', 0.10], ['6%', 0.06]],                       // amino acids, g per mL
  lip: [['20%', 0.20], ['10%', 0.10]],                     // lipid emulsion, g per mL
  na: [['NaCl 3%', 0.513], ['NaCl 5.85%', 1.0], ['NaCl 0.9%', 0.154]], // mmol Na per mL
  k: [['KCl 15%', 2.0], ['KCl 7.45%', 1.0]],               // mmol K per mL
  dHi: [['D50', 50], ['D25', 25], ['D20', 20], ['D10', 10]],
  dLo: [['D10', 10], ['D5', 5], ['Water (D0)', 0]]
};

const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;

// GIR (mg/kg/min) from dextrose %, rate (mL/h) and weight (kg)
export const quickGir = (dPct, mlh, kg) => (kg > 0 ? (dPct * mlh) / (6 * kg) : null);

/*
 p = { kg, tf (mL/kg/day), feed (mL/kg/day), feedsPerDay, feedKcal (kcal/mL),
       other (mL/day of other infusions), lipInTf (bool),
       gir (target mg/kg/min), aa (g/kg/day), lip (g/kg/day),
       na, k (mmol/kg/day), ca (mL/kg/day of Ca gluconate 10%),
       sAa, sLip (g/mL), sNa, sK (mmol/mL), dHi, dLo (%) }
*/
export function fluidCalc(p) {
  const n = v => (typeof v === 'number' && isFinite(v) ? v : 0);
  const kg = n(p.kg), warn = [], err = [];
  if (kg <= 0) return { err: ['Enter the weight.'], warn };
  if (n(p.tf) <= 0) return { err: ['Enter total fluids (mL/kg/day).'], warn };
  const tfDay = n(p.tf) * kg;
  const feedDay = n(p.feed) * kg;
  const lipVol = n(p.sLip) > 0 ? (n(p.lip) * kg) / p.sLip : 0;
  const aaVol = n(p.sAa) > 0 ? (n(p.aa) * kg) / p.sAa : 0;
  const naVol = n(p.sNa) > 0 ? (n(p.na) * kg) / p.sNa : 0;
  const kVol = n(p.sK) > 0 ? (n(p.k) * kg) / p.sK : 0;
  const caVol = n(p.ca) * kg;
  const other = n(p.other);
  const bag = tfDay - feedDay - other - (p.lipInTf ? lipVol : 0);         // aqueous PN bag, mL/day
  const dexVol = bag - aaVol - naVol - kVol - caVol;                     // room left for dextrose stocks
  if (bag <= 0) err.push('No volume left for IV fluids after feeds, other infusions' + (p.lipInTf ? ' and lipids' : '') + '.');
  else if (dexVol < 0) err.push('The additives (amino acids, electrolytes, calcium) need more volume than is left. Increase total fluids or reduce additives.');
  if (err.length) return { err, warn, tfDay, feedDay, lipVol, aaVol, naVol, kVol, caVol, bag, dexVol };

  const H = n(p.dHi), L = n(p.dLo);
  const targetG = n(p.gir) * kg * 1.44;                                   // g dextrose per day
  let hiVol, loVol;
  if (H <= L) { err.push('The high dextrose stock must be stronger than the low one.'); return { err, warn }; }
  hiVol = (100 * targetG - L * dexVol) / (H - L);
  if (hiVol < 0) { hiVol = 0; warn.push(`Even the low stock alone (D${L}) gives more than the target GIR. Choose a weaker low stock (e.g. water).`); }
  if (hiVol > dexVol) { hiVol = dexVol; warn.push(`The target GIR can’t be reached in this volume with D${H}. Use a stronger stock or more fluid.`); }
  loVol = dexVol - hiVol;
  const dexG = (H * hiVol + L * loVol) / 100;
  const gir = dexG / (kg * 1.44);
  const bagPct = (dexG * 100) / bag;
  if (bagPct > 12.5) warn.push(`Dextrose in the bag is ${r1(bagPct)}% — above 12.5%, which usually needs a central line.`);

  const kcal = {
    dex: dexG * 3.4, aa: n(p.aa) * kg * 4, lip: n(p.lip) * kg * 10, feed: feedDay * n(p.feedKcal)
  };
  kcal.total = kcal.dex + kcal.aa + kcal.lip + kcal.feed;
  const fpd = n(p.feedsPerDay) || 0;
  return {
    err, warn,
    tfDay: r1(tfDay), feedDay: r1(feedDay), perFeed: fpd ? r1(feedDay / fpd) : null, other: r1(other),
    lipVol: r1(lipVol), lipRate: r2(lipVol / 24),
    aaVol: r1(aaVol), naVol: r1(naVol), kVol: r1(kVol), caVol: r1(caVol),
    hiVol: r1(hiVol), loVol: r1(loVol), dexVol: r1(dexVol),
    bag: r1(bag), bagRate: r2(bag / 24), bagPct: r1(bagPct),
    dexG: r1(dexG), gir: r2(gir),
    kcalKg: r1(kcal.total / kg), kcalParts: { dex: r1(kcal.dex / kg), aa: r1(kcal.aa / kg), lip: r1(kcal.lip / kg), feed: r1(kcal.feed / kg) },
    ivTotalKg: r1((tfDay - feedDay) / kg)
  };
}
