// Mob-style pixel art: shade ramps with hue shift, gradients, dithering and material patterns
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const FACE_LIGHT = {up: 0.2, north: 0.05, east: 0, west: -0.08, south: -0.1, down: -0.22};

const rgb = hex => {
	let h = hex.replace('#', '');
	if (h.length == 3) h = h.replace(/./g, '$&$&');
	return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// 6 step ramp: shadows drift to blue/purple, highlights to warm yellow
function ramp(base) {
	return [-0.55, -0.32, -0.14, 0, 0.15, 0.32].map(s => {
		const c = s < 0 ? mix(base, [28, 16, 58], -s) : mix(base, [255, 248, 214], s);
		return `rgb(${c.map(Math.round).join(',')})`;
	});
}
const hash = (x, y, s) => {
	const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
	return n - Math.floor(n);
};

export function materialOf(cube) {
	const n = cube.name || '';
	if (cube.material) return cube.material;
	if (/gem|orb/.test(n)) return 'gem';
	if (/grip|wrap/.test(n)) return 'leather';
	if (/shaft|handle|wood/.test(n)) return 'wood';
	return 'metal';
}

// Light offset for one pixel; u and v go from 0 to 1 across the face
function pattern(material, x, y, u, v, seed) {
	const noise = hash(x, y, seed) - 0.5;
	if (material == 'wood') return (hash(x, Math.floor(y / 5), seed) - 0.5) * 0.45 + noise * 0.12;
	if (material == 'leather') return ((x + y) % 4 == 0 ? -0.35 : (x + y) % 4 == 1 ? 0.18 : 0) + noise * 0.1;
	if (material == 'gem') return 0.55 - Math.hypot(u - 0.3, v - 0.3) * 1.1;
	const shine = (x + y * 2) % 11;
	return (shine < 2 ? 0.28 : shine == 6 ? -0.14 : 0) + noise * 0.14;
}

export function paintModel(model, cubes, {detail = 2, colors = {}, texture: custom} = {}, createCanvas) {
	createCanvas = createCanvas || ((w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h}));
	const res = [1, 2, 4].includes(detail) ? detail : 2;
	const {width, height} = model.resolution;
	const canvas = createCanvas(width * res, height * res);
	const ctx = canvas.getContext('2d');
	const low = Math.min(...cubes.map(c => c.from[1]));
	const span = Math.max(...cubes.map(c => c.to[1])) - low || 1;

	model.elements.forEach((el, index) => {
		const cube = cubes.find(c => c.name == el.name) || cubes[index];
		const [x, y, z] = [0, 1, 2].map(i => Math.floor(el.to[i] - el.from[i] + 1e-6));
		const [U, V] = el.uv_offset || [0, 0];
		const layout = {
			up: [U + z, V, x, z], down: [U + z + x, V, x, z],
			east: [U, V + z, z, y], north: [U + z, V + z, x, y],
			west: [U + z + x, V + z, z, y], south: [U + z * 2 + x, V + z, x, y]
		};
		const material = materialOf(cube);
		for (let face in layout) {
			const [fx, fy, fw, fh] = layout[face].map(n => n * res);
			const paint = typeof cube.paint == 'string' ? cube.paint : cube.paint?.[face] || cube.paint?.default || '#888888';
			const flat_face = face == 'up' || face == 'down';
			for (let py = 0; py < fh; py++) for (let px = 0; px < fw; px++) {
				const u = (px + 0.5) / fw, v = (py + 0.5) / fh;
				// height of this pixel inside the whole item, 0 = bottom
				const h = (el.from[1] + (flat_face ? (face == 'up' ? y : 0) : y * (1 - v)) - low) / span;
				let base = rgb(paint);
				// optional blade gradient from colors.main to colors.tip
				if (colors.tip && material == 'metal' && paint == (colors.main || paint)) base = mix(base, rgb(colors.tip), Math.min(1, Math.max(0, h)));
				let light = FACE_LIGHT[face] + (h - 0.5) * 0.12 + (0.5 - v) * 0.18 + pattern(material, fx + px, fy + py, u, v, index);
				// bevel: bright top/left edge, dark bottom/right edge
				if ((py == 0 && fh > 2) || (px == 0 && fw > 2)) light += 0.14;
				if ((py == fh - 1 && fh > 2) || (px == fw - 1 && fw > 2)) light -= 0.22;
				const dither = (BAYER[(px % 4) + (py % 4) * 4] / 16 - 0.5) * 0.18;
				const step = Math.max(0, Math.min(5, Math.round(3 + (light + dither) * 3.5)));
				ctx.fillStyle = ramp(base)[step];
				// custom pixels: texture.<cube>.<face or all> = rows, repeated to fill the face
				const rows = custom?.[el.name]?.[face] || custom?.[el.name]?.all;
				const row = rows?.[py % rows.length];
				const color = row && custom.palette?.[row[px % row.length]];
				if (color) ctx.fillStyle = color;
				ctx.fillRect(fx + px, fy + py, 1, 1);
			}
		}
	});
	const texture = model.textures[0];
	texture.width = width * res;
	texture.height = height * res;
	texture.source = canvas.toDataURL('image/png');
	return canvas;
}

