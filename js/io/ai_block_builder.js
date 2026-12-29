// AI Block Builder: JSON -> game blocks with code-painted pixels, animation and Questara export.
// See AI_BLOCK_BUILDER.md
import {parseSpecText, readClipboardText} from './ai_builder';
import {encodeQasset, assetFileName, FLAGS} from './questara_export';

const FACES = ['north', 'east', 'south', 'west', 'up', 'down'];

// ---------- pixel helpers ----------
const rgb = hex => {
	let h = String(hex).replace('#', '');
	if (h.length == 3) h = h.replace(/./g, '$&$&');
	return [0, 2, 4, 6].map(i => i < h.length ? parseInt(h.slice(i, i + 2), 16) : 255);
};
const toHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const shade = (c, k) => toHex(rgb(c).map((v, i) => i < 3 ? v * k : v));
const mix = (a, b, t) => {
	const x = rgb(a), y = rgb(b);
	t = Math.max(0, Math.min(1, t));
	return toHex(x.map((v, i) => v + (y[i] - v) * t));
};
const hash = (x, y, s = 0) => {
	const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
	return n - Math.floor(n);
};
// Value noise that wraps every `size` pixels, so tiles are seamless
function noise(x, y, cell, size, seed = 0) {
	const period = Math.max(1, Math.round(size / cell));
	const px = x / size * period, py = y / size * period;
	const ix = Math.floor(px), iy = Math.floor(py);
	const smooth = t => t * t * (3 - 2 * t);
	const fx = smooth(px - ix), fy = smooth(py - iy);
	const h = (a, b) => hash(((a % period) + period) % period, ((b % period) + period) % period, seed);
	const top = h(ix, iy) + (h(ix + 1, iy) - h(ix, iy)) * fx;
	const low = h(ix, iy + 1) + (h(ix + 1, iy + 1) - h(ix, iy + 1)) * fx;
	return top + (low - top) * fy;
}

