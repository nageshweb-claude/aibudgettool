/* aibudgettool.com: age calculator 3D views (Orbits, Planets, Galaxy, Weeks).
   Plain WebGL2, no libraries. Loaded by age-calculator.html only when the 3D section comes near the screen.
   The page calls AgeCosmos.set(birth, "age on" date) whenever the dates change. */
(function () {
'use strict';
const root = document.getElementById('cz');
if (!root || window.AgeCosmos) return;
const $ = s => root.querySelector(s);
const SITE_NAME = 'aibudgettool.com';

const DAY = 864e5, TAU = Math.PI * 2, RAD = Math.PI / 180;
const J2000 = Date.UTC(2000, 0, 1, 12), NEWMOON = Date.UTC(2000, 0, 6, 18, 14), SYN = 29.530589;
const KM_DAY = 29.78 * 86400, GAL_KMS = 230, LIGHT_DAY_KM = 299792.458 * 86400, GAL_YEAR = 230e6;
const YEAR = 365.256;
const rmq = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = rmq.matches;
rmq.addEventListener && rmq.addEventListener('change', e => { reduced = e.matches; });
const NOW = 1 - 1e-6;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// name, mean longitude at J2000 (deg), period (days), scene radius, size, surface kind, colours, trail colour
const PL = [
  ['Mercury', 252.2503, 87.969, 1.95, .11, 0, [.68, .65, .62], [.34, .32, .31], [.72, .72, .86]],
  ['Venus', 181.9791, 224.701, 2.65, .19, 1, [.95, .84, .62], [.82, .66, .42], [1, .8, .5]],
  ['Earth', 100.4646, YEAR, 3.45, .2, 2, [0, 0, 0], [0, 0, 0], [.37, .89, 1]],
  ['Mars', 355.4466, 686.98, 4.25, .15, 0, [.88, .45, .24], [.52, .2, .1], [1, .52, .3]],
  ['Jupiter', 34.3964, 4332.59, 5.85, .46, 1, [.88, .76, .6], [.62, .44, .3], [1, .76, .52]],
  ['Saturn', 49.9542, 10759.22, 7.25, .38, 1, [.93, .85, .64], [.76, .64, .42], [1, .88, .6]],
  ['Uranus', 313.2381, 30688.5, 8.55, .27, 1, [.66, .9, .92], [.52, .8, .84], [.55, .95, 1]],
  ['Neptune', 304.88, 60182, 9.65, .26, 1, [.32, .46, .96], [.2, .3, .75], [.5, .6, 1]]
].map(([name, L0, P, r, s, kind, c1, c2, trail]) => ({ name, L0, P, r, s, kind, c1, c2, trail }));
const EARTH = PL[2];
const lon = (pl, ms) => (pl.L0 + 360 / pl.P * (ms - J2000) / DAY) * RAD;

/* ---------- dates ---------- */
const DN = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);
const yearOf = dn => new Date(dn * DAY).getUTCFullYear();
const S = { mode: 'orbit', b: null, bDN: 0, bMs: 0, endDN: 0, D: 1, f: 1, anim: null, lap: 0, pulses: [], isToday: true, endWord: 'Today', pending: false };
const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
// a 29 February birthday counts on 28 February in other years, the same rule as the calculator above
const bdayDN = y => DN(y, S.b.m, (S.b.m === 2 && S.b.d === 29 && !leap(y)) ? 28 : S.b.d);
function lastBday(dn) { const y = yearOf(dn); let b = bdayDN(y); if (b > dn) b = bdayDN(y - 1); return b; }
function ymd(dn) {
  const t = new Date(dn * DAY), ty = t.getUTCFullYear(), tm = t.getUTCMonth() + 1, td = t.getUTCDate();
  let Y = ty - S.b.y, M = tm - S.b.m, D = td - S.b.d;
  if (D < 0) { M--; D += new Date(Date.UTC(ty, tm - 1, 0)).getUTCDate(); }
  if (M < 0) { Y--; M += 12; }
  return [Y, M, D];
}
function weekInfo(simDN) {
  const lb = lastBday(Math.floor(simDN)), yrs = yearOf(lb) - S.b.y, since = simDN - lb;
  if (yrs >= 90) return { fill: 4680, cur: -1, yrs, wk: Math.floor(since / 7) };
  return { fill: yrs * 52 + Math.min(52, since / 7), cur: yrs * 52 + Math.min(51, Math.floor(since / 7)), yrs, wk: Math.min(51, Math.floor(since / 7)) };
}
function saturdays(d) {
  const w = new Date(S.bDN * DAY).getUTCDay(), s0 = (6 - w + 7) % 7, n = Math.floor(d);
  return s0 < n ? Math.floor((n - 1 - s0) / 7) + 1 : 0;
}

/* ---------- number formatting ---------- */
const n0 = x => Math.floor(x).toLocaleString();
const dec = x => x.toLocaleString(undefined, { minimumFractionDigits: x >= 100 ? 1 : 2, maximumFractionDigits: x >= 100 ? 1 : 2 });
function big(x) {
  if (x >= 1e12) return [(x / 1e12).toFixed(2), 'trillion'];
  if (x >= 1e9) return [(x / 1e9).toFixed(1), 'billion'];
  if (x >= 1e6) return [(x / 1e6).toFixed(1), 'million'];
  return [n0(x), ''];
}
function tinyPct(x) { const p = x * 100; const places = Math.max(2, Math.ceil(-Math.log10(p)) + 2); return p.toFixed(Math.min(places, 12)); }
const fmtDate = dn => new Date(dn * DAY).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmtMonth = dn => new Date(dn * DAY).toLocaleDateString(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

/* ---------- the four views: copy and numbers ---------- */
const MODES = {
  orbit: {
    title: 'Laps around the Sun', wide: .8, radius: 7.4, yaw: .5, pitch: .62, dur: 4.6, spin: true,
    desc: 'Each trip round the ring is one year of your life. The bright arc is how far Earth has come since your last birthday.',
    stats: d => [
      [(d / YEAR).toFixed(2), '', 'Laps around the Sun'],
      [n0(d), '', 'Days lived'],
      [...big(d * KM_DAY), 'km around the Sun'],
      [n0(d / SYN), '', 'Full moons']]
  },
  planets: {
    title: 'Your age on other planets', wide: .84, radius: 10.3, yaw: .35, pitch: .8, dur: 5.2, spin: true,
    desc: "Every planet has its own year. Watch all eight circle the Sun through your life and see how old you'd be on each.",
    stats: d => { const nm = Math.ceil((d + 1e-6) / 686.98) * 686.98 - d; return [
      [dec(d / 87.969), '', 'Age on Mercury'],
      [dec(d / 686.98), '', 'Age on Mars'],
      [dec(d / 4332.59), '', 'Age on Jupiter'],
      [n0(Math.ceil(nm)), Math.ceil(nm) === 1 ? 'day' : 'days', 'To your next Mars birthday']]; }
  },
  galaxy: {
    title: 'Your path through the Milky Way', wide: .9, radius: 10, yaw: .62, pitch: .34, tx: 1.4, dur: 5.4, spin: false,
    desc: 'The Sun carries Earth around the galaxy, so your path through space is a spiral, not a circle: one coil per year.',
    stats: d => { const km = d * 86400 * GAL_KMS; return [
      [...big(km), 'km through the Milky Way'],
      [(km / LIGHT_DAY_KM).toFixed(1), 'days', 'For light to go as far'],
      [tinyPct(d / YEAR / GAL_YEAR), '%', 'Of one lap of the galaxy'],
      [n0(d / YEAR), '', 'Coils in your spiral']]; }
  },
  weeks: {
    title: 'Your life in weeks', radius: 9.6, yaw: 0, pitch: 1.0, dur: 3.8, spin: false,
    desc: 'Each block is one week and each row is one year of a 90-year grid. The gold block is the week of the date above.',
    stats: d => { const w = weekInfo(S.bDN + d); return [
      [n0(d / 7), '', 'Weeks lived'],
      [n0(saturdays(d)), '', 'Weekends lived'],
      [(Math.min(1, w.fill / 4680) * 100).toFixed(1), '%', 'Of the 90-year grid'],
      [w.yrs >= 90 ? '—' : String(w.wk + 1), w.yrs >= 90 ? '' : 'of 52', 'Week of that year of your life']]; }
  }
};

/* ---------- DOM refs ---------- */
const stage = $('#cz-stage'), cv = $('#cz-gl'), labelsEl = $('#cz-labels'), statsEl = $('#cz-stats');
const scrub = $('#cz-scrub'), whenEl = $('#cz-when'), playBtn = $('#cz-play');
const isTop = (() => { try { return window.top === window; } catch (e) { return false; } })();

/* ---------- WebGL2 micro-renderer ---------- */
let gl = null;
try { gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
const HEAD = '#version 300 es\nprecision highp float;\n';
const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
`;
const SRC = {
  bg: [`in vec3 a_p;void main(){gl_Position=vec4(a_p.xy,0.,1.);}`,
    NOISE + `uniform vec2 u_res;uniform float u_t;out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy/u_res;vec2 q=uv-.5;q.x*=u_res.x/u_res.y;
vec3 c=vec3(.027,.043,.102);
float n=n3(vec3(q*2.2,u_t*.01))*.6+n3(vec3(q*5.,1.7))*.4;
vec2 a=q-vec2(.42,.22),b=q+vec2(.55,.32);
c+=vec3(.22,.13,.45)*exp(-dot(a,a)*3.)*(.35+.65*n)*.5;
c+=vec3(.04,.2,.3)*exp(-dot(b,b)*2.4)*(.3+.7*n)*.5;
c*=1.-.3*dot(q,q);o=vec4(c,1.);}`],
  star: [`in vec3 a_p;in vec2 a_x;uniform mat4 u_vr;uniform float u_dpr,u_t,u_tw;out float v_b;out float v_k;
void main(){gl_Position=u_vr*vec4(a_p,1.);gl_PointSize=a_x.x*u_dpr;v_k=a_x.y;v_b=mix(.8,.55+.45*sin(u_t*(.6+a_x.y*1.7)+a_x.y*40.),u_tw);}`,
    `in float v_b;in float v_k;out vec4 o;
void main(){float d=length(gl_PointCoord-.5);float a=1.-smoothstep(0.,.5,d);a*=a*v_b;vec3 c=mix(vec3(.75,.82,1.),vec3(1.,.86,.7),step(.82,v_k));o=vec4(c*a,a);}`],
  lit: [`in vec3 a_p;in vec3 a_n;uniform mat4 u_m,u_vp;out vec3 v_w,v_n,v_o;
void main(){vec4 w=u_m*vec4(a_p,1.);v_w=w.xyz;v_n=mat3(u_m)*a_n;v_o=a_p;gl_Position=u_vp*w;}`,
    NOISE + `in vec3 v_w,v_n,v_o;uniform vec3 u_c1,u_c2,u_sun,u_cam,u_atm;uniform float u_kind,u_t,u_amb;out vec4 o;
void main(){vec3 N=normalize(v_n),L=normalize(u_sun-v_w),V=normalize(u_cam-v_w);float df=max(dot(N,L),0.);vec3 base;
if(u_kind<.5){float n=fbm(v_o*3.5);base=mix(u_c2,u_c1,smoothstep(.3,.7,n));}
else if(u_kind<1.5){float b=v_o.y*5.+fbm(v_o*2.)*1.6;base=mix(u_c1,u_c2,.5+.5*sin(b*3.));}
else{float n=fbm(v_o*2.2+3.);float land=smoothstep(.5,.53,n);
vec3 sea=vec3(.04,.2,.52)*(.8+.4*fbm(v_o*6.));vec3 gr=mix(vec3(.16,.42,.18),vec3(.56,.46,.28),smoothstep(.56,.7,n));
base=mix(sea,gr,land);base=mix(base,vec3(.92),smoothstep(.82,.9,abs(v_o.y)));
float cl=smoothstep(.55,.75,fbm(v_o*3.+vec3(u_t*.02,0.,0.)));base=mix(base,vec3(1.),cl*.7);}
vec3 c=base*(u_amb+df*1.15);float rim=pow(1.-max(dot(N,V),0.),3.);
c+=u_atm*rim*(.2+.8*smoothstep(-.2,.6,dot(N,L)));o=vec4(c,1.);}`],
  sun: [null, NOISE + `in vec3 v_w,v_n,v_o;uniform vec3 u_cam;uniform float u_t;out vec4 o;
void main(){vec3 V=normalize(u_cam-v_w),N=normalize(v_n);float mu=max(dot(N,V),0.);
float n=fbm(v_o*3.+vec3(0.,u_t*.05,0.)),n2=fbm(v_o*9.-vec3(u_t*.08));
vec3 c=mix(vec3(.86,.3,.05),vec3(1.,.62,.18),smoothstep(.25,.6,n));c=mix(c,vec3(1.,.94,.72),smoothstep(.55,.8,n2*.6+n*.5));
c*=.55+.6*pow(mu,.5);c+=vec3(1.,.5,.15)*pow(1.-mu,2.)*.6;o=vec4(c,1.);}`],
  glow: [`in vec3 a_p;uniform mat4 u_v,u_p;uniform vec3 u_c;uniform float u_s;out vec2 v_q;
void main(){vec4 c=u_v*vec4(u_c,1.);c.xy+=a_p.xy*u_s;v_q=a_p.xy;gl_Position=u_p*c;}`,
    `in vec2 v_q;uniform vec3 u_col;uniform float u_i,u_pw;out vec4 o;
void main(){float a=pow(max(1.-length(v_q),0.),u_pw)*u_i;o=vec4(u_col*a,a);}`],
  ring: [`in vec3 a_p;uniform mat4 u_m,u_vp;uniform float u_R,u_w;out float v_a,v_s;
void main(){float r=u_R+a_p.y*u_w*.5;vec3 p=vec3(cos(a_p.x)*r,0.,-sin(a_p.x)*r);v_a=a_p.x;v_s=a_p.y;gl_Position=u_vp*u_m*vec4(p,1.);}`,
    `in float v_a,v_s;uniform vec3 u_col,u_arc;uniform float u_a,u_dash;out vec4 o;
void main(){float a=u_a*(1.-smoothstep(.15,1.,abs(v_s)));
if(u_dash>0.){float f=fract(v_a/6.2831853*u_dash);a*=smoothstep(0.,.1,f)*(1.-smoothstep(.45,.55,f));}
if(u_arc.z>.5){float rel=mod(v_a-u_arc.x,6.2831853);if(rel>u_arc.y)discard;float g=rel/max(u_arc.y,1e-4);a*=mix(u_arc.z>1.5?1.:.05,1.,g*g);}
o=vec4(u_col*a,a);}`],
  tube: [`in vec3 a_p;in vec3 a_n;in vec2 a_x;uniform mat4 u_m,u_vp;out vec3 v_w,v_n;out float v_t;
void main(){vec4 w=u_m*vec4(a_p,1.);v_w=w.xyz;v_n=mat3(u_m)*a_n;v_t=a_x.x;gl_Position=u_vp*w;}`,
    `in vec3 v_w,v_n;in float v_t;uniform vec3 u_c0,u_c1,u_cam;uniform float u_rev,u_a,u_glow;out vec4 o;
void main(){if(v_t>u_rev)discard;vec3 c=mix(u_c0,u_c1,v_t);float head=exp(-(u_rev-v_t)*60.);c=mix(c,vec3(1.,.9,.65),head*.85);
float f=abs(dot(normalize(v_n),normalize(u_cam-v_w)));
if(u_glow>.5){float k=f*f*u_a;o=vec4(c*k,k);}else{o=vec4(c*(.42+.58*f),1.);}}`],
  box: [`in vec3 a_p;in vec3 a_n;in vec4 a_i;uniform mat4 u_vp;uniform float u_fill,u_cur,u_t,u_age,u_pulse;out vec3 v_n;out float v_l,v_c,v_g;
void main(){float l=clamp(u_fill-a_i.z,0.,1.);float c=1.-step(.5,abs(a_i.z-u_cur));
float h=mix(.05,.3,l)+c*(.5+.12*sin(u_t*4.)*u_pulse);
vec3 p=vec3(a_i.x+a_p.x*.165,a_p.y*h,a_i.y+a_p.z*.165);
v_n=a_n;v_l=l;v_c=c;v_g=clamp(a_i.w/max(u_age,1.),0.,1.);gl_Position=u_vp*vec4(p,1.);}`,
    `in vec3 v_n;in float v_l,v_c,v_g;uniform vec3 u_c0,u_c1;out vec4 o;
void main(){vec3 past=mix(u_c0,u_c1,v_g);vec3 c=mix(vec3(.13,.16,.28),past,v_l);c=mix(c,vec3(1.,.74,.3),v_c);
float d=.5+.5*max(dot(normalize(v_n),normalize(vec3(.35,1.,.55))),0.);c*=d;c+=vec3(.07)*v_l*step(.5,v_n.y);o=vec4(c,1.);}`]
};
const LOC = { a_p: 0, a_n: 1, a_x: 2, a_i: 3 };
function compile(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  for (const k in LOC) gl.bindAttribLocation(p, LOC[k], k);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}
function use(P, o) {
  gl.useProgram(P.p);
  for (const k in o) {
    const l = P.u[k]; if (l == null) continue; const v = o[k];
    if (typeof v === 'number') gl.uniform1f(l, v);
    else if (v.length === 16) gl.uniformMatrix4fv(l, false, v);
    else if (v.length === 3) gl.uniform3fv(l, v);
    else if (v.length === 2) gl.uniform2fv(l, v);
  }
}
function mesh(attrs, idx, mode) {
  const v = gl.createVertexArray(), bufs = []; gl.bindVertexArray(v);
  for (const k in attrs) {
    const [data, size, div] = attrs[k], b = gl.createBuffer(); bufs.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(LOC[k]); gl.vertexAttribPointer(LOC[k], size, gl.FLOAT, false, 0, 0);
    if (div) gl.vertexAttribDivisor(LOC[k], 1);
  }
  let n = attrs.a_p[0].length / attrs.a_p[1];
  if (idx) { const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); n = idx.length; }
  gl.bindVertexArray(null);
  return { v, n, idx: !!idx, mode: mode ?? gl.TRIANGLES, bufs, inst: 0 };
}
function draw(m) {
  gl.bindVertexArray(m.v);
  if (m.inst) gl.drawElementsInstanced(m.mode, m.n, gl.UNSIGNED_INT, 0, m.inst);
  else if (m.idx) gl.drawElements(m.mode, m.n, gl.UNSIGNED_INT, 0);
  else gl.drawArrays(m.mode, 0, m.n);
}
function free(m) { if (!m) return; m.bufs.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(m.v); }

/* ---------- matrices (column-major) ---------- */
const M4 = () => new Float32Array(16);
const ident = o => { o.fill(0); o[0] = o[5] = o[10] = o[15] = 1; return o; };
function mul(o, a, b) {
  const r = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + i] * b[c * 4 + k]; r[c * 4 + i] = s; }
  o.set(r); return o;
}
function rot(axis, a) {
  const o = ident(M4()), c = Math.cos(a), s = Math.sin(a);
  if (axis === 0) { o[5] = c; o[6] = s; o[9] = -s; o[10] = c; }
  else if (axis === 1) { o[0] = c; o[2] = -s; o[8] = s; o[10] = c; }
  else { o[0] = c; o[1] = s; o[4] = -s; o[5] = c; }
  return o;
}
function model(p, s, ry, rx, rz) {
  const o = ident(M4()); o[12] = p[0]; o[13] = p[1]; o[14] = p[2];
  if (ry) mul(o, o, rot(1, ry)); if (rx) mul(o, o, rot(0, rx)); if (rz) mul(o, o, rot(2, rz));
  const sc = ident(M4()); sc[0] = sc[5] = sc[10] = s; return mul(o, o, sc);
}
function persp(o, fy, as, n, f) { const t = 1 / Math.tan(fy / 2); o.fill(0); o[0] = t / as; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; }
function look(o, e, c) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = zz, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l; const xy = 0;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0; o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0; o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
  o[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); o[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); o[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); o[15] = 1;
  return o;
}

/* ---------- geometry ---------- */
function geoSphere(ws, hs) {
  const p = [], idx = [];
  for (let y = 0; y <= hs; y++) { const th = y / hs * Math.PI; for (let x = 0; x <= ws; x++) { const ph = x / ws * TAU; p.push(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)); } }
  for (let y = 0; y < hs; y++) for (let x = 0; x < ws; x++) { const a = y * (ws + 1) + x, b = a + ws + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const f = new Float32Array(p); return mesh({ a_p: [f, 3], a_n: [f, 3] }, new Uint32Array(idx));
}
function geoRing(seg) {
  const p = []; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; p.push(a, -1, 0, a, 1, 0); }
  return mesh({ a_p: [new Float32Array(p), 3] }, null, gl.TRIANGLE_STRIP);
}
function geoBoxes(inst) {
  const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]], p = [], n = [], idx = [];
  for (const [nx, ny, nz] of F) {
    const base = p.length / 3, u = ny ? [1, 0, 0] : [-nz, 0, nx], v = ny ? [0, 0, 1] : [0, 1, 0];
    const c = [nx * .5, ny ? 1 : .5, nz * .5];
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.push(c[0] + u[0] * su * .5 + v[0] * sv * .5, c[1] + u[1] * su * .5 + v[1] * sv * .5, c[2] + u[2] * su * .5 + v[2] * sv * .5); n.push(nx, ny, nz);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const m = mesh({ a_p: [new Float32Array(p), 3], a_n: [new Float32Array(n), 3], a_i: [inst, 4, 1] }, new Uint32Array(idx));
  m.inst = inst.length / 4; return m;
}
function geoTube(path, N, radial, radius) {
  const P = [], T = [];
  for (let i = 0; i <= N; i++) P.push(path(i / N));
  for (let i = 0; i <= N; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(N, i + 1)]; const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1; T.push([t[0] / l, t[1] / l, t[2] / l]); }
  let nv = Math.abs(T[0][1]) < .9 ? [0, 1, 0] : [1, 0, 0];
  const pos = [], nrm = [], tx = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = T[i], d = nv[0] * t[0] + nv[1] * t[1] + nv[2] * t[2];
    nv = [nv[0] - d * t[0], nv[1] - d * t[1], nv[2] - d * t[2]]; const l = Math.hypot(...nv) || 1; nv = nv.map(x => x / l);
    const bv = [t[1] * nv[2] - t[2] * nv[1], t[2] * nv[0] - t[0] * nv[2], t[0] * nv[1] - t[1] * nv[0]];
    for (let j = 0; j <= radial; j++) {
      const ph = j / radial * TAU, cx = Math.cos(ph), sx = Math.sin(ph);
      const nn = [cx * nv[0] + sx * bv[0], cx * nv[1] + sx * bv[1], cx * nv[2] + sx * bv[2]];
      pos.push(P[i][0] + nn[0] * radius, P[i][1] + nn[1] * radius, P[i][2] + nn[2] * radius); nrm.push(...nn); tx.push(i / N, 0);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  return mesh({ a_p: [new Float32Array(pos), 3], a_n: [new Float32Array(nrm), 3], a_x: [new Float32Array(tx), 2] }, new Uint32Array(idx));
}
function geoStars(n) {
  const p = [], x = []; let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1, th = rnd() * TAU, r = 40 + rnd() * 20, q = Math.sqrt(1 - u * u);
    p.push(q * Math.cos(th) * r, u * r, q * Math.sin(th) * r); x.push(.8 + Math.pow(rnd(), 4) * 2.6, rnd());
  }
  return mesh({ a_p: [new Float32Array(p), 3], a_x: [new Float32Array(x), 2] }, null, gl.POINTS);
}

/* ---------- scene resources ---------- */
let PB, PS, PLIT, PSUN, PG, PR, PT, PX, SPH, RING, QUAD, STARS, BOXES, HELIX, HELIXG, SUNLINE;
const GRID = { sx: .2, gap: .3 };
GRID.z0 = (89 * GRID.sx + 8 * GRID.gap) / 2;
const wx = col => (col - 25.5) * GRID.sx;
const wz = row => row * GRID.sx + Math.floor(row / 10) * GRID.gap - GRID.z0;
const HL = 22, HR = .85;
function initGL() {
  PB = program(...SRC.bg); PS = program(...SRC.star); PLIT = program(...SRC.lit); PSUN = program(SRC.lit[0], SRC.sun[1]);
  PG = program(...SRC.glow); PR = program(...SRC.ring); PT = program(...SRC.tube); PX = program(...SRC.box);
  SPH = geoSphere(48, 28); RING = geoRing(360); STARS = geoStars(innerWidth < 700 ? 900 : 1400);
  QUAD = mesh({ a_p: [new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3] }, null, gl.TRIANGLE_STRIP);
  const inst = new Float32Array(4680 * 4);
  for (let r = 0; r < 90; r++) for (let c = 0; c < 52; c++) { const i = (r * 52 + c) * 4; inst[i] = wx(c); inst[i + 1] = wz(r); inst[i + 2] = r * 52 + c; inst[i + 3] = r; }
  BOXES = geoBoxes(inst);
  SUNLINE = geoTube(s => [-HL / 2 + s * HL, 0, 0], 64, 6, .02);
}
let helixCoils = 1, helixTh0 = 0;
function buildHelix() {
  if (!gl) return;
  free(HELIX); free(HELIXG);
  helixCoils = S.D / YEAR; helixTh0 = lon(EARTH, S.bMs);
  const N = Math.max(96, Math.ceil(helixCoils * 56));
  const path = s => { const a = helixTh0 + s * helixCoils * TAU; return [-HL / 2 + s * HL, HR * Math.cos(a), HR * Math.sin(a)]; };
  const pitch = HL / Math.max(1, helixCoils); // thinner strands when there are many coils, so they stay apart
  HELIX = geoTube(path, N, 6, Math.min(.026, pitch * .09)); HELIXG = geoTube(path, N, 6, Math.min(.085, pitch * .2));
}
const helixAt = s => { const a = helixTh0 + s * helixCoils * TAU; return [-HL / 2 + s * HL, HR * Math.cos(a), HR * Math.sin(a)]; };

/* ---------- camera ---------- */
const FOV = 38 * RAD;
const Cm = { yaw: .5, pitch: .6, zoom: 1, tx: 0 }, G = { yaw: .5, pitch: .6, zoom: 1, tx: 0 };
const P = M4(), V = M4(), VP = M4(), VR = M4(), EYE = [0, 0, 0];
let W = 1, H = 1, dpr = 1, vr = { x: 0, y: 0, w: 1, h: 1 }, lastInteract = -1e9;
const desktop = { matches: false }; // labels: no side panel covers this scene
function visRect() {
  const m = $('.cz-modes'), t = $('.cz-time');
  const top = m ? m.offsetTop + m.offsetHeight + 6 : 60, bottom = t ? t.offsetTop - 6 : H - 70;
  return { x: 0, y: top, w: W, h: Math.max(160, bottom - top) };
}
function fitDist(R) {
  const t = Math.tan(FOV / 2), tv = t * vr.h / H, th = t * vr.w / H, m = Math.min(tv, th);
  return R / Math.sin(Math.atan(m));
}
function setCamGoal(snap) {
  const m = MODES[S.mode]; G.yaw = m.yaw; G.pitch = m.pitch; G.zoom = (W / H > 1.45 && m.wide) ? m.wide : 1; G.tx = m.tx || 0; // closer framing on wide screens
  if (snap) Object.assign(Cm, G);
}
function computeCamera(dt) {
  const k = 1 - Math.exp(-dt * 5);
  for (const key of ['yaw', 'pitch', 'zoom', 'tx']) Cm[key] += (G[key] - Cm[key]) * k;
  const dist = fitDist(MODES[S.mode].radius) * Cm.zoom, cp = Math.cos(Cm.pitch);
  EYE[0] = Cm.tx + dist * cp * Math.sin(Cm.yaw); EYE[1] = dist * Math.sin(Cm.pitch); EYE[2] = dist * cp * Math.cos(Cm.yaw);
  persp(P, FOV, W / H, .1, 300);
  const sx = ((vr.x + vr.w / 2) - W / 2) / (W / 2), sy = -((vr.y + vr.h / 2) - H / 2) / (H / 2);
  P[8] -= sx; P[9] -= sy;
  look(V, EYE, [Cm.tx, 0, 0]); mul(VP, P, V);
  const vrot = new Float32Array(V); vrot[12] = vrot[13] = vrot[14] = 0; mul(VR, P, vrot);
}
function project(p) {
  const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
  if (w <= .01) return null;
  return [(x / w * .5 + .5) * W, (1 - (y / w * .5 + .5)) * H];
}

/* ---------- drawing helpers ---------- */
let T = 0;
const onCircle = (r, a, y) => [r * Math.cos(a), y || 0, -r * Math.sin(a)];
function sphere(prog, pos, r, u, spin) { use(prog, Object.assign({ u_m: model(pos, r, spin || 0), u_vp: VP, u_cam: EYE, u_t: T }, u)); draw(SPH); }
function glow(pos, size, col, i, pw) { use(PG, { u_v: V, u_p: P, u_c: pos, u_s: size, u_col: col, u_i: i, u_pw: pw }); draw(QUAD); }
const I4 = ident(M4());
function ring(R, w, col, a, o) { o = o || {}; use(PR, { u_m: o.m || I4, u_vp: VP, u_R: R, u_w: w, u_col: col, u_a: a, u_arc: o.arc || [0, 0, 0], u_dash: o.dash || 0 }); draw(RING); }
function drawSun(pos, r) { sphere(PSUN, pos, r, {}, T * .02); }
function sunGlow(pos, r) { glow(pos, r * 2.3, [1, .86, .58], .85, 1.6); glow(pos, r * 6.5, [1, .45, .12], .42, 3); }
const earthU = sun => ({ u_kind: 2, u_sun: sun, u_atm: [.45, .85, 1.2], u_amb: .3 });

/* ---------- per-mode scenes ---------- */
const VI = [.62, .52, 1], CY = [.37, .89, 1], GOLD = [1, .74, .3];
const ORB = 5;
const SCENES = {
  orbit: {
    opaque(s) {
      drawSun([0, 0, 0], 1.2);
      const th = lon(EARTH, s.ms), E = onCircle(ORB, th);
      sphere(PLIT, E, .42, earthU([0, 0, 0]), T * .4);
      const ma = th + Math.PI + ((s.ms - NEWMOON) / DAY / SYN) % 1 * TAU;
      sphere(PLIT, [E[0] + .82 * Math.cos(ma), 0, E[2] - .82 * Math.sin(ma)], .11, { u_kind: 0, u_c1: [.78, .78, .78], u_c2: [.45, .45, .47], u_sun: [0, 0, 0], u_atm: [0, 0, 0], u_amb: .06 });
    },
    add(s) {
      ring(2.1, .025, VI, .26, { dash: 110 }); ring(3.25, .02, VI, .3); ring(6.9, .025, VI, .24, { dash: 150 });
      ring(ORB, .03, CY, .32); ring(ORB, .32, CY, .05);
      const th = lon(EARTH, s.ms), thb = lon(EARTH, S.bMs), len = ((th - thb) % TAU + TAU) % TAU;
      if (len > .002) { ring(ORB, .085, CY, .95, { arc: [thb, len, 1] }); ring(ORB, .6, CY, .2, { arc: [thb, len, 1] }); }
      for (const p of S.pulses) { const a = T - p; if (a < .8) ring(ORB + a * 1.4, .07, CY, (1 - a / .8) * .55); }
      sunGlow([0, 0, 0], 1.2);
      glow(onCircle(ORB, thb), .55, [.85, .8, 1], .9, 2);
      glow(onCircle(ORB, th), 1.3, [.3, .7, 1], .55, 2.2);
    },
    labels(s) {
      const th = lon(EARTH, s.ms), thb = lon(EARTH, S.bMs), laps = s.d / YEAR, done = laps % 1;
      return [
        { id: 'birth', c: 'c-w', p: onCircle(ORB, thb), t: 'Birth', s: fmtDate(S.bDN), pr: 2 },
        { id: 'now', c: 'c-cy', p: onCircle(ORB, th, .45), t: s.f >= NOW ? S.endWord : 'Age ' + laps.toFixed(1), s: s.f >= NOW ? 'Lap ' + (Math.floor(laps) + 1) + ', ' + Math.floor(done * 100) + '% done' : fmtMonth(Math.floor(s.dn)), pr: 3 }
      ];
    }
  },
  planets: {
    opaque(s) {
      drawSun([0, 0, 0], .8);
      for (const pl of PL) {
        const pos = onCircle(pl.r, lon(pl, s.ms));
        if (pl.kind === 2) sphere(PLIT, pos, pl.s, earthU([0, 0, 0]), T * .4);
        else sphere(PLIT, pos, pl.s, { u_kind: pl.kind, u_c1: pl.c1, u_c2: pl.c2, u_sun: [0, 0, 0], u_atm: pl.trail.map(x => x * .25), u_amb: .08 }, T * .15);
      }
    },
    add(s) {
      for (const pl of PL) {
        const thb = lon(pl, S.bMs), trav = TAU * s.d / pl.P;
        ring(pl.r, .018, [.62, .64, .95], .2);
        if (trav >= TAU) ring(pl.r, .04, pl.trail, .38, { arc: [0, TAU, 2] });
        else if (trav > .002) { ring(pl.r, .06, pl.trail, .9, { arc: [thb, trav, 1] }); ring(pl.r, .3, pl.trail, .16, { arc: [thb, trav, 1] }); }
        glow(onCircle(pl.r, thb), .32, pl.trail, .55, 2);
        if (pl.name === 'Saturn') ring(pl.s * 1.7, pl.s * .8, [1, .9, .66], .42, { m: model(onCircle(pl.r, lon(pl, s.ms)), 1, .3, .45) });
        if (pl.kind === 2) glow(onCircle(pl.r, lon(pl, s.ms)), .62, [.3, .7, 1], .4, 2.2);
      }
      sunGlow([0, 0, 0], .8);
    },
    labels(s) {
      const order = ['Earth', 'Mars', 'Jupiter', 'Saturn', 'Mercury', 'Venus', 'Uranus', 'Neptune'];
      return PL.map(pl => ({ id: pl.name, c: pl.kind === 2 ? 'c-cy' : 'c-w', p: onCircle(pl.r, lon(pl, s.ms), pl.s + .05), t: pl.name, s: dec(s.d / pl.P) + ' yrs' + (pl.kind === 2 ? ', you' : ''), pr: 10 - order.indexOf(pl.name) }));
    }
  },
  galaxy: {
    opaque(s) {
      const sx = -HL / 2 + s.f * HL;
      use(PT, { u_m: I4, u_vp: VP, u_cam: EYE, u_rev: s.f, u_c0: VI, u_c1: CY, u_a: 1, u_glow: 0 }); draw(HELIX);
      drawSun([sx, 0, 0], .34);
      sphere(PLIT, helixAt(s.f), .19, Object.assign(earthU([sx, 0, 0]), { u_amb: .7 }), T * .4);
    },
    add(s) {
      const sx = -HL / 2 + s.f * HL;
      use(PT, { u_m: I4, u_vp: VP, u_cam: EYE, u_rev: s.f, u_c0: VI, u_c1: CY, u_a: .3, u_glow: 1 }); draw(HELIXG);
      use(PT, { u_m: I4, u_vp: VP, u_cam: EYE, u_rev: s.f, u_c0: [.5, .3, .1], u_c1: GOLD, u_a: .9, u_glow: 1 }); draw(SUNLINE);
      const Y = S.D / YEAR;
      for (let a = 10; a < Y; a += 10) { if (a / Y > s.f) break; ring(HR * 1.35, .016, [.8, .75, 1], .5, { m: model([-HL / 2 + a / Y * HL, 0, 0], 1, 0, 0, Math.PI / 2) }); }
      sunGlow([sx, 0, 0], .34);
      glow(helixAt(0), .5, [.85, .8, 1], .9, 2);
      glow(helixAt(s.f), .55, [.3, .7, 1], .5, 2.2);
    },
    labels(s) {
      const Y = S.D / YEAR, out = [
        { id: 'birth', c: 'c-vi', p: helixAt(0), t: 'Birth', s: fmtDate(S.bDN), pr: 5, l: true },
        { id: 'now', c: 'c-cy', p: [-HL / 2 + s.f * HL, HR + .5, 0], t: s.f >= NOW ? S.endWord : 'Age ' + (s.d / YEAR).toFixed(1), s: big(s.d * 86400 * GAL_KMS).join(' ') + ' km', pr: 9 }
      ];
      for (let a = 10; a < Y; a += 10) out.push({ id: 'dec' + a, c: 'c-vi', p: [-HL / 2 + a / Y * HL, -HR * 1.4, 0], t: 'Age ' + a, s: '', pr: 1, hide: a / Y > s.f });
      return out;
    }
  },
  weeks: {
    opaque(s) {
      const w = weekInfo(S.bDN + s.d);
      use(PX, { u_vp: VP, u_fill: w.fill, u_cur: s.f >= NOW ? w.cur : -10, u_t: T, u_age: Math.min(90, S.D / YEAR), u_pulse: reduced ? 0 : 1, u_c0: VI, u_c1: CY });
      draw(BOXES);
    },
    add(s) {
      const w = weekInfo(S.bDN + s.d);
      if (s.f >= NOW && w.cur >= 0) glow([wx(w.cur % 52), .75, wz(Math.floor(w.cur / 52))], .9, GOLD, .7, 2.2);
    },
    labels(s) {
      const w = weekInfo(S.bDN + s.d), out = [];
      for (let r = 0; r < 90; r += 10) out.push({ id: 'r' + r, c: 'c-vi', p: [wx(0) - .25, 0, wz(r)], t: r === 0 ? 'Birth' : 'Age ' + r, s: '', pr: 1, l: true });
      if (w.cur >= 0) out.push({ id: 'now', c: 'c-sun', p: [wx(w.cur % 52), .7, wz(Math.floor(w.cur / 52))], t: s.f >= NOW ? (S.isToday ? 'This week' : 'That week') : 'Age ' + (s.d / YEAR).toFixed(1), s: 'Week ' + (w.wk + 1) + ' of age ' + w.yrs, pr: 9 });
      return out;
    }
  }
};

/* ---------- labels ---------- */
const labelEls = new Map();
function updateLabels(s) {
  const want = SCENES[S.mode].labels(s), seen = new Set(), placed = [];
  want.sort((a, b) => b.pr - a.pr);
  for (const L of want) {
    seen.add(L.id);
    let el = labelEls.get(L.id);
    if (!el) { el = document.createElement('div'); el.className = 'lb dim ' + L.c; el.innerHTML = '<div><b></b><span></span></div>'; labelsEl.appendChild(el); labelEls.set(L.id, el); }
    const b = el.querySelector('b'), sp = el.querySelector('span');
    if (b.textContent !== L.t || sp.textContent !== L.s) {
      b.textContent = L.t; sp.textContent = L.s; sp.style.display = L.s ? '' : 'none';
      el._w = 0;
    }
    const setCls = c => { if (el.className !== c) el.className = c; };
    const q = L.hide ? null : project(L.p);
    if (!q || q[0] < 4 || q[0] > W - 4 || q[1] < 30 || q[1] > H - 4 || (desktop.matches && q[0] < vr.x - 4)) { setCls('lb dim ' + L.c); continue; }
    if (!el._w) { el._w = (el.firstChild.offsetWidth || 80) + 12; el._h = (el.firstChild.offsetHeight || 30) + 6; }
    const bw = el._w, bh = el._h;
    let side = null;
    for (const left of (L.l ? [true, false] : [false, true])) {
      const box = left ? [q[0] - bw, q[1] - bh, q[0], q[1]] : [q[0], q[1] - bh, q[0] + bw, q[1]];
      const out = box[0] < (desktop.matches ? vr.x : 0) || box[2] > W;
      if (!out && !placed.some(o => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) { side = left; placed.push(box); break; }
    }
    if (side === null) { setCls('lb dim ' + L.c); continue; }
    setCls('lb ' + L.c + (side ? ' l' : ''));
    el.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`;
  }
  for (const [id, el] of labelEls) if (!seen.has(id)) { el.remove(); labelEls.delete(id); }
}


