// Campus map for the free-rooms finder. Drawn in the coordinate space of the official GUC campus map
// (guc.edu.eg/en/maps/campus_maps.aspx, 609 × 401): building outlines are that page's hotspot polygons,
// one per wing (B1–B7, C1–C7, D1–D7, A, N, G, halls H3–H5), and the grounds are traced from its image.
// Buildings with timetabled rooms are buttons whose roofs are shaded by how many of their rooms are free
// in the chosen slot; the rest are drawn for orientation only. `id` matches buildingOf() (C3.201 → C, H1 → H).
import './CampusMap.css';

const WIDTH = 609;
const HEIGHT = 401;
const FLOOR = 4; // px between window rows

// Official outlines (x,y pairs), grouped by the letter rooms start with.
const CAMPUS_BUILDINGS = [
  { id: 'N', name: 'Building N', height: 6, label: [236, 36], small: true, wings: [
    '210,31 250,22 262,28 262,43 222,52 210,46'] },
  { id: 'G', name: 'Building G', height: 6, label: [177, 55], small: true, wings: [
    '160,48 182,43 194,49 194,64 172,69 160,63'] },
  { id: 'D', name: 'Building D', height: 8, label: [372, 104], wings: [
    '270,93 327,80 326,102 304,105 304,111 285,115 270,110', // D4
    '304,105 326,102 355,100 355,119 320,128 304,123', // D2
    '327,80 355,89 355,100 326,102', // D3
    '355,89 381,89 380,120 355,120', // D1
    '381,89 410,83 426,87 426,104 417,106 397,99 380,101', // D5
    '417,106 455,96 469,100 469,117 431,127 431,110', // D7
    '380,101 397,99 431,110 431,127 415,131 380,120', // D6
  ] },
  { id: 'C', name: 'Building C', height: 11, label: [104, 150], wings: [
    '72,143 83,131 106,123 132,126 137,131 129,142 104,150 103,176 91,176 88,150', // C1
    '133,123 174,114 189,122 191,148 150,154 139,149 138,131', // C2
    '102,124 99,116 62,116 62,134 71,142 80,129', // C3
    '67,114 140,101 156,105 157,114 128,124 106,122', // C4
    '105,147 127,143 157,164 160,191 136,201 101,178', // C5
    '84,149 69,139 13,154 54,155 82,176 92,176', // C6 (library)
    '14,154 15,189 58,219 93,212 84,176 53,154', // C7
  ] },
  { id: 'A', name: 'Building A', height: 9, label: [545, 158], wings: [
    '474,137 535,123 546,120 557,122 561,128 561,141 530,144 515,149 515,158 474,161',
    '474,161 515,158 534,161 534,174 522,177 522,185 496,191 474,188',
    '561,128 562,139 587,134 606,137 606,187 548,202 535,204 521,199 522,177 534,174 534,161 515,158 515,149 530,144 561,141',
  ] },
  { id: 'B', name: 'Building B', height: 12, label: [250, 256], wings: [
    '229,277 227,247 200,238 203,223 237,220 265,220 295,240 262,250 261,277', // B1
    '273,219 328,202 353,213 353,236 314,254 298,243', // B2
    '261,252 296,243 320,256 316,318 262,280', // B3
    '390,231 416,244 416,270 316,316 315,289 320,259', // B4
    '203,226 231,219 197,194 167,205 167,230 186,242', // B5
    '228,276 228,249 198,236 168,248 151,275 153,302', // B6
    '165,251 124,216 92,228 90,252 150,302 151,274', // B7
  ] },
  // H3–H5 are the official outlines; the small blocks along the front of the hall cluster are traced.
  { id: 'H', name: 'Lecture halls', height: 6, label: [222, 330], small: true, countAt: [222, 397], wings: [
    '239,329 262,310 283,327 284,346 282,357 244,352', // H3
    '232,346 232,330 262,306 240,298 212,297 204,300 212,324 215,344', // H4
    '210,343 198,352 157,349 157,337 183,313 198,310 212,327', // H5
    '160,353 184,351 190,362 176,370 162,364',
    '182,367 198,363 203,374 192,384 180,378',
    '216,372 230,368 236,380 226,390 216,384',
    '244,358 280,359 278,374 256,381 240,370',
  ] },
];
// Other buildings, for orientation only.
const OTHER_BUILDINGS = [
  { id: 'exam-halls', name: 'Exam halls', height: 4, wings: [
    '1,82 18,79 50,88 50,94 33,98 1,88', '18,79 34,75 66,84 66,90 50,94 50,88',
    '34,75 50,71 82,81 82,87 66,90 66,84', '50,71 67,67 99,77 99,83 82,87 82,81',
    '67,67 84,63 116,73 116,79 99,83 99,77'] },
  { id: 'admission', name: 'Admission office', height: 3, wings: ['140,61 154,58 162,62 162,68 148,71 140,67'] },
  { id: 'school', name: 'School', height: 5, wings: [
    '481,91 551,75 565,79 565,91 495,107 481,103', '568,86 594,80 608,84 608,93 582,99 568,95'] },
  { id: 'industrial-park', name: 'Industrial park', height: 5, wings: [
    '462,24 480,20 490,26 490,38 472,41 462,35', '478,6 494,2 504,7 504,18 488,22 478,17',
    '494,18 512,14 522,19 522,30 504,34 494,29', '516,10 538,6 550,12 550,22 528,26 516,21'] },
];

