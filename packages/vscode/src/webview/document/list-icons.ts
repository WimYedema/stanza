/**
 * The icons of the list buttons in the top bar (ADR 0203): three lines with dots or numbers before
 * them, and lines with an arrow to the left or right. They are drawn in the colour of the text.
 */
export type ListIcon = 'bulleted' | 'numbered' | 'outdent' | 'indent';

const LINES = 'M6 3.5h8M6 8h8M6 12.5h8';
const INDENTED = 'M2 3h12M8 6.4h6M8 9.6h6M2 13h12';
const PATHS: Readonly<Record<ListIcon, string>> = {
  bulleted: LINES,
  numbered: LINES,
  outdent: `${INDENTED}M5 6L2.6 8 5 10`,
  indent: `${INDENTED}M2.6 6L5 8 2.6 10`,
};

function part(name: string, attributes: Readonly<Record<string, string>>): SVGElement {
  const made = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
  return made;
}

export function listIcon(icon: ListIcon): SVGElement {
  const svg = part('svg', {
    width: '16',
    height: '16',
    viewBox: '0 0 16 16',
    'aria-hidden': 'true',
  });
  svg.append(
    part('path', {
      d: PATHS[icon],
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.3',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
  );
  if (icon === 'bulleted') {
    for (const y of ['3.5', '8', '12.5']) {
      svg.append(part('circle', { cx: '2.6', cy: y, r: '1.2', fill: 'currentColor' }));
    }
  }
  if (icon === 'numbered') {
    for (const [index, y] of ['5.4', '10', '14.6'].entries()) {
      const number = part('text', {
        x: '1',
        y,
        fill: 'currentColor',
        'font-size': '5.6',
        'font-weight': '700',
      });
      number.textContent = String(index + 1);
      svg.append(number);
    }
  }
  return svg;
}
