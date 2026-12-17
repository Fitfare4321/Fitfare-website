import * as THREE from "three";

/**
 * Real-looking fur: the surface is drawn many times, each time a little further out, and every layer keeps only
 * the dots where a hair passes through it.
 */
interface Fur {
  color: number;
  /** Hair length, in the units of the model. */
  length: number;
  /** Hairs per unit. */
  density: number;
  /** How far the tips hang down or are blown back. */
  comb?: [number, number, number];
  /** How strongly locks of hair bend different ways. */
  curl?: number;
  /** Brightness at the roots. */
  roots?: number;
  vertexColors?: boolean;
}

export function furMaterial({ color, length, density, comb = [0, -0.4, 0], curl = 0.5, roots = 0.5, vertexColors = false }: Fur) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 1, envMapIntensity: 0.7, vertexColors });
  const numbers = `const float LENGTH=${length.toFixed(5)}; const float DENSITY=${density.toFixed(3)}; const float CURL=${curl.toFixed(3)};
    const float ROOTS=${roots.toFixed(3)}; const vec3 COMB=vec3(${comb.map((v) => v.toFixed(4)).join(",")});`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${numbers}\nattribute float layer; varying float vLayer; varying vec3 vRest;`)
      .replace(
        "#include <begin_vertex>",
        `vLayer=layer; vRest=position;
        vec3 bend=sin(position.yzx*DENSITY*.085+1.7)*cos(position.zxy*DENSITY*.06+.4);
        vec3 transformed=position+normalize(normal)*LENGTH*layer*(1.-.3*layer)+(COMB+bend*CURL)*LENGTH*layer*layer;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\n${numbers}\nvarying float vLayer; varying vec3 vRest;
        vec3 furHash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 q=vRest*DENSITY; vec3 cell=floor(q); vec3 dice=furHash(cell+57.);
        float tall=.4+.6*dice.x;
        float blur=smoothstep(.45,1.3,length(fwidth(q)));
        float wide=mix(.66,.16,vLayer/tall);
        // Too far away to see single hairs: keep the outline, lose the grain
        if(vLayer>mix(tall,.62,blur) || length(fract(q)-.5-(dice-.5)*.6)>mix(wide,2.,blur)) discard;
        diffuseColor.rgb*=mix(ROOTS,1.08,smoothstep(0.,.85,vLayer))*(.9+.2*dice.y);`
      );
  };
  material.customProgramCacheKey = () => numbers;
  return material;
}

/** Where a shape closes on itself the two edges must point the same way, or a gap shows in the fur. */
function closeSeams(geometry: THREE.BufferGeometry) {
  const { position, normal } = geometry.attributes;
  const sums = new Map<string, THREE.Vector3>();
  const keys = Array.from({ length: position.count }, (_, i) => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 2e4)).join());
  keys.forEach((key, i) => {
    const sum = sums.get(key) ?? new THREE.Vector3();
    sums.set(key, sum.add(new THREE.Vector3().fromBufferAttribute(normal, i)));
  });
  sums.forEach((sum) => sum.normalize());
  keys.forEach((key, i) => normal.setXYZ(i, ...(sums.get(key) as THREE.Vector3).toArray()));
}

/** The hairs for a shape. Put it in the same place as the shape itself, which shows between them. */
export function furOf(geometry: THREE.BufferGeometry, material: THREE.Material, layers: number) {
  closeSeams(geometry);
  const shells = new THREE.InstancedBufferGeometry();
  shells.index = geometry.index;
  for (const [name, attribute] of Object.entries(geometry.attributes)) shells.setAttribute(name, attribute);
  shells.setAttribute("layer", new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => (i + 1) / layers), 1));
  shells.instanceCount = layers;
  const mesh = new THREE.Mesh(shells, material);
  mesh.receiveShadow = true;
  // The hairs stick out further than the shape it was measured by
  geometry.computeBoundingSphere();
  shells.boundingSphere = geometry.boundingSphere?.clone() ?? null;
  if (shells.boundingSphere) shells.boundingSphere.radius *= 1.3;
  return mesh;
}
