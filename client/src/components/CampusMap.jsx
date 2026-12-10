// Tilted 3D-style campus map for the free-rooms finder, traced from the GUC aerial view (not to scale).
// Buildings with timetabled rooms are buttons whose roofs are shaded by how many of their rooms are
// free in the chosen slot; the rest are drawn for orientation only. `id` matches buildingOf() (C3.201 → C, H1 → H).
import './CampusMap.css';

// Plan coordinates are 1000 × 680. The ground is tilted by squashing it vertically; buildings are
// then extruded upwards on screen by their `height`.
const TILT = 0.8;
const TOP = 46;
const GROUND = `translate(0 ${TOP}) scale(1 ${TILT})`;
const screenY = (y) => TOP + y * TILT;
const FLOOR = 7; // px between window rows

// Each building is a few rectangles around its centre (w × h, rotated by `r` degrees, offset dx/dy).
const cross = (length, thickness, angle) => [
  { w: length, h: thickness, r: angle }, { w: length, h: thickness, r: -angle },
  { w: thickness * 1.7, h: thickness * 1.7 },
];
const CAMPUS_BUILDINGS = [
  { id: 'G', label: 'G', x: 262, y: 82, height: 24, parts: [{ w: 52, h: 42 }] },
  { id: 'N', label: 'N', x: 372, y: 58, height: 24, parts: [{ w: 92, h: 42 }] },
  { id: 'D', label: 'D', x: 585, y: 170, height: 30, parts: [
    { w: 250, h: 48 }, { w: 50, h: 130, dx: -112 }, { w: 50, h: 130, dx: 112 }] },
  { id: 'C', label: 'C', x: 195, y: 235, height: 44, parts: cross(250, 62, 38) },
  { id: 'A', label: 'A', x: 850, y: 300, height: 38, parts: cross(220, 56, 32) },
  { id: 'B', label: 'B', x: 410, y: 430, height: 48, parts: [
    { w: 330, h: 82 }, { w: 360, h: 66, r: 34 }, { w: 360, h: 66, r: -34 }] },
  { id: 'H', label: 'H', x: 415, y: 590, height: 20, rosette: 58 },
];
// Unlabelled buildings, for orientation only (top-left corner, size, height).
const OTHER_BLOCKS = [
  { x: 25, y: 105, w: 150, h: 34, height: 12 }, { x: 205, y: 95, w: 26, h: 20, height: 12 },
  { x: 805, y: 20, w: 46, h: 30, height: 20 }, { x: 860, y: 35, w: 60, h: 28, height: 16 },
  { x: 925, y: 28, w: 55, h: 24, height: 14 }, { x: 830, y: 70, w: 70, h: 24, height: 16 },
  { x: 760, y: 140, w: 140, h: 36, height: 20 }, { x: 915, y: 150, w: 60, h: 26, height: 14 },
].map((block, index) => ({ id: `other-${index}`, x: block.x + block.w / 2, y: block.y + block.h / 2,
  height: block.height, parts: [{ w: block.w, h: block.h }] }));

const TREES = [
  [20, 300], [20, 330], [25, 470], [28, 510], [70, 455], [160, 150], [250, 140], [300, 175], [330, 150],
  [455, 215], [475, 120], [520, 255], [700, 120], [730, 95], [745, 250], [790, 240], [960, 115], [975, 210],
  [980, 380], [945, 245], [690, 430], [760, 455], [600, 420], [560, 475], [270, 600], [300, 640], [520, 645],
  [210, 520], [130, 290], [60, 260], [180, 360], [880, 410], [950, 300], [655, 280], [800, 420],
];
const GARDEN_DOTS = [[565, 300, '#e8a24a'], [600, 292, '#d9645a'], [625, 318, '#5d9bd5'], [575, 335, '#e8c84a'],
  [610, 345, '#d9645a'], [590, 318, '#7fb36a'], [548, 318, '#5d9bd5'], [632, 340, '#e8a24a']];