const TREES = [
  [5, 64], [20, 61], [35, 58], [50, 55], [65, 52], [80, 49], [12, 118], [10, 130], [5, 372], [20, 376],
  [35, 379], [50, 381], [65, 384], [80, 386], [95, 388], [110, 390], [310, 5], [330, 5], [350, 6], [370, 6],
  [390, 5], [410, 6], [430, 7], [450, 6], [470, 5], [568, 22], [583, 21], [598, 22], [585, 48], [565, 50],
  [480, 90], [478, 100], [450, 146], [450, 157], [450, 168], [450, 179], [540, 210], [555, 208], [570, 205],
  [585, 202], [600, 198], [138, 197], [150, 205], [40, 255], [25, 262], [8, 320], [14, 328], [598, 64],
];
const GARDEN_DOTS = [[300, 160, '#e8a24a'], [312, 155, '#d9645a'], [325, 168, '#5d9bd5'], [338, 158, '#e8c84a'],
  [350, 168, '#d9645a'], [306, 172, '#7fb36a'], [290, 168, '#5d9bd5'], [344, 175, '#e8a24a']];
const PARKING_SIGNS = [[67, 38], [168, 19], [248, 8], [178, 100], [75, 292], [390, 312], [425, 245], [490, 220]];

const pointsOf = (wing) => wing.split(' ').map((pair) => pair.split(',').map(Number));
// Painting order: buildings whose footprint sits further down the map are nearer the viewer.
const depthOf = (building) => {
  const all = building.wings.flatMap(pointsOf);
  return Math.max(...all.map(([, y]) => y));
};

// Extrusion: the official outline is used as the roof, with walls stacked 1px at a time below it.
// Every few layers a dashed stroke is left showing along the front walls as a row of windows. Outline
// pass first, then fills, so wings that meet read as one volume.
function Volume({ building }) {
  const { wings, height } = building;
  const shape = wings.map((wing) => <polygon key={wing} points={wing} />);
  const layer = (k, className) => <g key={`${className}-${k}`} className={className}
    transform={`translate(0 ${height / 2 - k})`}>{shape}</g>;
  const levels = [];
  for (let k = 0; k < height; k += 1) levels.push(k);
  return <>
    <g className="campus-shadow" transform={`translate(4 ${height / 2 + 2})`}>{shape}</g>
    {levels.map((k) => layer(k, 'campus-wall-outline'))}
    {levels.map((k) => layer(k, k > 1 && k % FLOOR === 0 ? 'campus-wall is-floor' : 'campus-wall'))}
    {layer(height, 'campus-roof-outline')}
    {layer(height, 'campus-roof')}
  </>;
}

