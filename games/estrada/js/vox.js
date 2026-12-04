/* Estilo voxel.
   1) voxGeo: troca cilindros, esferas, toros, cones e icosaedros por blocos (só as faces expostas), com cache.
   2) voxMat: shader que dá a cada bloco um tom levemente diferente e uma linha fina na borda. Nas peças feitas de blocos
      (atributo vstep = tamanho do bloco) a grade casa com os cubos; no resto usa blocos de VOX_V metros no espaço do objeto.
      A grade some quando o bloco fica pequeno na tela, para não tremer de longe. */
const VOX_V = .25, VOX_TYPES = { CylinderGeometry: 1, ConeGeometry: 1, SphereGeometry: 1, TorusGeometry: 1, IcosahedronGeometry: 1 };
const VGC = new Map();

// dentro/fora do sólido original, em coordenadas da geometria
function voxInside(type, P) {
  const TAU = Math.PI * 2, inArc = (a, a0, len) => { if (len >= TAU - 1e-6) return true; let d = ((a - a0) % TAU + TAU) % TAU; return d <= len + 1e-6; };
  switch (type) {
    case 'CylinderGeometry': case 'ConeGeometry': {
      const rt = type === 'ConeGeometry' ? 0 : P.radiusTop, rb = type === 'ConeGeometry' ? P.radius : P.radiusBottom, h = P.height;
      return (x, y, z) => { if (Math.abs(y) > h / 2) return false; const r = rb + (rt - rb) * (y + h / 2) / h; return x * x + z * z <= r * r && inArc(Math.atan2(x, z), P.thetaStart || 0, P.thetaLength == null ? TAU : P.thetaLength); };
    }
    case 'SphereGeometry': case 'IcosahedronGeometry': {
      const R = P.radius, t0 = P.thetaStart || 0, tl = P.thetaLength == null ? Math.PI : P.thetaLength;
      return (x, y, z) => { const d = Math.hypot(x, y, z); if (d > R) return false; if (tl >= Math.PI - 1e-6) return true; const th = Math.acos(cl(y / (d || 1), -1, 1)); return th >= t0 - 1e-6 && th <= t0 + tl + 1e-6; };
    }
    case 'TorusGeometry': {
      const R = P.radius, tb = P.tube, arc = P.arc == null ? Math.PI * 2 : P.arc;
      return (x, y, z) => { const q = Math.hypot(x, y) - R; return q * q + z * z <= tb * tb && inArc(Math.atan2(y, x), 0, arc); };
    }
  }
  return null;
}
function voxExtent(type, P) {
  switch (type) {
    case 'CylinderGeometry': { const r = Math.max(P.radiusTop, P.radiusBottom); return [r, P.height / 2, r]; }
    case 'ConeGeometry': return [P.radius, P.height / 2, P.radius];
    case 'SphereGeometry': case 'IcosahedronGeometry': return [P.radius, P.radius, P.radius];
    case 'TorusGeometry': return [P.radius + P.tube, P.radius + P.tube, P.tube];
  }
}
function voxGeo(type, P) {
  const key = type + JSON.stringify(P); if (VGC.has(key)) return VGC.get(key);
  const inside = voxInside(type, P), E = voxExtent(type, P), dims = E.map(e => e * 2);
  let step = cl(Math.min(Math.max(...dims) / 8, Math.min(...dims) / 2), .022, 1.2);
  // eixo fino (mais fino que um bloco): uma camada só, com a espessura real
  const axis = e => { const sz = e * 2 < step ? e * 2 : step, n = e * 2 < step ? 0 : Math.ceil(e / sz - .5); return { sz, n }; };
  let A = E.map(axis); while ((2 * A[0].n + 1) * (2 * A[1].n + 1) * (2 * A[2].n + 1) > 40000) { step *= 1.3; A = E.map(axis); }
  const nx = 2 * A[0].n + 1, ny = 2 * A[1].n + 1, nz = 2 * A[2].n + 1, occ = new Uint8Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    if (inside((i - A[0].n) * A[0].sz, (j - A[1].n) * A[1].sz, (k - A[2].n) * A[2].sz)) occ[id(i, j, k)] = 1;
  const filled = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && occ[id(i, j, k)];
  const pos = [], nor = [], vc = [];
  // as 6 faces: normal e os 4 cantos (em meias-unidades de bloco)
  const FACES = [[[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
    [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]], [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
    [[0, 0, 1], [[1, -1, 1], [1, 1, 1], [-1, 1, 1], [-1, -1, 1]]], [[0, 0, -1], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]]];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!occ[id(i, j, k)]) continue; const cx = (i - A[0].n) * A[0].sz, cy = (j - A[1].n) * A[1].sz, cz = (k - A[2].n) * A[2].sz;
    for (const [n, cs] of FACES) {
      if (filled(i + n[0], j + n[1], k + n[2])) continue;
      const v = cs.map(c => [cx + c[0] * A[0].sz / 2, cy + c[1] * A[1].sz / 2, cz + c[2] * A[2].sz / 2]);
      for (const q of [0, 1, 2, 0, 2, 3]) { pos.push(...v[q]); nor.push(...n); vc.push(step); }
    }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('vstep', new T.Float32BufferAttribute(vc, 1)); g.userData.vox = 1; g.computeBoundingSphere();
  VGC.set(key, g); return g;
}
// troca as geometrias redondas de um grupo por blocos (o feixe do OVNI, aberto e transparente, fica como está)
function voxify(root) {
  root.traverse(o => {
    if (!o.isMesh || !o.geometry || !VOX_TYPES[o.geometry.type]) return; const P = o.geometry.parameters;
    if (P.openEnded || (o.material && o.material.transparent && o.material.opacity < .3)) return;
    o.geometry.dispose(); o.geometry = voxGeo(o.geometry.type, P);
  });
  return root;
}
const vgDispose = g => { if (g && !g.userData.vox) g.dispose(); };