// ---------- patterns: (p) => color. p = {x, y (0..15), f (frame), n (frames), seed, c(i, fallback)} ----------
const grain = (p, color, amount = 0.3) => shade(color, 1 - amount / 2 + noise(p.x, p.y, 4, 16, p.seed) * amount / 2 + hash(Math.floor(p.x), Math.floor(p.y), p.seed) * amount / 2);
const PATTERNS = {
	solid: p => grain(p, p.c(0, '#808080'), 0.12),
	dirt: p => hash(Math.floor(p.x / 2), Math.floor(p.y / 2), 11) > 0.9 ? grain(p, p.c(1, '#a98467')) : grain(p, p.c(0, '#866043'), 0.45),
	grass_top: p => grain(p, p.c(0, '#5c9e38'), 0.45),
	grass_side: p => p.y < 3 + Math.floor(hash(Math.floor(p.x), 1, 7) * 3) ? grain(p, p.c(0, '#5c9e38'), 0.4) : grain(p, p.c(1, '#866043'), 0.45),
	stone: p => shade(p.c(0, '#808080'), 0.82 + noise(p.x, p.y, 5, 16, p.seed) * 0.3 + hash(Math.floor(p.x / 2), Math.floor(p.y), 3) * 0.1),
	cobblestone: p => {
		let best = 99, second = 99, id = 0;
		for (let i = 0; i < 9; i++) {
			const cx = (i % 3) * 5.33 + 1 + hash(i, 1, p.seed) * 3, cy = Math.floor(i / 3) * 5.33 + 1 + hash(i, 2, p.seed) * 3;
			const dx = Math.min(Math.abs(p.x - cx), 16 - Math.abs(p.x - cx)), dy = Math.min(Math.abs(p.y - cy), 16 - Math.abs(p.y - cy));
			const d = Math.hypot(dx, dy);
			if (d < best) {second = best; best = d; id = i;} else if (d < second) second = d;
		}
		return second - best < 0.9 ? grain(p, p.c(1, '#4a4a4a')) : grain(p, shade(p.c(0, '#8a8a8a'), 0.85 + hash(id, 5, p.seed) * 0.3), 0.2);
	},
	sand: p => grain(p, p.c(0, '#dbcf9b'), 0.22),
	gravel: p => shade(p.c(0, '#857f7d'), 0.65 + hash(Math.floor(p.x / 2), Math.floor(p.y / 2), p.seed) * 0.65),
	planks: p => {
		const row = Math.floor(p.y / 4);
		if (p.y % 4 >= 3 || Math.floor(p.x) == Math.floor(hash(row, 3, p.seed) * 16)) return shade(p.c(0, '#b08a54'), 0.62);
		return shade(p.c(0, '#b08a54'), 0.86 + hash(Math.floor(p.x / 4), row, p.seed) * 0.2 + noise(p.x, p.y * 4, 4, 16, row) * 0.12);
	},
	log_side: p => shade(p.c(0, '#6b5030'), 0.7 + hash(Math.floor(p.x), 0, p.seed) * 0.45 + noise(p.x, p.y, 4, 16, p.seed) * 0.15),
	log_top: p => {
		const d = Math.max(Math.abs(p.x - 7.5), Math.abs(p.y - 7.5));
		return d > 6 ? grain(p, p.c(1, '#6b5030')) : grain(p, shade(p.c(0, '#b8945f'), Math.floor(d) % 2 ? 0.8 : 1), 0.12);
	},
	leaves: p => hash(Math.floor(p.x), Math.floor(p.y), p.seed) > 0.82 ? '#00000000' : grain(p, p.c(0, '#387a2e'), 0.8),
	glass: p => p.x < 1 || p.y < 1 || p.x >= 15 || p.y >= 15 ? p.c(0, '#d8f4ff') : (Math.abs(p.x + p.y - 9) < 1 ? '#ffffffcc' : '#c8ecff30'),
	bricks: p => {
		const row = Math.floor(p.y / 4), x = (p.x + (row % 2) * 4) % 16;
		if (p.y % 4 >= 3 || x % 8 >= 7) return grain(p, p.c(1, '#b9aea0'), 0.15);
		return grain(p, shade(p.c(0, '#9c4a38'), 0.85 + hash(Math.floor(x / 8), row, p.seed) * 0.3), 0.25);
	},
	ore: p => {
		const vein = noise(p.x, p.y, 3, 16, p.seed + 40);
		return vein > 0.68 ? shade(p.c(0, '#38d9d0'), 0.75 + hash(Math.floor(p.x), Math.floor(p.y), 2) * 0.5) : PATTERNS.stone({...p, c: (i, d) => d});
	},
	metal: p => {
		const edge = p.x < 1 || p.y < 1 ? 1.25 : (p.x >= 15 || p.y >= 15 ? 0.7 : 1);
		return shade(p.c(0, '#d8d8d8'), edge * (0.92 + ((p.x + p.y * 2) % 11 < 2 ? 0.14 : 0) + hash(p.x, p.y, p.seed) * 0.06));
	},
	// Frames loop because the noise scrolls exactly one tile over the whole animation
	water: p => {
		const t = p.f / p.n * 16;
		const a = noise(p.x + t, p.y, 5, 16, p.seed), b = noise(p.x, p.y - t, 4, 16, p.seed + 9);
		const k = (a + b) / 2;
		return mix(mix(p.c(0, '#1f4fbf'), p.c(1, '#4f8fe8'), k), '#d8efff', k > 0.68 ? (k - 0.68) * 4 : 0).slice(0, 7) + 'b4';
	},
	lava: p => {
		const t = p.f / p.n * 16;
		const k = (noise(p.x + t, p.y, 6, 16, p.seed) + noise(p.x, p.y + t, 4, 16, p.seed + 5)) / 2;
		return k < 0.5 ? mix(p.c(0, '#8e1d05'), p.c(1, '#e8590c'), (k - 0.25) * 4) : mix(p.c(1, '#e8590c'), p.c(2, '#ffe066'), (k - 0.5) * 4);
	},
	flame: p => {
		const flicker = noise(p.x * 2, p.y * 2 + p.f / p.n * 16, 4, 16, p.seed);
		const heat = 1 - Math.hypot(p.x - 7.5, p.y - 9) / 9 + (flicker - 0.5) * 0.7;
		return heat > 0.66 ? p.c(0, '#fff3b0') : heat > 0.38 ? p.c(1, '#ffb52e') : p.c(2, '#e8590c');
	},
	flower: p => {
		if (Math.hypot(p.x - 7.5, p.y - 5) < 3.2) return Math.hypot(p.x - 7.5, p.y - 5) < 1.2 ? p.c(1, '#ffd43b') : grain(p, p.c(0, '#e03131'), 0.25);
		if (p.y > 7 && (Math.floor(p.x) == 7 || (Math.floor(p.y) == 11 && p.x > 4 && p.x < 11))) return '#2f8f2f';
		return '#00000000';
	},
};