function Building({ building, stats, selected, onSelect }) {
  const { id, name } = building;
  if (!stats) return <g className="campus-building is-static" aria-hidden="true"><Volume building={building} /></g>;
  const tone = stats.free === 0 ? 'is-busy' : stats.free === stats.total ? 'is-free' : 'is-partly';
  function onKeyDown(event) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(id); }
  }
  return <g className={`campus-building is-active ${tone}${selected ? ' is-selected' : ''}`} role="button" tabIndex={0}
    aria-pressed={selected} aria-label={`${name}: ${stats.free} of ${stats.total} rooms free`}
    onClick={() => onSelect(id)} onKeyDown={onKeyDown}>
    <title>{`${name}: ${stats.free}/${stats.total} free`}</title>
    <Volume building={building} />
  </g>;
}

// Labels are drawn after every building so a nearer building never hides one.
function BuildingLabel({ building, stats }) {
  const { id, height, small } = building;
  const [x, y] = building.label;
  const roofY = y - height / 2;
  const active = stats ? ' is-active' : '';
  if (small) {
    const [countX, countY] = building.countAt ?? [x, y + height + 10];
    return <g aria-hidden="true">
      <text x={x} y={roofY + 4} className={`campus-building-label is-small${active}`}>{id}</text>
      {stats && <text x={countX} y={countY} className="campus-building-count is-outside">{stats.free}/{stats.total} free</text>}
    </g>;
  }
  return <g aria-hidden="true">
    <text x={x} y={roofY} className={`campus-building-label${active}`}>{id}</text>
    {stats && <text x={x} y={roofY + 14} className="campus-building-count">{stats.free}/{stats.total} free</text>}
  </g>;
}

function Tree({ x, y }) {
  return <g className="campus-tree">
    <ellipse cx={x + 2} cy={y + 2} rx="4.5" ry="2" className="campus-tree-shadow" />
    <circle cx={x} cy={y - 2} r="4" />
    <circle cx={x - 1.2} cy={y - 3.2} r="1.6" className="campus-tree-light" />
  </g>;
}

