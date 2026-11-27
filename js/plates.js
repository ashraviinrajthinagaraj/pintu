// A game for the car: spot a number plate from each state. The first letter of
// a Malaysian plate says where the car was first registered (Wikipedia,
// "Vehicle registration plates of Malaysia", CC BY-SA): W and now V for Kuala
// Lumpur, KV for Langkawi, Q then a letter for Sarawak, S then a letter for
// Sabah. Found ones are kept for the day.
export const PLATES = [
  { id: 'perlis', letters: 'R', name: 'Perlis' },
  { id: 'kedah', letters: 'K · KV', name: 'Kedah' },
  { id: 'penang', letters: 'P', name: 'Pulau Pinang' },
  { id: 'perak', letters: 'A', name: 'Perak' },
  { id: 'selangor', letters: 'B', name: 'Selangor' },
  { id: 'kl', letters: 'W · V', name: 'Kuala Lumpur' },
  { id: 'putrajaya', letters: 'F', name: 'Putrajaya' },
  { id: 'ns', letters: 'N', name: 'Negeri Sembilan' },
  { id: 'melaka', letters: 'M', name: 'Melaka' },
  { id: 'johor', letters: 'J', name: 'Johor' },
  { id: 'pahang', letters: 'C', name: 'Pahang' },
  { id: 'terengganu', letters: 'T', name: 'Terengganu' },
  { id: 'kelantan', letters: 'D', name: 'Kelantan' },
  { id: 'sabah', letters: 'S', name: 'Sabah' },
  { id: 'sarawak', letters: 'Q', name: 'Sarawak' },
  { id: 'labuan', letters: 'L', name: 'Labuan' },
];
export const PLATES_SOURCE = 'https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_Malaysia';

const today = (now) => new Date(now).toDateString();

export function platesFound(kept, now = Date.now()) {
  if (kept?.day !== today(now) || !Array.isArray(kept.found)) return [];
  return kept.found.filter((id) => PLATES.some((p) => p.id === id));
}

export function withPlate(kept, id, now = Date.now()) {
  const found = platesFound(kept, now);
  return { day: today(now), found: found.includes(id) ? found.filter((x) => x !== id) : [...found, id] };
}