// ---------- shapes: list of [from, to, texture key] ----------
const SHAPES = {
	cube: () => [[[0, 0, 0], [16, 16, 16], 'all']],
	liquid: () => [[[0, 0, 0], [16, 14, 16], 'all']],
	slab: () => [[[0, 0, 0], [16, 8, 16], 'all']],
	torch: () => [[[7, 0, 7], [9, 10, 9], 'stick'], [[6.5, 10, 6.5], [9.5, 13, 9.5], 'flame']],
	lantern: () => [
		[[4, 0, 4], [12, 1, 12], 'frame'], [[5, 1, 5], [11, 8, 11], 'flame'],
		[[4, 8, 4], [12, 9, 12], 'frame'], [[6, 9, 6], [10, 11, 10], 'frame'],
		[[6, 11, 7.5], [7, 14, 8.5], 'frame'], [[9, 11, 7.5], [10, 14, 8.5], 'frame'], [[6, 14, 7.5], [10, 15, 8.5], 'frame'],
	],
	cross: () => [
		[[0.8, 0, 8], [15.2, 16, 8], 'all', 45], [[8, 0, 0.8], [8, 16, 15.2], 'all', 45],
	],
};

export const PRESETS = {
	grass: {textures: {up: {pattern: 'grass_top'}, down: {pattern: 'dirt'}, side: {pattern: 'grass_side'}}},
	dirt: {pattern: 'dirt'},
	stone: {pattern: 'stone'},
	cobblestone: {pattern: 'cobblestone'},
	sand: {pattern: 'sand'},
	gravel: {pattern: 'gravel'},
	planks: {pattern: 'planks'},
	log: {textures: {up: {pattern: 'log_top'}, down: {pattern: 'log_top'}, side: {pattern: 'log_side'}}},
	leaves: {pattern: 'leaves', full_occlude: false},
	glass: {pattern: 'glass', translucent: true},
	bricks: {pattern: 'bricks'},
	coal_ore: {pattern: 'ore', colors: ['#222222']},
	iron_ore: {pattern: 'ore', colors: ['#d8a47f']},
	gold_ore: {pattern: 'ore', colors: ['#ffd43b']},
	diamond_ore: {pattern: 'ore', colors: ['#38d9d0']},
	iron_block: {pattern: 'metal'},
	water: {shape: 'liquid', pattern: 'water', frames: 16, frame_time: 3, solid: false, translucent: true},
	lava: {shape: 'liquid', pattern: 'lava', frames: 16, frame_time: 4, solid: false, glow: true},
	lantern: {shape: 'lantern', frames: 8, frame_time: 3, glow: true, textures: {frame: {pattern: 'metal', colors: ['#3b3f46']}, flame: {pattern: 'flame'}}},
	torch: {shape: 'torch', frames: 8, frame_time: 2, glow: true, solid: false, textures: {stick: {pattern: 'log_side', colors: ['#8a6a3a']}, flame: {pattern: 'flame'}}},
	flower: {shape: 'cross', pattern: 'flower', solid: false},
};

// ---------- safe per-pixel code ----------
const CODE_NAMES = ['x', 'y', 'f', 'n', 's', 'base', 'top', 'side', 'bottom', 'rnd', 'noise', 'mix', 'shade', 'sin', 'cos', 'abs', 'floor', 'min', 'max', 'sqrt', 'hypot', 'PI'];
// Only numbers, #colors, the names above and operators get through, so pasted code cannot touch the app
export function compileCode(code) {
	const token = /\s+|\d+(?:\.\d+)?|'#[0-9a-fA-F]{3,8}'|"#[0-9a-fA-F]{3,8}"|[A-Za-z_]\w*|===|!==|==|!=|<=|>=|&&|\|\||[+\-*/%<>!?:(),]/y;
	const source = String(code);
	while (token.lastIndex < source.length) {
		const start = token.lastIndex;
		const match = token.exec(source);
		if (!match) throw new Error(`code: "${source.slice(start, start + 8)}" is not allowed`);
		if (/^[A-Za-z_]/.test(match[0]) && !CODE_NAMES.includes(match[0])) throw new Error(`code: unknown name "${match[0]}"`);
	}
	return new Function(...CODE_NAMES, `"use strict"; return (${source});`);
}

