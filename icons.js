// Shared line icons, kept inline for fast loading and consistent sizing.
const icons = {
  compass: '<circle cx="12" cy="12" r="9.5"/><path d="m16.5 7.5-3 6-6 3 3-6z"/>',
  folder:'<path d="M2.5 7V5a2 2 0 0 1 2-2h5l3 3h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V7zm1 2h18"/>',
  book:'<path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1zm0 0v14"/>',
  bookmark:'<path d="M5.5 5A2.5 2.5 0 0 1 8 2.5h8A2.5 2.5 0 0 1 18.5 5v16l-6.5-4-6.5 4z"/>',
  search:'<circle cx="10.7" cy="10.7" r="7.5"/><path d="m16.5 16.5 5 5"/>',
  sliders:'<path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  lock:'<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/>',
  plus:'<path d="M4 12h16M12 4v16"/>',
  mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6"/>',
  file:'<path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 0v6h6M8 12h7m-7 4h5"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 4q0-2-2-2H4Q2 2 2 4v9q0 2 2 2"/>',
  pencil:'<path d="m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1zm11-11 5 5"/>',
  x:'<path d="m6 6 12 12m0-12L6 18"/>',
  trash:'<path d="M3 6h18m-12 0V3h6v3M5 7l1 13q0 1 2 1h8q2 0 2-1l1-13M10 10v7m4-7v7"/>',
  globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M2.5 12h19"/>',
  clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  chart:'<path d="M4 20v-8m5 8V7m5 13V4m5 16V9" stroke-width="2.8"/>',
  code:'<path d="m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16"/>',
  cap:'<path d="M2 9 12 4l10 5-10 5zM6 12v5q6 5 12 0v-5m3-2v6"/>',
  health:'<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  translate:'<path d="M3 5h12M9 2v3m4 0q-1 7-10 12m2-9q2 4 6 6m1 7 5-12 5 12m-8-4h6"/>',
  briefcase:'<rect x="2" y="7" width="20" height="14" rx="3"/><path d="M8 7V5q0-2 2-2h4q2 0 2 2v2M2 12q10 4 20 0m-10 1v3"/>',
  pen:'<path d="m3 21 8-8m-8 8 3-16 11 3 2 10zM14 7l4-5 4 4-4 5"/><circle cx="12" cy="12" r="2.2"/>',
  map:'<path d="m2 6 6-3 8 3 6-3v15l-6 3-8-3-6 3zM8 3v15m8-12v15"/>',
  leaf:'<path d="M4 18Q-1 6 13 5q5-1 8-3 2 20-13 18M2 22l13-13"/>',
  star:'<circle cx="12" cy="12" r="6.5"/><ellipse cx="12" cy="12" rx="11.5" ry="4" transform="rotate(-30,12,12)"/>',
  chip:'<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3m14-8h3m-3 4h3m-3 4h3"/><rect x="9" y="9" width="6" height="6"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  tag:'<path d="M3 4h9l9 9-8 8-10-9z"/><circle cx="8" cy="9" r="1"/>'
};

export function icon(name, size=18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.globe}</svg>`;
}

export const fields = {
  'All': ['grid','mint'], 'Data & AI': ['chart','violet'], 'Technology': ['code','blue'],
  'Education': ['cap','orange'], 'Health & science': ['health','mint'],
  'Networking': ['globe','blue'], 'Engineering': ['chip','orange'], 'Environment': ['leaf','mint'], 'Research': ['chart','violet'],
  'Languages': ['translate','rose'], 'Business': ['briefcase','sky'], 'Design': ['pen','violet']
};
// Additional fields are available in the field selector even when no listings exist.
for (const name of ["Artificial Intelligence","Computer Science","Cybersecurity","Software Development","Data Science","Information Technology","Medicine","Medical AI","Pharmacy","Biotechnology","Bioinformatics","Biology","Nursing","Public Health","Psychology","Electrical Engineering","Mechanical Engineering","Civil Engineering","Aerospace","Chemical Engineering","Biomedical Engineering","Agriculture","Environmental Science","Water Science","Energy","Physics","Chemistry","Mathematics","Geography","Finance","Economics","Marketing","Human Resources","Law","Politics","International Relations","Sociology","Humanities","Journalism","Media","Graphic Design","UI/UX Design","Architecture","Arts","Social Work","Humanitarian Aid","Nonprofit Management","Criminology","Sports","Hospitality","Logistics","Library Science","Food Science","Animal Science","Space Science","Communications","Accessibility","Urban Development","Social Impact"]) {
  if (!fields[name]) fields[name]=['chart','blue'];
}
const emblems = {
  hot: ['map','orange'], ted: ['translate','rose'], sklearn:['code','blue'],
  mozilla:['mic','sky'], galaxy:['star','violet'], nature:['leaf','mint'],
  smithsonian:['file','orange'], owasp:['lock','blue'], kicad:['chip','blue'],
  unv:['globe','blue'], librivox:['mic','rose'], proof:['book','mint'], openmrs:['health','orange']
};
export function symbol(project) {
  const [glyph,colour] = emblems[project?.id] || fields[project?.area] || ['folder','mint'];
  if (project?.id === 'ted') return '<span aria-hidden="true" class="symbol ted">TED</span>';
  return `<span class="symbol ${colour}">${icon(glyph,26)}</span>`;
}
