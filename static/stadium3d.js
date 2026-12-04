import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const COLORS = {
  six: 0xf59e0b,
  four: 0x38bdf8,
  run: 0x10b981,
  wicket: 0xef4444,
};

export class Stadium3D {
  constructor(containerEl, tooltipEl, onSelectShot) {
    this.container = containerEl;
    this.tooltipEl = tooltipEl;
    this.onSelectShot = onSelectShot;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03070b);
    this.scene.fog = new THREE.FogExp2(0x03070b, 0.0028);

    const width = containerEl.clientWidth || 800;
    const height = containerEl.clientHeight || 480;

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 600);
    this.camera.position.set(0, 62, 118);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    containerEl.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 28;
    this.controls.maxDistance = 210;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.6;

    this.shotsGroup = new THREE.Group();
    this.scene.add(this.shotsGroup);

    this.animatedBalls = [];
    this.pickableMeshes = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.animProgress = 1;

    this._buildLights();
    this._buildStadium();
    this._bindEvents();
    this._animate();
  }

  _buildLights() {
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.7);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
    dirLight.position.set(45, 95, 55);
    this.scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-60, 40, -60);
    this.scene.add(rimLight);
  }

  _buildStadium() {
    // Outer turf
    const groundGeo = new THREE.CircleGeometry(96, 72);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0b4f33,
      roughness: 0.9,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    // Mowing rings for realistic turf look
    [22, 42, 62].forEach((radius, idx) => {
      const ringGeo = new THREE.RingGeometry(radius, radius + 9, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0x0e5e3d : 0x09442b,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      this.scene.add(ring);
    });

    // 30-yard inner circle
    const innerGeo = new THREE.RingGeometry(29.8, 30.2, 64);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide, opacity: 0.55, transparent: true });
    const innerCircle = new THREE.Mesh(innerGeo, lineMat);
    innerCircle.rotation.x = -Math.PI / 2;
    innerCircle.position.y = 0.05;
    this.scene.add(innerCircle);

    // Boundary rope (75m)
    const boundaryGeo = new THREE.TorusGeometry(75, 0.45, 10, 96);
    const boundaryMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x78350f, roughness: 0.4 });
    const boundary = new THREE.Mesh(boundaryGeo, boundaryMat);
    boundary.rotation.x = Math.PI / 2;
    boundary.position.y = 0.3;
    this.scene.add(boundary);

    // 22-yard cricket pitch
    const pitchGeo = new THREE.PlaneGeometry(3.4, 21);
    const pitchMat = new THREE.MeshStandardMaterial({ color: 0xc8a97e, roughness: 0.85 });
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.06;
    this.scene.add(pitch);

    // Stumps at both ends
    [-9.5, 9.5].forEach((zPos) => {
      for (let s = -0.25; s <= 0.25; s += 0.25) {
        const stumpGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8);
        const stumpMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7 });
        const stump = new THREE.Mesh(stumpGeo, stumpMat);
        stump.position.set(s, 0.48, zPos);
        this.scene.add(stump);
      }
    });

    // Stadium bowl stands (lower & upper tiers)
    const lowerStandGeo = new THREE.CylinderGeometry(102, 86, 13, 64, 1, true);
    const lowerStandMat = new THREE.MeshStandardMaterial({
      color: 0x102030,
      side: THREE.DoubleSide,
      roughness: 0.8,
    });
    const lowerStand = new THREE.Mesh(lowerStandGeo, lowerStandMat);
    lowerStand.position.y = 6.5;
    this.scene.add(lowerStand);

    const upperStandGeo = new THREE.CylinderGeometry(114, 102, 11, 64, 1, true);
    const upperStandMat = new THREE.MeshStandardMaterial({
      color: 0x172b3f,
      side: THREE.DoubleSide,
      roughness: 0.75,
    });
    const upperStand = new THREE.Mesh(upperStandGeo, upperStandMat);
    upperStand.position.y = 18.5;
    this.scene.add(upperStand);

    // Stadium roof rim
    const roofGeo = new THREE.TorusGeometry(114, 1.4, 12, 80);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.rotation.x = Math.PI / 2;
    roof.position.y = 24;
    this.scene.add(roof);

    // 4 Floodlight Towers
    const towerAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    towerAngles.forEach((ang) => {
      const tx = Math.cos(ang) * 116;
      const tz = Math.sin(ang) * 116;

      const poleGeo = new THREE.CylinderGeometry(0.9, 1.5, 48, 10);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 });
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(tx, 24, tz);
      this.scene.add(pole);

      const panelGeo = new THREE.BoxGeometry(8, 4.5, 1.2);
      const panelMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      const panel = new THREE.Mesh(panelGeo, panelMat);
      panel.position.set(tx, 48, tz);
      panel.lookAt(0, 0, 0);
      this.scene.add(panel);
    });
  }

  setShots(shots) {
    while (this.shotsGroup.children.length > 0) {
      const child = this.shotsGroup.children[0];
      this.shotsGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    this.animatedBalls = [];
    this.pickableMeshes = [];

    const origin = new THREE.Vector3(0, 0.9, 9.2);

    shots.forEach((shot) => {
      const color = shot.is_wicket
        ? COLORS.wicket
        : shot.runs === 6
        ? COLORS.six
        : shot.runs === 4
        ? COLORS.four
        : COLORS.run;

      const end = new THREE.Vector3(shot.end_x, 0.3, shot.end_z);
      const mid = new THREE.Vector3(
        (origin.x + end.x) * 0.5,
        shot.peak_y,
        (origin.z + end.z) * 0.5
      );

      const curve = new THREE.QuadraticBezierCurve3(origin, mid, end);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, shot.runs === 6 ? 0.28 : 0.17, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: shot.runs === 6 ? 0.88 : 0.68,
      });
      const arcMesh = new THREE.Mesh(tubeGeo, tubeMat);
      arcMesh.userData = { shot };
      this.shotsGroup.add(arcMesh);
      this.pickableMeshes.push(arcMesh);

      // Landing marker
      const markerGeo = new THREE.SphereGeometry(shot.runs === 6 ? 0.65 : 0.42, 10, 10);
      const markerMat = new THREE.MeshBasicMaterial({ color });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.copy(end);
      marker.userData = { shot };
      this.shotsGroup.add(marker);
      this.pickableMeshes.push(marker);

      // Animated ball for replay (limit to 45 balls for smooth 60fps)
      if (this.animatedBalls.length < 45) {
        const ballGeo = new THREE.SphereGeometry(0.55, 10, 10);
        const ballMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const ball = new THREE.Mesh(ballGeo, ballMat);
        ball.position.copy(end);
        this.shotsGroup.add(ball);
        this.animatedBalls.push({ mesh: ball, curve });
      }
    });

    this.replay();
  }

  replay() {
    this.animProgress = 0;
  }

  setAutoRotate(enabled) {
    this.controls.autoRotate = enabled;
  }

  setCameraPreset(preset) {
    if (preset === "aerial") {
      this.camera.position.set(0, 145, 18);
      this.controls.target.set(0, 0, 0);
    } else {
      this.camera.position.set(0, 52, 112);
      this.controls.target.set(0, 4, 0);
    }
    this.controls.update();
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener("pointermove", (event) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickableMeshes, false);
      if (hits.length > 0) {
        const { shot } = hits[0].object.userData;
        dom.style.cursor = "pointer";
        const label = shot.is_wicket ? "WICKET" : `${shot.runs} Run${shot.runs === 1 ? "" : "s"}`;
        this.tooltipEl.innerHTML = `
          <strong>${shot.batter}</strong> (${shot.team})<br/>
          vs ${shot.bowler} · Over ${shot.over}.${shot.ball}<br/>
          <b>${label}</b> · ${shot.distance_m}m (${shot.phase})
        `;
        this.tooltipEl.style.left = `${event.clientX - rect.left + 12}px`;
        this.tooltipEl.style.top = `${event.clientY - rect.top - 12}px`;
        this.tooltipEl.classList.remove("hidden");
      } else {
        dom.style.cursor = "grab";
        this.tooltipEl.classList.add("hidden");
      }
    });

    dom.addEventListener("click", () => {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickableMeshes, false);
      if (hits.length > 0 && this.onSelectShot) {
        this.onSelectShot(hits[0].object.userData.shot);
      }
    });

    window.addEventListener("resize", () => {
      const w = this.container.clientWidth || 800;
      const h = this.container.clientHeight || 480;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    if (this.animProgress < 1) {
      this.animProgress = Math.min(1, this.animProgress + 0.014);
      for (const item of this.animatedBalls) {
        const pt = item.curve.getPointAt(this.animProgress);
        item.mesh.position.copy(pt);
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
