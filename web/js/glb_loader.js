/* TV Slop — Self-Contained Offline glTF 2.0 (.glb) Loader for Three.js r170
 *
 * Parses binary GLB (JSON + BIN chunks) with zero external CDN dependencies:
 *   - BufferViews & Accessors (all standard componentTypes & accessor types)
 *   - Nodes (TRS & matrix transforms), Cameras, Meshes, Materials
 *   - SkinnedMesh + Skeleton + inverseBindMatrices
 *   - AnimationClips (translation / rotation / scale with LINEAR & STEP)
 *   - Stylized 4-band MeshToonMaterial cel-shading upgrade + inverted-hull
 *     comic ink outlines (supports BOTH static Mesh and SkinnedMesh!)
 */
import * as THREE from '../vendor/three.module.min.js';
import { createComicTexturePack, upgradeToComicToonMaterial } from './comic_textures.js';

const COMP_TYPE_INFO = {
  5120: { Ctor: Int8Array, size: 1, normScale: 127 },
  5121: { Ctor: Uint8Array, size: 1, normScale: 255 },
  5122: { Ctor: Int16Array, size: 2, normScale: 32767 },
  5123: { Ctor: Uint16Array, size: 2, normScale: 65535 },
  5125: { Ctor: Uint32Array, size: 4, normScale: 4294967295 },
  5126: { Ctor: Float32Array, size: 4, normScale: 1 }
};

const TYPE_COUNT = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16
};

