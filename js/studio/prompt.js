// AI prompt, API reference and example scenes

export const EXAMPLES = {
	'Sword duel': `meta({ width: 1280, height: 720, fps: 30, duration: 4 });

const vex = player('vex', { skin: 'vex' });
const rival = player('rival', { skin: 'rival' });
const title = text('title', 'SWORD', { size: 190, color: '#ffffff', shadow: true });
const sub = text('sub', 'DOUBLE CRIT', { screen: true, size: 74, color: '#ffffff', stroke: '#0a0a0d' });
const hit = particles('hit', { count: 60, colors: ['#ffffff', '#ffe066', '#ff2541'], size: 1.1, speed: 38, life: 0.7 });

frame(t => {
  bg('#2f6bff');
  ground({ opacity: 0.25 });
  const run = ease.outExpo(prog(t, 0, 0.8));
  // +x is on the LEFT of the screen because the camera looks toward +z
  vex.pos(lerp(56, 13, run), 0, 0).face(-13, 0).item('diamond_sword');
  rival.pos(lerp(-56, -13, run), 0, 0).face(13, 0).item('netherite_sword');
  if (t < 0.6) { use('run', vex, t); use('run', rival, t); }
  else { use('idle', vex, t); use('idle', rival, t); }

  // two crits
  use('swing', vex, prog(t, 1.0, 0.6));
  use('swing', vex, prog(t, 1.8, 0.6));
  use('jump', vex, prog(t, 1.75, 0.55), 8);
  use('hurt', rival, prog(t, 1.33, 0.35));
  use('hurt', rival, prog(t, 2.13, 0.4));
  const second = t > 2;
  hit.pos(-9, 22, 0).burst(second ? 2.13 : 1.33);

  const shake = t > 2.13 ? 1.4 * (1 - prog(t, 2.13, 0.3)) : t > 1.33 ? 0.8 * (1 - prog(t, 1.33, 0.25)) : 0;
  camera.orbit(lerp(-22, 14, ease.inOutSine(t / 4)), lerp(125, 100, ease.outCubic(t / 4)), 10, [0, 24, 0]).fov(38).shake(shake);

  title.pos(0, 46, 14).scale(ease.outBack(prog(t, 0.15, 0.5)));
  sub.pos(0, -250, 0).scale(ease.outBack(prog(t, 2.15, 0.4))).visible(t > 2.15);
  post({ vignette: 0.25 });
});`,

	'Crowd and counter': `meta({ width: 1280, height: 720, fps: 30, duration: 4 });

const crowd = [];
for (let i = 0; i < 112; i++) crowd.push(player('p' + i, { skin: 'fan' + (i % 14) }));
const count = text('count', '0', { screen: true, size: 190, color: '#0a0a0d' });
const card = rect('card', { screen: true, size: [520, 92], radius: 46, color: '#0a0a0d' });
const label = text('label', 'PLAYERS JOINED', { screen: true, size: 40, color: '#ffffff', layer: 2 });

frame(t => {
  bg('#ffd21f');
  crowd.forEach((p, i) => {
    const col = i % 16, row = Math.floor(i / 16);
    const k = ease.outBack(prog(t, i * 0.012, 0.45));
    p.pos((col - 7.5) * 18 + (row % 2) * 6, 0, row * 24).scale(k).visible(k > 0);
    use('jump', p, (t * 1.6 + rand(i)) % 1, 5 + rand(i + 9) * 5);
  });
  camera.pos(0, lerp(95, 70, ease.inOutSine(t / 4)), lerp(-190, -150, t / 4)).lookAt(0, 26, 60).fov(42);
  count.set(Math.round(lerp(0, 112, ease.outCubic(t / 2.2)))).pos(0, 240, 0);
  card.pos(0, 112, 0);
  label.pos(0, 112, 0);
  light('sun', { shadows: true });
  ground({ opacity: 0.2 });
});`,

	'Terrain fall': `meta({ width: 1280, height: 720, fps: 30, duration: 4 });

voxels('land', terrain(7, { width: 44, depth: 44, height: 6 }));
const vex = player('vex', { skin: 'vex' });
const mace = text('mace', 'MACE SMASH', { screen: true, size: 110, color: '#ffffff', stroke: '#ff2541' });
const boom = particles('boom', { count: 220, colors: ['#8a6038', '#5fa83c', '#ffffff'], size: 4, speed: 90, gravity: -140, life: 1.1, spread: 12 });

frame(t => {
  bg(['#4aa3ff', '#cfeaff']);
  light('sun', { shadows: true, pos: [40, 70, -30] });
  const k = ease.inQuad(prog(t, 0, 2.4));
  const y = lerp(420, -16, k);
  vex.pos(0, y, 0).item('netherite_mace');
  if (t < 2.4) { use('fall', vex, t); vex.rot(lerp(-35, 0, k), t * 40, 0); }
  else { vex.bone('rightArm').rot(60, 0, 0); vex.bone('rightLeg').rot(70, 0, 0).bend(90); vex.bone('leftLeg').bend(90); }
  boom.pos(0, -14, 0).burst(2.4);
  camera.pos(lerp(70, 110, k), y + lerp(50, 55, k), lerp(-90, -130, k)).lookAt(0, y + 10, 0).fov(48).shake(t > 2.4 ? 3 * (1 - prog(t, 2.4, 0.6)) : 0);
  mace.pos(0, 210, 0).scale(ease.outElastic(prog(t, 2.45, 0.8))).visible(t > 2.45);
  post({ vignette: 0.3 });
});`,

	'Thumbnail look': `meta({ width: 1280, height: 720, fps: 30, duration: 3 });

const hero = player('hero', { skin: 'vex' });
const orbs = [];
for (let i = 0; i < 14; i++) orbs.push(box('orb' + i, { size: [2, 2, 2], emissive: true, color: i % 2 ? '#ff2541' : '#ff8a9a' }));
const card = rect('card', { size: [260, 110], radius: 24, color: '#1c1c25', border: 4, borderColor: '#ff2541' });
const cardText = text('cardText', 'DOUBLE CRIT', { size: 30, color: '#ffffff' });
shader('grade', \`
uniform float amount;
void main() {
  vec2 d = vUv - 0.5;
  float a = amount * dot(d, d);
  vec3 c = vec3(texture2D(tDiffuse, vUv + d * a).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * a).b);
  gl_FragColor = vec4(c, 1.0);
}\`, { amount: 0.04 });

frame(t => {
  bg(['#1a0a12', '#0a0a0d']);
  light('ambient', { intensity: 0.45 });
  light('sun', { intensity: 0.9, color: '#ff8296', pos: [-50, 40, 30] });
  hero.pos(0, 0, 0).rot(0, -20 + Math.sin(t) * 6, 0).item('diamond_sword');
  hero.bone('rightArm').rot(70 + Math.sin(t * 2) * 4, 0, -10).bend(30);
  hero.bone('head').rot(-6, 14, 0);
  hero.bone('leftLeg').rot(0, 0, 6); hero.bone('rightLeg').rot(0, 0, -6);
  orbs.forEach((o, i) => o.pos((rand(i) - 0.5) * 110, rand(i + 40) * 55 + Math.sin(t + i) * 2, 25 + rand(i + 80) * 70).rot(t * 30, t * 45, 0));
  card.pos(-24, 27 + Math.sin(t * 2) * 1.2, -2).rot(0, 0, 4);
  cardText.pos(-24, 27 + Math.sin(t * 2) * 1.2, -2.5).rot(0, 0, 4);
  camera.pos(-18, 24, -68).lookAt(-7, 21, 0).fov(36);
  post({ bloom: { strength: 0.9, threshold: 0.6 }, vignette: 0.55, dof: { aperture: 0.7 } });
});`,
};

