// By train over the border instead of driving.
// - Into Thailand from Kedah and Perlis: KTM's ETS to Padang Besar, then the
//   State Railway of Thailand's trains, to Hat Yai (about 45 minutes, twice a
//   day) or on to Bangkok (the Special Express, once a day in the evening).
//   Both countries' immigration is inside Padang Besar station (SRT timetable,
//   February 2026). There's no through train from Malaysia: the Bangkok–
//   Butterworth service agreed in 2025 hadn't started when this was written.
// - Into Singapore from JB: KTM's Shuttle Tebrau from JB Sentral to Woodlands,
//   about five minutes, until the RTS Link opens (see sgcost.js); it's to end
//   six months after that (Bernama, April 2026).
export const KTMB_URL = 'https://www.ktmb.com.my/';
export const SRT_URL = 'https://dticket.railway.co.th/';
export const JB_SENTRAL = { name: 'JB Sentral', lng: 103.7645, lat: 1.4628 };

// The crossings in the north-west, where the train is a real choice.
const BY_TRAIN_TH = new Set(['Bukit Kayu Hitam', 'Padang Besar', 'Wang Kelian', 'Durian Burung']);
export const trainToThailand = (crossing) => crossing?.into === 'TH' && BY_TRAIN_TH.has(crossing.border?.name);