/* Crisp 4-band cel-shading gradient map (NearestFilter -> sharp anime/comic steps) */
export function makeToonGradientMap(steps = [116, 174, 224, 255]) {
  const data = new Uint8Array(steps.length * 4);
  for (let i = 0; i < steps.length; i += 1) {
    const v = Math.max(0, Math.min(255, steps[i]));
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function readAccessor(json, binBuf, binOffset, accessorIndex) {
  const acc = json.accessors[accessorIndex];
  if (!acc) return null;
  const info = COMP_TYPE_INFO[acc.componentType];
  if (!info) throw new Error(`Unsupported accessor componentType: ${acc.componentType}`);
  const itemLen = TYPE_COUNT[acc.type];
  if (!itemLen) throw new Error(`Unsupported accessor type: ${acc.type}`);
  const count = acc.count || 0;
  const totalElems = count * itemLen;

  const bv = json.bufferViews && acc.bufferView !== undefined ? json.bufferViews[acc.bufferView] : null;
  if (!bv) {
    return { array: new info.Ctor(totalElems), itemLen, count, normalized: Boolean(acc.normalized), componentType: acc.componentType };
  }

  const baseByte = binOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || 0;
  const elemBytes = itemLen * info.size;

  let out;
  if (!stride || stride === elemBytes) {
    if (baseByte % info.size === 0) {
      out = new info.Ctor(binBuf, baseByte, totalElems);
    } else {
      const slice = binBuf.slice(baseByte, baseByte + totalElems * info.size);
      out = new info.Ctor(slice);
    }
  } else {
    out = new info.Ctor(totalElems);
    const dv = new DataView(binBuf);
    for (let i = 0; i < count; i += 1) {
      const row = baseByte + i * stride;
      for (let j = 0; j < itemLen; j += 1) {
        const p = row + j * info.size;
        let val = 0;
        if (acc.componentType === 5126) val = dv.getFloat32(p, true);
        else if (acc.componentType === 5125) val = dv.getUint32(p, true);
        else if (acc.componentType === 5123) val = dv.getUint16(p, true);
        else if (acc.componentType === 5122) val = dv.getInt16(p, true);
        else if (acc.componentType === 5121) val = dv.getUint8(p);
        else if (acc.componentType === 5120) val = dv.getInt8(p);
        out[i * itemLen + j] = val;
      }
    }
  }

  if (acc.normalized && acc.componentType !== 5126) {
    const f = new Float32Array(totalElems);
    const s = info.normScale;
    const signed = acc.componentType === 5120 || acc.componentType === 5122;
    for (let i = 0; i < totalElems; i += 1) {
      const v = out[i] / s;
      f[i] = signed ? Math.max(-1, v) : v;
    }
    return { array: f, itemLen, count, normalized: true, componentType: 5126 };
  }

  return { array: out, itemLen, count, normalized: false, componentType: acc.componentType };
}

function shouldBeUnlit(matName, meshName) {
  const s = `${matName || ''} ${meshName || ''}`;
  return /CRTScreen|Emissive|Led|IrSensor|RemoteIr|EyeWhite|EyeIris|EyeCatch|WindowMoon|WindowSky|WindowLit|LampBulb|Teeth|Tongue|VcrDigits|Blush|PosterArt|BackPosterArt/i.test(s);
}

function edgeLineThresholdFor(meshName) {
  const s = `${meshName || ''}`;
  if (/RemoteBody/i.test(s)) return 28;
  if (/RemoteBtn/i.test(s)) return 35;
  if (/TvCabMain|TvCabRear|TvFaceFrame|TvSidePanel|TvIrSensor|CredenzaBody|CredenzaTop|CredDoor|VcrBox|VhsTape|CoffeeTableTop|TableTop|ShelfBoard|Book_|WinFrame|WinMullion|PosterFrame|BackPosterFrame|CouchBase|HeroShoes|HeroSole/i.test(s)) {
    return 32;
  }
  return 0;
}

function outlineConfigFor(meshName, matName) {
  const s = `${meshName || ''}`;
  if (/RoomWall|Floor|Ceiling|Rug|Window|Curtain|Skyline|Star|Moon|Sunbeam|Poster|CRTScreen|Eye|Lid|Blush|Brow|Mouth|Teeth|Tongue|Emissive|LampBulb|Led|Ir|Steam|PopcornCorn|VcrDigits|Line|Beam|Dust|KnobBar|Couch|HoodiePocket|RemoteBtn|Vhs|Book|CredDoor|Credenza|TableTop|TvFaceFrame|TvSidePanel|TvCabRear|TvSpeaker|ThumbNail|HeroSole|HeroShoes|Dado/i.test(s)) {
    return null;
  }
  if (/HeroHandRThumb/i.test(s)) {
    return { thickness: 0.0020, color: 0x12101c };
  }
  if (/HeroHandRPalm|PowerBtn|RemoteBody/i.test(s)) {
    return { thickness: /RemoteBody/i.test(s) ? 0.0016 : 0.0022, color: 0x12101c };
  }
  if (/HeroNose/i.test(s)) {
    return { thickness: 0.0016, color: 0x181322 };
  }
  if (/HeroHead|HeroBody|HeroPants|HeroNeck|HeroEar|HeroHandL/i.test(s)) {
    return { thickness: /HeroEar|HeroHandL/i.test(s) ? 0.0036 : 0.0048, color: 0x12101c };
  }
  if (/Hair|HoodieHood/i.test(s)) {
    return { thickness: 0.0040, color: 0x0f0d18 };
  }
  if (/Pillow|VhfDial|UhfDial|Ant|Mug|PopcornBucket|Pot|LampShade|FloorLampShade|BackPlantLeaf/i.test(s)) {
    return { thickness: 0.0034, color: 0x110f1a };
  }
  if (/Mat_Ink|Ink/i.test(matName || '')) return null;
  return null;
}

/* Smooth-normal inverted-hull geometry so hard-edged bevels still ink cleanly */
function buildOutlineGeometry(srcGeo, thickness) {
  const geo = srcGeo.clone();
  const posAttr = geo.attributes.position;
  if (!posAttr) return null;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nrmAttr = geo.attributes.normal;
  const count = posAttr.count;

  const avg = new Map();
  const keyAt = (i) => `${Math.round(posAttr.getX(i) * 10000)},${Math.round(posAttr.getY(i) * 10000)},${Math.round(posAttr.getZ(i) * 10000)}`;
  for (let i = 0; i < count; i += 1) {
    const k = keyAt(i);
    let a = avg.get(k);
    if (!a) {
      a = [0, 0, 0];
      avg.set(k, a);
    }
    a[0] += nrmAttr.getX(i);
    a[1] += nrmAttr.getY(i);
    a[2] += nrmAttr.getZ(i);
  }
  for (let i = 0; i < count; i += 1) {
    const a = avg.get(keyAt(i));
    const len = Math.hypot(a[0], a[1], a[2]) || 1;
    posAttr.setXYZ(
      i,
      posAttr.getX(i) + (a[0] / len) * thickness,
      posAttr.getY(i) + (a[1] / len) * thickness,
      posAttr.getZ(i) + (a[2] / len) * thickness
    );
  }
  posAttr.needsUpdate = true;
  return geo;
}

function buildMaterial(gmat, gradientMap, meshName) {
  const name = (gmat && gmat.name) || '';
  const pbr = (gmat && gmat.pbrMetallicRoughness) || {};
  const bcf = pbr.baseColorFactor || [0.8, 0.8, 0.8, 1];
  const color = new THREE.Color().setRGB(bcf[0], bcf[1], bcf[2], THREE.LinearSRGBColorSpace);
  const em = (gmat && gmat.emissiveFactor) || [0, 0, 0];
  const emCol = new THREE.Color().setRGB(em[0], em[1], em[2], THREE.LinearSRGBColorSpace);
  const doubleSided = Boolean(gmat && gmat.doubleSided);
  const side = doubleSided ? THREE.DoubleSide : THREE.FrontSide;
  const alphaMode = (gmat && gmat.alphaMode) || 'OPAQUE';
  const transparent = alphaMode === 'BLEND' || bcf[3] < 0.99;

  if (shouldBeUnlit(name, meshName)) {
    const m = new THREE.MeshBasicMaterial({
      color: emCol.r + emCol.g + emCol.b > 0.05 && /Led|Ir|Bulb|Digits|Moon|Lit/i.test(`${name} ${meshName}`) ? emCol : color,
      side,
      transparent,
      opacity: bcf[3],
      toneMapped: false
    });
    m.name = name;
    return m;
  }

  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap,
    emissive: emCol,
    emissiveIntensity: emCol.r + emCol.g + emCol.b > 0.01 ? 0.55 : 0,
    side,
    transparent,
    opacity: bcf[3]
  });
  m.name = name;
  return m;
}

