// Export for Questara: any block, mob or weapon -> one .qasset file the game loads from assets/questara/
//
// Format (little endian):
//   "QSA1", u8 kind (0 block, 1 mob, 2 weapon), u8 flags, u8 frames, u8 0,
//   u16 frame_ms, u16 width, u16 frame_height, u32 quads,
//   quads * 4 vertices * f32 [x, y, z (blocks), u, v (0..1 inside a frame), swing, pivot_y, pivot_z],
//   width * frame_height * frames * RGBA

export const KINDS = ['block', 'mob', 'weapon'];
export const FLAGS = {solid: 1, glow: 2, translucent: 4, full: 16};

export function encodeQasset({kind, flags, frames, frame_ms, width, height, quads, pixels}) {
	const header = 18;
	const floats = quads.length * 32;
	const buffer = new ArrayBuffer(header + floats * 4 + pixels.length);
	const view = new DataView(buffer);
	[81, 83, 65, 49, KINDS.indexOf(kind), flags, frames, 0].forEach((b, i) => view.setUint8(i, b));
	view.setUint16(8, frame_ms, true);
	view.setUint16(10, width, true);
	view.setUint16(12, height, true);
	view.setUint32(14, quads.length, true);
	let offset = header;
	for (let quad of quads) {
		for (let vertex of quad) {
			for (let value of vertex) {
				view.setFloat32(offset, value, true);
				offset += 4;
			}
		}
	}
	new Uint8Array(buffer, offset).set(pixels);
	return buffer;
}

export const assetFileName = name => (String(name || 'asset').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'asset') + '.qasset';

// Puts all textures side by side; animated ones stay a vertical strip of frames
export function buildAtlas(textures) {
	if (!textures.length) throw new Error('The model has no texture');
	const infos = textures.map(tex => {
		const frames = tex.frameCount || 1;
		return {tex, frames, width: tex.canvas.width, height: Math.floor(tex.canvas.height / frames)};
	});
	const frames = Math.min(255, Math.max(...infos.map(i => i.frames)));
	const width = infos.reduce((sum, i) => sum + i.width, 0);
	const height = Math.max(...infos.map(i => i.height));
	if (width > 2048 || height * frames > 4096) throw new Error('Textures are too large for a phone (max 2048 x 4096)');
	const canvas = Object.assign(document.createElement('canvas'), {width, height: height * frames});
	const ctx = canvas.getContext('2d');
	let x = 0;
	for (let info of infos) {
		info.x = x;
		for (let f = 0; f < frames; f++) {
			ctx.drawImage(info.tex.canvas, 0, (f % info.frames) * info.height, info.width, info.height, x, f * height, info.width, info.height);
		}
		x += info.width;
	}
	return {infos, frames, width, height, pixels: ctx.getImageData(0, 0, width, height * frames).data};
}

// Legs, arms and wings swing while a mob walks
function swingOf(cube) {
	for (let group = cube.parent; group instanceof Group; group = group.parent) {
		const limb = /leg|arm|wing/i.exec(group.name);
		if (!limb) continue;
		const [x, y, z] = group.origin;
		const sign = (x > 0 ? 1 : -1) * (z > 0 ? -1 : 1) * (limb[0].toLowerCase() == 'arm' ? -1 : 1);
		return [sign, y / 16, z / 16];
	}
	return [0, 0, 0];
}