function faceTexture(block, key) {
	const t = block.textures || {};
	const side = !['up', 'down', 'all'].includes(key);
	return t[key] || (side && FACES.includes(key) ? t.side : null) || t.all || block;
}

// Paints one face texture as a vertical strip of frames
function paintTile(block, key, def, createCanvas) {
	const size = [16, 32, 64].includes(block.size) ? block.size : 16;
	const frames = block.frames;
	const canvas = createCanvas(size, size * frames);
	const ctx = canvas.getContext('2d');
	const colors = def.colors || block.colors || [];
	const pattern = PATTERNS[def.pattern || (def.rows || def.code ? 'solid' : block.pattern || 'solid')];
	if (!pattern) throw new Error(`Unknown pattern "${def.pattern}". Use: ${Object.keys(PATTERNS).join(', ')}`);
	const code = def.code ? compileCode(def.code) : null;
	const seed = Number(block.seed) || 1;
	const scale = 16 / size;
	const palette = {...block.palette, ...def.palette};

	for (let f = 0; f < frames; f++) {
		// rows: one string list, or a list of them for hand drawn animation
		const rows = Array.isArray(def.rows?.[0]) ? def.rows[f % def.rows.length] : def.rows;
		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {
				let color = pattern({x: x * scale, y: y * scale, f, n: frames, seed, c: (i, d) => colors[i] || d});
				const ch = rows?.[y % rows.length]?.[x % rows[0].length];
				if (ch && ch != '.') {
					if (!palette[ch]) throw new Error(`rows: "${ch}" is missing from the palette`);
					color = palette[ch];
				}
				if (code) {
					const result = code(
						x, y, f, frames, size, color, key == 'up', !['up', 'down'].includes(key), key == 'down',
						(a = 0, b = 0) => hash(x + a, y + b, seed), (cell = 4, dx = 0, dy = 0) => noise(x + dx, y + dy, cell, size, seed),
						mix, shade, Math.sin, Math.cos, Math.abs, Math.floor, Math.min, Math.max, Math.sqrt, Math.hypot, Math.PI
					);
					if (typeof result == 'string') color = result;
				}
				ctx.fillStyle = color;
				ctx.fillRect(x, f * size + y, 1, 1);
			}
		}
	}
	return canvas;
}

// Same default UVs Minecraft uses: the part of the tile the face covers
function faceUV(face, [x1, y1, z1], [x2, y2, z2]) {
	switch (face) {
		case 'north': return [16 - x2, 16 - y2, 16 - x1, 16 - y1];
		case 'south': return [x1, 16 - y2, x2, 16 - y1];
		case 'west': return [z1, 16 - y2, z2, 16 - y1];
		case 'east': return [16 - z2, 16 - y2, 16 - z1, 16 - y1];
		case 'up': return [x1, z1, x2, z2];
		default: return [x1, 16 - z2, x2, 16 - z1];
	}
}

export function normalizeBlocks(data) {
	const list = Array.isArray(data) ? data : data.blocks || [data];
	return list.map((raw, i) => {
		const id = assetFileName(raw.id || raw.name || raw.preset || `block_${i + 1}`).replace('.qasset', '');
		const preset = PRESETS[raw.preset] || (!raw.pattern && !raw.textures && PRESETS[id]) || {};
		if (raw.preset && !PRESETS[raw.preset]) throw new Error(`Unknown preset "${raw.preset}"`);
		const block = {...preset, ...raw, id, textures: {...preset.textures, ...raw.textures}};
		block.shape = block.boxes ? 'boxes' : block.shape || 'cube';
		if (!block.boxes && !SHAPES[block.shape]) throw new Error(`Unknown shape "${block.shape}". Use: ${Object.keys(SHAPES).join(', ')}`);
		block.frames = Math.max(1, Math.min(32, Math.round(Number(block.frames) || 1)));
		block.frame_time = Math.max(1, Math.round(Number(block.frame_time) || 2));
		block.solid = block.solid !== false;
		return block;
	});
}

