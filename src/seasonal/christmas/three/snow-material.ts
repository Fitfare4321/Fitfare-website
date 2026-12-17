import * as THREE from "three";

const NOISE = `
float sHash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float sNoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(sHash(i),sHash(i+vec3(1,0,0)),f.x),mix(sHash(i+vec3(0,1,0)),sHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(sHash(i+vec3(0,0,1)),sHash(i+vec3(1,0,1)),f.x),mix(sHash(i+vec3(0,1,1)),sHash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float sRough(vec3 p){ return sNoise(p*9.)*.55+sNoise(p*23.)*.28+sNoise(p*58.)*.17; }
`;

/** A patch of ground whose height is stored in a texture, so it can be dug into. */
export interface Ground {
  map: THREE.DataTexture;
  width: number;
  depth: number;
  /** World z of the far edge. */
  far: number;
  /** Size of one step in the texture, in world units. */
  step: number;
}

/** Snow: matt and grainy, blue in its shadows, with tiny crystals that flash as the view or light moves. */
export function snowMaterial(roughness: number, ground?: Ground) {
  const material = new THREE.MeshStandardMaterial({ color: 0xeef3fb, roughness: 0.94 });
  const uniforms = {
    uTime: { value: 0 },
    uRough: { value: roughness },
    uSeed: { value: Math.random() * 40 },
    ...(ground && {
      uMap: { value: ground.map },
      uArea: { value: new THREE.Vector4(ground.width, ground.depth, ground.far, ground.step) },
    }),
  };
  material.userData.uniforms = uniforms;
  material.customProgramCacheKey = () => (ground ? "xmas-ground" : "xmas-snow");
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const shared = ground
      ? `uniform sampler2D uMap; uniform vec4 uArea;
         vec2 toMap(vec3 p){ return vec2(p.x/uArea.x+.5,(p.z-uArea.z)/uArea.y); }
         float heightAt(vec3 p){ return texture2D(uMap,toMap(p)).r; }`
      : "";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vAt; varying mat3 vTurn; ${shared}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         ${ground ? "transformed.y += heightAt(position);" : ""}
         vAt = transformed; vTurn = mat3(modelViewMatrix);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vAt; varying mat3 vTurn; uniform float uTime,uRough,uSeed; ${shared}${NOISE}`)
      .replace(
        "#include <normal_fragment_maps>",
        `vec3 sp = vAt + uSeed;
         const float e = .012;
         float s0 = sRough(sp);
         vec3 slope = vec3(sRough(sp+vec3(e,0,0))-s0, sRough(sp+vec3(0,e,0))-s0, sRough(sp+vec3(0,0,e))-s0)/e;
         ${
           ground
             ? `float h1=heightAt(vAt-vec3(uArea.w,0,0)), h2=heightAt(vAt+vec3(uArea.w,0,0)), h3=heightAt(vAt-vec3(0,0,uArea.w)), h4=heightAt(vAt+vec3(0,0,uArea.w));
                vec3 flatN = normalize(vec3(h1-h2, 2.*uArea.w, h3-h4));
                normal = normalize(vTurn*normalize(flatN - vec3(slope.x,0.,slope.z)*uRough));`
             : `normal = normalize(normal - normalize(vTurn[0])*slope.x*uRough - normalize(vTurn[1])*slope.y*uRough - normalize(vTurn[2])*slope.z*uRough);`
         }
         // Hollows between grains are a touch darker
         diffuseColor.rgb *= .9+.16*s0;`
      )
      .replace(
        "#include <opaque_fragment>",
        `float lit = dot(outgoingLight, vec3(.333));
         // Light soaks through snow: shadows glow blue, never grey
         outgoingLight += vec3(.012,.026,.06)*(1.-smoothstep(0.,.5,lit));
         vec3 cell = floor(sp*95.);
         float pick = sHash(cell);
         float flash = pow(max(0., sin(pick*628.+dot(normalize(vViewPosition),vec3(31.,47.,19.))*5.+uTime*(.5+pick))), 28.);
         outgoingLight += step(.986,sHash(cell+7.))*flash*lit*2.6;
         #include <opaque_fragment>`
      );
  };
  return material;
}

export const tickSnow = (material: THREE.Material, seconds: number) => {
  material.userData.uniforms.uTime.value = seconds;
};