/* ---------- figures under the scene ---------- */
let lastStatKey = '', lastWhen = '';
function sim(f) { const d = f * S.D; return { f, d, dn: S.bDN + d, ms: S.bMs + d * DAY }; }
function renderStats(s) {
  const now = s.f >= NOW, age = 'Age ' + (s.d / YEAR).toFixed(1), mon = fmtMonth(Math.floor(s.dn)), wk = (now ? S.endWord : age) + '|' + mon;
  if (wk !== lastWhen) {
    lastWhen = wk;
    whenEl.querySelector('b').textContent = now ? S.endWord : age; whenEl.querySelector('span').textContent = now ? '' : mon;
    $('#cz-asof').textContent = now ? (S.isToday ? 'As of today' : 'As of ' + fmtDate(S.endDN)) : 'At ' + age.toLowerCase() + ', in ' + mon;
    scrub.value = Math.round(s.f * 1000); scrub.style.setProperty('--pct', (s.f * 100).toFixed(1) + '%');
    scrub.setAttribute('aria-valuetext', (now ? S.endWord : age) + ', ' + mon);
  }
  const st = MODES[S.mode].stats(s.d), key = S.mode + st.map(x => x.join('|')).join('/');
  if (key === lastStatKey) return; lastStatKey = key;
  statsEl.innerHTML = st.map(([v, u, l]) => `<div><dt>${l}</dt><dd${String(v).length > 7 ? ' class="long"' : ''}>${v}${u ? `<small>${u}</small>` : ''}</dd></div>`).join('');
}

