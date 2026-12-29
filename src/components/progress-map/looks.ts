// The looks of the 3D map: shaded blocks, soft shadows at their feet, the night glow and the flag of a finished island.
// Only scene.ts imports it, so three.js stays out of every other bundle.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute,
  InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Shape, ShapeGeometry,
} from "three";

/** Darker towards the foot: gives a block some body and leaves the colour of its top as it is. */
export function shadeFoot(geometry: BufferGeometry, foot = 0.5) {
  const position = geometry.getAttribute("position");
  const color = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) color.fill(foot + (1 - foot) * Math.min(Math.max(position.getY(i), 0), 1), i * 3, i * 3 + 3);
  geometry.setAttribute("color", new BufferAttribute(color, 3));
}

/** Lets each instance shine in its own colour, by the number in the returned attribute (0: not at all). */
export function glowing(material: MeshStandardMaterial, geometry: BufferGeometry, count: number) {
  const glow = new InstancedBufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute("glow", glow);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float glow;\nvarying float vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;");
  };
  return glow;
}

/** A white patch fading out at its edges: `round` for a halo, else the soft square a block leaves on the floor. */
function patch(round: boolean) {
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = 64;
  const pen = sheet.getContext("2d")!;
  if (round) {
    const light = pen.createRadialGradient(32, 32, 4, 32, 32, 32);
    light.addColorStop(0, "#fff");
    light.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = light;
    pen.fillRect(0, 0, 64, 64);
  } else {
    // only the blurred shadow of a square drawn off the sheet lands on it
    pen.shadowColor = "#fff";
    pen.shadowBlur = 12;
    pen.shadowOffsetX = 64;
    pen.fillStyle = "#fff";
    pen.fillRect(-64 + 14, 14, 36, 36);
  }
  return new CanvasTexture(sheet);
}

/** One flat patch on the floor for every block, all of them of size 0 until placed. */
export function floorPatches(count: number, kind: "shadow" | "halo") {
  const map = patch(kind === "halo");
  const material = new MeshBasicMaterial({
    map, transparent: true, depthWrite: false,
    ...(kind === "shadow" ? { color: 0x000000, opacity: 0.3 } : { opacity: 0.55, blending: AdditiveBlending }),
  });
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false; // the patches move with their blocks: a bounding sphere would go stale
  const none = new Object3D();
  none.scale.setScalar(0);
  none.updateMatrix();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, none.matrix);
  return {
    mesh,
    dispose() {
      map.dispose();
      material.dispose();
      geometry.dispose();
      mesh.dispose();
    },
  };
}

/** Flags that share their pole and cloth. */
export function flags() {
  const pole = new CylinderGeometry(0.08, 0.08, 3, 8).translate(0, 1.5, 0);
  const shape = new Shape().moveTo(0, 0).lineTo(1.7, -0.5).lineTo(0, -1).closePath();
  const cloth = new ShapeGeometry(shape).translate(0, 3, 0);
  const wood = new MeshStandardMaterial({ color: 0x8a6d2f, roughness: 0.4, metalness: 0.5 });
  const silk = new MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.35, side: DoubleSide });
  return {
    make(x: number, z: number) {
      const flag = new Group();
      const stick = new Mesh(pole, wood);
      stick.castShadow = true;
      flag.add(stick, new Mesh(cloth, silk));
      flag.position.set(x, 0, z);
      return flag;
    },
    dispose() {
      for (const thing of [pole, cloth, wood, silk]) thing.dispose();
    },
  };
}