// Paints the textures and lays out cubes
export function buildBlock(block, createCanvas) {
	createCanvas = createCanvas || ((width, height) => Object.assign(document.createElement('canvas'), {width, height}));
	const boxes = block.boxes
		? block.boxes.map(b => [b.from, b.to, b.texture || 'all', b.angle])
		: SHAPES[block.shape]();
	const tiles = [];
	const tileFor = (box_key, face) => {
		const key = box_key == 'all' ? face : box_key;
		const def = box_key == 'all' ? faceTexture(block, face) : block.textures[box_key] || block;
		// identical faces share one texture
		const signature = JSON.stringify([def === block ? null : def, def.code ? face : null]);
		let index = tiles.findIndex(t => t.signature == signature);
		if (index < 0) index = tiles.push({signature, name: `${block.id}_${key}`, canvas: paintTile(block, face, def, createCanvas)}) - 1;
		return index;
	};
	const cubes = boxes.map(([from, to, key, angle]) => {
		if (!Array.isArray(from) || !Array.isArray(to)) throw new Error(`${block.id}: every box needs "from" and "to"`);
		const faces = {};
		for (let face of FACES) {
			const flat = [0, 1, 2].filter(i => from[i] == to[i]);
			const axis = {west: 0, east: 0, down: 1, up: 1, north: 2, south: 2}[face];
			if (flat.length && !flat.includes(axis)) continue;
			faces[face] = {uv: faceUV(face, from, to), tile: tileFor(key, face)};
		}
		return {from, to, angle: angle || 0, faces};
	});
	const full = cubes.length == 1 && !cubes[0].angle && [0, 1, 2].every(i => cubes[0].from[i] == 0 && cubes[0].to[i] == 16);
	return {cubes, tiles, full};
}

function openInEditor(block) {
	const {cubes, tiles} = buildBlock(block);
	const uuid = () => crypto.randomUUID();
	const elements = cubes.map((cube, i) => {
		const faces = {};
		for (let face of FACES) {
			faces[face] = cube.faces[face] ? {uv: cube.faces[face].uv, texture: cube.faces[face].tile} : {uv: [0, 0, 0, 0], texture: null};
		}
		return {
			type: 'cube', name: `${block.id}_${i + 1}`, uuid: uuid(), from: cube.from, to: cube.to, box_uv: false, autouv: 0,
			rotation: [0, cube.angle, 0], origin: [8, 8, 8], faces
		};
	});
	const model = {
		meta: {format_version: '4.10', model_format: 'java_block', box_uv: false},
		name: block.id,
		resolution: {width: 16, height: 16},
		elements,
		outliner: elements.map(e => e.uuid),
		textures: tiles.map((tile, i) => ({
			name: tile.name + '.png', id: String(i), uuid: uuid(), uv_width: 16, uv_height: 16,
			frame_time: block.frame_time, source: tile.canvas.toDataURL()
		}))
	};
	Codecs.project.load(model, {path: block.id + '.bbmodel', no_file: true});
}