function buildPrimitiveGeometry(json, binBuf, binOffset, prim) {
  const geo = new THREE.BufferGeometry();
  const attrs = prim.attributes || {};
  const map = {
    POSITION: 'position',
    NORMAL: 'normal',
    TEXCOORD_0: 'uv',
    COLOR_0: 'color',
    JOINTS_0: 'skinIndex',
    WEIGHTS_0: 'skinWeight'
  };
  for (const [glKey, threeKey] of Object.entries(map)) {
    if (attrs[glKey] === undefined) continue;
    const data = readAccessor(json, binBuf, binOffset, attrs[glKey]);
    if (!data) continue;
    let arr = data.array;
    if (threeKey === 'skinIndex' && !(arr instanceof Uint16Array) && !(arr instanceof Float32Array)) {
      arr = new Uint16Array(arr);
    } else if (threeKey === 'skinWeight' && !(arr instanceof Float32Array)) {
      arr = new Float32Array(arr);
    }
    geo.setAttribute(threeKey, new THREE.BufferAttribute(arr, data.itemLen, data.normalized && threeKey !== 'skinWeight'));
  }
  if (prim.indices !== undefined) {
    const idx = readAccessor(json, binBuf, binOffset, prim.indices);
    if (idx) geo.setIndex(new THREE.BufferAttribute(idx.array, 1));
  }
  if (!geo.attributes.normal) geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function applyNodeTransform(obj, gnode) {
  if (Array.isArray(gnode.matrix) && gnode.matrix.length === 16) {
    const m = new THREE.Matrix4().fromArray(gnode.matrix);
    m.decompose(obj.position, obj.quaternion, obj.scale);
    return;
  }
  if (Array.isArray(gnode.translation)) obj.position.fromArray(gnode.translation);
  if (Array.isArray(gnode.rotation)) obj.quaternion.fromArray(gnode.rotation);
  if (Array.isArray(gnode.scale)) obj.scale.fromArray(gnode.scale);
}

function parseAnimations(json, binBuf, binOffset, nodes) {
  const clips = [];
  for (const ganim of json.animations || []) {
    const tracks = [];
    for (const ch of ganim.channels || []) {
      const samp = ganim.samplers && ganim.samplers[ch.sampler];
      const tgt = ch.target || {};
      if (!samp || tgt.node === undefined || !nodes[tgt.node]) continue;
      const node = nodes[tgt.node];
      const inAcc = readAccessor(json, binBuf, binOffset, samp.input);
      const outAcc = readAccessor(json, binBuf, binOffset, samp.output);
      if (!inAcc || !outAcc) continue;

      const times = inAcc.array instanceof Float32Array ? inAcc.array : new Float32Array(inAcc.array);
      const interp = samp.interpolation === 'STEP'
        ? THREE.InterpolateDiscrete
        : THREE.InterpolateLinear;

      const isCubic = samp.interpolation === 'CUBICSPLINE';
      let values = outAcc.array instanceof Float32Array ? outAcc.array : new Float32Array(outAcc.array);
      let stride = outAcc.itemLen;
      if (isCubic) {
        // Sample the middle value (p_k) cleanly from [inTangent, value, outTangent]
        const nKeys = times.length;
        const packed = new Float32Array(nKeys * stride);
        for (let k = 0; k < nKeys; k += 1) {
          const srcBase = (k * 3 + 1) * stride;
          for (let j = 0; j < stride; j += 1) packed[k * stride + j] = values[srcBase + j];
        }
        values = packed;
      }

      const tname = node.uuid;
      if (tgt.path === 'translation') {
        tracks.push(new THREE.VectorKeyframeTrack(`${tname}.position`, times, values, interp));
      } else if (tgt.path === 'rotation') {
        tracks.push(new THREE.QuaternionKeyframeTrack(`${tname}.quaternion`, times, values, interp));
      } else if (tgt.path === 'scale') {
        tracks.push(new THREE.VectorKeyframeTrack(`${tname}.scale`, times, values, interp));
      }
    }
    if (tracks.length > 0) {
      clips.push(new THREE.AnimationClip(ganim.name || 'IntroAction', -1, tracks));
    }
  }
  return clips;
}

export async function loadGlb(url, opts = {}) {
  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`GLB fetch failed (${res.status}): ${url}`);
  const ab = await res.arrayBuffer();
  const dv = new DataView(ab);

  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546c67) throw new Error('Invalid GLB magic header');
  const version = dv.getUint32(4, true);
  if (version !== 2) throw new Error(`Unsupported glTF version: ${version}`);

  let offset = 12;
  let json = null;
  let binOffset = 0;
  let binLength = 0;

  while (offset < ab.byteLength) {
    const chunkLen = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    if (chunkType === 0x4e4f534a) {
      const bytes = new Uint8Array(ab, dataStart, chunkLen);
      json = JSON.parse(new TextDecoder('utf-8').decode(bytes));
    } else if (chunkType === 0x004e4942) {
      binOffset = dataStart;
      binLength = chunkLen;
    }
    offset = dataStart + chunkLen;
  }
  if (!json) throw new Error('GLB missing JSON chunk');

  const gradientMap = opts.gradientMap || makeToonGradientMap([116, 174, 224, 255]);
  const texPack = opts.comicTextures === false ? null : createComicTexturePack();
  const edgeLineMat = new THREE.LineBasicMaterial({ color: 0x110e1b, transparent: true, opacity: 0.88 });
  const outlineMatCache = new Map();
  const getOutlineMat = (colorHex) => {
    let m = outlineMatCache.get(colorHex);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.BackSide,
        depthWrite: true
      });
      outlineMatCache.set(colorHex, m);
    }
    return m;
  };

  const gnodes = json.nodes || [];
  const gmeshes = json.meshes || [];
  const gmats = json.materials || [];
  const gskins = json.skins || [];

  const nodesByName = {};
  const materialsByName = {};
  const meshesByName = {};
  const threeNodes = new Array(gnodes.length);
  const jointNodeSet = new Set();
  for (const gs of gskins) {
    for (const ji of gs.joints || []) jointNodeSet.add(ji);
  }

  const skinnedMeshesToBind = [];
  const detachedSkinnedMeshes = [];

  for (let i = 0; i < gnodes.length; i += 1) {
    const gn = gnodes[i];
    const name = gn.name || `Node_${i}`;
    let obj;

    if (gn.mesh !== undefined && gmeshes[gn.mesh]) {
      const gm = gmeshes[gn.mesh];
      const meshLabel = gn.name || gm.name || name;
      const isSkinned = gn.skin !== undefined && gskins[gn.skin];
      const prims = gm.primitives || [];
      const container = isSkinned ? null : (prims.length === 1 ? null : new THREE.Group());
      if (container) container.name = name;

      for (let p = 0; p < prims.length; p += 1) {
        const prim = prims[p];
        const geo = buildPrimitiveGeometry(json, ab, binOffset, prim);
        const gmat = prim.material !== undefined ? gmats[prim.material] : null;
        const mat = buildMaterial(gmat, gradientMap, meshLabel);
        if (texPack) {
          if (/PosterArt/i.test(meshLabel) && !/BackPoster/i.test(meshLabel) && texPack.posterMain) {
            mat.map = texPack.posterMain;
            mat.color.setHex(0xffffff);
            mat.needsUpdate = true;
          } else if (/BackPosterArt/i.test(meshLabel) && texPack.posterBack) {
            mat.map = texPack.posterBack;
            mat.color.setHex(0xffffff);
            mat.needsUpdate = true;
          } else if (mat.isMeshToonMaterial) {
            upgradeToComicToonMaterial(mat, meshLabel, texPack, Boolean(isSkinned));
          }
        }
        if (mat.name && !materialsByName[mat.name]) materialsByName[mat.name] = mat;

        let mesh;
        if (isSkinned && geo.attributes.skinIndex && geo.attributes.skinWeight) {
          mesh = new THREE.SkinnedMesh(geo, mat);
          mesh.frustumCulled = false;
          skinnedMeshesToBind.push({ mesh, skinIndex: gn.skin });
          detachedSkinnedMeshes.push(mesh);
        } else {
          mesh = new THREE.Mesh(geo, mat);
        }
        mesh.name = prims.length === 1 ? meshLabel : `${meshLabel}_p${p}`;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        if (!meshesByName[meshLabel]) meshesByName[meshLabel] = mesh;

        if (!isSkinned && opts.outlines !== false) {
          const edgeThresh = edgeLineThresholdFor(meshLabel);
          if (edgeThresh > 0) {
            const edgesGeo = new THREE.EdgesGeometry(geo, edgeThresh);
            const lines = new THREE.LineSegments(edgesGeo, edgeLineMat);
            lines.name = `${mesh.name}_edges`;
            mesh.add(lines);
          }
        }

        const outCfg = opts.outlines === false ? null : outlineConfigFor(meshLabel, mat.name);
        if (outCfg) {
          const outGeo = buildOutlineGeometry(geo, outCfg.thickness);
          if (outGeo) {
            const outMat = getOutlineMat(outCfg.color);
            if (isSkinned && geo.attributes.skinIndex && geo.attributes.skinWeight) {
              const outMesh = new THREE.SkinnedMesh(outGeo, outMat);
              outMesh.frustumCulled = false;
              outMesh.name = `${mesh.name}_outline`;
              skinnedMeshesToBind.push({ mesh: outMesh, skinIndex: gn.skin });
              detachedSkinnedMeshes.push(outMesh);
            } else {
              const outMesh = new THREE.Mesh(outGeo, outMat);
              outMesh.name = `${mesh.name}_outline`;
              mesh.add(outMesh);
            }
          }
        }

        if (!isSkinned) {
          if (container) container.add(mesh);
          else obj = mesh;
        }
      }
      if (isSkinned) {
        // Per glTF 2.0 spec, skinned mesh node transform is ignored; keep lightweight node placeholder in hierarchy
        obj = new THREE.Object3D();
        obj.name = name;
      } else if (container) {
        obj = container;
      }
    } else if (jointNodeSet.has(i)) {
      obj = new THREE.Bone();
      obj.name = name;
    } else {
      obj = new THREE.Object3D();
      obj.name = name;
    }

    applyNodeTransform(obj, gn);
    threeNodes[i] = obj;
    nodesByName[name] = obj;
  }

  // Build hierarchy
  for (let i = 0; i < gnodes.length; i += 1) {
    const gn = gnodes[i];
    if (!Array.isArray(gn.children)) continue;
    for (const c of gn.children) {
      if (threeNodes[c]) threeNodes[i].add(threeNodes[c]);
    }
  }

  // Create root scene group
  const rootScene = new THREE.Group();
  rootScene.name = 'GlbScene';
  const sceneIdx = json.scene !== undefined ? json.scene : 0;
  const gscene = (json.scenes && json.scenes[sceneIdx]) || { nodes: [] };
  for (const ni of gscene.nodes || []) {
    if (threeNodes[ni]) rootScene.add(threeNodes[ni]);
  }

  // Attach all SkinnedMeshes + skinned outlines directly to rootScene with identity transform!
  for (const sm of detachedSkinnedMeshes) {
    sm.position.set(0, 0, 0);
    sm.quaternion.identity();
    sm.scale.set(1, 1, 1);
    rootScene.add(sm);
  }

  // Update matrices before binding Skeletons
  rootScene.updateMatrixWorld(true);

  const builtSkeletons = new Map();
  for (const item of skinnedMeshesToBind) {
    let skel = builtSkeletons.get(item.skinIndex);
    if (!skel) {
      const gs = gskins[item.skinIndex];
      const bones = (gs.joints || []).map((ji) => threeNodes[ji]);
      const invMats = [];
      if (gs.inverseBindMatrices !== undefined) {
        const ibmAcc = readAccessor(json, ab, binOffset, gs.inverseBindMatrices);
        if (ibmAcc) {
          for (let b = 0; b < bones.length; b += 1) {
            const m = new THREE.Matrix4().fromArray(ibmAcc.array, b * 16);
            invMats.push(m);
          }
        }
      }
      skel = new THREE.Skeleton(bones, invMats.length === bones.length ? invMats : undefined);
      builtSkeletons.set(item.skinIndex, skel);
    }
    item.mesh.bindMode = THREE.DetachedBindMode;
    item.mesh.bind(skel, new THREE.Matrix4());
  }

  const animations = parseAnimations(json, ab, binOffset, threeNodes);
  return {
    scene: rootScene,
    animations,
    nodesByName,
    meshesByName,
    materialsByName,
    gradientMap,
    binLength
  };
}
