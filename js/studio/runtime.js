// MC Studio runtime. AI code is untrusted: it runs only inside a Blob Web Worker and returns plain data.

// Must stay self-contained: it is stringified into the worker, so it cannot reference anything outside itself.
function workerMain() {
	const post = self.postMessage.bind(self);
	const load = self.importScripts.bind(self);
	const URL_ = self.URL, Blob_ = self.Blob;
	const RealMath = Math;

	const clamp = (v, a = 0, b = 1) => RealMath.min(b, RealMath.max(a, v));
	const lerp = (a, b, k) => a + (b - a) * clamp(k);
	const hash = n => { const s = RealMath.sin(n * 127.1 + 311.7) * 43758.5453; return s - RealMath.floor(s); };
	const rand = seed => hash(Number(seed) || 0);
	const noise = (x, y = 0) => {
		const xi = RealMath.floor(x), yi = RealMath.floor(y), xf = x - xi, yf = y - yi;
		const s = v => v * v * (3 - 2 * v);
		const n = (a, b) => hash(a * 57 + b * 131);
		const top = n(xi, yi) + (n(xi + 1, yi) - n(xi, yi)) * s(xf);
		const bottom = n(xi, yi + 1) + (n(xi + 1, yi + 1) - n(xi, yi + 1)) * s(xf);
		return top + (bottom - top) * s(yf);
	};
	const c1 = 1.70158, c3 = c1 + 1;
	const out = f => k => 1 - f(1 - k);
	const inOut = f => k => k < 0.5 ? f(k * 2) / 2 : 1 - f((1 - k) * 2) / 2;
	const bases = {
		Quad: k => k * k, Cubic: k => k * k * k, Quart: k => k ** 4,
		Expo: k => k === 0 ? 0 : 2 ** (10 * k - 10),
		Back: k => c3 * k * k * k - c1 * k * k,
		Elastic: k => k === 0 || k === 1 ? k : -(2 ** (10 * k - 10)) * RealMath.sin((k * 10 - 10.75) * (2 * RealMath.PI) / 3),
		Sine: k => 1 - RealMath.cos(k * RealMath.PI / 2),
	};
	const bounceOut = k => {
		const n = 7.5625, d = 2.75;
		if (k < 1 / d) return n * k * k;
		if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
		if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
		return n * (k -= 2.625 / d) * k + 0.984375;
	};
	bases.Bounce = out(bounceOut);
	const ease = {linear: k => clamp(k)};
	for (const name in bases) {
		const f = bases[name];
		ease['in' + name] = k => f(clamp(k));
		ease['out' + name] = k => out(f)(clamp(k));
		ease['inOut' + name] = k => inOut(f)(clamp(k));
	}

	const objects = new Map();
	const moves = {};
	let metaInfo = {width: 1280, height: 720, fps: 30, duration: 4};
	let frameFn = null, building = true, view = null, time = 0;

	const v3 = (x, y, z) => Array.isArray(x) ? [+x[0] || 0, +x[1] || 0, +x[2] || 0] : [+x || 0, +y || 0, +z || 0];
	const finite = (v, fallback = 0) => Number.isFinite(+v) ? +v : fallback;

	const BONES = ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'];

	class Obj {
		constructor(id, kind, opts) {
			this.s = {id, kind, pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], opacity: 1, visible: true, parent: null, color: null, bones: {}, items: {}, bend: {}};
			this.opts = opts || {};
			if (opts) for (const k of ['pos', 'rot']) if (opts[k]) this.s[k] = v3(opts[k]);
			if (opts && opts.color) this.s.color = opts.color;
		}
		get id() { return this.s.id; }
		pos(x, y, z) { this.s.pos = v3(x, y, z); return this; }
		move(x, y, z) { const d = v3(x, y, z); this.s.pos = this.s.pos.map((v, i) => v + d[i]); return this; }
		rot(x, y, z) { this.s.rot = v3(x, y, z); return this; }
		scale(x, y, z) { this.s.scale = y === undefined && !Array.isArray(x) ? v3(x, x, x) : v3(x, y, z); return this; }
		opacity(o) { this.s.opacity = clamp(finite(o, 1)); return this; }
		visible(v = true) { this.s.visible = !!v; return this; }
		show() { return this.visible(true); }
		hide() { return this.visible(false); }
		color(c) { this.s.color = String(c); return this; }
		parent(o) { this.s.parent = o ? (o.id || String(o)) : null; return this; }
		face(x, z) {
			if (x && x.s) { z = x.s.pos[2]; x = x.s.pos[0]; }
			this.s.rot[1] = RealMath.atan2(-(x - this.s.pos[0]), -(z - this.s.pos[2])) * 180 / RealMath.PI;
			return this;
		}
		bone(name) {
			if (this.s.kind === 'player' && !BONES.includes(name)) throw new Error('Unknown bone "' + name + '". Use ' + BONES.join(', '));
			const self_ = this;
			const b = this.s.bones[name] || (this.s.bones[name] = {rot: [0, 0, 0], pos: [0, 0, 0]});
			const api = {
				rot(x, y, z) { b.rot = v3(x, y, z); return api; },
				pos(x, y, z) { b.pos = v3(x, y, z); return api; },
				bend(deg) { self_.bend(name, deg); return api; },
				get obj() { return self_; },
			};
			return api;
		}
		bend(limb, deg) { this.s.bend[limb] = clamp(finite(deg), -10, 150); return this; }
		// Two-bone IK in the limb's forward/up plane, measured from the shoulder or hip
		reach(limb, forward, up) {
			const [a, b] = ik(6, 6, RealMath.hypot(forward, up));
			const dir = RealMath.atan2(forward, -up) * 180 / RealMath.PI;
			const leg = /Leg/.test(limb);
			this.bone(limb).rot(leg ? dir + a : dir - a, 0, 0);
			return this.bend(limb, b);
		}
		item(name, hand = 'rightArm') { this.s.items[hand] = name ? String(name) : null; return this; }
		set(str) { this.s.text = String(str); return this; }
		text(str) { return this.set(str); }
		at(start) { this.s.start = finite(start); return this; }
		burst(start) { return this.at(start); }
		size(w, h) { this.s.size = [finite(w), finite(h)]; return this; }
		uniform(name, value) { this.s.uniforms = this.s.uniforms || {}; this.s.uniforms[name] = value; return this; }
		intensity(v) { this.s.intensity = finite(v); return this; }
	}

	// returns [shoulder offset angle, elbow bend] in degrees for a two-bone chain
	function ik(l1, l2, dist) {
		const d = clamp(dist, RealMath.abs(l1 - l2) + 0.001, l1 + l2 - 0.001);
		const deg = 180 / RealMath.PI;
		const shoulder = RealMath.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)) * deg;
		const elbow = 180 - RealMath.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)) * deg;
		return [shoulder, elbow];
	}

	function make(kind, id, opts) {
		if (typeof id !== 'string' || !id) throw new Error(kind + '(): the first argument must be a unique id string');
		let o = objects.get(id);
		if (o) {
			if (o.s.kind !== kind) throw new Error('Id "' + id + '" is already used by a ' + o.s.kind);
			return o;
		}
		if (!building) throw new Error('Create "' + id + '" outside frame(). Inside frame() only move, show or hide it.');
		if (objects.size >= 1500) throw new Error('Too many objects (limit 1500)');
		o = new Obj(id, kind, opts);
		objects.set(id, o);
		return o;
	}

	const defaults = () => ({
		camera: {pos: [0, 24, -80], look: [0, 16, 0], fov: 40, roll: 0, shake: 0},
		bg: ['#14141a'],
		post: {},
		ambient: {color: '#ffffff', intensity: 0.72},
		sun: {color: '#ffffff', intensity: 0.45, pos: [30, 60, -40], shadows: false},
		ground: null,
	});

	const camera = {
		pos(x, y, z) { view.camera.pos = v3(x, y, z); return camera; },
		lookAt(x, y, z) { view.camera.look = x && x.s ? [x.s.pos[0], x.s.pos[1] + 16, x.s.pos[2]] : v3(x, y, z); return camera; },
		fov(f) { view.camera.fov = clamp(finite(f, 40), 5, 140); return camera; },
		roll(d) { view.camera.roll = finite(d); return camera; },
		shake(a) { view.camera.shake = finite(a); return camera; },
		orbit(angle, dist, height, target = [0, 16, 0]) {
			const a = angle * RealMath.PI / 180;
			camera.pos(target[0] + RealMath.sin(a) * dist, target[1] + height, target[2] - RealMath.cos(a) * dist);
			return camera.lookAt(target);
		},
	};

	const api = {
		meta(m) {
			metaInfo = {
				width: RealMath.round(clamp(finite(m.width, 1280), 64, 1920)),
				height: RealMath.round(clamp(finite(m.height, 720), 64, 1920)),
				fps: clamp(RealMath.round(finite(m.fps, 30)), 1, 60),
				duration: clamp(finite(m.duration, 4), 0.1, 180),
			};
			return metaInfo;
		},
		player: (id, o) => make('player', id, o),
		model: (id, spec, o) => make('model', id, Object.assign({spec}, o)),
		box: (id, o) => make('box', id, o),
		plane: (id, o) => make('plane', id, o),
		group: (id, o) => make('group', id, o),
		rect: (id, o) => make('rect', id, o),
		text(id, str, o) {
			const obj = make('text', id, o);
			if (str !== undefined) obj.s.text = String(str);
			return obj;
		},
		particles: (id, o) => make('particles', id, o),
		voxels(id, list, o) {
			if (!Array.isArray(list)) list = list && list.list;
			if (building && !objects.has(id)) {
				if (!Array.isArray(list)) throw new Error('voxels(): pass an array of [x, y, z, "#color"]');
				if (list.length > 60000) throw new Error('voxels(): limit is 60000 blocks');
			}
			return make('voxels', id, Object.assign({list}, o));
		},
		terrain(seed, o = {}) {
			const w = clamp(o.width || 40, 1, 120), d = clamp(o.depth || 40, 1, 120), h = o.height === undefined ? 5 : o.height;
			const list = [];
			const at = (x, z) => RealMath.floor(noise(x / 9 + seed * 17, z / 9 + seed * 31) * h);
			for (let x = 0; x < w; x++) {
				for (let z = 0; z < d; z++) {
					const top = at(x, z);
					let low = top;
					for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) low = RealMath.min(low, at(x + dx, z + dz) + 1);
					if (x === 0 || z === 0 || x === w - 1 || z === d - 1) low = RealMath.min(low, -2);
					for (let y = low; y <= top; y++) {
						list.push([x - (w >> 1), y - h, z - (d >> 1), y === top ? (o.top || '#5fa83c') : y > top - 3 ? (o.middle || '#8a6038') : (o.bottom || '#777b80')]);
					}
				}
			}
			return list;
		},
		camera,
		light(type, o = {}) {
			const target = type === 'ambient' ? view.ambient : view.sun;
			if (o.color) target.color = String(o.color);
			if (o.intensity !== undefined) target.intensity = finite(o.intensity);
			if (o.pos) target.pos = v3(o.pos);
			if (o.shadows !== undefined) target.shadows = !!o.shadows;
		},
		ground(o) { view.ground = o === false ? null : Object.assign({y: 0, color: null, opacity: 0.35}, o); },
		bg(a, b) { view.bg = b ? [String(a), String(b)] : Array.isArray(a) ? a.map(String) : [String(a)]; },
		post(o) { Object.assign(view.post, o); },
		shader(id, glsl, uniforms) {
			const o = make('shader', id, {glsl: String(glsl || '')});
			if (uniforms) o.s.uniforms = Object.assign({}, uniforms);
			return o;
		},
		define(name, fn) { moves[name] = fn; return fn; },
		moves,
		use: (name, ...args) => {
			if (!moves[name]) throw new Error('No move called "' + name + '"');
			return moves[name](...args);
		},
		lerp, clamp, ease, noise, rand, ik,
		// progress 0..1 of time t inside [start, start + length]
		prog: (t, start, length) => clamp((t - start) / (length || 0.0001)),
		frame(fn) { frameFn = fn; },
	};

	// Built-in helper moves. AI code can override or ignore them.
	const S = RealMath.sin, PI = RealMath.PI;
	moves.idle = (p, t) => { p.bone('rightArm').rot(S(t * 2) * 3, 0, -3); p.bone('leftArm').rot(-S(t * 2) * 3, 0, 3); };
	moves.walk = (p, t, speed = 1, amount = 40) => {
		const a = S(t * speed * 8) * amount;
		p.bone('rightArm').rot(-a, 0, 0); p.bone('leftArm').rot(a, 0, 0);
		p.bone('rightLeg').rot(a, 0, 0).bend(RealMath.max(0, -a)); p.bone('leftLeg').rot(-a, 0, 0).bend(RealMath.max(0, a));
	};
	moves.run = (p, t) => { moves.walk(p, t, 1.5, 65); p.bone('body').rot(-12, 0, 0); p.bend('rightArm', 70); p.bend('leftArm', 70); };
	// overhead attack: windup, hit at k = 0.55, recover
	moves.swing = (p, k, arm = 'rightArm') => {
		if (k <= 0 || k >= 1) return;
		const a = k < 0.35 ? lerp(0, 170, ease.outCubic(k / 0.35)) : k < 0.55 ? lerp(170, 45, ease.inCubic((k - 0.35) / 0.2)) : lerp(45, 0, ease.inOutSine((k - 0.55) / 0.45));
		p.bone(arm).rot(a, 0, 0);
		p.bend(arm, k < 0.45 ? 40 : 10);
		p.bone('body').rot(k < 0.35 ? 8 : -12 * (1 - k), S(k * PI) * 18, 0);
	};
	moves.jump = (p, k, height = 18) => {
		if (k <= 0 || k >= 1) return;
		p.s.pos[1] += 4 * height * k * (1 - k);
		p.bone('rightLeg').rot(35, 0, 0).bend(60); p.bone('leftLeg').rot(-10, 0, 0).bend(30);
		p.bone('rightArm').rot(120, 0, -15); p.bone('leftArm').rot(60, 0, 15);
	};
	moves.fall = (p, t) => {
		p.bone('rightArm').rot(S(t * 11) * 40 + 120, 0, -40); p.bone('leftArm').rot(S(t * 11 + 2) * 40 + 120, 0, 40);
		p.bone('rightLeg').rot(S(t * 9) * 30, 0, -8).bend(30); p.bone('leftLeg').rot(S(t * 9 + 3) * 30, 0, 8).bend(30);
	};
	moves.hurt = (p, k) => {
		if (k <= 0 || k >= 1) return;
		p.bone('body').rot(S(k * PI) * 18, 0, 0); p.bone('head').rot(S(k * PI) * 20, 0, 0);
		if (k < 0.45) p.color('#ff6b6b');
	};

	let base = null;
	const snapshotState = () => JSON.stringify([[...objects.values()].map(o => o.s), view]);
	function restore() {
		const [states, v] = JSON.parse(base);
		let i = 0;
		for (const o of objects.values()) o.s = states[i++];
		view = v;
	}
	function frameData() {
		return {objects: [...objects.values()].map(o => o.s), view};
	}

	function report(err, line, stage) {
		let message = String(err && err.message || err);
		if (line == null && err && err.stack) {
			const m = /usercode[^\n]*?:(\d+):\d+/.exec(err.stack) || /blob:[^\n]*?:(\d+):\d+/.exec(err.stack);
			if (m) line = +m[1] - 1;
		}
		post({type: 'error', stage, message, line: line > 0 ? line : null});
	}

	self.onmessage = e => {
		const msg = e.data;
		if (msg.type === 'load') {
			view = defaults();
			Object.assign(self, api);
			// deterministic environment
			let randomState = 1;
			Math.random = () => hash(randomState++ + time * 1000);
			Date.now = () => 0;
			if (self.performance) self.performance.now = () => 0;
			const url = URL_.createObjectURL(new Blob_(['self.__user=function(){\n' + msg.code + '\n};\n//# sourceURL=usercode'], {type: 'text/javascript'}));
			self.onerror = (message, source, line) => { report(String(message).replace(/^Uncaught /, ''), line - 1, 'load'); return true; };
			// a syntax error throws here and reaches onerror with its line number
			load(url);
			self.onerror = null;
			if (!self.__user) return;
			// lock the sandbox
			const names = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'navigator', 'postMessage', 'eval', 'Function', 'RTCPeerConnection', 'FontFace', 'fonts'];
			for (const name of names) {
				for (let target = self; target; target = Object.getPrototypeOf(target)) {
					if (Object.getOwnPropertyDescriptor(target, name)) {
						try { Object.defineProperty(target, name, {value: undefined, configurable: false, writable: false}); } catch (err) {}
					}
				}
			}
			for (const fn of [function () {}, async function () {}, function* () {}, async function* () {}]) {
				Object.defineProperty(Object.getPrototypeOf(fn), 'constructor', {value: undefined});
			}
			try {
				self.__user();
				building = false;
				if (!frameFn) throw new Error('No frame(t => { ... }) call found');
				base = snapshotState();
				const defs = [...objects.values()].map(o => ({id: o.s.id, kind: o.s.kind, opts: o.opts}));
				post({type: 'loaded', meta: metaInfo, defs});
			} catch (err) {
				report(err, null, 'load');
			}
		} else if (msg.type === 'frame') {
			try {
				time = msg.t;
				randomState_reset();
				restore();
				frameFn(msg.t);
				post({type: 'frame', t: msg.t, n: msg.n, data: frameData()});
			} catch (err) {
				report(err, null, 'frame');
			}
		}
		function randomState_reset() {
			let s = 1;
			Math.random = () => hash(s++ + time * 1000);
		}
	};
}