// Hand-placed 16x16 sprites in vanilla style (light from top left).
// 1 2 3 = metal, 4 5 6 = accent, 7 8 9 = handle, g h = gem (light to dark)
const SPRITES = {
	sword: [
		'................', '.............11.', '............112.', '..........1123..', '.........11233..', '........11233...', '..44...11233....', '...46.11233.....',
		'....461233......', '.....5633.......', '....8g56........', '...78..56.......', '..78....56......', '.89......6......', '.89.............', '................'
	],
	dagger: [
		'................', '................', '................', '................', '..........11....', '.........112....', '..44...1123.....', '...46.11233.....',
		'....461233......', '.....5633.......', '....8g56........', '...78..56.......', '..78....56......', '.89......6......', '.89.............', '................'
	],
	axe: [
		'................', '.......111......', '......11222.....', '.....112222253..', '.....12222233...', '......32223.....', '........223.....', '.......783......',
		'......78........', '.....89.........', '....89..........', '...78...........', '..78............', '.89.............', '.89.............', '................'
	],
	pickaxe: [
		'................', '...111111.......', '...222222211....', '....3333322221..', '.........32221..', '.........84522..', '........89..22..', '.......78...221.',
		'......78....231.', '.....89.....231.', '....89.......31.', '...78........3..', '..78............', '.89.............', '.89.............', '................'
	],
	shovel: [
		'................', '..........1112..', '..........1223..', '........112223..', '.........45233..', '.........563....', '........89......', '.......78.......',
		'......78........', '.....89.........', '....89..........', '...78...........', '..78............', '.89.............', '.89.............', '................'
	],
	hoe: [
		'................', '................', '......1111......', '......1222458...', '......2333452...', '.........85523..', '........89.233..', '.......78..33...',
		'......78........', '.....89.........', '....89..........', '...78...........', '..78............', '.89.............', '.89.............', '................'
	],
	hammer: [
		'................', '.........11.....', '........1122....', '.......1145223..', '......112552233.', '.......2.56223..', '........89.233..', '.......78...3...',
		'......78........', '.....89.........', '....89..........', '...78...........', '..78............', '.89.............', '.89.............', '................'
	],
	staff: [
		'................', '..........455...', '.........4ggh5..', '.........5ghh6..', '..........hh56..', '.........8966...', '........89......', '.......78.......',
		'......78........', '.....89.........', '....89..........', '...78...........', '..78............', '.89.............', '.89.............', '................'
	],
	spear: [
		'................', '...........1112.', '...........1223.', '..........11223.', '..........4233..', '.........45.....', '........896.....', '.......78.......',
		'......78........', '.....89.........', '....89..........', '...78...........', '..78............', '.89.............', '.89.............', '................'
	]
};
const TONES = {
	1: ['main', 0.45], 2: ['main', 0], 3: ['main', -0.3],
	4: ['accent', 0.4], 5: ['accent', 0], 6: ['accent', -0.35],
	7: ['handle', 0.25], 8: ['handle', 0], 9: ['handle', -0.35],
	g: ['gem', 0.4], h: ['gem', -0.15]
};
const DEFAULTS = {main: '#4fd6e0', accent: '#d4a017', handle: '#78522d', gem: '#e0245e'};
const tone = (base, s) => `rgb(${mix(base, s > 0 ? [255, 248, 214] : [28, 16, 58], Math.abs(s)).map(Math.round).join(',')})`;

// item.icon = {rows: [...], palette: {a: "#f00"}} draws a hand-made icon instead
export function paintIcon(item, createCanvas) {
	createCanvas = createCanvas || ((w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h}));
	const canvas = createCanvas(16, 16);
	const ctx = canvas.getContext('2d');
	const dot = (x, y, color) => {
		ctx.fillStyle = color;
		ctx.fillRect(x, y, 1, 1);
	};
	const result = () => canvas.toDataURL('image/png').split(',')[1];
	if (item.icon) {
		item.icon.rows.slice(0, 16).forEach((row, y) => [...row].slice(0, 16).forEach((key, x) => {
			if (item.icon.palette[key]) dot(x, y, item.icon.palette[key]);
		}));
		return result();
	}
	const colors = {...DEFAULTS, ...item.colors};
	const sprite = SPRITES[item.kind] || SPRITES.sword;
	const filled = (x, y) => sprite[y]?.[x] && sprite[y][x] != '.';
	const baseAt = (x, y) => {
		const [part] = TONES[sprite[y][x]];
		// blade gradient towards the top right
		if (part == 'main' && colors.tip) return mix(rgb(colors.main), rgb(colors.tip), Math.max(0, Math.min(1, (x - y + 6) / 18)));
		return rgb(colors[part]);
	};
	for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
		if (filled(x, y)) {
			dot(x, y, tone(baseAt(x, y), TONES[sprite[y][x]][1]));
			continue;
		}
		// coloured outline: lighter on the top left, darker on the bottom right
		for (let [ox, oy, shade] of [[-1, 0, -0.82], [0, -1, -0.82], [1, 0, -0.72], [0, 1, -0.72]]) {
			if (filled(x + ox, y + oy)) {
				dot(x, y, tone(baseAt(x + ox, y + oy), shade));
				break;
			}
		}
	}
	return result();
}
