// Applies frame states from the runtime to a private three.js scene (never the editor's scene)
import {assets, generatedSkin, cleanName} from './assets';
import {buildPlayer} from './rig';
import {textTexture, rectTexture} from './text';
import {buildVoxels, buildSpecModel} from './world';
import {buildParticles, Post, uniformValue} from './fx';

const DEG = Math.PI / 180;
// world units per canvas pixel for text and cards placed in the 3D world
const WORLD_PX = 0.1;

export class StudioRenderer {
	constructor(canvas) {
		this.canvas = canvas;
		this.renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
		this.renderer.setPixelRatio(1);
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
		this.post = new Post(this.renderer);
		this.scene = new THREE.Scene();
		this.overlay = new THREE.Scene();
		this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 1, 8000);
		this.overlayCamera = new THREE.OrthographicCamera(-640, 640, 360, -360, -100, 100);
		this.ambient = new THREE.AmbientLight();
		this.sun = new THREE.DirectionalLight();
		this.sun.shadow.mapSize.set(2048, 2048);
		this.scene.add(this.ambient, this.sun, this.sun.target);
		this.ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({transparent: true}));
		this.ground.rotation.x = -Math.PI / 2;
		this.ground.receiveShadow = true;
		this.scene.add(this.ground);
		this.entries = new Map();
		this.meta = {width: 1280, height: 720, fps: 30, duration: 4};
		this.warnings = [];
	}

	dispose() {
		this.clear();
		Object.values(this.post.targets).forEach(t => t.dispose());
		this.renderer.dispose();
		this.renderer.forceContextLoss();
	}

	clear() {
		for (const entry of this.entries.values()) {
			if (entry.object) entry.object.parent && entry.object.parent.remove(entry.object);
			(entry.materials || []).forEach(m => m.dispose());
			(entry.textures || []).forEach(t => t.dispose());
			(entry.geometries || []).forEach(g => g.dispose());
		}
		this.entries.clear();
		this.post.userShaders.forEach(s => s.material.dispose());
		this.post.userShaders.clear();
	}

	setSize(meta, factor = 1) {
		this.meta = meta;
		const w = Math.round(meta.width * factor / 2) * 2, h = Math.round(meta.height * factor / 2) * 2;
		this.renderer.setSize(w, h, false);
		this.width = w;
		this.height = h;
		this.camera.aspect = meta.width / meta.height;
		Object.assign(this.overlayCamera, {left: -meta.width / 2, right: meta.width / 2, top: meta.height / 2, bottom: -meta.height / 2});
		this.overlayCamera.updateProjectionMatrix();
	}

	async load(meta, defs) {
		this.clear();
		this.warnings = [];
		this.setSize(meta);
		const waits = [];
		let players = defs.filter(d => d.kind === 'player').length;
		const skinCache = {};
		for (const def of defs) {
			const o = def.opts || {};
			let entry;
			if (def.kind === 'player') {
				const name = cleanName(o.skin || def.id);
				let skin = assets.skins[name];
				if (!skin) {
					skin = skinCache[name] || (skinCache[name] = generatedSkin(name));
					if (o.skin && !this.warnings.some(w => w.includes(`"${o.skin}"`))) this.warnings.push(`Skin "${o.skin}" is not uploaded; a placeholder is used`);
				}
				// large crowds drop the outer layer to stay smooth
				entry = buildPlayer(skin, {slim: o.slim, layers: o.layers !== undefined ? o.layers : players <= 60});
			} else if (def.kind === 'model') {
				entry = buildSpecModel(o.spec);
				if (entry.ready) waits.push(entry.ready);
			} else if (def.kind === 'voxels') {
				entry = buildVoxels(o.list || []);
			} else if (def.kind === 'particles') {
				entry = buildParticles(o);
			} else if (def.kind === 'box' || def.kind === 'plane') {
				const size = o.size || [8, 8, 8];
				const geometry = def.kind === 'box' ? new THREE.BoxGeometry(size[0], size[1], size[2] === undefined ? size[0] : size[2]) : new THREE.PlaneGeometry(size[0], size[1]);
				const material = o.emissive ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial();
				if (def.kind === 'plane') material.side = THREE.DoubleSide;
				const mesh = new THREE.Mesh(geometry, material);
				mesh.castShadow = def.kind === 'box';
				mesh.receiveShadow = true;
				const object = new THREE.Group();
				object.add(mesh);
				entry = {object, materials: [material], geometries: [geometry], mesh, defaultColor: o.color || '#cccccc'};
			} else if (def.kind === 'text' || def.kind === 'rect') {
				const material = new THREE.MeshBasicMaterial({transparent: true, alphaTest: 0.02, side: THREE.DoubleSide});
				const geometry = new THREE.PlaneGeometry(1, 1);
				const mesh = new THREE.Mesh(geometry, material);
				const object = new THREE.Group();
				object.add(mesh);
				entry = {object, materials: [material], geometries: [geometry], mesh, screen: !!o.screen};
			} else if (def.kind === 'shader') {
				this.post.compile(def.id, o.glsl);
				entry = {shader: true};
			} else {
				entry = {object: new THREE.Group()};
			}
			entry.def = def;
			this.entries.set(def.id, entry);
			if (entry.object) (entry.screen ? this.overlay : this.scene).add(entry.object);
		}
		await Promise.all(waits);
	}

	apply(data, t) {
		const {objects, view} = data;
		const shaders = [];
		for (const s of objects) {
			const entry = this.entries.get(s.id);
			if (!entry) continue;
			if (entry.shader) {
				if (s.visible) shaders.push({id: s.id, state: s, entry});
				continue;
			}
			const obj = entry.object;
			const root = entry.screen ? this.overlay : this.scene;
			const parent = s.parent && this.entries.get(s.parent);
			let target = parent && parent.object ? parent.object : root;
			// refuse parent loops
			for (let p = target; p; p = p.parent) if (p === obj) target = root;
			if (obj.parent !== target) target.add(obj);
			obj.visible = s.visible && s.opacity > 0.001;
			obj.position.set(s.pos[0], s.pos[1], s.pos[2]);
			obj.rotation.order = 'YXZ';
			obj.rotation.set(s.rot[0] * DEG, s.rot[1] * DEG, s.rot[2] * DEG);
			obj.scale.set(...s.scale.map(v => v || 0.00001));
			if (!obj.visible) continue;

			const def = entry.def, o = def.opts || {};
			if (entry.pose) entry.pose(s);
			if (entry.update) entry.update(t, s);
			if (def.kind === 'text' || def.kind === 'rect') {
				const tex = def.kind === 'text'
					? textTexture(s.text === undefined ? '' : s.text, Object.assign({}, o, s.color ? {color: s.color} : null))
					: rectTexture(o, s.size || o.size || [200, 100], s.color || '#ffffff');
				if (entry.mesh.material.map !== tex.tex) {
					entry.mesh.material.map = tex.tex;
					entry.mesh.material.needsUpdate = true;
				}
				const unit = entry.screen ? 1 : WORLD_PX;
				entry.mesh.scale.set(tex.w * unit, tex.h * unit, 1);
				if (entry.screen) entry.mesh.renderOrder = o.layer !== undefined ? o.layer : (def.kind === 'text' ? 1 : 0);
				else if (o.billboard !== false) {
					// face the camera, then keep the object's own roll
					entry.faceCamera = true;
				}
			}
			const materials = entry.materials || [];
			for (const m of materials) {
				const see = s.opacity < 0.999;
				if (def.kind !== 'text' && def.kind !== 'rect' && def.kind !== 'particles' && m.transparent !== see) {
					m.transparent = see;
					m.needsUpdate = true;
				}
				m.opacity = s.opacity;
				if (def.kind === 'player' || def.kind === 'model') m.color.set(s.color || '#ffffff');
			}
			if (def.kind === 'box' || def.kind === 'plane') entry.mesh.material.color.set(s.color || entry.defaultColor);
		}

		const cam = view.camera;
		this.camera.position.set(...cam.pos);
		if (cam.shake) {
			const n = k => Math.sin(t * 61.7 + k) * 0.6 + Math.sin(t * 37.3 + k * 2.1) * 0.4;
			this.camera.position.x += n(1) * cam.shake;
			this.camera.position.y += n(2) * cam.shake;
		}
		this.camera.up.set(0, 1, 0);
		this.camera.lookAt(...cam.look);
		if (cam.roll) this.camera.rotateZ(cam.roll * DEG);
		this.camera.fov = cam.fov;
		this.camera.updateProjectionMatrix();

		this.scene.updateMatrixWorld();
		for (const entry of this.entries.values()) {
			if (!entry.faceCamera || !entry.object.visible) continue;
			const q = new THREE.Quaternion();
			entry.object.getWorldQuaternion(q);
			entry.mesh.quaternion.copy(q.invert()).multiply(this.camera.quaternion);
			const state = objects.find(s => s.id === entry.def.id);
			entry.mesh.rotateZ(state.rot[2] * DEG);
		}

		this.ambient.color.set(view.ambient.color);
		this.ambient.intensity = view.ambient.intensity;
		this.sun.color.set(view.sun.color);
		this.sun.intensity = view.sun.intensity;
		const look = cam.look, sp = view.sun.pos;
		this.sun.position.set(look[0] + sp[0] * 4, look[1] + sp[1] * 4, look[2] + sp[2] * 4);
		this.sun.target.position.set(...look);
		const shadows = !!(view.sun.shadows || view.ground);
		this.sun.castShadow = shadows;
		if (shadows) {
			const range = Math.max(60, Math.min(600, this.camera.position.distanceTo(this.sun.target.position)));
			Object.assign(this.sun.shadow.camera, {left: -range, right: range, top: range, bottom: -range, near: 1, far: 2000});
			this.sun.shadow.camera.updateProjectionMatrix();
			this.sun.shadow.bias = -0.0008;
		}
		this.ground.visible = !!view.ground;
		if (view.ground) {
			this.ground.position.y = view.ground.y - 0.02;
			this.ground.material.opacity = view.ground.opacity;
		}
		this.frameView = view;
		this.frameShaders = shaders;
		this.time = t;
	}

	background(colors) {
		if (colors.length === 1) {
			this.scene.background = new THREE.Color(colors[0]);
			return;
		}
		const key = colors.join();
		if (this.bgKey !== key) {
			const canvas = document.createElement('canvas');
			canvas.width = 4;
			canvas.height = 256;
			const ctx = canvas.getContext('2d');
			const grad = ctx.createLinearGradient(0, 0, 0, 256);
			colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
			ctx.fillStyle = grad;
			ctx.fillRect(0, 0, 4, 256);
			if (this.bgTexture) this.bgTexture.dispose();
			this.bgTexture = new THREE.CanvasTexture(canvas);
			this.bgKey = key;
		}
		this.scene.background = this.bgTexture;
	}

	// Renders the applied state into `output` (null = the canvas)
	draw(output = null) {
		const view = this.frameView;
		if (!view) return;
		const r = this.renderer, post = this.post, w = this.width, h = this.height;
		const p = view.post;
		const dof = p.dof ? Object.assign({focus: this.camera.position.distanceTo(new THREE.Vector3(...view.camera.look)), aperture: 1}, p.dof === true ? {} : p.dof) : null;
		this.background(view.bg);

		let current = post.target(dof ? 'sceneDepth' : 'scene', w, h, dof ? {depth: true} : {msaa: true});
		r.setRenderTarget(current);
		r.render(this.scene, this.camera);
		let spare = post.target('a', w, h), other = post.target('b', w, h);
		const swap = () => {
			const next = current === spare ? other : spare;
			return next;
		};
		if (dof) {
			const u = post.dof.uniforms;
			u.tDepth.value = current.depthTexture;
			u.focus.value = Math.max(1, dof.focus);
			u.aperture.value = dof.aperture;
			u.near.value = this.camera.near;
			u.far.value = this.camera.far;
			u.texel.value.set(1 / w, 1 / h);
			post.pass(post.dof, current.texture, spare);
			current = spare;
		}
		if (p.bloom || p.vignette) {
			const bloom = p.bloom ? Object.assign({strength: 0.8, threshold: 0.8}, typeof p.bloom === 'number' ? {strength: p.bloom} : p.bloom === true ? {} : p.bloom) : {strength: 0, threshold: 1};
			const hw = Math.max(2, w >> 2), hh = Math.max(2, h >> 2);
			const b1 = post.target('bloom1', hw, hh), b2 = post.target('bloom2', hw, hh);
			post.bright.uniforms.threshold.value = bloom.threshold;
			post.pass(post.bright, current.texture, b1);
			for (const radius of [1, 2]) {
				post.blur.uniforms.dir.value.set(radius / hw, 0);
				post.pass(post.blur, b1.texture, b2);
				post.blur.uniforms.dir.value.set(0, radius / hh);
				post.pass(post.blur, b2.texture, b1);
			}
			post.combine.uniforms.tBloom.value = b1.texture;
			post.combine.uniforms.strength.value = bloom.strength;
			post.combine.uniforms.vignette.value = p.vignette === true ? 0.5 : (p.vignette || 0);
			const next = swap();
			post.pass(post.combine, current.texture, next);
			current = next;
		}
		for (const {id, state, entry} of this.frameShaders) {
			const material = post.compile(id, entry.def.opts.glsl);
			material.uniforms.time.value = this.time;
			material.uniforms.resolution.value.set(w, h);
			for (const name in state.uniforms || {}) {
				const value = uniformValue(state.uniforms[name]);
				if (material.uniforms[name]) material.uniforms[name].value = value;
				else material.uniforms[name] = {value};
			}
			const next = swap();
			post.pass(material, current.texture, next);
			current = next;
		}
		post.copy.uniforms.opacity.value = 1;
		post.pass(post.copy, current.texture, output);
		if (this.overlay.children.length) {
			r.autoClear = false;
			r.setRenderTarget(output);
			r.clearDepth();
			r.render(this.overlay, this.overlayCamera);
			r.autoClear = true;
		}
	}

	// Full frame at time t, with optional sub-frame motion blur
	async renderFrame(runtime, t, samples = 0) {
		const first = await runtime.frame(t);
		this.apply(first, t);
		const blur = first.view.post.motionBlur;
		let n = samples || (blur ? Math.max(2, Math.min(8, typeof blur === 'number' ? blur : 4)) : 1);
		if (n <= 1) {
			this.draw(null);
			return;
		}
		const r = this.renderer, post = this.post;
		const sum = post.target('accum', this.width, this.height, {half: true});
		const sub = post.target('sub', this.width, this.height, {depth: false});
		if (!sub.depthBuffer) sub.depthBuffer = true;
		r.setRenderTarget(sum);
		r.setClearColor(0x000000, 0);
		r.clear();
		for (let i = 0; i < n; i++) {
			const st = t + (i / n) * 0.5 / this.meta.fps;
			if (i) this.apply(await runtime.frame(st), st);
			this.draw(sub);
			post.accum.uniforms.opacity.value = 1 / n;
			r.autoClear = false;
			post.pass(post.accum, sub.texture, sum);
			r.autoClear = true;
		}
		post.copy.uniforms.opacity.value = 1;
		post.pass(post.copy, sum.texture, null);
	}
}
