export interface Reference {
  key: string;
  text: string;
  note: string;
}

export const references: Reference[] = [
  {
    key: 'hillier-hanson-1984',
    text: 'Hillier, B. and Hanson, J. (1984) The Social Logic of Space. Cambridge: Cambridge University Press.',
    note: 'Justified graph, relative asymmetry (RA), real relative asymmetry (RRA) and the D-value.',
  },
  {
    key: 'hillier-hanson-graham-1987',
    text: 'Hillier, B., Hanson, J. and Graham, H. (1987) “Ideas are in things: an application of the space syntax method to discovering house genotypes”. Environment and Planning B: Planning and Design 14(4).',
    note: 'J-graphs of buildings.',
  },
  {
    key: 'hillier-1996',
    text: 'Hillier, B. (1996) Space is the Machine. Cambridge: Cambridge University Press.',
    note: 'A, B, C and D space types.',
  },
  {
    key: 'bafna-2003',
    text: 'Bafna, S. (2003) “Space syntax: a brief introduction to its logic and analytical techniques”. Environment and Behavior 35(1).',
    note: 'A primer for students.',
  },
];

export const cite = (key: string) => {
  const r = references.find((x) => x.key === key)!;
  return r.text.split(')')[0] + ')';
};
