// The WebGL part of the progress map. Loaded only by that page (see progress-map.tsx), so three.js is in no other bundle.
import {
  CanvasTexture, Color, ConeGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Sphere, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { blockPosition, COLORS, columnsFor, HEIGHTS, type BlockState } from "@/lib/progress-map";

export type MapPaint = { states: BlockState[]; hidden: ReadonlySet<BlockState>; selected: number; focus: { start: number; end: number } | null };
export type MapView = "3d" | "top";

const ease = (t: number) => 1 - (1 - t) ** 3;

/**
 * Draws only while something moves (no endless animation loop). Throws when the browser cannot give a WebGL context.
 * `numbers` are the question numbers, one block each.
 */
export function createMapScene(host: HTMLElement, numbers: number[], on: { hover: (i: number | null, x: number, y: number) => void; pick: (i: number) => void }) {
  const count = numbers.length;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // shadows move only when blocks do, not with the camera
  const canvas = renderer.domElement;
  canvas.className = "block size-full touch-none cursor-grab active:cursor-grabbing";
  host.appendChild(canvas);

  const columns = columnsFor(count, host.clientWidth < 600 ? 20 : 40); // a phone held upright: narrower rows, bigger blocks
  const rows = Math.ceil(count / columns);
  const place = (i: number) => blockPosition(i, count, columns);
  const reach = Math.max(columns, rows) / 2 + 3;

  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0x9aa0c4, 2.1));
  const sun = new DirectionalLight(0xffffff, 1.7);
  sun.position.set(-reach * 0.6, reach, reach * 0.45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: reach * 4 });
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const box = new RoundedBoxGeometry(0.82, 1, 0.82, 1, 0.1).translate(0, 0.5, 0); // grows upwards from the floor
  const material = new MeshStandardMaterial({ roughness: 0.5, metalness: 0.05 });
  const blocks = new InstancedMesh(box, material, count);
  blocks.castShadow = blocks.receiveShadow = true;
  blocks.boundingSphere = new Sphere(new Vector3(), reach * 2); // for the ray test; heights change, the floor area does not
  scene.add(blocks);

  // the floor the blocks stand on, with a margin on the left for the row numbers
  const floorMaterial = new MeshStandardMaterial({ roughness: 0.95 });
  const floor = new Mesh(new RoundedBoxGeometry(columns + 4, 0.6, rows + 1.6, 3, 0.3), floorMaterial);
  floor.position.set(-1.1, -0.31, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  const labels = new Group();
  scene.add(labels);
  const plane = new PlaneGeometry(2.4, 1.2).rotateX(-Math.PI / 2);
  const clearLabels = () => {
    for (const label of labels.children as Mesh<PlaneGeometry, MeshBasicMaterial>[]) {
      label.material.map?.dispose();
      label.material.dispose();
    }
    labels.clear();
  };
  /** The first number of every fifth row, painted on the floor. */
  let labelColor = "";
  const writeLabels = (color: string) => {
    if (color === labelColor) return;
    labelColor = color;
    clearLabels();
    for (let row = 0; row < rows; row += 5) {
      const sheet = document.createElement("canvas");
      sheet.width = 192;
      sheet.height = 96;
      const pen = sheet.getContext("2d")!;
      pen.font = "600 56px system-ui, sans-serif";
      pen.textAlign = "right";
      pen.textBaseline = "middle";
      pen.fillStyle = color;
      pen.fillText(String(numbers[row * columns]), 184, 50);
      const map = new CanvasTexture(sheet);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const label = new Mesh(plane, new MeshBasicMaterial({ map, transparent: true }));
      label.position.set(-columns / 2 - 1.55, 0.02, place(row * columns).z);
      labels.add(label);
    }
  };

  const markerMaterial = new MeshStandardMaterial({ roughness: 0.4 });
  const marker = new Group();
  const ring = new Mesh(new TorusGeometry(0.72, 0.09, 8, 32).rotateX(Math.PI / 2), markerMaterial);
  const pin = new Mesh(new ConeGeometry(0.42, 1, 24).rotateX(Math.PI), markerMaterial);
  marker.add(ring, pin);
  scene.add(marker);

  const camera = new PerspectiveCamera(38, 1, 0.1, 2000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !still;
  controls.dampingFactor = 0.14;
  controls.maxPolarAngle = Math.PI / 2 - 0.12; // never below the floor
  controls.minDistance = 6;

  // ---- movement: blocks grow and recolour, the camera flies; the loop runs only until both have arrived ----
  const height = new Float32Array(count).fill(0.02);
  const lift = new Float32Array(count);
  const from = { height: new Float32Array(count), lift: new Float32Array(count), color: Array.from({ length: count }, () => new Color()) };
  const to = { height: new Float32Array(count), lift: new Float32Array(count), color: Array.from({ length: count }, () => new Color()) };
  const color = Array.from({ length: count }, () => new Color());
  const delay = new Float32Array(count);
  let tween: { start: number; length: number } | null = null;
  let flight: { start: number; position: Vector3; target: Vector3; offset: Vector2; toPosition: Vector3; toTarget: Vector3; toOffset: Vector2 } | null = null;
  let hovered: number | null = null;
  let first = true;
  let frame = 0;

  const at = new Object3D();
  const white = new Color(0xffffff);
  const write = (i: number) => {
    const { x, z } = place(i);
    at.position.set(x, lift[i], z);
    at.scale.set(1, height[i], 1);
    at.updateMatrix();
    blocks.setMatrixAt(i, at.matrix);
    blocks.setColorAt(i, i === hovered ? color[i].clone().lerp(white, 0.35) : color[i]);
  };
  const changed = () => {
    renderer.shadowMap.needsUpdate = true;
    blocks.instanceMatrix.needsUpdate = true;
    if (blocks.instanceColor) blocks.instanceColor.needsUpdate = true;
  };

  const tick = (now: number) => {
    frame = 0;
    let busy = false;
    if (tween) {
      let moving = false;
      for (let i = 0; i < count; i++) {
        const t = tween.length ? Math.min(Math.max((now - tween.start - delay[i]) / tween.length, 0), 1) : 1;
        if (t < 1) moving = true;
        const e = ease(t);
        height[i] = from.height[i] + (to.height[i] - from.height[i]) * e;
        lift[i] = from.lift[i] + (to.lift[i] - from.lift[i]) * e;
        color[i].lerpColors(from.color[i], to.color[i], e);
        write(i);
      }
      changed();
      if (!moving) tween = null;
      busy = moving;
    }
    if (flight) {
      const t = still ? 1 : Math.min((now - flight.start) / 700, 1);
      camera.position.lerpVectors(flight.position, flight.toPosition, ease(t));
      controls.target.lerpVectors(flight.target, flight.toTarget, ease(t));
      offset.lerpVectors(flight.offset, flight.toOffset, ease(t));
      shift();
      if (t >= 1) flight = null;
      else busy = true;
    }
    if (controls.update()) busy = true;
    renderer.render(scene, camera);
    if (busy) kick();
  };
  const kick = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };
  controls.addEventListener("change", kick);
  controls.addEventListener("start", () => {
    flight = null; // the person takes over
  });

  // ---- camera ----
  let view: MapView = "3d";
  const direction = () => (view === "top" ? new Vector3(0, 1, 0.001) : new Vector3(0, 0.74, 0.67)).normalize();
  const offset = new Vector2(); // how far the picture is shifted to sit between the toolbar and the panel
  const shift = () => camera.setViewOffset(host.clientWidth, host.clientHeight, offset.x, offset.y, host.clientWidth, host.clientHeight);

  /** The eight corners of a box standing on the floor. */
  const corners = (x0: number, x1: number, z0: number, z1: number, top: number) =>
    [x0, x1].flatMap((x) => [z0, z1].flatMap((z) => [0, top].map((y) => new Vector3(x, y, z))));

  /** The nearest distance from which all the points are inside the part of the window that nothing covers. */
  const frameOn = (points: Vector3[], target: Vector3) => {
    const { clientWidth: w, clientHeight: h } = host;
    const free = { left: 10, right: w - 10, top: 56, bottom: h - (window.innerWidth >= 768 ? 96 : 10) }; // toolbar above, panel below
    const probe = camera.clone();
    probe.clearViewOffset();
    const bounds = (distance: number) => {
      probe.position.copy(direction().multiplyScalar(distance).add(target));
      probe.lookAt(target);
      probe.updateMatrixWorld();
      const seen = points.map((p) => p.clone().project(probe));
      const xs = seen.map((p) => ((p.x + 1) / 2) * w);
      const ys = seen.map((p) => ((1 - p.y) / 2) * h);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), ahead: seen.every((p) => p.z < 1) };
    };
    let near = 4;
    let far = 1500;
    for (let i = 0; i < 30; i++) {
      const middle = (near + far) / 2;
      const b = bounds(middle);
      if (b.ahead && b.x1 - b.x0 <= free.right - free.left && b.y1 - b.y0 <= free.bottom - free.top) far = middle;
      else near = middle;
    }
    const b = bounds(far);
    return { distance: far, offset: new Vector2((b.x0 + b.x1 - free.left - free.right) / 2, (b.y0 + b.y1 - free.top - free.bottom) / 2) };
  };

  const fly = (target: Vector3, distance: number, toOffset: Vector2, animate = true) => {
    const toPosition = direction().multiplyScalar(distance).add(target);
    if (!animate || still) {
      flight = null;
      offset.copy(toOffset);
      shift();
      camera.position.copy(toPosition);
      controls.target.copy(target);
      controls.update();
    } else flight = { start: performance.now(), position: camera.position.clone(), target: controls.target.clone(), offset: offset.clone(), toPosition, toTarget: target, toOffset };
    kick();
  };

  const overview = (animate = true) => {
    const target = new Vector3(-1.1, 0, 0);
    const floorArea = corners(-1.1 - (columns + 4) / 2, -1.1 + (columns + 4) / 2, -(rows + 1.6) / 2, (rows + 1.6) / 2, 0);
    const blockTops = corners(-columns / 2, columns / 2, -rows / 2, rows / 2, HEIGHTS.wrong);
    const found = frameOn([...floorArea, ...blockTops], target);
    controls.maxDistance = found.distance * 2;
    fly(target, found.distance, found.offset, animate);
  };

  let width = 0;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // a new width frames the map again; a change of height alone (a phone's address bar) keeps the view
    if (w !== width) overview(false);
    else kick();
    width = w;
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  // ---- what the blocks show ----
  let last: MapPaint | null = null;
  const paint = (next: MapPaint) => {
    last = next;
    const css = getComputedStyle(document.documentElement);
    const token = (name: string) => new Color(css.getPropertyValue(name).trim());
    const surface = token("--surface");
    const faded = surface.clone().lerp(token("--fg-subtle"), 0.12);
    const colors: Record<BlockState, Color> = {
      correct: new Color(COLORS.correct),
      wrong: new Color(COLORS.wrong),
      answered: new Color(COLORS.answered),
      new: surface.clone().lerp(token("--fg-subtle"), 0.3),
    };
    floorMaterial.color.copy(token("--surface-2"));
    markerMaterial.color.copy(token("--fg"));
    writeLabels(css.getPropertyValue("--fg-muted").trim());

    next.states.forEach((state, i) => {
      const hidden = next.hidden.has(state);
      const outside = next.focus !== null && (i < next.focus.start || i > next.focus.end);
      from.height[i] = height[i];
      from.lift[i] = lift[i];
      from.color[i].copy(first ? faded : color[i]);
      to.height[i] = hidden ? 0.1 : outside ? 0.18 : HEIGHTS[state]; // outside a run in focus the blocks lie flat, not in the way
      to.lift[i] = i === next.selected ? 0.45 : 0;
      to.color[i].copy(hidden ? faded : colors[state]);
      if (outside) to.color[i].lerp(surface, 0.6);
      delay[i] = first && !still ? ((i % columns) + Math.floor(i / columns)) * 14 : 0; // a wave from the first question
    });
    tween = { start: performance.now(), length: still ? 0 : first ? 650 : 320 };
    first = false;

    const { x, z } = place(next.selected);
    const top = (next.hidden.has(next.states[next.selected]) ? 0.1 : HEIGHTS[next.states[next.selected]]) + 0.45;
    marker.position.set(x, 0, z);
    ring.position.y = 0.5;
    pin.position.y = top + 1.1;
    kick();
  };

  // the colours are read from the theme: paint again when it changes
  const repaint = () => last && paint(last);
  const theme = new MutationObserver(repaint);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", repaint);

  // ---- pointer ----
  const ray = new Raycaster();
  const pointer = new Vector2();
  const blockAt = (e: PointerEvent): number | null => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObject(blocks)[0]?.instanceId ?? null;
  };
  const light = (i: number | null) => {
    if (i === hovered) return;
    const before = hovered;
    hovered = i;
    for (const k of [before, i]) if (k !== null) write(k);
    changed();
    kick();
  };

  let pressed: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    pressed = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; // a second finger: a pinch, not a tap
  };
  const onUp = (e: PointerEvent) => {
    if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6) {
      const i = blockAt(e);
      if (i !== null) on.pick(i);
    }
    pressed = null;
  };
  const leave = () => {
    light(null);
    on.hover(null, 0, 0);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.buttons) return leave();
    const r = canvas.getBoundingClientRect();
    const i = blockAt(e);
    canvas.style.cursor = i === null ? "" : "pointer";
    light(i);
    on.hover(i, e.clientX - r.left, e.clientY - r.top);
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", leave);

  return {
    paint,
    setView(next: MapView) {
      view = next;
      camera.fov = next === "top" ? 14 : 38; // from above with a long lens: the rows stay straight
      camera.updateProjectionMatrix();
      overview(false);
    },
    reset: () => overview(),
    /** Fly close to a run of blocks. */
    focus(start: number, end: number) {
      const spots = Array.from({ length: end - start + 1 }, (_, i) => place(start + i));
      const xs = spots.map((s) => s.x);
      const zs = spots.map((s) => s.z);
      const [x0, x1, z0, z1] = [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...zs) - 3, Math.max(...zs) + 3];
      const target = new Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
      const found = frameOn(corners(x0, x1, z0, z1, HEIGHTS.wrong), target);
      fly(target, found.distance, found.offset);
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      theme.disconnect();
      scheme.removeEventListener("change", repaint);
      controls.dispose();
      clearLabels();
      plane.dispose();
      for (const mesh of [floor, ring, pin]) mesh.geometry.dispose();
      for (const m of [material, floorMaterial, markerMaterial]) m.dispose();
      box.dispose();
      blocks.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
