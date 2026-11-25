// What a Malaysian car pays to be driven in Singapore on a day: the Vehicle
// Entry Permit (VEP) and the road charge (ERP), both taken from the Autopass
// card on the way out. A car registered in Malaysia has no Singapore unit to
// pay ERP gantry by gantry, so it pays ERP as a flat fee for the day.
//
// LTA (OneMotoring, November 2026; news release of February 2026):
// - Until 31 December 2026: VEP S$35 a day on weekdays; free on weekends and
//   Singapore public holidays, for the first 10 chargeable days each year, and
//   entering from 5 pm and leaving by 2 am (from noon in the June and December
//   school holidays). ERP S$5 a day for a car with no unit.
// - From 1 January 2027: VEP S$50 a day on weekdays (not weekends or public
//   holidays), with no free days or hours. ERP S$10 for each ERP day (not
//   Sundays or public holidays) for a car with no OBU.
// The Autopass card: applied for at least two weeks before, activated online,
// topped up beforehand (to S$500; no machines at the checkpoints).

export const FROM_2027 = new Date(2027, 0, 1).getTime();

// The charges for a day in Singapore, entering at `at`: { vep, erp, rules,
// eveningFree }. Public holidays aren't known here: said, not counted.
export function sgCharges(at) {
  const d = new Date(at);
  const day = d.getDay();
  const weekend = day === 0 || day === 6;
  if (at < FROM_2027) {
    const evening = d.getHours() >= 17;
    return { rules: 2026, vep: weekend ? 0 : 35, erp: 5, eveningFree: !weekend && evening };
  }
  return { rules: 2027, vep: weekend ? 0 : 50, erp: day === 0 ? 0 : 10, eveningFree: false };
}

export const sgTotal = (c) => c.vep + c.erp - (c.eveningFree ? c.vep : 0);