// Builds the .qasset straight from the block data, without opening a project for each one
export function blockToQasset(block) {
	const {cubes, tiles, full} = buildBlock(block);
	const size = tiles[0].canvas.width, frames = block.frames;
	const atlas = Object.assign(document.createElement('canvas'), {width: size * tiles.length, height: size * frames});
	const ctx = atlas.getContext('2d');
	tiles.forEach((tile, i) => ctx.drawImage(tile.canvas, i * size, 0));
	const quads = [];
	for (let cube of cubes) {
		const [x1, y1, z1] = cube.from, [x2, y2, z2] = cube.to;
		// corners: top left, bottom left, bottom right, top right
		const corners = {
			north: [[x2, y2, z1], [x2, y1, z1], [x1, y1, z1], [x1, y2, z1]],
			south: [[x1, y2, z2], [x1, y1, z2], [x2, y1, z2], [x2, y2, z2]],
			west: [[x1, y2, z1], [x1, y1, z1], [x1, y1, z2], [x1, y2, z2]],
			east: [[x2, y2, z2], [x2, y1, z2], [x2, y1, z1], [x2, y2, z1]],
			up: [[x1, y2, z1], [x1, y2, z2], [x2, y2, z2], [x2, y2, z1]],
			down: [[x1, y1, z2], [x1, y1, z1], [x2, y1, z1], [x2, y1, z2]],
		};
		const rad = cube.angle * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
		for (let face in cube.faces) {
			const {uv, tile} = cube.faces[face];
			const uvs = [[uv[0], uv[1]], [uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]]];
			quads.push(corners[face].map(([x, y, z], i) => [
				((x - 8) * cos + (z - 8) * sin + 8) / 16, y / 16, (-(x - 8) * sin + (z - 8) * cos + 8) / 16,
				(tile + uvs[i][0] / 16) / tiles.length, uvs[i][1] / 16, 0, 0, 0
			]));
		}
	}
	const flags = (block.solid ? FLAGS.solid : 0) | (block.glow ? FLAGS.glow : 0) | (block.translucent ? FLAGS.translucent : 0)
		| (full && block.full_occlude !== false ? FLAGS.full : 0);
	return encodeQasset({
		kind: 'block', flags, frames, frame_ms: block.frame_time * 50, width: atlas.width, height: size, quads,
		pixels: ctx.getImageData(0, 0, atlas.width, atlas.height).data
	});
}

async function exportQuestara(blocks) {
	const zip = new JSZip();
	for (let block of blocks) zip.file(`app/src/main/assets/questara/${block.id}.qasset`, blockToQasset(block));
	Blockbench.export({
		type: 'Questara Assets', extensions: ['zip'], name: 'questara_blocks', savetype: 'zip',
		content: await zip.generateAsync({type: 'blob'})
	});
}

export const BLOCK_PROMPT = `Reply with only JSON for a game block builder (Minecraft style voxel blocks).
{"blocks": [
 {"preset": "lantern"},
 {"id": "magic_ore", "pattern": "ore", "colors": ["#b44dff"], "glow": true},
 {"id": "pulse", "frames": 8, "frame_time": 2, "colors": ["#222244"], "code": "hypot(x-7.5,y-7.5) < 3 + 2*sin(f/n*2*PI) ? '#44ffee' : base"}
]}
preset: ${Object.keys(PRESETS).join(', ')}
pattern: ${Object.keys(PATTERNS).join(', ')}
shape: ${Object.keys(SHAPES).join(', ')}. Or custom "boxes": [{"from":[0,0,0],"to":[16,4,16],"texture":"name"}] in a 16x16x16 cell.
"textures": {"up": {...}, "down": {...}, "side": {...}, "name": {...}}, each with pattern, colors, code, or pixel art:
"palette": {"a": "#ff0000"}, "rows": [16 strings of 16 characters, "." keeps the pattern]. For animation "rows" may be a list of such frames.
"code" runs for every pixel and returns a color or base (the current color). Names: x, y (0..size-1, y down), f (frame), n (frames), s (size), top, side, bottom, rnd(a,b), noise(cell,dx,dy), mix(c1,c2,t), shade(c,k), sin cos abs floor min max sqrt hypot PI. Colors are '#rrggbb' or '#rrggbbaa'.
Other keys: size (16, 32, 64), frames (up to 32), frame_time (ticks), solid, glow, translucent.
MY BLOCKS: `;

const json = blocks => '{"blocks": [\n' + blocks.map(b => '  ' + JSON.stringify(b)).join(',\n') + '\n]}';
let last_text = json([{preset: 'lantern'}]);