// `stats`: Map of building id → { free, total }. `selected`: building id or ''.
export function CampusMap({ stats, selected, onSelect }) {
  const placed = new Set(CAMPUS_BUILDINGS.map((building) => building.id));
  const unplaced = [...stats.keys()].filter((id) => !placed.has(id));
  const volumes = [...OTHER_BUILDINGS.map((b) => ({ ...b, minor: true })), ...CAMPUS_BUILDINGS]
    .map((building) => ({ building, depth: depthOf(building) }))
    .sort((a, b) => a.depth - b.depth)
    .map(({ building }) => building);
  return <div className="campus-map">
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label="Campus map: choose a building to see its free rooms">
      <defs>
        <clipPath id="campus-edge"><rect x="0" y="0" width={WIDTH} height={HEIGHT} rx="12" /></clipPath>
        <pattern id="campus-bays" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
          <rect width="10" height="10" className="campus-bays-bg" />
          <line x1="0" y1="0" x2="10" y2="0" className="campus-bays-line" />
        </pattern>
      </defs>
      <g clipPath="url(#campus-edge)">
        <rect className="campus-ground" x="0" y="0" width={WIDTH} height={HEIGHT} />
        {/* Car parks along the northern edge */}
        <path className="campus-parking-lot" d="M0 0 L302 0 L302 12 L262 18 L195 34 L120 48 L0 72 Z" />
        {/* Sports area: running track and fields */}
        <path className="campus-lawn" d="M300 0 L480 0 L482 60 L440 70 L380 66 L330 74 L300 70 Z" />
        <ellipse className="campus-track" cx="392" cy="40" rx="86" ry="24" />
        <ellipse className="campus-track-inner" cx="392" cy="40" rx="64" ry="13" />
        <path className="campus-lawn" d="M552 0 L609 0 L609 58 L560 58 Z" />
        <path className="campus-lawn" d="M500 62 L560 50 L562 64 L505 76 Z" />
        <polygon className="campus-pool" points="193,64 218,58 226,66 200,73" />
        <polygon className="campus-pool" points="218,58 242,53 250,61 226,66" />
        <polygon className="campus-pool" points="242,53 266,48 274,56 250,61" />
        <path className="campus-lawn" d="M165 80 L285 58 L300 66 L180 92 Z" />
        <polygon className="campus-pool" points="512,104 534,99 540,107 518,112" />
        {/* Walkways */}
        <path className="campus-path" d="M0 104 Q120 88 300 74 T609 60 M120 214 Q200 190 262 172 M388 170 Q430 160 470 150
          M325 194 Q330 230 360 250 M190 120 Q230 135 262 150 M0 232 Q50 226 92 236 M150 310 Q120 340 60 352
          M290 312 Q340 300 400 286 T560 230 M440 130 L470 132" />
        {/* Central garden (Social Hub) and the garden in B's courtyard */}
        <ellipse className="campus-garden-ring" cx="325" cy="164" rx="66" ry="30" />
        <ellipse className="campus-garden" cx="325" cy="164" rx="60" ry="26" />
        <ellipse className="campus-garden" cx="250" cy="211" rx="22" ry="8" />
        {/* Lawns */}
        <path className="campus-lawn" d="M345 190 Q370 176 420 176 Q470 176 498 196 Q480 214 430 218 Q380 222 352 212 Z" />
        <path className="campus-lawn" d="M500 224 Q530 214 568 226 Q575 246 540 252 Q505 250 500 224 Z" />
        <path className="campus-lawn" d="M432 256 Q470 244 508 258 Q505 282 465 288 Q430 284 432 256 Z" />
        <path className="campus-lawn" d="M300 330 L345 322 L350 356 L315 362 Z" />
        <path className="campus-lawn" d="M40 300 L74 296 L76 350 L46 344 Z" />
        <path className="campus-lawn" d="M0 360 L150 392 L150 401 L0 401 Z" />
        <path className="campus-lawn" d="M0 240 L30 236 L34 270 L0 276 Z" />
        <path className="campus-lawn" d="M440 128 L470 124 L470 186 L444 190 Z" />
        <path className="campus-lawn" d="M95 268 L130 300 L110 306 L80 278 Z" />
        {/* Main road along the south-east edge */}
        <path className="campus-road" d="M318 401 L392 401 L609 254 L609 318 Z" />
        <path className="campus-road-line" d="M355 401 L609 286" />
        {PARKING_SIGNS.map(([x, y]) => <g key={`${x}-${y}`} className="campus-parking-sign">
          <rect x={x - 6} y={y - 7} width="12" height="12" rx="3" />
          <text x={x} y={y + 2.5}>P</text>
        </g>)}
        {GARDEN_DOTS.map(([x, y, color]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" fill={color} />)}
        {TREES.map(([x, y]) => <Tree key={`${x}-${y}`} x={x} y={y} />)}
        {volumes.map((building) => building.minor
          ? <g key={building.id} className="campus-building is-static is-minor" aria-hidden="true">
            <title>{building.name}</title><Volume building={building} /></g>
          : <Building key={building.id} building={building} stats={stats.get(building.id)}
            selected={selected === building.id} onSelect={onSelect} />)}
        {CAMPUS_BUILDINGS.map((building) => <BuildingLabel key={building.id} building={building}
          stats={stats.get(building.id)} />)}
      </g>
    </svg>
    <div className="campus-map-footer">
      <ul className="campus-legend" aria-label="Map legend">
        <li><span className="campus-swatch is-free" />All free</li>
        <li><span className="campus-swatch is-partly" />Some free</li>
        <li><span className="campus-swatch is-busy" />None free</li>
        <li><span className="campus-swatch is-static" />No timetabled rooms</li>
      </ul>
      <span className="text-muted">Layout from the official GUC campus map</span>
    </div>
    {unplaced.length > 0 && <div className="campus-unplaced">
      <span className="text-muted">Also on campus:</span>
      {unplaced.map((id) => <button key={id} type="button" aria-pressed={selected === id}
        className={`journey-pill journey-pill-outline${selected === id ? ' is-selected' : ''}`} onClick={() => onSelect(id)}>
        {id === 'Other' ? 'Other rooms' : `Building ${id}`} · {stats.get(id).free}/{stats.get(id).total}
      </button>)}
    </div>}
  </div>;
}
