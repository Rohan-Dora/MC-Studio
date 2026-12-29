// Particles and post-processing, written for three.js r129

const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// Positions are a pure function of (time - start), so scrubbing and export match exactly
export function buildParticles(o = {}) {
	const count = Math.max(1, Math.min(3000, o.count || 40));
	const size = o.size || 1.2;
	const geometry = new THREE.BoxGeometry(size, size, size);
	const material = new THREE.MeshBasicMaterial({transparent: true});
	const mesh = new THREE.InstancedMesh(geometry, material, count);
	mesh.frustumCulled = false;
	const colors = Array.isArray(o.colors) ? o.colors : [o.color || '#ffffff'];
	const color = new THREE.Color();
	const seeds = [];
	const seed = o.seed || 1;
	for (let i = 0; i < count; i++) {
		const r = k => hash(seed * 1000 + i * 7 + k);
		const theta = r(1) * Math.PI * 2, phi = Math.acos(2 * r(2) - 1), speed = (o.speed === undefined ? 30 : o.speed) * (0.4 + 0.6 * r(3));
		seeds.push({
			v: [Math.sin(phi) * Math.cos(theta) * speed, Math.abs(Math.cos(phi)) * speed * (o.up === undefined ? 1 : o.up), Math.sin(phi) * Math.sin(theta) * speed],
			off: [r(4) - 0.5, r(5) - 0.5, r(6) - 0.5],
			delay: r(7),
			spin: r(8) * 6,
		});
		mesh.setColorAt(i, color.set(colors[i % colors.length]));
	}
	const object = new THREE.Group();
	object.add(mesh);
	const dummy = new THREE.Object3D();
	const life = o.life || 1, gravity = o.gravity === undefined ? -60 : o.gravity;
	const spread = Array.isArray(o.spread) ? o.spread : [o.spread || 0, o.spread || 0, o.spread || 0];
	return {
		object, materials: [material], geometries: [geometry],
		update(t, state) {
			const start = state.start !== undefined ? state.start : (o.start || 0);
			for (let i = 0; i < count; i++) {
				const p = seeds[i];
				let age = t - start;
				if (o.loop) age = age - p.delay * life < 0 ? -1 : (age - p.delay * life) % life;
				const alive = age >= 0 && age < life;
				const fade = alive ? 1 - Math.pow(age / life, 3) : 0;
				dummy.position.set(
					p.off[0] * spread[0] + p.v[0] * age,
					p.off[1] * spread[1] + p.v[1] * age + 0.5 * gravity * age * age,
					p.off[2] * spread[2] + p.v[2] * age,
				);
				dummy.rotation.set(p.spin * age, p.spin * age * 0.7, 0);
				dummy.scale.setScalar(alive ? Math.max(0.001, fade) : 0.00001);
				dummy.updateMatrix();
				mesh.setMatrixAt(i, dummy.matrix);
			}
			mesh.instanceMatrix.needsUpdate = true;
		},
	};
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const PREFIX = 'uniform sampler2D tDiffuse; uniform float time; uniform vec2 resolution; varying vec2 vUv;\n';

export class Post {
	constructor(renderer) {
		this.renderer = renderer;
		this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
		this.scene = new THREE.Scene();
		this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
		this.quad.frustumCulled = false;
		this.scene.add(this.quad);
		this.targets = {};
		this.userShaders = new Map();
		const make = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial(Object.assign({uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false}, extra));
		this.copy = make({tDiffuse: {value: null}, opacity: {value: 1}}, 'uniform sampler2D tDiffuse; uniform float opacity; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv) * opacity; }');
		this.accum = this.copy.clone();
		this.accum.blending = THREE.CustomBlending;
		this.accum.blendSrc = THREE.OneFactor;
		this.accum.blendDst = THREE.OneFactor;
		this.bright = make({tDiffuse: {value: null}, threshold: {value: 0.8}}, 'uniform sampler2D tDiffuse; uniform float threshold; varying vec2 vUv; void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(threshold, threshold + 0.2, l), 1.0); }');
		this.blur = make({tDiffuse: {value: null}, dir: {value: new THREE.Vector2()}}, `uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;
			void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227;
				c += (texture2D(tDiffuse, vUv + dir * 1.385).rgb + texture2D(tDiffuse, vUv - dir * 1.385).rgb) * 0.316;
				c += (texture2D(tDiffuse, vUv + dir * 3.231).rgb + texture2D(tDiffuse, vUv - dir * 3.231).rgb) * 0.070;
				gl_FragColor = vec4(c, 1.0); }`);
		this.combine = make({tDiffuse: {value: null}, tBloom: {value: null}, strength: {value: 0}, vignette: {value: 0}},
			'uniform sampler2D tDiffuse; uniform sampler2D tBloom; uniform float strength; uniform float vignette; varying vec2 vUv; void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb + texture2D(tBloom, vUv).rgb * strength; vec2 d = vUv - 0.5; c *= 1.0 - vignette * smoothstep(0.2, 0.75, dot(d, d) * 1.6); gl_FragColor = vec4(c, 1.0); }');
		this.dof = make({tDiffuse: {value: null}, tDepth: {value: null}, focus: {value: 80}, aperture: {value: 1}, near: {value: 1}, far: {value: 8000}, texel: {value: new THREE.Vector2()}},
			`uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform float focus, aperture, near, far; uniform vec2 texel; varying vec2 vUv;
			float dist(vec2 p){ float z = texture2D(tDepth, p).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
			void main(){
				float coc = clamp(abs(dist(vUv) - focus) / focus * aperture * 12.0, 0.0, 14.0);
				vec3 sum = texture2D(tDiffuse, vUv).rgb; float total = 1.0;
				for (int i = 1; i < 40; i++) {
					float r = sqrt(float(i) / 40.0) * coc, a = float(i) * 2.39996;
					sum += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * texel).rgb; total += 1.0;
				}
				gl_FragColor = vec4(sum / total, 1.0); }`);
	}
	target(name, w, h, options = {}) {
		let t = this.targets[name];
		if (t && (t.width !== w || t.height !== h)) {
			t.dispose();
			t = null;
		}
		if (!t) {
			const gl2 = this.renderer.capabilities.isWebGL2;
			const Type = options.msaa && gl2 ? THREE.WebGLMultisampleRenderTarget : THREE.WebGLRenderTarget;
			t = new Type(w, h, {minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: !!(options.msaa || options.depth)});
			if (options.half && (gl2 ? this.renderer.extensions.has('EXT_color_buffer_float') : false)) t.texture.type = THREE.HalfFloatType;
			if (options.depth) {
				t.depthTexture = new THREE.DepthTexture(w, h);
				t.depthTexture.type = THREE.UnsignedIntType;
			}
			this.targets[name] = t;
		}
		return t;
	}
	pass(material, input, output) {
		if (material.uniforms.tDiffuse) material.uniforms.tDiffuse.value = input;
		this.quad.material = material;
		this.renderer.setRenderTarget(output);
		this.renderer.render(this.scene, this.camera);
	}
	// Compiles a user shader by hand first so the GL log can be shown to the AI
	compile(id, glsl) {
		const cached = this.userShaders.get(id);
		if (cached && cached.glsl === glsl) return cached.material;
		const gl = this.renderer.getContext();
		const header = 'precision highp float;\n' + PREFIX;
		const shader = gl.createShader(gl.FRAGMENT_SHADER);
		gl.shaderSource(shader, header + glsl);
		gl.compileShader(shader);
		const ok = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
		const log = gl.getShaderInfoLog(shader) || '';
		gl.deleteShader(shader);
		if (!ok) {
			const offset = header.split('\n').length - 1;
			throw new Error(`Shader "${id}" did not compile:\n` + log.replace(/ERROR: 0:(\d+)/g, (m, line) => 'line ' + (line - offset)).replace(/\0/g, '').trim());
		}
		const material = new THREE.ShaderMaterial({
			uniforms: {tDiffuse: {value: null}, time: {value: 0}, resolution: {value: new THREE.Vector2()}},
			vertexShader: VERT, fragmentShader: PREFIX + glsl, depthTest: false, depthWrite: false,
		});
		this.userShaders.set(id, {glsl, material});
		return material;
	}
}

export function uniformValue(v) {
	if (typeof v === 'number' || typeof v === 'boolean') return v;
	if (typeof v === 'string') return new THREE.Color(v);
	if (Array.isArray(v)) return v.length === 2 ? new THREE.Vector2(...v) : v.length === 3 ? new THREE.Vector3(...v) : new THREE.Vector4(...v);
	return 0;
}
