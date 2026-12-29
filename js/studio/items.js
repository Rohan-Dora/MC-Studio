// Held items as small voxel sprites (original pixel art drawn in code)

const METALS = {wooden: '#a0764a', stone: '#8d9096', iron: '#d8dce2', golden: '#ffd84a', diamond: '#4fe8d8', netherite: '#54484f'};

function sprite(kind, metal) {
	const px = new Map();
	const dark = '#1b1720', wood = '#8a5a2b';
	const set = (x, y, c) => px.set(x + ',' + y, c);
	const rect = (x, y, w, h, c) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) set(x + i, y + j, c); };
	// x: -8..7 across, y: along the item, 0 = grip
	if (kind === 'sword') {
		rect(-1, -3, 2, 1, dark); rect(0, -2, 1, 4, wood); rect(-1, -2, 1, 4, wood);
		rect(-4, 2, 8, 1, dark); rect(-1, 3, 2, 11, metal); rect(-2, 3, 1, 10, dark); rect(1, 3, 1, 10, dark); rect(-1, 14, 2, 1, dark);
		rect(-1, 4, 1, 9, '#ffffff');
	} else if (kind === 'mace') {
		rect(-1, -3, 2, 13, wood); rect(-1, -4, 2, 1, dark);
		rect(-4, 10, 8, 6, '#565a66'); rect(-3, 11, 6, 4, '#767c8a'); rect(-2, 16, 4, 1, '#565a66'); rect(-5, 12, 10, 2, '#3b3e49');
	} else if (kind === 'axe') {
		rect(-1, -3, 2, 16, wood); rect(1, 7, 4, 6, metal); rect(5, 8, 1, 6, dark); rect(-3, 9, 2, 3, metal);
	} else if (kind === 'pickaxe') {
		rect(-1, -3, 2, 15, wood); rect(-6, 11, 12, 2, metal); rect(-7, 9, 1, 3, metal); rect(6, 9, 1, 3, metal);
	} else if (kind === 'shield') {
		rect(-5, -7, 10, 16, '#6b4a2a'); rect(-6, -7, 1, 16, '#c9ced8'); rect(5, -7, 1, 16, '#c9ced8'); rect(-5, 9, 10, 1, '#c9ced8'); rect(-5, -8, 10, 1, '#c9ced8'); rect(-1, -3, 2, 8, '#c9ced8');
	} else if (kind === 'bow') {
		for (let y = -8; y <= 8; y++) { set(Math.round(4 - (y * y) / 16), y, wood); set(-1, y, '#e8e8ee'); }
	} else if (kind === 'apple') {
		rect(-3, -2, 6, 6, metal === METALS.golden ? metal : '#e63946'); rect(0, 4, 1, 2, wood);
	} else return null;
	return px;
}

export function buildItem(name) {
	const parts = String(name).toLowerCase().split('_');
	const kind = parts.pop();
	const metal = METALS[parts[0]] || METALS.diamond;
	const px = sprite(kind, metal);
	if (!px) return null;
	const group = new THREE.Group();
	const flat = new THREE.Group();
	const geo = new THREE.BoxGeometry(1, 1, 1);
	const materials = {};
	for (const [key, color] of px) {
		const [x, y] = key.split(',').map(Number);
		const mat = materials[color] || (materials[color] = new THREE.MeshLambertMaterial({color}));
		const mesh = new THREE.Mesh(geo, mat);
		mesh.position.set(x + 0.5, y + 0.5, 0);
		mesh.castShadow = true;
		flat.add(mesh);
	}
	group.add(flat);
	if (kind === 'shield') {
		group.position.z = -2.5;
	} else {
		// blade lies in the vertical plane and points forward out of the fist
		flat.rotation.y = Math.PI / 2;
		group.rotation.x = -Math.PI / 2;
	}
	return group;
}