function footprint(building) {
  if (building.rosette) {
    const r = building.rosette;
    const p = (a, d) => `${(Math.cos(a) * d).toFixed(1)} ${(Math.sin(a) * d).toFixed(1)}`;
    const wedges = Array.from({ length: 6 }, (_, i) => {
      const a0 = (i * 60 + 4) * Math.PI / 180;
      const a1 = ((i + 1) * 60 - 4) * Math.PI / 180;
      const inner = r * 0.42;
      return `M${p(a0, inner)} L${p(a0, r)} A${r} ${r} 0 0 1 ${p(a1, r)} L${p(a1, inner)} A${inner} ${inner} 0 0 0 ${p(a0, inner)}Z`;
    });
    return [...wedges.map((d) => <path key={d} d={d} />), <circle key="core" r={r * 0.32} />];
  }
  return building.parts.map((part, index) => <rect key={index} x={(part.dx ?? 0) - part.w / 2} y={(part.dy ?? 0) - part.h / 2}
    width={part.w} height={part.h} rx="5" transform={part.r ? `rotate(${part.r} ${part.dx ?? 0} ${part.dy ?? 0})` : undefined} />);
}

// Extrusion: the footprint is stacked every 2px from the ground up to the roof. Every few layers a
// dashed stroke is left showing along the front walls as a row of windows. Outline pass first, then
// fills, so overlapping wings read as one volume.
function Volume({ building }) {
  const { x, y, height } = building;
  const shape = footprint(building);
  const layer = (k, className) => <g key={`${className}-${k}`} className={className}
    transform={`translate(0 ${-k}) ${GROUND} translate(${x} ${y})`}>{shape}</g>;
  const levels = [];
  for (let k = 0; k < height; k += 2) levels.push(k);
  return <>
    <g className="campus-shadow" transform={`translate(10 4) ${GROUND} translate(${x} ${y})`}>{shape}</g>
    {levels.map((k) => layer(k, 'campus-wall-outline'))}
    {levels.map((k) => layer(k, k > 2 && k % FLOOR < 2 ? 'campus-wall is-floor' : 'campus-wall'))}
    {layer(height, 'campus-roof-outline')}
    {layer(height, 'campus-roof')}
  </>;
}

function Building({ building, stats, selected, onSelect }) {
  const { id, label, x, y, height, rosette } = building;
  const small = !rosette && building.parts.length === 1;
  const roofY = screenY(y) - height;
  const baseY = screenY(y) + (rosette ?? building.parts[0].h / 2) * TILT;
  if (!stats) {
    return <g className="campus-building is-static" aria-hidden="true">
      <Volume building={building} />
      {label && <text x={x} y={roofY + (small || rosette ? 7 : 11)}
        className={`campus-building-label${small || rosette ? ' is-small' : ''}`}>{label}</text>}
    </g>;
  }
  const tone = stats.free === 0 ? 'is-busy' : stats.free === stats.total ? 'is-free' : 'is-partly';
  const name = id === 'H' ? 'Lecture halls' : `Building ${id}`;
  function onKeyDown(event) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(id); }
  }
  return <g className={`campus-building is-active ${tone}${selected ? ' is-selected' : ''}`} role="button" tabIndex={0}
    aria-pressed={selected} aria-label={`${name}: ${stats.free} of ${stats.total} rooms free`}
    onClick={() => onSelect(id)} onKeyDown={onKeyDown}>
    <Volume building={building} />
    {rosette || small ? <>
      <text x={x} y={roofY + 7} className="campus-building-label is-small">{label}</text>
      <text x={x} y={baseY + 20} className="campus-building-count is-outside">{stats.free}/{stats.total} free</text>
    </> : <>
      <text x={x} y={roofY - 2} className="campus-building-label">{label}</text>
      <text x={x} y={roofY + 20} className="campus-building-count">{stats.free}/{stats.total} free</text>
    </>}
  </g>;
}

function Parking({ x, y, w, h }) {
  return <g className="campus-parking">
    <rect x={x} y={y} width={w} height={h} rx="6" />
    <rect className="campus-parking-bays" x={x + 6} y={y + 6} width={w - 12} height={h - 12} />
    <circle cx={x + w / 2} cy={y + h / 2} r="13" />
    <text x={x + w / 2} y={y + h / 2 + 6}>P</text>
  </g>;
}

function Tree({ x, y }) {
  const sy = screenY(y);
  return <g className="campus-tree">
    <ellipse cx={x + 4} cy={sy + 3} rx="8" ry="4" className="campus-tree-shadow" />
    <circle cx={x} cy={sy - 5} r="7" />
    <circle cx={x - 2} cy={sy - 7} r="3" className="campus-tree-light" />
  </g>;
}

