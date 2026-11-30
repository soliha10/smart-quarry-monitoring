/**
 * 3D view of the quarry built from the survey surfaces: textured model, LiDAR point cloud, cut/fill
 * difference and a simulated H30T thermal view; equipment, plant, boundary and event overlays; the
 * DJI Matrice 400 for flight footage; and a simulated detector that boxes equipment in survey frames.
 * Scene units: metres, x east, z south (north is -z), y up from the rim level.
 */
import { Html, Line, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useTerrainTexture } from "./bake";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { XY } from "@/lib/geo";
import { APPROVED, deviation } from "./analysis";
import { AREA, BASE, BUILDINGS, CONVEYOR, DRIVE, heightAt, machines, POND, ROCKFALL, SUMP, waterLevel, type Epoch, type Machine, type MachineKind } from "./model";

export type ViewMode = "model" | "points" | "diff" | "thermal";
export type CamMode = "orbit" | "onboard" | "chase" | "fixed";

export interface DronePose {
  p: XY;
  agl: number;
  heading: number;
  gimbal: number; // radians below the horizon
}
export interface FixedPose {
  pos: [number, number, number]; // local x, y, height above rim level
  look: [number, number, number];
}
export interface Box {
  id: string;
  kind: MachineKind;
  x: number;
  y: number;
  w: number;
  h: number;
  conf: number;
}
export interface Marker {
  id: string;
  p: XY;
  label: string;
  tone: "danger" | "warn" | "info";
  onClick?: () => void;
}
export interface CameraSync {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  set: boolean;
}

export interface QuarrySceneProps {
  epoch: Epoch;
  mode?: ViewMode;
  camera?: CamMode;
  fixed?: FixedPose;
  drone?: MutableRefObject<DronePose | null>;
  showBoundary?: boolean;
  showDeviation?: boolean;
  showMachines?: boolean;
  markers?: Marker[];
  sync?: MutableRefObject<CameraSync>;
  master?: boolean;
  spin?: boolean;
  onBoxes?: (boxes: Box[]) => void;
}

const sc = (p: XY, h: number) => new THREE.Vector3(p[0], h - BASE, -p[1]);

// --- cached surfaces ------------------------------------------------------------------------------

const SEG = 340;
const geoms = new Map<string, THREE.PlaneGeometry>();
function terrainGeometry(epoch: Epoch): THREE.PlaneGeometry {
  const key = `g${epoch}`;
  if (geoms.has(key)) return geoms.get(key)!;
  const g = new THREE.PlaneGeometry(AREA, AREA, SEG, SEG);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const diff = new Float32Array(pos.count * 3);
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k);
    const y = -pos.getZ(k);
    const h = heightAt(x, y, epoch);
    pos.setY(k, h - BASE);
    // cut/fill colours against the other epoch: red = removed, blue = added
    const d = heightAt(x, y, 2) - heightAt(x, y, 1);
    const t = Math.min(1, Math.abs(d) / 12);
    const c = Math.abs(d) < 0.15 ? [0.55, 0.55, 0.55] : d < 0 ? [0.55 + 0.45 * t, 0.5 - 0.35 * t, 0.45 - 0.35 * t] : [0.45 - 0.35 * t, 0.55 - 0.1 * t, 0.6 + 0.4 * t];
    diff.set(c, k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(diff, 3));
  g.computeVertexNormals();
  geoms.set(key, g);
  return g;
}

const clouds = new Map<Epoch, THREE.BufferGeometry>();
function pointCloud(epoch: Epoch): THREE.BufferGeometry {
  if (clouds.has(epoch)) return clouds.get(epoch)!;
  const n = 420;
  const pos = new Float32Array(n * n * 3);
  const col = new Float32Array(n * n * 3);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const ramp = (t: number) => new THREE.Color().setHSL(0.66 - 0.66 * t, 0.9, 0.5);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * AREA + (rnd() - 0.5) * 3;
      const y = (j / (n - 1) - 0.5) * AREA + (rnd() - 0.5) * 3;
      const h = heightAt(x, y, epoch);
      const k = (j * n + i) * 3;
      pos[k] = x;
      pos[k + 1] = h - BASE;
      pos[k + 2] = -y;
      const c = ramp(Math.min(1, Math.max(0, (h - (BASE - 115)) / 150)));
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  clouds.set(epoch, g);
  return g;
}