// shader de grade voxel. world: grade no mundo (chão e pisos), blocos de V metros, só no plano
function voxMat(m, world, V) {
  V = V || (world ? .5 : VOX_V); const lineK = world ? .1 : .16, tintK = world ? .16 : .12;
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float vstep;\nvarying vec3 vOP;\nvarying vec3 vON;\nvarying float vVS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (world
        ? 'vec4 vwp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nvwp = instanceMatrix * vwp;\n#endif\nvOP = (modelMatrix * vwp).xyz; vON = vec3(0.0, 1.0, 0.0); vVS = 0.0;'
        : 'vOP = transformed; vON = objectNormal; vVS = vstep;'));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;\nvarying vec3 vON;\nvarying float vVS;\nfloat vxh(vec3 c) { return fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float vs = vVS > 0.0 ? vVS : ${V.toFixed(3)};
        vec3 an = abs(vON);
        vec3 p = vOP / vs + (vVS > 0.0 ? vec3(0.5) : vec3(0.0)) - vON * 0.5;
        vec3 fw = fwidth(p); float px = max(max(fw.x, fw.y), fw.z);
        float fade = clamp(1.6 - px * 5.0, 0.0, 1.0);
        float n = vxh(floor(p + 1e-3)) - 0.5;
        vec3 f = fract(p); vec3 e = min(f, 1.0 - f) / max(fw, vec3(1e-5)) + an * 1e4;
        float line = 1.0 - clamp(min(min(e.x, e.y), e.z) - 0.4, 0.0, 1.0);
        diffuseColor.rgb *= 1.0 + fade * (n * ${tintK.toFixed(3)} - line * ${lineK.toFixed(3)});
      }`);
  };
  m.customProgramCacheKey = () => 'vox' + (world ? 'w' : 'o') + V;
  return m;
}