export const DEFAULT_CODE = EXAMPLES['Sword duel'];

export const API_REFERENCE = `UNITS: 1 unit = 1 skin pixel. A player is 32 tall. Y is up. Characters face -Z when rot is 0.
The camera normally sits at negative Z looking toward +Z, so world +X appears on the LEFT of the screen. Larger Z = farther away.
Angles are in degrees. Time t is in seconds.

SETUP (top level, once)
meta({width, height, fps, duration})          size up to 1920, duration up to 180 s. Use 720x1280 for vertical.
player(id, {skin, slim})                       skin = name of an uploaded skin; missing names get a placeholder
model(id, spec)                                spec = Blockbench AI Builder JSON {name, bones:[{name,pivot,cubes:[{from,to,paint}]}]}
box(id, {size:[w,h,d], color, emissive})       plane(id, {size:[w,h], color})       group(id)
text(id, string, {size, color, stroke, strokeWidth, shadow, weight, align, screen})
rect(id, {size:[w,h], radius, color, border, borderColor, screen, layer})   flat cards, bars, timeline graphics
particles(id, {count, color|colors, size, speed, gravity, life, spread, up, seed, loop})
voxels(id, [[x,y,z,'#color'], ...])            block coordinates (1 block = 16 units); block y=-1 has its top at height 0
terrain(seed, {width, depth, height, top, middle, bottom})   returns a voxel list
shader(id, glsl, uniforms)                     full-screen fragment shader (GLSL ES). Already declared: tDiffuse, time, resolution, vUv. Declare your own uniforms and write void main().

EVERY OBJECT (chainable)
.pos(x,y,z) .move(x,y,z) .rot(x,y,z) .scale(s | x,y,z) .opacity(0..1) .visible(bool) .color('#hex') .parent(obj) .face(x,z | obj)

PLAYER
.bone(name).rot(x,y,z).pos(x,y,z)    names: head, body, rightArm, leftArm, rightLeg, leftLeg (head and arms follow body)
   +x rotation swings a limb FORWARD and up. rightArm z negative... keep z small for natural poses.
.bend(limb, degrees)                 bends elbow (forward) or knee (backward), 0..150
.reach(limb, forward, up)            two-bone IK; forward/up are measured from the shoulder or hip (limb length 12)
.item(name, 'rightArm'|'leftArm')    <wooden|stone|iron|golden|diamond|netherite>_<sword|axe|pickaxe|mace>, shield, bow, apple

TEXT / RECT
screen:true places it in pixels from the screen centre (+x right, +y up), on top of the 3D picture.
Without screen it lives in the 3D world, faces the camera, and 10 px = 1 unit.
.set(string) changes text each frame (counters). .size(w,h) resizes a rect.

PARTICLES   .pos(x,y,z) .burst(startTime)

INSIDE frame(t => { ... })
bg('#color')  or  bg(['#top', '#bottom'])
camera.pos(x,y,z).lookAt(x,y,z | obj).fov(deg).roll(deg).shake(amount)     camera.orbit(angle, distance, height, [tx,ty,tz])
light('ambient'|'sun', {color, intensity, pos, shadows})       ground({y, opacity})  adds a shadow-catching floor
post({bloom:{strength,threshold}, vignette:0..1, dof:{focus, aperture}, motionBlur:4})

HELPERS
lerp(a,b,k)  clamp(v,min,max)  prog(t,start,length) -> 0..1  noise(x,y)  rand(seed)  ik(l1,l2,distance)
ease.linear and ease.in/out/inOut + Sine, Quad, Cubic, Quart, Expo, Back, Elastic, Bounce (e.g. ease.outBack(k))
use('idle'|'walk'|'run'|'fall', player, t)    use('swing'|'jump'|'hurt', player, progress0to1)    define(name, fn) makes your own move`;

export const AI_PROMPT = `You write scenes for MC Studio, a Minecraft-style animation tool. Reply with ONE JavaScript code block and nothing else.

HARD RULES
1. The frame must depend only on t: no Date, no setTimeout, no variables that accumulate between frames. Use rand(seed) for randomness.
2. Create every object at the top level; inside frame() only position, pose, show and hide them. Objects reset to their initial state before every frame.
3. No import, fetch or DOM. Only the API below exists.
4. Make motion smooth: use ease.* and prog(). Keep characters and text inside the camera view and do not let text cover faces.

API
${API_REFERENCE}

EXAMPLE
${EXAMPLES['Sword duel']}

Now write a scene for this request:
`;