// --- scene -------------------------------------------------------------------------------------

export const QuarryScene = memo(function QuarryScene(props: QuarrySceneProps) {
  return (
    <Canvas camera={{ fov: 50, near: 1, far: 12000, position: [700, 520, 900] }} gl={{ antialias: true, preserveDrawingBuffer: true }} dpr={[1, 1.6]}>
      <Scene {...props} />
    </Canvas>
  );
});

function Scene(p: QuarrySceneProps) {
  const mode = p.mode ?? "model";
  const thermal = mode === "thermal";
  const { scene } = useThree();
  useEffect(() => {
    const bg = new THREE.Color(thermal ? "#151515" : mode === "points" ? "#05070c" : "#b9c9d8");
    scene.background = bg;
    scene.fog = new THREE.Fog(bg, 2600, 9000);
  }, [scene, thermal, mode]);
  return (
    <>
      <hemisphereLight args={["#f3f6ff", "#6a5a42", 1.0]} />
      <directionalLight position={[700, 1100, 500]} intensity={1.8} />
      {mode === "points" ? <Points epoch={p.epoch} /> : <Terrain epoch={p.epoch} mode={mode} />}
      {mode !== "points" && (
        <>
          <Water epoch={p.epoch} thermal={thermal} />
          <Plant thermal={thermal} />
          {p.showMachines !== false && <Machines thermal={thermal} />}
          {p.epoch === 2 && <Rockfall thermal={thermal} />}
        </>
      )}
      {p.showBoundary && <Contour pts={APPROVED} color="#22d3ee" epoch={p.epoch} dashed />}
      {p.showDeviation && p.epoch === 2 && <DeviationZone />}
      {p.markers?.map((m) => (
        <Html key={m.id} position={sc(m.p, heightAt(m.p[0], m.p[1], p.epoch) + 30)} center zIndexRange={[20, 0]}>
          <button onClick={m.onClick} className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold shadow-lg ${m.tone === "danger" ? "bg-red-500 text-white" : m.tone === "warn" ? "bg-amber-400 text-black" : "bg-sky-400 text-black"}`}>
            {m.label}
          </button>
        </Html>
      ))}
      {p.drone && <Drone pose={p.drone} epoch={p.epoch} visible={p.camera !== "onboard"} />}
      <Cameras {...p} />
    </>
  );
}

function Terrain({ epoch, mode }: { epoch: Epoch; mode: ViewMode }) {
  const geom = useMemo(() => terrainGeometry(epoch), [epoch]);
  const canvas = useTerrainTexture(epoch, mode === "thermal");
  const tex = useMemo(() => {
    if (!canvas) return null;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [canvas]);
  useEffect(() => () => tex?.dispose(), [tex]);
  return (
    <>
      <mesh geometry={geom}>
        {mode === "diff" ? <meshStandardMaterial key="d" vertexColors roughness={0.9} /> : mode === "thermal" ? <meshBasicMaterial key={`t${!!tex}`} map={tex} color={tex ? "#ffffff" : "#5a5a5a"} /> : <meshStandardMaterial key={`m${epoch}${!!tex}`} map={tex} color={tex ? "#ffffff" : "#b6a37f"} roughness={1} />}
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-8}>
        <ringGeometry args={[AREA * 0.5, 60000, 64]} />
        <meshStandardMaterial color={mode === "thermal" ? "#5a5a5a" : "#b6a37f"} roughness={1} />
      </mesh>
    </>
  );
}

function Points({ epoch }: { epoch: Epoch }) {
  const g = useMemo(() => pointCloud(epoch), [epoch]);
  return (
    <points geometry={g}>
      <pointsMaterial size={2.2} vertexColors sizeAttenuation />
    </points>
  );
}

const tcol = (t: number) => {
  const v = Math.min(1, Math.max(0.05, (t - 15) / 75));
  return new THREE.Color(v, v, v);
};

function Water({ epoch, thermal }: { epoch: Epoch; thermal: boolean }) {
  const r = epoch === 2 ? 58 : 34;
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={sc(SUMP, waterLevel(epoch))}>
        <circleGeometry args={[r, 40]} />
        {thermal ? <meshBasicMaterial color={tcol(22)} /> : <meshPhongMaterial color="#5f7f80" shininess={80} specular="#cfd8dc" />}
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={sc(POND, heightAt(POND[0], POND[1], epoch) + 0.3)}>
        <circleGeometry args={[44, 40]} />
        {thermal ? <meshBasicMaterial color={tcol(23)} /> : <meshPhongMaterial color="#56706f" shininess={80} specular="#cfd8dc" />}
      </mesh>
    </>
  );
}

function Plant({ thermal }: { thermal: boolean }) {
  const len = Math.hypot(CONVEYOR[1][0] - CONVEYOR[0][0], CONVEYOR[1][1] - CONVEYOR[0][1]);
  const ang = Math.atan2(CONVEYOR[1][1] - CONVEYOR[0][1], CONVEYOR[1][0] - CONVEYOR[0][0]);
  const mid: XY = [(CONVEYOR[0][0] + CONVEYOR[1][0]) / 2, (CONVEYOR[0][1] + CONVEYOR[1][1]) / 2];
  return (
    <group>
      {BUILDINGS.map((b, i) => (
        <mesh key={i} position={sc(b.c, heightAt(b.c[0], b.c[1], 2) + b.h / 2)}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          {thermal ? <meshBasicMaterial color={tcol(b.temp)} /> : <meshStandardMaterial color={b.color} metalness={0.2} roughness={0.6} />}
        </mesh>
      ))}
      <mesh position={sc(mid, heightAt(mid[0], mid[1], 2) + 9)} rotation-y={ang}>
        <boxGeometry args={[len, 2.5, 3]} />
        {thermal ? <meshBasicMaterial color={tcol(36)} /> : <meshStandardMaterial color="#8b9096" metalness={0.4} />}
      </mesh>
      {/* conveyor drive: the H30T inspection finds it much warmer than its neighbours */}
      <mesh position={sc(DRIVE, heightAt(DRIVE[0], DRIVE[1], 2) + 4)}>
        <boxGeometry args={[5, 4, 4]} />
        {thermal ? <meshBasicMaterial color={tcol(86)} /> : <meshStandardMaterial color="#4b5563" metalness={0.5} />}
      </mesh>
    </group>
  );
}

const MACHINE_SIZE: Record<MachineKind, [number, number, number]> = { TRUCK: [10, 5, 6], EXCAVATOR: [9, 6, 6], DOZER: [7, 3.5, 4.5], LOADER: [8, 4, 4] };

function Machines({ thermal }: { thermal: boolean }) {
  const list = useMemo(() => machines(), []);
  return (
    <group>
      {list.map((m) => (
        <MachineMesh key={m.id} m={m} thermal={thermal} />
      ))}
    </group>
  );
}

function MachineMesh({ m, thermal }: { m: Machine; thermal: boolean }) {
  const [l, h, w] = MACHINE_SIZE[m.kind];
  const g = heightAt(m.p[0], m.p[1], 2);
  const body = thermal ? <meshBasicMaterial color={tcol(48)} /> : <meshStandardMaterial color={m.kind === "TRUCK" ? "#e0a21a" : m.kind === "EXCAVATOR" ? "#e2721b" : "#d9b21c"} metalness={0.3} roughness={0.5} />;
  const engine = thermal ? <meshBasicMaterial color={tcol(78)} /> : <meshStandardMaterial color="#2f2f2f" />;
  return (
    <group position={sc(m.p, g)} rotation-y={m.heading}>
      <mesh position-y={h * 0.45}>
        <boxGeometry args={[l, h * 0.6, w]} />
        {body}
      </mesh>
      <mesh position={[l * 0.32, h * 0.85, 0]}>
        <boxGeometry args={[l * 0.28, h * 0.4, w * 0.8]} />
        {engine}
      </mesh>
      {m.kind === "EXCAVATOR" && (
        <mesh position={[-l * 0.7, h * 0.9, 0]} rotation-z={0.5}>
          <boxGeometry args={[l * 0.9, 1.2, 1.4]} />
          {body}
        </mesh>
      )}
      {m.kind === "TRUCK" && (
        <mesh position={[-l * 0.12, h * 0.95, 0]}>
          <boxGeometry args={[l * 0.62, h * 0.35, w * 0.95]} />
          {thermal ? <meshBasicMaterial color={tcol(40)} /> : <meshStandardMaterial color="#7a6a52" />}
        </mesh>
      )}
    </group>
  );
}

function Rockfall({ thermal }: { thermal: boolean }) {
  const rocks = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ p: [ROCKFALL[0] + ((i * 37) % 23) - 11, ROCKFALL[1] + ((i * 53) % 17) - 8] as XY, r: 1.2 + ((i * 7) % 5) * 0.4 })), []);
  return (
    <group>
      {rocks.map((r, i) => (
        <mesh key={i} position={sc(r.p, heightAt(r.p[0], r.p[1], 2) + r.r * 0.6)}>
          <icosahedronGeometry args={[r.r, 0]} />
          {thermal ? <meshBasicMaterial color={tcol(38)} /> : <meshStandardMaterial color="#7b7369" flatShading />}
        </mesh>
      ))}
    </group>
  );
}

function Contour({ pts, color, epoch, dashed }: { pts: XY[]; color: string; epoch: Epoch; dashed?: boolean }) {
  const line = useMemo(() => [...pts, pts[0]].map((q) => sc(q, heightAt(q[0], q[1], epoch) + 3)), [pts, epoch]);
  return <Line points={line} color={color} lineWidth={2.5} dashed={dashed} dashSize={10} gapSize={6} />;
}

function DeviationZone() {
  const d = useMemo(() => deviation(2), []);
  if (!d) return null;
  return <Contour pts={d.zone} color="#ef4444" epoch={2} />;
}

// --- drone and cameras ----------------------------------------------------------------------------

/** Chase camera offset from the drone (m) and its minimum height above the ground. */
const CHASE_BACK = 150;
const CHASE_UP = 95;
const CHASE_CLEARANCE = 30;

function Drone({ pose, epoch, visible }: { pose: MutableRefObject<DronePose | null>; epoch: Epoch; visible: boolean }) {
  const g = useRef<THREE.Group>(null);
  const rotors = useRef<THREE.Mesh[]>([]);
  useFrame((_, dt) => {
    const p = pose.current;
    if (!g.current || !p) return;
    g.current.visible = visible;
    g.current.position.lerp(sc(p.p, Math.max(heightAt(p.p[0], p.p[1], epoch), BASE) + p.agl), 1 - Math.exp(-dt * 8));
    g.current.rotation.y = p.heading;
    rotors.current.forEach((r) => (r.rotation.y += dt * 50));
  });
  const arm = (a: number): [number, number, number] => [Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8];
  return (
    <group ref={g} scale={8} visible={false}>
      <mesh>
        <boxGeometry args={[0.9, 0.28, 0.6]} />
        <meshStandardMaterial color="#2a2e35" />
      </mesh>
      {[Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4].map((a, i) => (
        <group key={i}>
          <mesh position={[arm(a)[0] / 2, 0, arm(a)[2] / 2]} rotation={[0, -a, Math.PI / 2]}>
            <cylinderGeometry args={[0.04, 0.04, 0.8, 8]} />
            <meshStandardMaterial color="#1f2328" />
          </mesh>
          <mesh ref={(m) => m && (rotors.current[i] = m)} position={[arm(a)[0], 0.12, arm(a)[2]]}>
            <cylinderGeometry args={[0.38, 0.38, 0.01, 24]} />
            <meshStandardMaterial color="#d1d5db" transparent opacity={0.35} />
          </mesh>
        </group>
      ))}
      <mesh position={[0.25, -0.25, 0]}>
        <boxGeometry args={[0.22, 0.2, 0.22]} />
        <meshStandardMaterial color="#111" />
      </mesh>
    </group>
  );
}

function Cameras({ camera = "orbit", fixed, drone, epoch, sync, master, spin, onBoxes, mode }: QuarrySceneProps) {
  const { camera: cam } = useThree();
  const controls = useRef<OrbitControlsImpl>(null);
  const look = useRef(new THREE.Vector3());
  const chaseFwd = useRef(new THREE.Vector3(1, 0, 0));
  const last = useRef(0);
  const list = useMemo(() => machines(), []);
  useEffect(() => {
    if (camera === "orbit") {
      cam.position.set(780, 560, 980);
      controls.current?.target.set(0, -60, 0);
      controls.current?.update();
    }
    if (camera === "fixed" && fixed) {
      cam.position.copy(sc([fixed.pos[0], fixed.pos[1]], BASE + fixed.pos[2]));
      cam.lookAt(sc([fixed.look[0], fixed.look[1]], BASE + fixed.look[2]));
    }
  }, [camera, fixed?.pos.join(","), fixed?.look.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(({ clock }, dt) => {
    if (sync) {
      if (master && controls.current) {
        sync.current.pos.copy(cam.position);
        sync.current.target.copy(controls.current.target);
        sync.current.set = true;
      } else if (!master && sync.current.set) {
        cam.position.copy(sync.current.pos);
        cam.lookAt(sync.current.target);
      }
    }
    const p = drone?.current;
    if ((camera === "onboard" || camera === "chase") && p) {
      const ground = Math.max(heightAt(p.p[0], p.p[1], epoch), BASE);
      const d = sc(p.p, ground + p.agl);
      const fwd = new THREE.Vector3(Math.cos(p.heading), 0, -Math.sin(p.heading));
      let pos = d.clone();
      let tgt: THREE.Vector3;
      if (camera === "chase") {
        // Behind and above the drone, looking slightly past it, so the drone stays in the frame centre.
        // the camera turns after the drone slowly, so a turn at the end of a grid row is a calm swing
        chaseFwd.current.lerp(fwd, 1 - Math.exp(-dt * 0.9)).normalize();
        pos = d.clone().addScaledVector(chaseFwd.current, -CHASE_BACK).add(new THREE.Vector3(0, CHASE_UP, 0));
        // Never inside the terrain: over the pit rim the ground behind the drone is higher than the drone.
        const under = Math.max(heightAt(pos.x, -pos.z, epoch), BASE) - BASE + CHASE_CLEARANCE;
        if (pos.y < under) pos.y = under;
        tgt = d.clone().addScaledVector(chaseFwd.current, 60).add(new THREE.Vector3(0, -45, 0));
      } else {
        const down = Math.tan(p.gimbal);
        tgt = d.clone().addScaledVector(fwd, 100).add(new THREE.Vector3(0, -100 * down, 0));
      }
      const k = 1 - Math.exp(-dt * 3);
      cam.position.lerp(pos, k);
      look.current.lerp(tgt, k);
      cam.lookAt(look.current);
    }
    if (!onBoxes || mode === "points" || clock.elapsedTime - last.current < 0.25) return;
    last.current = clock.elapsedTime;
    const boxes: Box[] = [];
    for (const m of list) {
      const w = sc(m.p, heightAt(m.p[0], m.p[1], 2) + 3);
      if (cam.position.distanceTo(w) > 900) continue;
      const v = w.clone().project(cam);
      if (v.z > 1 || Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.96) continue;
      const r = MACHINE_SIZE[m.kind][0] * 0.7;
      const e = w.clone().add(new THREE.Vector3(r, r * 0.7, 0).applyQuaternion(cam.quaternion)).project(cam);
      const hw = Math.max(0.012, Math.abs(e.x - v.x));
      const hh = Math.max(0.016, Math.abs(e.y - v.y));
      const conf = 0.84 + ((m.id.charCodeAt(3) * 7) % 12) / 100;
      boxes.push({ id: m.id, kind: m.kind, x: (v.x + 1) / 2 - hw / 2, y: (1 - v.y) / 2 - hh / 2, w: hw, h: hh, conf });
    }
    onBoxes(boxes);
  });

  return camera === "orbit" ? <OrbitControls ref={controls} makeDefault autoRotate={!!spin} autoRotateSpeed={0.5} maxPolarAngle={Math.PI / 2.15} minDistance={60} maxDistance={3200} /> : null;
}