const FRAME_TIMEOUT = 2000;
const LOAD_TIMEOUT = 8000;

export class ScriptError extends Error {
	constructor(message, line, stage) {
		super(message);
		this.line = line;
		this.stage = stage;
	}
}

export class Runtime {
	constructor() {
		this.worker = null;
		this.pending = null;
		this.queue = Promise.resolve();
		this.counter = 0;
	}
	stop() {
		if (this.worker) this.worker.terminate();
		this.worker = null;
		if (this.pending) this.pending.reject(new ScriptError('Stopped', null, 'stop'));
		this.pending = null;
	}
	_request(message, timeout) {
		return new Promise((resolve, reject) => {
			if (!this.worker) return reject(new ScriptError('Run the code first', null, 'stop'));
			const timer = setTimeout(() => {
				this.pending = null;
				this.worker.terminate();
				this.worker = null;
				reject(new ScriptError(`The code took more than ${timeout / 1000}s (infinite loop?)`, null, message.type));
			}, timeout);
			this.pending = {
				resolve: v => { clearTimeout(timer); resolve(v); },
				reject: v => { clearTimeout(timer); reject(v); },
			};
			this.worker.postMessage(message);
		});
	}
	async load(code) {
		this.stop();
		this.queue = Promise.resolve();
		if (/(^|[^.\w$])import\s*[(.{*\s'"]/.test(code)) throw new ScriptError('"import" is not allowed in scene code', null, 'load');
		const url = URL.createObjectURL(new Blob([`(${workerMain.toString()})();`], {type: 'text/javascript'}));
		this.worker = new Worker(url);
		URL.revokeObjectURL(url);
		this.worker.onmessage = e => {
			const p = this.pending;
			if (!p) return;
			this.pending = null;
			const data = e.data;
			if (data && data.type === 'error') p.reject(new ScriptError(String(data.message), data.line, data.stage));
			else p.resolve(data);
		};
		this.worker.onerror = e => {
			e.preventDefault();
			const p = this.pending;
			this.pending = null;
			if (p) p.reject(new ScriptError(e.message || 'Worker failed to start', null, 'load'));
		};
		return this._request({type: 'load', code}, LOAD_TIMEOUT);
	}
	frame(t) {
		const run = this.queue.then(() => this._request({type: 'frame', t, n: ++this.counter}, FRAME_TIMEOUT)).then(r => r.data);
		this.queue = run.catch(() => {});
		return run;
	}
}