function openDialog() {
	let dialog;
	const status = document.createElement('div');
	status.className = 'ai_builder_status';
	const preview = document.createElement('div');
	preview.className = 'ai_block_preview';
	let timer = null, animation = null;

	const show = (text, type) => {
		status.innerHTML = '';
		const line = document.createElement('div');
		line.className = 'ai_builder_status_line ' + type;
		line.textContent = text;
		status.append(line);
	};
	const getText = () => String(dialog.getFormResult().spec || '');

	// Returns the blocks, or null after showing the problem
	function check() {
		last_text = getText();
		clearInterval(animation);
		preview.innerHTML = '';
		try {
			const blocks = normalizeBlocks(parseSpecText(last_text).spec);
			if (!blocks.length) throw new Error('No blocks in the list');
			const thumbs = blocks.map(block => {
				const {tiles} = buildBlock(block);
				const canvas = Object.assign(document.createElement('canvas'), {width: tiles[0].canvas.width, height: tiles[0].canvas.width, title: block.id});
				preview.append(canvas);
				// lanterns and torches look best showing their flame
				const tile = tiles.find(t => t.name.endsWith('_flame')) || tiles[0];
				return {canvas, tile: tile.canvas, frames: block.frames};
			});
			let frame = 0;
			const draw = () => {
				if (frame && !preview.isConnected) return clearInterval(animation);
				for (let t of thumbs) {
					const ctx = t.canvas.getContext('2d');
					ctx.clearRect(0, 0, t.canvas.width, t.canvas.height);
					ctx.drawImage(t.tile, 0, -(frame % t.frames) * t.canvas.width);
				}
				frame++;
			};
			draw();
			animation = setInterval(draw, 150);
			show(`\u2714 Ready: ${blocks.map(b => b.id).join(', ')}`, 'ok');
			return blocks;
		} catch (err) {
			show('\u2716 ' + err.message, 'error');
			return null;
		}
	}
	function setText(text) {
		dialog.setFormValues({spec: text}, false);
		check();
	}
	function add(preset) {
		let blocks = [];
		try {
			const data = parseSpecText(getText()).spec;
			blocks = data.blocks || [];
		} catch (err) {}
		if (!blocks.some(b => (b.id || b.preset) == preset)) blocks.push({preset});
		setText(json(blocks));
	}
	const row = (buttons, click) => ({type: 'buttons', buttons, click});

	dialog = new Dialog({
		id: 'ai_block_builder',
		title: 'AI Block Builder',
		width: Math.min(720, window.innerWidth - 8),
		form_first: true,
		cancel_on_click_outside: false,
		lines: [preview, status],
		form: {
			preset: {type: 'select', label: 'Add block', options: Object.fromEntries([['', 'Choose...']].concat(Object.keys(PRESETS).map(k => [k, k.replace(/_/g, ' ')]))), value: ''},
			tools: row(['All Game Blocks', 'Copy AI Prompt', 'Paste', 'Upload JSON', 'Clear'], i => {
				if (i == 0) return setText(json(Object.keys(PRESETS).map(preset => ({preset}))));
				if (i == 1) {
					Clipbench.setText(BLOCK_PROMPT);
					return Blockbench.showQuickMessage('AI prompt copied', 1500);
				}
				if (i == 2) return readClipboardText().then(text => text ? setText(text) : Blockbench.showQuickMessage('Long-press the box and choose Paste', 3000));
				if (i == 3) return Blockbench.import({extensions: ['json', 'txt'], type: 'Block JSON', readtype: 'text'}, files => setText(String(files[0].content)));
				setText(json([]));
			}),
			spec: {type: 'textarea', label: 'Block JSON', full_width: true, value: last_text,
				height: Math.round(Math.max(130, Math.min(300, window.innerHeight * 0.3)))},
			output: row(['Check', 'Open in Editor', 'Export for Questara'], i => {
				const blocks = check();
				if (!blocks || i == 0) return;
				try {
					if (i == 2) return exportQuestara(blocks);
					dialog.hide();
					openInEditor(blocks[blocks.length - 1]);
				} catch (err) {
					console.error(err);
					Blockbench.showQuickMessage(err.message, 5000);
				}
			}),
		},
		buttons: ['dialog.close'],
		onFormChange(result) {
			if (result.preset) {
				dialog.setFormValues({preset: ''}, false);
				return add(result.preset);
			}
			clearTimeout(timer);
			timer = setTimeout(check, 500);
		},
	});
	dialog.show();
	check();
}

BARS.defineActions(function() {
	new Action('ai_block_builder', {
		name: 'AI Block Builder',
		description: 'Build game blocks with painted pixels and animation',
		icon: 'view_in_ar',
		category: 'file',
		click: openDialog
	});
});
