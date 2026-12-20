import type { Team } from './squad';
const portraits = {
  cats: [
    [229, 312],
    [628, 295],
    [1027, 291],
    [1403, 313],
    [1809, 297],
  ],
  dogs: [
    [254, 407],
    [649, 395],
    [1024, 372],
    [1396, 411],
    [1793, 355],
  ],
};

export function setPortrait(b: HTMLElement, team: Team, i: number) {
  const key = team + i;
  if (b.dataset.portrait === key) return;
  b.dataset.portrait = key;
  const [x, y] = portraits[team][i],
    width = team === 'cats' ? 149 : 139;
  b.style.backgroundImage = 'url(assets/squad/' + (team === 'cats' ? 'cat' : 'dog') + '-armor.webp)';
  b.style.backgroundSize = 204800 / width + '% auto';
  b.style.backgroundPosition =
    ((x - width / 2) / (2048 - width)) * 100 + '% ' + ((y - width / 2) / (1143 - width)) * 100 + '%';
}