/* ---------- replay ---------- */
const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
function replay() {
  if (reduced) { S.anim = null; S.f = 1; return; }
  S.anim = { f0: 0, t0: performance.now(), dur: MODES[S.mode].dur * 1000, e: true }; S.lap = 0; S.pulses = [];
}
function setPlayIcon() { $('#cz-playicon').innerHTML = S.anim ? '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>' : '<path d="M7 4l13 8-13 8z"/>'; playBtn.setAttribute('aria-label', S.anim ? 'Pause' : 'Replay your life'); }

/* ---------- dates from the page ---------- */
function setDates(by, bm, bd, ey, em, ed, isToday) {
  const endDN = DN(ey, em, ed);
  const changed = !S.b || S.b.y !== by || S.b.m !== bm || S.b.d !== bd || S.endDN !== endDN;
  S.b = { y: by, m: bm, d: bd }; S.bDN = DN(by, bm, bd); S.bMs = Date.UTC(by, bm - 1, bd, 12);
  S.endDN = endDN; S.isToday = !!isToday; S.endWord = S.isToday ? 'Today' : fmtDate(endDN);
  S.D = Math.max(1, endDN - S.bDN);
  $('#cz-end').textContent = S.endWord;
  lastStatKey = ''; lastWhen = '';
  if (!changed) return;
  buildHelix();
  if (onScreen) replay(); else { S.f = 0; S.pending = true; }
  setPlayIcon();
}