// `stats`: Map of building id → { free, total }. `selected`: building id or ''.
export function CampusMap({ stats, selected, onSelect }) {
  const placed = new Set(CAMPUS_BUILDINGS.map((building) => building.id));
  const unplaced = [...stats.keys()].filter((id) => !placed.has(id));
  // Paint back to front so nearer buildings overlap the ones behind them.
  const volumes = [...OTHER_BLOCKS, ...CAMPUS_BUILDINGS].sort((a, b) => a.y - b.y);
  return <div className="campus-map">
    <svg viewBox="0 0 1000 600" role="group" aria-label="Campus map: choose a building to see its free rooms">
      <defs>
        <clipPath id="campus-edge"><rect x="0" y="0" width="1000" height="600" rx="20" /></clipPath>
        <pattern id="campus-bays" width="14" height="40" patternUnits="userSpaceOnUse">
          <rect width="14" height="40" className="campus-bays-bg" />
          <line x1="0" y1="0" x2="0" y2="40" className="campus-bays-line" />
          <line x1="0" y1="20" x2="14" y2="20" className="campus-bays-line" />
        </pattern>
        <pattern id="campus-field" width="1000" height="16" patternUnits="userSpaceOnUse">
          <rect width="1000" height="8" className="campus-field-a" />
          <rect y="8" width="1000" height="8" className="campus-field-b" />
        </pattern>
      </defs>
      <g clipPath="url(#campus-edge)">
        <rect className="campus-ground" x="0" y="0" width="1000" height="600" />
        <g transform={GROUND}>
          {/* Fields along the northern edge */}
          <path className="campus-field" d="M-20 -60 L760 -60 L760 10 Q520 0 300 25 Q120 45 -20 60 Z" />
          {/* Road along the south-east edge */}
          <path className="campus-road" d="M520 720 L1020 445 L1020 555 L735 720 Z" />
          <path className="campus-road-line" d="M628 720 L1020 500" />
          {/* Lawns, walkways and landmarks */}
          <path className="campus-lawn" d="M650 250 Q760 215 800 330 Q790 420 690 410 Q630 380 650 250 Z" />
          <path className="campus-lawn" d="M440 200 Q520 230 520 270 Q470 280 430 250 Z" />
          <rect className="campus-lawn" x="30" y="330" width="120" height="90" rx="16" />
          <rect className="campus-lawn" x="470" y="80" width="80" height="34" rx="10" />
          <rect className="campus-lawn" x="880" y="200" width="100" height="60" rx="12" />
          <rect className="campus-lawn" x="520" y="500" width="120" height="70" rx="14" />
          <rect className="campus-lawn" x="230" y="520" width="110" height="60" rx="14" />
          <rect className="campus-pool" x="298" y="90" width="36" height="20" rx="2" />
          <rect className="campus-pool" x="340" y="90" width="36" height="20" rx="2" />
          <path className="campus-path" d="M60 165 Q300 140 470 250 T980 230 M300 330 Q450 290 600 330 T780 470 M150 330 L300 330 M415 330 L415 520" />
          <ellipse className="campus-track" cx="610" cy="58" rx="120" ry="34" />
          <ellipse className="campus-track-inner" cx="610" cy="58" rx="88" ry="16" />
          <circle className="campus-garden-ring" cx="590" cy="320" r="72" />
          <circle className="campus-garden" cx="590" cy="320" r="62" />
          <circle className="campus-garden-ring" cx="415" cy="330" r="32" />
          <circle className="campus-garden" cx="415" cy="330" r="24" />
          <Parking x={25} y={15} w={190} h={70} />
          <Parking x={420} y={15} w={60} h={30} />
          <Parking x={40} y={545} w={150} h={95} />
          <Parking x={650} y={470} w={120} h={60} />
          <Parking x={855} y={400} w={110} h={45} />
        </g>
        {GARDEN_DOTS.map(([x, y, color]) => <g key={`${x}-${y}`}>
          <circle cx={x} cy={screenY(y) - 3} r="5" fill={color} />
        </g>)}
        {TREES.map(([x, y]) => <Tree key={`${x}-${y}`} x={x} y={y} />)}
        {volumes.map((building) => building.id.startsWith('other-')
          ? <g key={building.id} className="campus-building is-static is-minor" aria-hidden="true"><Volume building={building} /></g>
          : <Building key={building.id} building={building} stats={stats.get(building.id)}
            selected={selected === building.id} onSelect={onSelect} />)}
      </g>
    </svg>
    <div className="campus-map-footer">
      <ul className="campus-legend" aria-label="Map legend">
        <li><span className="campus-swatch is-free" />All free</li>
        <li><span className="campus-swatch is-partly" />Some free</li>
        <li><span className="campus-swatch is-busy" />None free</li>
        <li><span className="campus-swatch is-static" />No timetabled rooms</li>
      </ul>
      <span className="text-muted">Not to scale</span>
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
