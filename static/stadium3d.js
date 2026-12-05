import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const COLORS = {
  six: 0xf59e0b,
  four: 0x38bdf8,
  run: 0x10b981,
  wicket: 0xef4444,
};

function createTurfTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");

  const cx = 512;
  const cy = 512;
  ctx.fillStyle = "#0a5334";
  ctx.fillRect(0, 0, 1024, 1024);

  // Radial mowing rings
  for (let r = 480; r > 40; r -= 44) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = (Math.floor(r / 44) % 2 === 0) ? "#0b5e3b" : "#08492d";
    ctx.fill();
  }

  // Subtle vertical grass mowing stripes
  ctx.globalAlpha = 0.08;
  for (let x = 0; x < 1024; x += 32) {
    if ((x / 32) % 2 === 0) {
      ctx.fillStyle = "#34d399";
      ctx.fillRect(x, 0, 16, 1024);
    }
  }
  ctx.globalAlpha = 1;

  // 30-yard dashed inner circle
  ctx.strokeStyle = "rgba(241, 245, 249, 0.72)";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, 165, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPitchTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#c9ab81";
  ctx.fillRect(0, 0, 256, 1024);

  // Subtle rolled clay texture
  ctx.fillStyle = "rgba(120, 80, 40, 0.08)";
  for (let i = 0; i < 600; i++) {
    ctx.fillRect(Math.random() * 256, Math.random() * 1024, 3, 6);
  }

  // White crease markings
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 5;

  // Popping & bowling creases at both ends
  [75, 130, 894, 949].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(242, y);
    ctx.stroke();
  });

  // Return creases & wide lines
  [36, 220].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 45);
    ctx.lineTo(x, 155);
    ctx.moveTo(x, 869);
    ctx.lineTo(x, 979);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrowdTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#0b1623";
  ctx.fillRect(0, 0, 1024, 256);

  const palette = ["#f59e0b", "#38bdf8", "#ef4444", "#10b981", "#e2e8f0", "#a855f7"];
  for (let row = 10; row < 248; row += 12) {
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fillRect(0, row + 6, 1024, 2);
    for (let col = 4; col < 1024; col += 8) {
      if (Math.random() > 0.22) {
        ctx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
        ctx.globalAlpha = 0.45 + Math.random() * 0.45;
        ctx.fillRect(col, row, 4, 5);
      }
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLedRibbonTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, "#042f2e");
  grad.addColorStop(0.5, "#0c4a6e");
  grad.addColorStop(1, "#451a03");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 64);

  ctx.fillStyle = "#fbbf24";
  ctx.font = "bold 24px sans-serif";
  ctx.textBaseline = "middle";
  const text = "IPL ANALYTICS   •   3D WAGON WHEEL   •   LIVE TELEMETRY   •   ";
  ctx.fillText(text + text, 16, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Stadium3D {
  constructor(containerEl, tooltipEl, onSelectShot) {
    this.container = containerEl;
    this.tooltipEl = tooltipEl;
    this.onSelectShot = onSelectShot;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03070c);
    this.scene.fog = new THREE.FogExp2(0x03070c, 0.0022);

    const width = containerEl.clientWidth || 800;
    const height = containerEl.clientHeight || 520;

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 650);
    this.camera.position.set(0, 56, 118);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    containerEl.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minDistance = 26;
    this.controls.maxDistance = 220;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.55;

    this.shotsGroup = new THREE.Group();
    this.scene.add(this.shotsGroup);

    this.animatedBalls = [];
    this.pickableMeshes = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.animProgress = 1;
    this.ledTex = null;

    this._buildLights();
    this._buildStadium();
    this._bindEvents();
    this._animate();
  }

  _buildLights() {
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.85);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 1.15);
    sun.position.set(45, 105, 55);
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x38bdf8, 0.45);
    fill.position.set(-65, 45, -65);
    this.scene.add(fill);
  }

  _buildStadium() {
    // Textured emerald outfield
    const turfGeo = new THREE.CircleGeometry(94, 80);
    const turfMat = new THREE.MeshStandardMaterial({
      map: createTurfTexture(),
      roughness: 0.88,
      metalness: 0.04,
    });
    const turf = new THREE.Mesh(turfGeo, turfMat);
    turf.rotation.x = -Math.PI / 2;
    this.scene.add(turf);

    // Boundary rope (75m)
    const boundaryGeo = new THREE.TorusGeometry(75, 0.45, 12, 100);
    const boundaryMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      roughness: 0.35,
    });
    const boundary = new THREE.Mesh(boundaryGeo, boundaryMat);
    boundary.rotation.x = Math.PI / 2;
    boundary.position.y = 0.32;
    this.scene.add(boundary);

    // 22-yard textured cricket pitch
    const pitchGeo = new THREE.PlaneGeometry(3.6, 21.5);
    const pitchMat = new THREE.MeshStandardMaterial({
      map: createPitchTexture(),
      roughness: 0.82,
    });
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.06;
    this.scene.add(pitch);

    // Stumps + Bails at both ends
    const stumpMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 });
    [-9.5, 9.5].forEach((zPos) => {
      for (let s = -0.26; s <= 0.26; s += 0.26) {
        const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), stumpMat);
        stump.position.set(s, 0.48, zPos);
        this.scene.add(stump);
      }
      const bail = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), stumpMat);
      bail.position.set(0, 0.94, zPos);
      this.scene.add(bail);
    });

    // LED Perimeter Advertising Ring
    this.ledTex = createLedRibbonTexture();
    const ledGeo = new THREE.CylinderGeometry(86, 86, 2.4, 80, 1, true);
    const ledMat = new THREE.MeshBasicMaterial({ map: this.ledTex, side: THREE.DoubleSide });
    const ledRing = new THREE.Mesh(ledGeo, ledMat);
    ledRing.position.y = 1.2;
    this.scene.add(ledRing);

    // Stepped Crowd Stands (Lower + Upper Bowl)
    const crowdTex = createCrowdTexture();
    const lowerStand = new THREE.Mesh(
      new THREE.CylinderGeometry(102, 87, 13, 80, 1, true),
      new THREE.MeshStandardMaterial({ map: crowdTex, side: THREE.DoubleSide, roughness: 0.85 })
    );
    lowerStand.position.y = 8.8;
    this.scene.add(lowerStand);

    const upperStand = new THREE.Mesh(
      new THREE.CylinderGeometry(116, 103, 12, 80, 1, true),
      new THREE.MeshStandardMaterial({ map: crowdTex, side: THREE.DoubleSide, roughness: 0.8 })
    );
    upperStand.position.y = 21.5;
    this.scene.add(upperStand);

    // Cantilevered Stadium Roof Canopy
    const roof = new THREE.Mesh(
      new THREE.RingGeometry(96, 118, 80),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        side: THREE.DoubleSide,
        metalness: 0.4,
        roughness: 0.5,
      })
    );
    roof.rotation.x = -Math.PI / 2;
    roof.position.y = 27.6;
    this.scene.add(roof);

    // 4 Floodlight Towers with Glowing Light Cones
    const towerAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    towerAngles.forEach((ang) => {
      const tx = Math.cos(ang) * 118;
      const tz = Math.sin(ang) * 118;

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 1.6, 52, 10),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 })
      );
      pole.position.set(tx, 26, tz);
      this.scene.add(pole);

      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(9.5, 5.2, 1.2),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      );
      panel.position.set(tx, 52, tz);
      panel.lookAt(0, 0, 0);
      this.scene.add(panel);

      // Subtle volumetric beam cone
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(28, 60, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.035,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      cone.position.set(tx * 0.72, 30, tz * 0.72);
      cone.lookAt(0, 0, 0);
      cone.rotateX(Math.PI / 2);
      this.scene.add(cone);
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

      const end = new THREE.Vector3(shot.end_x, 0.35, shot.end_z);
      const mid = new THREE.Vector3(
        (origin.x + end.x) * 0.5,
        shot.peak_y,
        (origin.z + end.z) * 0.5
      );

      // 3D Parabolic Arc
      const curve = new THREE.QuadraticBezierCurve3(origin, mid, end);
      const arcMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 26, shot.runs === 6 ? 0.32 : 0.19, 6, false),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: shot.runs === 6 ? 0.92 : 0.72,
        })
      );
      arcMesh.userData = { shot };
      this.shotsGroup.add(arcMesh);
      this.pickableMeshes.push(arcMesh);

      // Ground projection line on turf
      const groundPoints = [new THREE.Vector3(0, 0.1, 9.2), new THREE.Vector3(shot.end_x, 0.1, shot.end_z)];
      const groundLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(groundPoints),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.22 })
      );
      this.shotsGroup.add(groundLine);

      // Landing ring + sphere marker
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(shot.runs === 6 ? 0.7 : 0.45, 10, 10),
        new THREE.MeshBasicMaterial({ color })
      );
      marker.position.copy(end);
      marker.userData = { shot };
      this.shotsGroup.add(marker);
      this.pickableMeshes.push(marker);

      if (this.animatedBalls.length < 45) {
        const ball = new THREE.Mesh(
          new THREE.SphereGeometry(0.58, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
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
      this.camera.position.set(0, 152, 16);
      this.controls.target.set(0, 0, 0);
    } else if (preset === "bowler") {
      this.camera.position.set(0, 14, -46);
      this.controls.target.set(0, 3, 10);
    } else {
      this.camera.position.set(0, 56, 118);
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
        this.tooltipEl.replaceChildren();
        const strong = document.createElement("strong");
        strong.textContent = `${shot.batter} (${shot.team})`;
        const br1 = document.createElement("br");
        const line2 = document.createElement("span");
        line2.textContent = `vs ${shot.bowler} · Over ${shot.over}.${shot.ball}`;
        const br2 = document.createElement("br");
        const line3 = document.createElement("b");
        line3.textContent = `${label} · ${shot.distance_m}m (${shot.phase})`;
        this.tooltipEl.append(strong, br1, line2, br2, line3);
        this.tooltipEl.style.left = `${event.clientX - rect.left + 12}px`;
        this.tooltipEl.style.top = `${event.clientY - rect.top - 12}px`;
        this.tooltipEl.classList.remove("hidden");
      } else {
        dom.style.cursor = "grab";
        this.tooltipEl.classList.add("hidden");
      }
    });

    dom.addEventListener("pointerleave", () => {
      this.tooltipEl.classList.add("hidden");
    });

    dom.addEventListener("pointerdown", (e) => {
      this._downPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener("pointerup", (e) => {
      if (!this._downPos) return;
      const dist = Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y);
      this._downPos = null;
      if (dist >= 6) return;

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickableMeshes, false);
      if (hits.length > 0 && this.onSelectShot) {
        this._selectedIdx = this.pickableMeshes.indexOf(hits[0].object);
        this.onSelectShot(hits[0].object.userData.shot);
      }
    });

    this.container.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        this.stepShot(1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        this.stepShot(-1);
      }
    });

    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(width, height);
          }
        }
      });
      this._resizeObserver.observe(this.container);
    }
  }

  stepShot(delta) {
    if (!this.pickableMeshes.length) return;
    if (typeof this._selectedIdx !== "number" || this._selectedIdx < 0) {
      this._selectedIdx = delta >= 0 ? 0 : this.pickableMeshes.length - 1;
    } else {
      this._selectedIdx = (this._selectedIdx + delta + this.pickableMeshes.length) % this.pickableMeshes.length;
    }
    const mesh = this.pickableMeshes[this._selectedIdx];
    if (mesh?.userData?.shot && this.onSelectShot) {
      this.onSelectShot(mesh.userData.shot);
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    if (this.ledTex) {
      this.ledTex.offset.x += 0.0008;
    }

    if (this.animProgress < 1) {
      this.animProgress = Math.min(1, this.animProgress + 0.015);
      for (const item of this.animatedBalls) {
        item.mesh.position.copy(item.curve.getPointAt(this.animProgress));
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