/* ---------- views ---------- */
const tabs = [...root.querySelectorAll('.cz-modes button')];
function setMode(m, quiet) {
  if (!MODES[m]) m = 'orbit';
  const changed = m !== S.mode; S.mode = m;
  tabs.forEach(b => { const on = b.dataset.m === m; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  $('#cz-title').textContent = MODES[m].title; $('#cz-desc').textContent = MODES[m].desc;
  lastStatKey = '';
  for (const [, el] of labelEls) el.remove(); labelEls.clear();
  setCamGoal(false);
  if (changed && S.b && !quiet) { replay(); setPlayIcon(); }
  if (changed && api.onMode) api.onMode(m);
}
tabs.forEach((b, i) => {
  b.addEventListener('click', () => setMode(b.dataset.m));
  b.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); n.click(); e.preventDefault();
  });
});

/* ---------- timeline, zoom ---------- */
scrub.addEventListener('input', () => { S.anim = null; S.f = scrub.value / 1000; setPlayIcon(); });
playBtn.addEventListener('click', () => {
  if (S.anim) S.anim = null;
  else if (S.f >= .999 || reduced) replay();
  else S.anim = { f0: S.f, t0: performance.now(), dur: MODES[S.mode].dur * 1000 * (1 - S.f), e: false };
  setPlayIcon();
});
$('#cz-zin').addEventListener('click', () => { G.zoom = clamp(G.zoom * .82, .45, 2.2); lastInteract = performance.now(); });
$('#cz-zout').addEventListener('click', () => { G.zoom = clamp(G.zoom / .82, .45, 2.2); lastInteract = performance.now(); });
$('#cz-zreset').addEventListener('click', () => setCamGoal(false));

