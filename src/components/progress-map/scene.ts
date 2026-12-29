// The WebGL part of the progress map. Loaded only by that page (see progress-map.tsx), so three.js is in no other bundle.
import {
  CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, Raycaster, Scene, Sphere, Spherical, SRGBColorSpace, TorusGeometry, Vector2, Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { allRight, COLORS, HEIGHTS, ISLAND, islandLayout, islandsPerRow, islandSummary, LABEL_DEPTH, type BlockState, type Island } from "@/lib/progress-map";
import { flags, floorPatches, glowing, shadeFoot } from "./looks";

export type MapPaint = { states: BlockState[]; hidden: ReadonlySet<BlockState>; selected: number; focus: MapRun };
export type MapView = "3d" | "top";
/** A run of blocks to look at closely, both ends included; null: the whole map. */
export type MapRun = { start: number; end: number } | null;
/** How much of each edge of the canvas something else covers, in pixels. */
export type Inset = { left: number; right: number; top: number; bottom: number };

const ease = (t: number) => 1 - (1 - t) ** 3;
/** Like `ease`, but goes a little past the end and comes back: a block lands with a bounce. */
const bounce = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
/** How far an island stands up under the pointer. */
const RISE = 0.55;

/**
 * Draws only while something moves (no endless animation loop). Throws when the browser cannot give a WebGL context.
 * `numbers` are the question numbers, one block each.
 */
export function createMapScene(
  host: HTMLElement,
  numbers: number[],
  on: { hover: (i: number | null, x: number, y: number) => void; pick: (i: number) => void; pickIsland: (first: number, last: number) => void },
  inset: () => Inset,
) {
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

  const covered = inset();
  const aspect = (host.clientWidth - covered.left - covered.right) / Math.max(1, host.clientHeight - covered.top - covered.bottom);
  const layout = islandLayout(count, islandsPerRow(count, aspect));
  const place = (i: number) => layout.blocks[i];
  const reach = Math.max(layout.width, layout.depth) / 2 + 4;

  const scene = new Scene();
  const sky = new HemisphereLight(0xffffff, 0x9aa0c4);
  scene.add(sky);
  // a second, weaker light from the front right, so that no side of a block is flat. (An environment map looks much the same
  // and held the first frame back by a second on an old graphics chip.)
  const fill = new DirectionalLight(0xc7d2fe, 0.5);
  fill.position.set(1, 0.5, 1);
  scene.add(fill);
  const sun = new DirectionalLight(0xffffff, 1.7);
  sun.position.set(-reach * 0.6, reach, reach * 0.45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: reach * 4 });
  sun.shadow.radius = 6;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const box = new RoundedBoxGeometry(0.82, 1, 0.82, 1, 0.1).translate(0, 0.5, 0); // grows upwards from the floor
  shadeFoot(box);
  const material = new MeshStandardMaterial({ roughness: 0.4, metalness: 0.05, vertexColors: true });
  const glow = glowing(material, box, count);
  const blocks = new InstancedMesh(box, material, count);
  blocks.castShadow = blocks.receiveShadow = true;
  blocks.boundingSphere = new Sphere(new Vector3(), reach * 2); // for the ray test; heights change, the floor area does not
  scene.add(blocks);
  const shadows = floorPatches(count, "shadow");
  const halos = floorPatches(count, "halo");
  scene.add(shadows.mesh, halos.mesh);
  const halo = new Uint8Array(count); // which blocks light the floor around them

  // one plate under each island, its name and score painted on the near edge
  const floorMaterial = new MeshStandardMaterial({ roughness: 0.95 });
  const goldMaterial = new MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.35, metalness: 0.35 });
  const deep = layout.islands[0].depth + LABEL_DEPTH;
  const plateGeometry = new RoundedBoxGeometry(10.9, 0.6, deep + 0.7, 3, 0.3);
  const plates = layout.islands.map((island) => {
    const plate = new Mesh(plateGeometry, floorMaterial);
    plate.position.set(island.x, -0.31, island.front - deep / 2);
    plate.receiveShadow = true;
    scene.add(plate);
    return plate;
  });

  // islands rise under the pointer, each by itself
  const islandOf = (i: number) => Math.floor(i / ISLAND);
  const rise = new Float32Array(layout.islands.length);
  const riseTo = new Float32Array(layout.islands.length);
  let risen: number | null = null;

  // a finished island: gold floor and a flag at its far right corner
  const flag = flags();
  const flown: (Group | null)[] = layout.islands.map(() => null);
  const reward = (states: BlockState[]) =>
    layout.islands.map((island, k) => {
      const done = allRight(states, island.first, island.last);
      plates[k].material = done ? goldMaterial : floorMaterial;
      if (done && !flown[k]) scene.add((flown[k] = flag.make(island.x + 5.2, island.z - island.depth / 2 - 0.1)));
      return done;
    });

  const labels = new Group();
  scene.add(labels);
  const plane = new PlaneGeometry(10, 1.9).rotateX(-Math.PI / 2);
  const clearLabels = () => {
    for (const label of labels.children as Mesh<PlaneGeometry, MeshBasicMaterial>[]) {
      label.material.map?.dispose();
      label.material.dispose();
    }
    labels.clear();
  };
  let labelColors = "";
  const writeLabels = (states: BlockState[], done: boolean[], strong: string, muted: string) => {
    if (labelColors === strong + muted) return;
    labelColors = strong + muted;
    clearLabels();
    const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
    for (const [k, island] of layout.islands.entries()) {
      const sheet = document.createElement("canvas");
      sheet.width = 1024;
      sheet.height = 196;
      const pen = sheet.getContext("2d")!;
      pen.textBaseline = "middle";
      pen.font = `700 100px ${font}`;
      pen.fillStyle = done[k] ? "#3d2a02" : strong; // dark ink on gold, in both themes
      pen.fillText(island.first === island.last ? `${numbers[island.first]}` : `${numbers[island.first]}–${numbers[island.last]}`, 12, 100);
      pen.font = `600 76px ${font}`;
      pen.fillStyle = done[k] ? "#5c4204" : muted;
      pen.textAlign = "right";
      pen.fillText(done[k] ? "★ all right" : islandSummary(states, island.first, island.last), 1012, 104);
      const map = new CanvasTexture(sheet);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const label = new Mesh(plane, new MeshBasicMaterial({ map, transparent: true }));
      label.position.set(island.x, 0.02 + rise[k], island.front - LABEL_DEPTH / 2 + 0.1);
      labels.add(label);
    }
  };

  // the selected question: a ring round its block and a beam of light above it
  const fade = document.createElement("canvas");
  fade.width = 4;
  fade.height = 128;
  const brush = fade.getContext("2d")!;
  const gradient = brush.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, "#000");
  gradient.addColorStop(0.82, "#fff");
  gradient.addColorStop(1, "#000");
  brush.fillStyle = gradient;
  brush.fillRect(0, 0, 4, 128);
  const fadeMap = new CanvasTexture(fade);
  const beamMaterial = new MeshBasicMaterial({ alphaMap: fadeMap, transparent: true, opacity: 0.8, depthWrite: false, side: DoubleSide });
  const ringMaterial = new MeshBasicMaterial();
  const marker = new Group();
  const ring = new Mesh(new TorusGeometry(0.74, 0.1, 8, 40).rotateX(Math.PI / 2), ringMaterial);
  const beam = new Mesh(new CylinderGeometry(0.34, 0.34, 8, 24, 1, true).translate(0, 4, 0), beamMaterial);
  marker.add(ring, beam);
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
  // `arc`: swing round the target instead of going straight (the way in when the map opens)
  let flight: { start: number; length: number; arc?: [Spherical, Spherical]; position: Vector3; target: Vector3; offset: Vector2; toPosition: Vector3; toTarget: Vector3; toOffset: Vector2 } | null = null;
  let intro = !still;
  // The first frame can take a second (shaders are built): movement is timed from the frame after it, or it would be over unseen.
  let warming = 2;
  let hovered: number | null = null;
  let first = true;
  let frame = 0;

  const at = new Object3D();
  const white = new Color(0xffffff);
  const write = (i: number) => {
    const { x, z } = place(i);
    const up = rise[islandOf(i)];
    at.position.set(x, lift[i] + up, z);
    at.scale.set(1, Math.max(height[i], 0.02), 1);
    at.updateMatrix();
    blocks.setMatrixAt(i, at.matrix);
    blocks.setColorAt(i, i === hovered ? color[i].clone().lerp(white, 0.35) : color[i]);
    // the patches on the floor grow with the block: none under a flat one
    const grown = Math.min(Math.max((height[i] - 0.25) / 0.6, 0), 1);
    at.position.set(x, up + 0.012, z);
    at.scale.setScalar(1.55 * grown);
    at.updateMatrix();
    shadows.mesh.setMatrixAt(i, at.matrix);
    at.position.y = up + 0.016;
    at.scale.setScalar(halo[i] ? 2.3 * grown : 0);
    at.updateMatrix();
    halos.mesh.setMatrixAt(i, at.matrix);
  };
  const changed = () => {
    renderer.shadowMap.needsUpdate = true;
    for (const mesh of [blocks, shadows.mesh, halos.mesh]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };

  /** Put an island and all that stands on it at its present height. */
  const stand = (k: number) => {
    const island = layout.islands[k];
    for (let i = island.first; i <= island.last; i++) write(i);
    plates[k].position.y = -0.31 + rise[k];
    const label = labels.children[k];
    if (label) label.position.y = 0.02 + rise[k];
    const pole = flown[k];
    if (pole) pole.position.y = rise[k];
    if (last && islandOf(last.selected) === k) marker.position.y = rise[k];
  };

  const tick = (now: number) => {
    frame = 0;
    if (!last) return; // nothing to show before the first paint
    if (warming) {
      warming--;
      if (tween) tween.start = now;
      if (flight) flight.start = now;
    }
    let busy = false;
    if (tween) {
      let moving = false;
      for (let i = 0; i < count; i++) {
        const t = tween.length ? Math.min(Math.max((now - tween.start - delay[i]) / tween.length, 0), 1) : 1;
        if (t < 1) moving = true;
        const b = bounce(t);
        height[i] = from.height[i] + (to.height[i] - from.height[i]) * b;
        lift[i] = from.lift[i] + (to.lift[i] - from.lift[i]) * b;
        color[i].lerpColors(from.color[i], to.color[i], ease(t));
        write(i);
      }
      changed();
      if (!moving) tween = null;
      busy = moving;
    }
    for (let k = 0; k < rise.length; k++) {
      const gap = riseTo[k] - rise[k];
      if (!gap) continue;
      rise[k] = Math.abs(gap) < 0.01 ? riseTo[k] : rise[k] + gap * 0.25;
      stand(k);
      changed();
      busy = true;
    }
    if (flight) {
      const t = still ? 1 : Math.min(Math.max((now - flight.start) / flight.length, 0), 1);
      const e = ease(t);
      controls.target.lerpVectors(flight.target, flight.toTarget, e);
      if (flight.arc) {
        const [a, b] = flight.arc;
        camera.position
          .setFromSphericalCoords(a.radius + (b.radius - a.radius) * e, a.phi + (b.phi - a.phi) * e, a.theta + (b.theta - a.theta) * e)
          .add(controls.target);
      } else camera.position.lerpVectors(flight.position, flight.toPosition, e);
      offset.lerpVectors(flight.offset, flight.toOffset, e);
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
  const direction = () => (view === "top" ? new Vector3(0, 1, 0.001) : new Vector3(0, 0.78, 0.63)).normalize();
  const offset = new Vector2(); // how far the picture is shifted to sit between the toolbar and the panel
  const shift = () => camera.setViewOffset(host.clientWidth, host.clientHeight, offset.x, offset.y, host.clientWidth, host.clientHeight);

  /** The eight corners of a box standing on the floor. */
  const corners = (x0: number, x1: number, z0: number, z1: number, top: number) =>
    [x0, x1].flatMap((x) => [z0, z1].flatMap((z) => [0, top].map((y) => new Vector3(x, y, z))));

  /** The nearest distance from which all the points are inside the part of the window that nothing covers. */
  const frameOn = (points: Vector3[], target: Vector3) => {
    const { clientWidth: w, clientHeight: h } = host;
    const edge = inset();
    const free = { left: edge.left, right: w - edge.right, top: edge.top, bottom: h - edge.bottom };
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
    } else flight = { start: performance.now(), length: 700, position: camera.position.clone(), target: controls.target.clone(), offset: offset.clone(), toPosition, toTarget: target, toOffset };
    kick();
  };

  /** The way in: from high up and to one side, round and down to the usual place. */
  const swoop = (target: Vector3, distance: number, toOffset: Vector2) => {
    const toPosition = direction().multiplyScalar(distance).add(target);
    const end = new Spherical().setFromVector3(toPosition.clone().sub(target));
    const start = new Spherical(end.radius * 1.5, end.phi * 0.45, end.theta - 0.75);
    const position = new Vector3().setFromSpherical(start).add(target);
    offset.copy(toOffset);
    shift();
    camera.position.copy(position);
    controls.target.copy(target);
    flight = { start: performance.now(), length: 1800, arc: [start, end], position, target, offset: toOffset, toPosition, toTarget: target, toOffset };
    kick();
  };

  /** The corners of an island: its plate on the floor, and the tallest its blocks can be. */
  const around = (island: Island) => [
    ...corners(island.x - 5.45, island.x + 5.45, island.front - deep - 0.35, island.front + 0.35, 0),
    ...corners(island.x - 5, island.x + 5, island.z - island.depth / 2, island.z + island.depth / 2, HEIGHTS.wrong),
  ];
  const middle = (points: Vector3[]) => {
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    return new Vector3((Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2);
  };

  // what the camera is framing: a run of blocks, or (null) everything
  let held: MapRun = null;
  let byHand = false; // turned, moved or zoomed by the person since the last framing
  const inFocus = (island: Island) => held !== null && held.start === island.first && held.end === island.last;
  const show = (animate: boolean) => {
    byHand = false;
    const all = layout.islands.flatMap(around);
    controls.maxDistance = frameOn(all, middle(all)).distance * 2; // how far out the wheel may go
    const run = held;
    const points = run ? layout.islands.filter((island) => island.first <= run.end && island.last >= run.start).flatMap(around) : all;
    const target = middle(points);
    const found = frameOn(points, target);
    if (intro && animate) {
      intro = false;
      swoop(target, found.distance, found.offset);
    } else fly(target, found.distance, found.offset, animate);
  };

  let width = 0;
  let height0 = 0;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    if (w === width && h === height0) return void kick(); // the observer's first call: nothing changed, the way in goes on
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // a new size frames the map again; a small change of height alone (a phone's address bar) keeps a view set by hand
    if (w !== width || !byHand || Math.abs(h - height0) > height0 * 0.2) {
      show(false);
      width = w;
      height0 = h;
    } else kick();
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
    const faded = surface.clone().lerp(token("--fg-subtle"), 0.08);
    const colors: Record<BlockState, Color> = {
      correct: new Color(COLORS.correct),
      wrong: new Color(COLORS.wrong),
      answered: new Color(COLORS.answered),
      new: surface.clone().lerp(token("--fg-subtle"), 0.16), // quiet: what was done stands out
    };
    // at night the map dims and what is wrong or selected shines
    const night = surface.getHSL({ h: 0, s: 0, l: 0 }).l < 0.2;
    sky.intensity = night ? 1.35 : 1.8;
    sun.intensity = night ? 1.1 : 1.6;
    fill.intensity = night ? 0.35 : 0.5;
    const red = new Color(COLORS.wrong);
    const brand = token("--brand");
    floorMaterial.color.copy(token("--surface-2"));
    if (night) floorMaterial.color.lerp(surface, 0.7); // darker plates, so that the glow is seen
    ringMaterial.color.copy(token("--brand"));
    beamMaterial.color.copy(token("--brand"));
    writeLabels(next.states, reward(next.states), css.getPropertyValue("--fg").trim(), css.getPropertyValue("--fg-muted").trim());

    next.states.forEach((state, i) => {
      const hidden = next.hidden.has(state);
      const outside = next.focus !== null && (i < next.focus.start || i > next.focus.end);
      from.height[i] = height[i];
      from.lift[i] = lift[i];
      from.color[i].copy(first ? faded : color[i]);
      to.height[i] = hidden ? 0.03 : outside ? 0.18 : HEIGHTS[state]; // outside a run in focus the blocks lie flat, not in the way
      to.lift[i] = i === next.selected ? 0.45 : 0;
      to.color[i].copy(hidden ? floorMaterial.color : colors[state]); // hidden: flush with the plate
      if (outside && !hidden) to.color[i].lerp(surface, 0.6);
      const plain = !hidden && !outside;
      const picked = i === next.selected;
      glow.setX(i, night && plain ? (state === "wrong" ? 0.55 : picked ? 0.5 : 0) : 0);
      halo[i] = night && plain && (state === "wrong" || picked) ? 1 : 0;
      halos.mesh.setColorAt(i, picked ? brand : red);
      delay[i] = first && !still ? (place(i).x + layout.width / 2 + layout.depth / 2 - place(i).z) * 12 : 0; // a wave from question 1
    });
    glow.needsUpdate = true;
    tween = { start: performance.now(), length: still ? 0 : first ? 700 : 320 };
    first = false;

    const { x, z } = place(next.selected);
    marker.position.set(x, rise[islandOf(next.selected)], z);
    ring.position.y = 0.55;
    beam.position.y = to.height[next.selected] + to.lift[next.selected] + 0.5; // clear of the block: its colour stays true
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
  const aim = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
  };
  const blockAt = (e: PointerEvent): number | null => {
    aim(e);
    return ray.intersectObject(blocks)[0]?.instanceId ?? null;
  };
  const islandAt = (e: PointerEvent): Island | null => {
    aim(e);
    const hit = ray.intersectObjects(plates)[0];
    return hit ? layout.islands[plates.indexOf(hit.object as (typeof plates)[number])] : null;
  };
  const light = (i: number | null) => {
    if (i === hovered) return;
    const before = hovered;
    hovered = i;
    for (const k of [before, i]) if (k !== null) write(k);
    changed();
    kick();
  };

  // which island the pointer is over. Asked of the floor, not of the plate that moves, so that an edge does not flicker.
  const floor = new Plane(new Vector3(0, 1, 0));
  const spot = new Vector3();
  const within = (island: Island, y: number) => {
    floor.constant = -y;
    return ray.ray.intersectPlane(floor, spot) !== null && Math.abs(spot.x - island.x) <= 5.45 && spot.z <= island.front + 0.35 && spot.z >= island.front - deep - 0.35;
  };
  const under = (block: number | null): number | null => {
    if (block !== null) return islandOf(block);
    if (risen !== null && within(layout.islands[risen], rise[risen])) return risen;
    const k = layout.islands.findIndex((island) => within(island, 0));
    return k < 0 ? null : k;
  };
  const raise = (k: number | null) => {
    const next = still || k === null || inFocus(layout.islands[k]) ? null : k; // the island flown to stays put
    if (next === risen) return;
    risen = next;
    riseTo.fill(0);
    if (next !== null) riseTo[next] = RISE;
    kick();
  };

  let pressed: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    pressed = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; // a second finger: a pinch, not a tap
    if (!e.isPrimary) byHand = true;
  };
  const onUp = (e: PointerEvent) => {
    if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6) {
      const i = blockAt(e);
      if (i !== null) on.pick(i);
      else {
        const island = islandAt(e);
        if (island && !inFocus(island)) on.pickIsland(island.first, island.last); // a miss beside a block moves nothing
      }
    }
    pressed = null;
  };
  const leave = () => {
    light(null);
    raise(null);
    on.hover(null, 0, 0);
  };
  const onMove = (e: PointerEvent) => {
    if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) >= 6) byHand = true; // a drag
    if (e.pointerType !== "mouse" || e.buttons) return leave();
    const r = canvas.getBoundingClientRect();
    const i = blockAt(e);
    const floorOf = i === null ? islandAt(e) : null;
    canvas.style.cursor = i !== null || (floorOf && !inFocus(floorOf)) ? "pointer" : "";
    light(i);
    raise(under(i));
    on.hover(i, e.clientX - r.left, e.clientY - r.top);
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("wheel", () => (byHand = true), { passive: true });

  return {
    paint,
    /** Point the camera: at a run of blocks or at everything, from the side or from above. */
    look(next: MapView, run: MapRun) {
      const turned = next !== view;
      view = next;
      held = run;
      if (turned) {
        camera.fov = next === "top" ? 14 : 38; // from above with a long lens: the rows stay straight
        camera.updateProjectionMatrix();
      }
      show(!turned);
      intro = false;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      theme.disconnect();
      scheme.removeEventListener("change", repaint);
      controls.dispose();
      clearLabels();
      plane.dispose();
      for (const geometry of [plateGeometry, ring.geometry, beam.geometry]) geometry.dispose();
      for (const m of [material, floorMaterial, goldMaterial, ringMaterial, beamMaterial]) m.dispose();
      for (const extra of [shadows, halos, flag]) extra.dispose();
      fadeMap.dispose();
      box.dispose();
      blocks.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
