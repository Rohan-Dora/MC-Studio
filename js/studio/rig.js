// Player rig built from a 64x64 skin. Units: 1 = 1 skin pixel, Y up, front = -Z, the player's right = +X.
import {buildItem} from './items';

const DEG = Math.PI / 180;

// Box whose faces are mapped from the Minecraft skin layout. (w,h,d) is the full part, the slice
// [from, from + len] counts rows from the top and lets a limb be split at the elbow / knee.
export function skinBox(w, h, d, u, v, inflate, from = 0, len = h) {
	const x = w / 2 + inflate, z = d / 2 + inflate;
	const top = from === 0 ? inflate : 0, bottom = from + len === h ? inflate : 0;
	const y1 = top, y0 = -len - bottom;
	const faces = [
		// corners as seen from outside: top-left, top-right, bottom-left, bottom-right
		[[x, y1, -z], [-x, y1, -z], [x, y0, -z], [-x, y0, -z], u + d, v + d + from, w, len],
		[[-x, y1, z], [x, y1, z], [-x, y0, z], [x, y0, z], u + 2 * d + w, v + d + from, w, len],
		[[x, y1, z], [x, y1, -z], [x, y0, z], [x, y0, -z], u, v + d + from, d, len],
		[[-x, y1, -z], [-x, y1, z], [-x, y0, -z], [-x, y0, z], u + d + w, v + d + from, d, len],
		[[x, y1, z], [-x, y1, z], [x, y1, -z], [-x, y1, -z], u + d, v, w, d],
		[[x, y0, z], [-x, y0, z], [x, y0, -z], [-x, y0, -z], u + d + w, v, w, d],
	];
	const pos = [], uv = [], index = [];
	faces.forEach(([a, b, c, dd, fu, fv, fw, fh], i) => {
		for (const p of [a, b, c, dd]) pos.push(...p);
		const u0 = fu / 64, u1 = (fu + fw) / 64, v0 = 1 - fv / 64, v1 = 1 - (fv + fh) / 64;
		uv.push(u0, v0, u1, v0, u0, v1, u1, v1);
		const n = i * 4;
		index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
	});
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	geo.setIndex(index);
	geo.computeVertexNormals();
	return geo;
}

export function pixelTexture(canvas) {
	const tex = new THREE.CanvasTexture(canvas);
	tex.magFilter = THREE.NearestFilter;
	tex.minFilter = THREE.NearestFilter;
	tex.generateMipmaps = false;
	return tex;
}

const geometryCache = {};
function cachedBox(...args) {
	const key = args.join(',');
	return geometryCache[key] || (geometryCache[key] = skinBox(...args));
}

export function buildPlayer(skin, opts = {}) {
	const slim = opts.slim !== undefined ? !!opts.slim : skin.slim;
	const aw = slim ? 3 : 4;
	const map = pixelTexture(skin.canvas);
	const materials = [
		new THREE.MeshLambertMaterial({map, alphaTest: 0.5, side: THREE.FrontSide}),
		new THREE.MeshLambertMaterial({map, alphaTest: 0.5, side: THREE.DoubleSide}),
	];
	const root = new THREE.Group();
	const bones = {}, joints = {}, hands = {};

	const joint = (parent, x, y, z) => {
		const g = new THREE.Group();
		g.position.set(x, y, z);
		g.rotation.order = 'ZYX';
		g.userData.home = g.position.clone();
		parent.add(g);
		return g;
	};
	const part = (parent, w, h, d, inner, outer, inflate, from, len, offsetY) => {
		[[inner, 0, 0], [outer, inflate, 1]].forEach(([[u, v], grow, layer]) => {
			if (layer && opts.layers === false) return;
			const mesh = new THREE.Mesh(cachedBox(w, h, d, u, v, grow, from, len), materials[layer]);
			mesh.position.y = offsetY;
			mesh.castShadow = true;
			mesh.receiveShadow = true;
			parent.add(mesh);
		});
	};

	bones.body = joint(root, 0, 12, 0);
	part(bones.body, 8, 12, 4, [16, 16], [16, 32], 0.25, 0, 12, 12);
	bones.head = joint(bones.body, 0, 12, 0);
	part(bones.head, 8, 8, 8, [0, 0], [32, 0], 0.5, 0, 8, 8);

	for (const [name, side, inner, outer] of [['rightArm', 1, [40, 16], [40, 32]], ['leftArm', -1, [32, 48], [48, 48]]]) {
		// shoulder pivot sits 2 below the top of the arm, like in game
		bones[name] = joint(bones.body, side * (4 + aw / 2), 10, 0);
		part(bones[name], aw, 12, 4, inner, outer, 0.25, 0, 6, 2);
		joints[name] = joint(bones[name], 0, -4, 0);
		part(joints[name], aw, 12, 4, inner, outer, 0.25, 6, 6, 0);
		hands[name] = joint(joints[name], 0, -5, 0);
	}
	for (const [name, side, inner, outer] of [['rightLeg', 1, [0, 16], [0, 32]], ['leftLeg', -1, [16, 48], [0, 48]]]) {
		bones[name] = joint(root, side * 2, 12, 0);
		part(bones[name], 4, 12, 4, inner, outer, 0.25, 0, 6, 0);
		joints[name] = joint(bones[name], 0, -6, 0);
		part(joints[name], 4, 12, 4, inner, outer, 0.25, 6, 6, 0);
	}

	const held = {};
	return {
		object: root,
		materials,
		textures: [map],
		pose(state) {
			for (const name in bones) {
				const bone = bones[name], b = state.bones[name];
				if (b) {
					bone.rotation.set(b.rot[0] * DEG, b.rot[1] * DEG, b.rot[2] * DEG);
					bone.position.copy(bone.userData.home).add({x: b.pos[0], y: b.pos[1], z: b.pos[2]});
				} else {
					bone.rotation.set(0, 0, 0);
					bone.position.copy(bone.userData.home);
				}
			}
			for (const name in joints) {
				const bend = state.bend[name] || 0;
				joints[name].rotation.x = (name.endsWith('Arm') ? bend : -bend) * DEG;
			}
			for (const name in hands) {
				const want = state.items[name] || null;
				const have = held[name];
				if ((have ? have.name : null) === want) continue;
				if (have) hands[name].remove(have.mesh);
				delete held[name];
				if (want) {
					const mesh = buildItem(want);
					if (mesh) {
						hands[name].add(mesh);
						held[name] = {name: want, mesh};
					}
				}
			}
		},
	};
}
