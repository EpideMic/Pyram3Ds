/** three.js preview of the relief (docs/02 UX-05). Camera and light never touch the exported mesh. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface Light {
  /** Degrees clockwise from +Y, seen from above. */
  az: number;
  /** Degrees above the plate. */
  el: number;
  /** Percent. */
  li: number;
}

export interface Viewer {
  /** Shows a mesh of W × H mm (origin at a corner) and refits the camera when its footprint changed. */
  show(positions: Float32Array, W: number, H: number, thickness: number): void;
  setLight(light: Light): void;
  resetCamera(top: boolean): void;
  /** Re-reads the --view colour after a theme change. */
  themeBackground(): void;
}

export function createViewer(view: HTMLElement, light: () => Light): Viewer {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  view.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  // three.js lights are physically based since r155: π keeps the brightness the preview had with r128
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.35 * Math.PI));
  const sun = new THREE.DirectionalLight(0xffffff, 0.8 * Math.PI);
  scene.add(sun, sun.target);
  const material = new THREE.MeshStandardMaterial({ color: 0xd9d5cc, roughness: 0.75, metalness: 0, flatShading: true });
  const meshObj = new THREE.Mesh(new THREE.BufferGeometry(), material);
  scene.add(meshObj);
  let modelSize = [100, 100, 5];

  // render only when something changed; damping keeps asking for frames until the camera settles
  let frame = 0;
  const render = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      controls.update();
      renderer.render(scene, camera);
    });
  };
  controls.addEventListener('change', render);

  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px';
    renderer.domElement.style.height = h + 'px';
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    render();
  }
  new ResizeObserver(resize).observe(view);

  function themeBackground() {
    scene.background = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--view').trim());
    render();
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeBackground);
  themeBackground();

  function resetCamera(top: boolean) {
    const fit = Math.max(modelSize[1], modelSize[0] / camera.aspect) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const D = fit * 1.15;
    controls.target.set(0, 0, 0);
    if (top) camera.position.set(0, -0.001, D);
    else camera.position.set(0, -D * 0.75, D * 0.75);
    controls.update();
    render();
  }

  function setLight({ az, el, li }: Light) {
    const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, R = Math.max(...modelSize) * 2;
    sun.position.set(Math.sin(a) * Math.cos(e) * R, Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R);
    sun.intensity = 1.1 * Math.PI * (li / 100);
    render();
  }

  view.addEventListener('keydown', e => {
    const off = camera.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(new THREE.Vector3(off.x, off.z, -off.y));
    const step = Math.PI / 12;
    if (e.key === 'ArrowLeft') sph.theta -= step;
    else if (e.key === 'ArrowRight') sph.theta += step;
    else if (e.key === 'ArrowUp') sph.phi = Math.max(0.01, sph.phi - step);
    else if (e.key === 'ArrowDown') sph.phi = Math.min(Math.PI / 2, sph.phi + step);
    else if (e.key === '+' || e.key === '=') sph.radius *= 0.85;
    else if (e.key === '-') sph.radius /= 0.85;
    else if (e.key.toLowerCase() === 't') return resetCamera(true);
    else if (e.key === 'Home') return resetCamera(false);
    else return;
    e.preventDefault();
    const v = new THREE.Vector3().setFromSpherical(sph);
    camera.position.set(v.x, -v.z, v.y).add(controls.target);
    render();
  });

  function show(positions: Float32Array, W: number, H: number, thickness: number) {
    const first = !meshObj.geometry.attributes.position;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.computeVertexNormals();
    meshObj.geometry.dispose();
    meshObj.geometry = g;
    meshObj.position.set(-W / 2, -H / 2, 0);
    const changed = Math.abs(modelSize[0] - W) > 1e-6 || Math.abs(modelSize[1] - H) > 1e-6;
    modelSize = [W, H, thickness];
    setLight(light());
    if (first || changed) resetCamera(false);
    render();
  }

  return { show, setLight, resetCamera, themeBackground };
}
