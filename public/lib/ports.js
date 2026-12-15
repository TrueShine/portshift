// Arrival order doubles as the route through a complete voyage.
export const ports = [
  { id: 'pus', name: '부산항', city: 'Busan', country: '대한민국', flag: 'KR', level: 1, count: 4, speed: 0.93, color: 'red', cargo: ['fish', 'glass', 'fruit', 'clothes'] },
  { id: 'ptk', name: '평택항', city: 'Pyeongtaek', country: '대한민국', flag: 'KR', level: 1, count: 5, speed: 1.10, color: 'green', cargo: ['car', 'gear', 'glass', 'screen'] },
  { id: 'inc', name: '인천항', city: 'Incheon', country: '대한민국', flag: 'KR', level: 2, count: 6, speed: 1.16, color: 'gold', cargo: ['screen', 'fruit', 'fish', 'clothes', 'gear', 'glass'] },
  { id: 'yok', name: '요코하마항', city: 'Yokohama', country: '일본', flag: 'JP', level: 2, count: 7, speed: 1.27, color: 'red', cargo: ['car', 'fish', 'gear', 'screen', 'glass', 'fruit'] },
  { id: 'sin', name: '싱가포르항', city: 'Singapore', country: '싱가포르', flag: 'SG', level: 3, count: 8, speed: 1.37, color: 'gold', cargo: ['fruit', 'screen', 'clothes', 'fish', 'gear', 'glass', 'car'] },
  { id: 'rtm', name: '로테르담항', city: 'Rotterdam', country: '네덜란드', flag: 'NL', level: 3, count: 9, speed: 1.49, color: 'red', cargo: ['gear', 'glass', 'car', 'fruit', 'fish', 'screen', 'clothes'] },
];

export const levels = ['', '쉬움', '보통', '어려움'];
export const modeLabels = {shift: '항구 미션', yard: '3D 야적장', pack: '화물 적재', crane: '컨테이너 쌓기'};
export const code = port => port.flag + port.id.toUpperCase();
export const modeId = (port, mode) => port.id + '-' + mode;
export const portAt = index => ports[(index + ports.length) % ports.length];

// Time breaks ties. Careful play can get full marks without racing a countdown.
export function packingScore(extras, hints) {
  return Math.max(300, 1000 - 50 * extras - 100 * hints);
}

export function rating(score) {
  return score >= 900 ? 3 : score >= 700 ? 2 : 1;
}

export function bestOf(old, result) {
  if (!old || result.score > old.score || (result.score === old.score && result.seconds < old.seconds)) return result;
  return old;
}