/* ---------- share card: the live 3D frame plus the figures ---------- */
const sheet = document.getElementById('cz-sheet');
function wrap(x, text, maxW) { const words = text.split(' '), lines = []; let line = ''; for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; } lines.push(line); return lines; }
function makeCard() {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
  x.fillStyle = '#070b1a'; x.fillRect(0, 0, 1080, 1350);
  init3d();
  if (gl) {
    const keep = S.f, keepAnim = S.anim; S.f = 1; S.anim = null; frameDraw(0);
    let sx = vr.x * dpr, sy = vr.y * dpr, sw = vr.w * dpr, sh = vr.h * dpr; const asp = 1080 / 820;
    if (sw / sh > asp) { const nw = sh * asp; sx += (sw - nw) / 2; sw = nw; } else { const nh = sw / asp; sy += (sh - nh) / 2; sh = nh; }
    x.drawImage(cv, sx, sy, sw, sh, 0, 0, 1080, 820);
    S.f = keep; S.anim = keepAnim;
  }
  const g = x.createLinearGradient(0, 560, 0, 860); g.addColorStop(0, 'rgba(7,11,26,0)'); g.addColorStop(1, '#070b1a'); x.fillStyle = g; x.fillRect(0, 560, 1080, 300);
  const disp = '"Bricolage Grotesque", system-ui, -apple-system, "Segoe UI", sans-serif';
  const body = '"Instrument Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
  x.fillStyle = '#eef1ff'; x.font = `700 58px ${disp}`;
  let y = 800; for (const ln of wrap(x, MODES[S.mode].title, 960)) { x.fillText(ln, 60, y); y += 64; }
  const [Y, M, D] = ymd(S.endDN);
  x.fillStyle = '#a3acd0'; x.font = `400 30px ${body}`;
  for (const ln of wrap(x, 'Born ' + fmtDate(S.bDN) + '. ' + plural(Y, 'year') + ', ' + plural(M, 'month') + ', ' + plural(D, 'day') + (S.isToday ? ' old.' : ' old on ' + fmtDate(S.endDN) + '.'), 960)) { x.fillText(ln, 60, y + 4); y += 40; }
  const st = MODES[S.mode].stats(S.D); const top = y + 30;
  st.forEach(([v, u, l], i) => {
    const cx = 60 + (i % 2) * 490, cy = top + Math.floor(i / 2) * 150;
    x.strokeStyle = 'rgba(200,210,255,.18)'; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 440, cy); x.stroke();
    x.fillStyle = '#5fe3ff'; x.font = `700 62px ${disp}`; x.fillText(v, cx, cy + 74);
    const vw = x.measureText(v).width; if (u) { x.fillStyle = '#eef1ff'; x.font = `600 28px ${disp}`; x.fillText(u, cx + vw + 10, cy + 74); }
    x.fillStyle = '#a3acd0'; x.font = `400 26px ${body}`; x.fillText(l, cx, cy + 112);
  });
  x.fillStyle = '#F6C945'; x.font = `600 28px ${disp}`; x.fillText('Replay your own life at ' + SITE_NAME, 60, 1300);
  return c;
}
let cardURL = '';
function openSheet() {
  const c = makeCard(); cardURL = c.toDataURL('image/png');
  document.getElementById('cz-cardimg').src = cardURL;
  const dl = document.getElementById('cz-dl'), nat = document.getElementById('cz-native');
  dl.hidden = !isTop; nat.hidden = true;
  c.toBlob(b => {
    try {
      const file = new File([b], 'my-age-in-3d.png', { type: 'image/png' });
      if (isTop && navigator.canShare && navigator.canShare({ files: [file] })) {
        nat.hidden = false;
        nat.onclick = () => navigator.share({ files: [file], title: MODES[S.mode].title, url: location.href }).catch(() => { });
      }
    } catch (e) { }
  });
  if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
}
$('#cz-card').addEventListener('click', openSheet);
document.getElementById('cz-dl').addEventListener('click', () => { const a = document.createElement('a'); a.href = cardURL; a.download = 'my-age-in-3d.png'; document.body.appendChild(a); a.click(); a.remove(); });
document.getElementById('cz-close').addEventListener('click', () => { if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); });
document.getElementById('cz-copy').addEventListener('click', () => { if (window.ABT && ABT.copy) ABT.copy(location.href); else if (navigator.clipboard) navigator.clipboard.writeText(location.href).catch(() => { }); });

