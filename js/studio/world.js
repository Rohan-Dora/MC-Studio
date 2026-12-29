// Instanced voxel blocks (one draw call per list) and AI Builder models
import {buildModelFromSpec, parseSpecText} from '../io/ai_builder';
import {pixelTexture} from './rig';

const BLOCK = 16;
let blockTexture = null;

function noiseTexture() {
	if (blockTexture) return blockTexture;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 16;
	const ctx = canvas.getContext('2d');
	for (let x = 0; x < 16; x++) {
		for (let y = 0; y < 16; y++) {
			const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
			const v = Math.round(205 + (n - Math.floor(n)) * 50);
			ctx.fillStyle = `rgb(${v},${v},${v})`;
			ctx.fillRect(x, y, 1, 1);
		}
	}
	blockTexture = pixelTexture(canvas);
	return blockTexture;
}

export function buildVoxels(list) {
	const material = new THREE.MeshLambertMaterial({map: noiseTexture()});
	const geometry = new THREE.BoxGeometry(BLOCK, BLOCK, BLOCK);
	const mesh = new THREE.InstancedMesh(geometry, material, list.length);
	const matrix = new THREE.Matrix4(), color = new THREE.Color();
	list.forEach((v, i) => {
		// block [0,-1,0] has its top face at y = 0
		matrix.makeTranslation((+v[0] || 0) * BLOCK, (+v[1] || 0) * BLOCK + BLOCK / 2, (+v[2] || 0) * BLOCK);
		mesh.setMatrixAt(i, matrix);
		mesh.setColorAt(i, color.set(v[3] || '#888888'));
	});
	mesh.frustumCulled = false;
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	const object = new THREE.Group();
	object.add(mesh);
	return {object, materials: [material], geometries: [geometry]};
}

const DEG = Math.PI / 180;
const FACE_ORDER = ['east', 'west', 'up', 'down', 'south', 'north']; // BoxGeometry face order

// Turns the .bbmodel JSON produced by AI Builder into posable meshes
export function buildSpecModel(spec) {
	if (typeof spec === 'string') spec = parseSpecText(spec).spec;
	const {model} = buildModelFromSpec(spec);
	const {width, height} = model.resolution;
	const texCanvas = document.createElement('canvas');
	texCanvas.width = width;
	texCanvas.height = height;
	const tex = pixelTexture(texCanvas);
	const img = new Image();
	const ready = new Promise(resolve => {
		img.onload = () => { texCanvas.getContext('2d').drawImage(img, 0, 0); tex.needsUpdate = true; resolve(); };
		img.onerror = resolve;
	});
	img.src = model.textures[0].source;
	const material = new THREE.MeshLambertMaterial({map: tex, alphaTest: 0.5});
	const elements = new Map(model.elements.map(e => [e.uuid, e]));
	const bones = {}, geometries = [];

	function cube(e, parent, parentOrigin) {
		const size = [0, 1, 2].map(i => e.to[i] - e.from[i] + 2 * (e.inflate || 0));
		const geo = new THREE.BoxGeometry(Math.max(size[0], 0.01), Math.max(size[1], 0.01), Math.max(size[2], 0.01));
		const uv = geo.attributes.uv;
		FACE_ORDER.forEach((face, f) => {
			const r = e.faces[face].uv;
			let [u0, v0, u1, v1] = [r[0] / width, 1 - r[1] / height, r[2] / width, 1 - r[3] / height];
			const i = f * 4;
			uv.setXY(i, u0, v0); uv.setXY(i + 1, u1, v0); uv.setXY(i + 2, u0, v1); uv.setXY(i + 3, u1, v1);
		});
		geometries.push(geo);
		const pivot = new THREE.Group();
		pivot.rotation.order = 'ZYX';
		pivot.position.set(...[0, 1, 2].map(i => e.origin[i] - parentOrigin[i]));
		pivot.rotation.set(...e.rotation.map(d => d * DEG));
		const mesh = new THREE.Mesh(geo, material);
		mesh.position.set(...[0, 1, 2].map(i => (e.from[i] + e.to[i]) / 2 - e.origin[i]));
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		pivot.add(mesh);
		parent.add(pivot);
	}
	function walk(node, parent, parentOrigin) {
		if (typeof node === 'string') {
			const e = elements.get(node);
			if (e && e.visibility !== false) cube(e, parent, parentOrigin);
			return;
		}
		const g = new THREE.Group();
		g.rotation.order = 'ZYX';
		g.position.set(...[0, 1, 2].map(i => node.origin[i] - parentOrigin[i]));
		g.userData.home = g.position.clone();
		g.userData.rest = node.rotation.map(d => d * DEG);
		g.rotation.set(...g.userData.rest);
		parent.add(g);
		bones[node.name] = g;
		node.children.forEach(c => walk(c, g, node.origin));
	}
	const object = new THREE.Group();
	model.outliner.forEach(n => walk(n, object, [0, 0, 0]));
	return {
		object, materials: [material], textures: [tex], geometries, ready,
		pose(state) {
			for (const name in bones) {
				const g = bones[name], b = state.bones[name], rest = g.userData.rest;
				g.rotation.set(...rest.map((r, i) => r + (b ? b.rot[i] * DEG : 0)));
				g.position.copy(g.userData.home);
				if (b) g.position.add({x: b.pos[0], y: b.pos[1], z: b.pos[2]});
			}
		},
	};
}