// Reads the open project from Blockbench's own preview geometry, so rotations and UVs match what you see
export function collectProject(kind) {
	const cubes = Cube.all.filter(cube => cube.export !== false && cube.visibility !== false);
	if (!cubes.length) throw new Error('Nothing to export: the model needs at least one visible cube');
	const textures = [];
	for (let cube of cubes) {
		for (let key in cube.faces) {
			const tex = cube.faces[key].getTexture();
			if (tex && !textures.includes(tex)) textures.push(tex);
		}
	}
	const atlas = buildAtlas(textures);
	const root = Project.model_3d;
	root.updateMatrixWorld(true);
	const to_model = new THREE.Matrix4().copy(root.matrixWorld).invert();
	// Blocks live in 0..16. Models centred on the origin are moved into the cell
	const centred = kind == 'block' && cubes.some(c => c.from[0] < 0 || c.from[2] < 0);
	const shift = centred ? 8 : 0;
	const point = new THREE.Vector3();
	const matrix = new THREE.Matrix4();
	const quads = [];

	for (let cube of cubes) {
		Cube.preview_controller.updateUV(cube, false);
		const {geometry} = cube.mesh;
		const swing = kind == 'mob' ? swingOf(cube) : [0, 0, 0];
		matrix.multiplyMatrices(to_model, cube.mesh.matrixWorld);
		Canvas.face_order.forEach((fkey, i) => {
			const tex = cube.faces[fkey].getTexture();
			if (cube.faces[fkey].texture === null || !tex) return;
			const info = atlas.infos.find(info => info.tex == tex);
			quads.push([0, 2, 3, 1].map(corner => {
				const index = i * 4 + corner;
				point.fromBufferAttribute(geometry.attributes.position, index).applyMatrix4(matrix);
				const u = geometry.attributes.uv.getX(index);
				const v = (1 - geometry.attributes.uv.getY(index)) * info.frames;
				return [
					(point.x + shift) / 16, point.y / 16, (point.z + shift) / 16,
					(info.x + u * info.width) / atlas.width, v * info.height / atlas.height,
					...swing
				];
			}));
		});
		Cube.preview_controller.updateUV(cube);
	}
	const animated = atlas.infos.find(i => i.frames > 1);
	const full = kind == 'block' && cubes.some(c => c.rotation.every(r => !r)
		&& [0, 1, 2].every(i => c.from[i] + (i == 1 ? 0 : shift) == 0 && c.to[i] + (i == 1 ? 0 : shift) == 16));
	return {
		full,
		asset: {kind, quads, frames: atlas.frames, frame_ms: (animated?.tex.frame_time || 2) * 50, width: atlas.width, height: atlas.height, pixels: atlas.pixels}
	};
}

function guessKind() {
	if (Format.id == 'java_block') return Project.name.match(/sword|axe|bow|dagger|spear|hammer|staff|gun|hoe|shovel/i) ? 'weapon' : 'block';
	if (Group.all.some(g => /leg|head|body|wing/i.test(g.name))) return 'mob';
	if (Group.all.some(g => g.name == 'root_item')) return 'weapon';
	return 'block';
}

export function openQuestaraExport() {
	if (!Project) return;
	const name = Project.name || Project.geometry_name || 'asset';
	const liquid = /water|lava/i.test(name);
	new Dialog({
		id: 'questara_export',
		title: 'Export for Questara',
		form: {
			name: {type: 'text', label: 'Name', value: assetFileName(name).replace('.qasset', '')},
			kind: {type: 'select', label: 'Type', options: {block: 'Block', mob: 'Mob', weapon: 'Weapon / Tool'}, value: guessKind()},
			solid: {type: 'checkbox', label: 'Solid (block you cannot walk through)', value: !liquid},
			glow: {type: 'checkbox', label: 'Glows', value: /lava|lantern|torch|glow/i.test(name)},
			translucent: {type: 'checkbox', label: 'See-through', value: /water|glass/i.test(name)},
		},
		onConfirm(form) {
			try {
				const {asset, full} = collectProject(form.kind);
				asset.flags = (form.solid ? FLAGS.solid : 0) | (form.glow ? FLAGS.glow : 0) | (form.translucent ? FLAGS.translucent : 0) | (full ? FLAGS.full : 0);
				Blockbench.export({
					type: 'Questara Asset', extensions: ['qasset'], name: assetFileName(form.name),
					content: encodeQasset(asset), savetype: 'buffer'
				}, () => Blockbench.showQuickMessage('Put the file in app/src/main/assets/questara/', 4000));
			} catch (err) {
				console.error(err);
				Blockbench.showQuickMessage(err.message, 5000);
			}
		}
	}).show();
}

BARS.defineActions(function() {
	new Action('export_questara', {
		name: 'Export for Questara',
		description: 'Save this block, mob or weapon as a .qasset file for the Questara game',
		icon: 'sports_esports',
		category: 'file',
		condition: () => !!Project,
		click: openQuestaraExport
	});
});
