import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CATEGORY_COLORS,
  DATASET_POINTS,
  NOISE_COLORS,
  NOISE_PROFILES,
  PROJECT_META,
  SAMPLE_IMAGES,
  type DatasetPoint,
  type NoiseProfile,
  type SceneCategory,
} from '../data/projectData';

// Pre-allocated math helpers outside render loop (zero GC pressure)
const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _color = new THREE.Color();
const _targetCam = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function findNearestNeighbors(
  origin: DatasetPoint,
  pool: DatasetPoint[],
  k = 5
): DatasetPoint[] {
  return pool
    .filter((p) => p.id !== origin.id)
    .map((p) => {
      const dx = p.pca[0] - origin.pca[0];
      const dy = p.pca[1] - origin.pca[1];
      const dz = p.pca[2] - origin.pca[2];
      return { p, dist: Math.sqrt(dx * dx + dy * dy + dz * dz) };
    })
    .sort((a, b) => a.dist - b.dist)
    .slice(0, k)
    .map((x) => x.p);
}

export function Visualizer3DTab() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [colorBy, setColorBy] = useState<'noise' | 'category'>('noise');
  const [noiseFilter, setNoiseFilter] = useState<'ALL' | NoiseProfile>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | SceneCategory>('ALL');
  const [splitFilter, setSplitFilter] = useState<'ALL' | 'train' | 'test'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(DATASET_POINTS[14].id);
  const [knnCount, setKnnCount] = useState<number>(5);
  const [dockOpen, setDockOpen] = useState(true);

  const visiblePoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return DATASET_POINTS.filter((p) => {
      if (noiseFilter !== 'ALL' && p.noiseType !== noiseFilter) return false;
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (splitFilter !== 'ALL' && p.split !== splitFilter) return false;
      if (
        q &&
        !p.id.toLowerCase().includes(q) &&
        !p.filename.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q) &&
        !p.noiseType.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [noiseFilter, categoryFilter, splitFilter, searchQuery]);

  const selectedPoint = useMemo(() => {
    return (
      DATASET_POINTS.find((p) => p.id === selectedId) ??
      visiblePoints[0] ??
      DATASET_POINTS[0]
    );
  }, [selectedId, visiblePoints]);

  const neighbors = useMemo(() => {
    return findNearestNeighbors(selectedPoint, DATASET_POINTS, knnCount);
  }, [selectedPoint, knnCount]);

  // Refs synced to Three.js scene without tearing down WebGL context
  const apiRef = useRef<{
    updateVisuals: (
      pts: DatasetPoint[],
      sel: DatasetPoint,
      nn: DatasetPoint[],
      mode: 'noise' | 'category'
    ) => void;
    flyToPoint: (pt: DatasetPoint) => void;
    resetCamera: () => void;
  } | null>(null);

  const onSelectRef = useRef<(id: string) => void>((id) => setSelectedId(id));
  onSelectRef.current = (id: string) => setSelectedId(id);

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f1f5f9');
    scene.fog = new THREE.Fog('#f1f5f9', 22, 46);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(11.5, 7.6, 13.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Mandatory studio environment map via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Balanced warm/cool studio lighting rig
    const hemi = new THREE.HemisphereLight('#dbeafe', '#cbd5e1', 0.85);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff7ed', 1.45);
    key.position.set(10, 14, 12);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const rim = new THREE.DirectionalLight('#bfdbfe', 0.65);
    rim.position.set(-10, 6, -10);
    scene.add(rim);

    // Calibrated ground reference grid (subtle scientific floor)
    const floorGeo = new THREE.CircleGeometry(18, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.92,
      metalness: 0.0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -4.25;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(16, 16, '#94a3b8', '#cbd5e1');
    grid.position.y = -4.22;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.55;
    });
    scene.add(grid);

    // Composite 3D PCA Axis Rig (PC1, PC2, PC3)
    const axisGroup = new THREE.Group();
    const axisLen = 6.2;
    const makeAxis = (dir: THREE.Vector3, hex: string) => {
      const grp = new THREE.Group();
      const shaftGeo = new THREE.CylinderGeometry(0.035, 0.035, axisLen * 2, 12);
      const shaftMat = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.4,
        metalness: 0.5,
      });
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      const coneGeo = new THREE.ConeGeometry(0.11, 0.34, 16);
      const cone = new THREE.Mesh(coneGeo, shaftMat);
      cone.position.y = axisLen + 0.14;
      grp.add(shaft, cone);
      grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      return grp;
    };
    axisGroup.add(makeAxis(new THREE.Vector3(1, 0, 0), '#1d4ed8'));
    axisGroup.add(makeAxis(new THREE.Vector3(0, 1, 0), '#0f766e'));
    axisGroup.add(makeAxis(new THREE.Vector3(0, 0, 1), '#b45309'));

    // Origin pedestal marker
    const originHub = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 1),
      new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.7, roughness: 0.25 })
    );
    axisGroup.add(originHub);
    scene.add(axisGroup);

    // InstancedMesh for all 180 dataset points
    const sphereGeo = new THREE.SphereGeometry(0.2, 20, 16);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.28,
      metalness: 0.18,
    });
    const instanced = new THREE.InstancedMesh(sphereGeo, nodeMat, DATASET_POINTS.length);
    instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    instanced.castShadow = !isSoftwareGl;
    instanced.receiveShadow = true;
    scene.add(instanced);

    // Highlight ring around selected point (composite 2-part beacon)
    const selectionGroup = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(0.42, 0.032, 12, 36);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8',
      roughness: 0.2,
      metalness: 0.8,
      emissive: '#1e40af',
      emissiveIntensity: 0.25,
    });
    const ringA = new THREE.Mesh(ringGeo, ringMat);
    const ringB = new THREE.Mesh(ringGeo, ringMat);
    ringB.rotation.x = Math.PI / 2;
    selectionGroup.add(ringA, ringB);
    scene.add(selectionGroup);

    // Drop line from selected point to ground grid
    const dropLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -4.2, 0),
    ]);
    const dropLineMat = new THREE.LineBasicMaterial({
      color: '#475569',
      transparent: true,
      opacity: 0.45,
    });
    const dropLine = new THREE.Line(dropLineGeo, dropLineMat);
    scene.add(dropLine);

    // k-NN connector lines buffer
    const nnLineGeo = new THREE.BufferGeometry();
    const nnLinePositions = new Float32Array(12 * 2 * 3);
    nnLineGeo.setAttribute('position', new THREE.BufferAttribute(nnLinePositions, 3));
    nnLineGeo.setDrawRange(0, 0);
    const nnLineMat = new THREE.LineBasicMaterial({
      color: '#1d4ed8',
      transparent: true,
      opacity: 0.78,
    });
    const nnLines = new THREE.LineSegments(nnLineGeo, nnLineMat);
    scene.add(nnLines);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.5;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI * 0.49;

    // On-demand render scheduler with software-GL fence pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let flyActive = false;
    let lastClock = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastClock) / 1000);
        lastClock = now;
        renderDirty = false;

        if (flyActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCam.x, 5.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCam.y, 5.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCam.z, 5.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 6, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 6, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 6, dt);
          if (
            camera.position.distanceTo(_targetCam) < 0.05 &&
            controls.target.distanceTo(_targetLook) < 0.05
          ) {
            flyActive = false;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      flyActive = false;
    });

    // Raycasting on click for selecting dataset nodes
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(instanced, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const pt = DATASET_POINTS[hits[0].instanceId];
        if (pt) onSelectRef.current(pt.id);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    // Resize observer
    const onResize = () => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Expose imperative updates
    apiRef.current = {
      updateVisuals(pts, sel, nn, mode) {
        const visibleSet = new Set(pts.map((p) => p.id));
        const nnSet = new Set(nn.map((p) => p.id));

        DATASET_POINTS.forEach((pt, i) => {
          const isVisible = visibleSet.has(pt.id);
          const isSel = pt.id === sel.id;
          const isNn = nnSet.has(pt.id);

          let s = 1;
          if (!isVisible) s = 0.0001;
          else if (isSel) s = 1.65;
          else if (isNn) s = 1.3;
          else if (pt.split === 'test') s = 1.1;

          _vec3.set(pt.pca[0] * 1.15, pt.pca[1] * 1.15, pt.pca[2] * 1.15);
          _scale.set(s, s, s);
          _mat4.compose(_vec3, _quat, _scale);
          instanced.setMatrixAt(i, _mat4);

          const hex =
            mode === 'noise'
              ? NOISE_COLORS[pt.noiseType]
              : CATEGORY_COLORS[pt.category];
          _color.set(hex);
          if (isSel) _color.set('#0f172a');
          else if (!isNn && sel && isVisible) _color.lerp(new THREE.Color('#cbd5e1'), 0.15);
          instanced.setColorAt(i, _color);
        });
        instanced.instanceMatrix.needsUpdate = true;
        if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
        instanced.computeBoundingSphere();

        // Update selection reticle & vertical drop line
        selectionGroup.position.set(sel.pca[0] * 1.15, sel.pca[1] * 1.15, sel.pca[2] * 1.15);
        const dropPos = dropLineGeo.attributes.position as THREE.BufferAttribute;
        dropPos.setXYZ(0, sel.pca[0] * 1.15, sel.pca[1] * 1.15, sel.pca[2] * 1.15);
        dropPos.setXYZ(1, sel.pca[0] * 1.15, -4.22, sel.pca[2] * 1.15);
        dropPos.needsUpdate = true;

        // Update k-NN line segments
        const lineAttr = nnLineGeo.attributes.position as THREE.BufferAttribute;
        let ptr = 0;
        nn.forEach((n) => {
          lineAttr.setXYZ(ptr++, sel.pca[0] * 1.15, sel.pca[1] * 1.15, sel.pca[2] * 1.15);
          lineAttr.setXYZ(ptr++, n.pca[0] * 1.15, n.pca[1] * 1.15, n.pca[2] * 1.15);
        });
        nnLineGeo.setDrawRange(0, ptr);
        lineAttr.needsUpdate = true;

        requestRender();
      },
      flyToPoint(pt) {
        _targetLook.set(pt.pca[0] * 1.15, pt.pca[1] * 1.15, pt.pca[2] * 1.15);
        _targetCam.set(
          pt.pca[0] * 1.15 + 5.6,
          pt.pca[1] * 1.15 + 3.4,
          pt.pca[2] * 1.15 + 6.4
        );
        flyActive = true;
        lastClock = performance.now();
        requestRender();
      },
      resetCamera() {
        _targetLook.set(0, 0, 0);
        _targetCam.set(11.5, 7.6, 13.5);
        flyActive = true;
        lastClock = performance.now();
        requestRender();
      },
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Initial population
    apiRef.current.updateVisuals(
      DATASET_POINTS,
      selectedPoint,
      findNearestNeighbors(selectedPoint, DATASET_POINTS, knnCount),
      colorBy
    );

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      controls.dispose();
      envTex.dispose();
      sphereGeo.dispose();
      nodeMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      dropLineGeo.dispose();
      dropLineMat.dispose();
      nnLineGeo.dispose();
      nnLineMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push filter/selection updates without re-creating WebGL context
  useEffect(() => {
    apiRef.current?.updateVisuals(visiblePoints, selectedPoint, neighbors, colorBy);
  }, [visiblePoints, selectedPoint, neighbors, colorBy]);

  const handleFlySearch = (e: React.FormEvent) => {
    e.preventDefault();
    const first = visiblePoints[0];
    if (first) {
      setSelectedId(first.id);
      apiRef.current?.flyToPoint(first);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Compact Hero Academic Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{PROJECT_META.courseCode} · {PROJECT_META.courseName}</span>
            <span aria-hidden="true">·</span>
            <span>{PROJECT_META.studentName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{PROJECT_META.registrationNo}</span>
            <span aria-hidden="true">·</span>
            <span>{PROJECT_META.university}</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance">
            3D PCA Feature Space Visualizer
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Explore 180 stratified natural-image noise samples projected onto Principal Components PC1, PC2, and PC3. Click any point to inspect k-nearest Euclidean neighbors or fly the camera directly to matching samples.
          </p>
        </div>

        <div className="flex items-center gap-6 shrink-0 font-mono tabular-nums text-xs">
          <div>
            <div className="text-slate-500">Records</div>
            <div className="text-xl font-semibold text-slate-900">{visiblePoints.length}/180</div>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div>
            <div className="text-slate-500">Explained Var.</div>
            <div className="text-xl font-semibold text-blue-700">84.6%</div>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div>
            <div className="text-slate-500">Split Ratio</div>
            <div className="text-xl font-semibold text-slate-900">80/20</div>
          </div>
        </div>
      </div>

      {/* Unobstructed 3D Viewport Stage + Collapsible Bottom Dock */}
      <div className="relative rounded-xl border border-slate-200 bg-slate-100 overflow-hidden h-[560px]">
        {/* Isolated WebGL canvas mount container */}
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Quiet top-left axis key (no pills, no backdrop-blur) */}
        <div className="pointer-events-none absolute top-4 left-4 bg-white/95 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs space-y-1">
          <div className="font-semibold text-slate-900">
            Selected: <span className="font-mono text-blue-700">{selectedPoint.id}</span>
          </div>
          <div className="text-slate-600">
            {selectedPoint.category} · {selectedPoint.noiseType}
          </div>
          <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] text-slate-500 pt-0.5">
            <span className="text-blue-700">PC1 {selectedPoint.pca[0].toFixed(2)}</span>
            <span className="text-teal-700">PC2 {selectedPoint.pca[1].toFixed(2)}</span>
            <span className="text-amber-700">PC3 {selectedPoint.pca[2].toFixed(2)}</span>
          </div>
        </div>

        {/* Minimal reset view button top-right */}
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => apiRef.current?.flyToPoint(selectedPoint)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" />
            Fly to Selected
          </button>
          <button
            type="button"
            onClick={() => apiRef.current?.resetCamera()}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Reset Camera
          </button>
        </div>

        {/* Collapsible Unified Bottom Control Dock */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(980px,95%)] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-white border border-b-0 border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {dockOpen ? 'Hide Controls' : 'Show Controls'}
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>

          {dockOpen && (
            <div className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm flex flex-wrap items-center gap-3">
              {/* Fly-to Search */}
              <form onSubmit={handleFlySearch} className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, scene, noise..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </form>

              {/* Noise Filter */}
              <select
                aria-label="Filter by noise profile"
                value={noiseFilter}
                onChange={(e) => setNoiseFilter(e.target.value as 'ALL' | NoiseProfile)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
              >
                <option value="ALL">All Noise Types</option>
                {NOISE_PROFILES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>

              {/* Scene Category Filter */}
              <select
                aria-label="Filter by scene category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | SceneCategory)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
              >
                <option value="ALL">All Scenes</option>
                {SAMPLE_IMAGES.map((s) => (
                  <option key={s.id} value={s.category}>
                    {s.category}
                  </option>
                ))}
              </select>

              {/* Split Filter */}
              <div className="flex items-center p-0.5 bg-slate-100 rounded-lg text-xs">
                {(['ALL', 'train', 'test'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSplitFilter(sp)}
                    className={`px-2.5 py-1 rounded-md font-medium capitalize cursor-pointer ${
                      splitFilter === sp
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sp === 'ALL' ? 'All' : sp}
                  </button>
                ))}
              </div>

              {/* Color encoding toggle */}
              <div className="flex items-center p-0.5 bg-slate-100 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setColorBy('noise')}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    colorBy === 'noise'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  By Noise
                </button>
                <button
                  type="button"
                  onClick={() => setColorBy('category')}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    colorBy === 'category'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  By Scene
                </button>
              </div>

              {/* k-NN count */}
              <label className="flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
                <span>k-NN</span>
                <input
                  type="range"
                  min={2}
                  max={10}
                  value={knnCount}
                  onChange={(e) => setKnnCount(Number(e.target.value))}
                  className="lab-slider w-16"
                />
                <span className="font-mono tabular-nums font-semibold text-slate-900 w-4">
                  {knnCount}
                </span>
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Selected Sample & Nearest Neighbors Data Strip Below Viewport */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-blue-700">Selected Specimen</div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {selectedPoint.id} — {selectedPoint.category}
            </h2>
            <p className="text-xs font-mono text-slate-500">{selectedPoint.filename}</p>
          </div>
          <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4 font-mono tabular-nums text-xs">
            <div>
              <div className="text-slate-500">Noisy PSNR</div>
              <div className="text-lg font-semibold text-red-600">{selectedPoint.noisyPsnr.toFixed(2)} dB</div>
            </div>
            <div>
              <div className="text-slate-500">Traditional</div>
              <div className="text-lg font-semibold text-amber-700">{selectedPoint.traditionalPsnr.toFixed(2)} dB</div>
            </div>
            <div>
              <div className="text-slate-500">Advanced NLM</div>
              <div className="text-lg font-semibold text-teal-700">{selectedPoint.advancedPsnr.toFixed(2)} dB</div>
            </div>
            <div>
              <div className="text-slate-500">SSIM (Adv)</div>
              <div className="text-sm font-semibold text-slate-900">{selectedPoint.ssimAdvanced.toFixed(3)}</div>
            </div>
            <div>
              <div className="text-slate-500">Laplacian Var.</div>
              <div className="text-sm font-semibold text-slate-900">{selectedPoint.laplacianVar}</div>
            </div>
            <div>
              <div className="text-slate-500">FFT High-Freq</div>
              <div className="text-sm font-semibold text-slate-900">{selectedPoint.fftHighFreqRatio.toFixed(3)}</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Nearest Euclidean Neighbors in PCA Space (k = {knnCount})
            </h3>
            <span className="text-xs text-slate-500">Click row to fly camera</span>
          </div>
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 text-left font-medium">ID</th>
                  <th className="py-2 px-3 text-left font-medium">Scene</th>
                  <th className="py-2 px-3 text-left font-medium">Noise Profile</th>
                  <th className="py-2 px-3 text-left font-medium">Split</th>
                  <th className="py-2 px-3 text-right font-medium">Adv. PSNR</th>
                  <th className="py-2 pl-3 text-right font-medium">SSIM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {neighbors.map((n) => (
                  <tr
                    key={n.id}
                    onClick={() => {
                      setSelectedId(n.id);
                      apiRef.current?.flyToPoint(n);
                    }}
                    className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                  >
                    <td className="py-2 pr-3 font-mono font-semibold text-blue-700">{n.id}</td>
                    <td className="py-2 px-3 text-slate-800">{n.category}</td>
                    <td className="py-2 px-3 text-slate-600">{n.noiseType}</td>
                    <td className="py-2 px-3 font-mono text-slate-500">{n.split}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-teal-700 font-medium">
                      {n.advancedPsnr.toFixed(2)} dB
                    </td>
                    <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-700">
                      {n.ssimAdvanced.toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Color Legend Strip */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 pt-1">
        <span className="font-medium text-slate-900">
          {colorBy === 'noise' ? 'Noise Profile Legend:' : 'Scene Category Legend:'}
        </span>
        {Object.entries(colorBy === 'noise' ? NOISE_COLORS : CATEGORY_COLORS).map(
          ([label, hex]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: hex }}
              />
              {label}
            </span>
          )
        )}
      </div>
    </div>
  );
}