/* ---------- drag to turn, pinch to zoom ---------- */
const pts = new Map();
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); cv.classList.add('drag'); lastInteract = performance.now(); });
cv.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId)) return;
  const p = pts.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1];
  if (pts.size === 1) { G.yaw -= dx * .006; if (e.pointerType === 'mouse') G.pitch = clamp(G.pitch + dy * .005, .08, 1.45); }
  else if (pts.size === 2) {
    const [a, b] = [...pts.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
    pts.set(e.pointerId, [e.clientX, e.clientY]); const [c, d] = [...pts.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]);
    if (d0 > 0 && d1 > 0) G.zoom = clamp(G.zoom * d0 / d1, .45, 2.2);
  }
  pts.set(e.pointerId, [e.clientX, e.clientY]); lastInteract = performance.now();
});
const endPtr = e => { pts.delete(e.pointerId); if (!pts.size) cv.classList.remove('drag'); };
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);

/* ---------- loop: runs only while the scene is on screen ---------- */
let raf = 0, last = 0, onScreen = false, ftAvg = 16, ftN = 0, skip = 0;
const maxDpr = () => Math.min(devicePixelRatio || 1, (navigator.hardwareConcurrency || 8) <= 4 ? 1.5 : 2);
function resize() {
  const r = stage.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
  if (gl) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  vr = visRect();
}
function frameDraw(dt) {
  const s = sim(S.f);
  computeCamera(dt);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
  use(PB, { u_res: [cv.width, cv.height], u_t: T }); draw(QUAD);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  use(PS, { u_vr: VR, u_dpr: dpr, u_t: T, u_tw: reduced ? 0 : 1 }); draw(STARS);
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
  SCENES[S.mode].opaque(s);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  SCENES[S.mode].add(s);
  gl.depthMask(true);
  return s;
}
function step(now) {
  if (!S.anim) return;
  const a = S.anim, p = Math.min(1, (now - a.t0) / Math.max(1, a.dur));
  S.f = a.f0 + (1 - a.f0) * (a.e ? ease(p) : p);
  if (p >= 1) { S.anim = null; S.f = 1; setPlayIcon(); }
  const lap = Math.floor(S.f * S.D / YEAR);
  if (S.mode === 'orbit' && lap > S.lap) { S.pulses.push(T); if (S.pulses.length > 6) S.pulses.shift(); }
  S.lap = lap;
}
function frame(now) {
  raf = requestAnimationFrame(frame);
  if (!S.b) return;
  const dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
  if (!reduced) T += dt;
  step(now);
  if (MODES[S.mode].spin && !reduced && now - lastInteract > 4000) G.yaw += dt * .035;
  const idle = !S.anim && !pts.size && now - lastInteract > 8000;
  if (idle && (++skip & 1)) return;
  if (gl) {
    const s = frameDraw(dt); updateLabels(s); renderStats(s);
    if (!idle) { ftAvg += ((dt * 1000) - ftAvg) * .05; ftN++; }
    if (ftN > 90 && ftAvg > 30 && dpr > 1) { dpr = Math.max(1, dpr - .25); ftN = 0; resize(); }
  } else renderStats(sim(S.f));
}
function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
const ioStage = new IntersectionObserver(es => {
  onScreen = es[0].isIntersecting;
  if (onScreen) init3d();
  if (onScreen && S.pending) { S.pending = false; replay(); setPlayIcon(); }
  onScreen && !document.hidden ? start() : stop();
}, { threshold: .25 });
document.addEventListener('visibilitychange', () => { !document.hidden && onScreen ? start() : stop(); });

/* ---------- boot ---------- */
// shaders and meshes are built the first time the scene is on screen, so visitors who only want their age pay nothing
let ready3d = false;
function init3d() {
  if (ready3d || !gl) return; ready3d = true;
  try { initGL(); } catch (e) { console.error(e); gl = null; root.classList.add('cz-nogl'); }
}
if (!gl) root.classList.add('cz-nogl');
dpr = maxDpr();
const roStage = new ResizeObserver(() => resize()); roStage.observe(stage);
resize();
const api = { set: setDates, mode: setMode, replay: () => { replay(); setPlayIcon(); if (!onScreen) S.pending = true; }, onMode: null, state: S };
window.AgeCosmos = api;
setMode(root.dataset.view || 'orbit', true);
setCamGoal(true); setPlayIcon();
ioStage.observe(stage); 
root.classList.add('cz-ready');
document.dispatchEvent(new CustomEvent('agecosmos:ready'));
})();
