import * as THREE from '../../lib/three.module.min.js';

export class BrokeBuddyFace {
  constructor(canvas) {
    this.canvas = canvas;
    this.talking = false;
    this.mood = 'neutral'; // neutral | talking | angry | sad
    this.talkPhase = 0;
    this.blinkTimer = 0;
    this.isBlinking = false;

    this._init();
    this._animate();
  }

  _init() {
    this.scene = new THREE.Scene();
    this.scene.background = null;

    const w = this.canvas.clientWidth || 280;
    const h = this.canvas.clientHeight || 380;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    this.camera.position.set(0, 0.2, 3.2);
    this.camera.lookAt(0, 0.1, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
    });
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const ambient = new THREE.AmbientLight(0xffffff, 0.55);
    this.scene.add(ambient);

    const key = new THREE.DirectionalLight(0xfff0dd, 1.1);
    key.position.set(2, 3, 4);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xf4a261, 0.6);
    rim.position.set(-3, 1, -2);
    this.scene.add(rim);

    this.group = new THREE.Group();
    this.scene.add(this.group);

    const headGeo = new THREE.SphereGeometry(1, 48, 48);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xf4a261,
      roughness: 0.45,
      metalness: 0.05,
      emissive: 0x221100,
      emissiveIntensity: 0.15,
    });
    this.head = new THREE.Mesh(headGeo, headMat);
    this.group.add(this.head);

    const eyeGeo = new THREE.SphereGeometry(0.13, 16, 16);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111118, roughness: 0.3 });
    const eyeWhiteGeo = new THREE.SphereGeometry(0.17, 16, 16);
    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.4 });

    this.eyeL = new THREE.Group();
    this.eyeR = new THREE.Group();
    this.eyeL.position.set(-0.35, 0.22, 0.82);
    this.eyeR.position.set(0.35, 0.22, 0.82);

    const whiteL = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
    const whiteR = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
    const pupilL = new THREE.Mesh(eyeGeo, eyeMat);
    const pupilR = new THREE.Mesh(eyeGeo, eyeMat);
    pupilL.position.z = 0.06;
    pupilR.position.z = 0.06;

    this.eyeL.add(whiteL, pupilL);
    this.eyeR.add(whiteR, pupilR);
    this.group.add(this.eyeL, this.eyeR);

    this.pupilL = pupilL;
    this.pupilR = pupilR;

    const browGeo = new THREE.BoxGeometry(0.28, 0.05, 0.05);
    const browMat = new THREE.MeshStandardMaterial({ color: 0x3d2010, roughness: 0.8 });
    this.browL = new THREE.Mesh(browGeo, browMat);
    this.browR = new THREE.Mesh(browGeo, browMat);
    this.browL.position.set(-0.35, 0.48, 0.85);
    this.browR.position.set(0.35, 0.48, 0.85);
    this.browL.rotation.z = 0.15;
    this.browR.rotation.z = -0.15;
    this.group.add(this.browL, this.browR);

    this.mouth = new THREE.Group();
    this.mouth.position.set(0, -0.28, 0.88);

    const mouthOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.04, 8, 24, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x5c2010, roughness: 0.5 })
    );
    mouthOuter.rotation.x = Math.PI;
    mouthOuter.rotation.z = Math.PI;
    this.mouthMesh = mouthOuter;
    this.mouth.add(mouthOuter);
    this.group.add(this.mouth);

    this.baseMouthScale = { x: 1, y: 1, z: 1 };

    window.addEventListener('resize', () => this._onResize());
  }

  _onResize() {
    const w = this.canvas.clientWidth || 280;
    const h = this.canvas.clientHeight || 380;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setMood(mood) {
    this.mood = mood;
    if (mood === 'angry') {
      this.head.material.color.setHex(0xe63946);
      this.head.material.emissive.setHex(0x330008);
      this.browL.rotation.z = 0.55;
      this.browR.rotation.z = -0.55;
      this.browL.position.y = 0.52;
      this.browR.position.y = 0.52;
    } else if (mood === 'sad') {
      this.head.material.color.setHex(0xc1121f);
      this.head.material.emissive.setHex(0x220004);
    } else if (mood === 'happy') {
      this.head.material.color.setHex(0x4ade80);
      this.head.material.emissive.setHex(0x0a3018);
      this.browL.rotation.z = -0.1;
      this.browR.rotation.z = 0.1;
      this.browL.position.y = 0.46;
      this.browR.position.y = 0.46;
    } else {
      this.head.material.color.setHex(0xf4a261);
      this.head.material.emissive.setHex(0x221100);
      this.browL.rotation.z = 0.15;
      this.browR.rotation.z = -0.15;
      this.browL.position.y = 0.48;
      this.browR.position.y = 0.48;
    }
  }

  setTalking(active) {
    this.talking = active;
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    const t = performance.now() * 0.001;
    this.talkPhase = t;

    this.blinkTimer += 0.016;
    if (this.blinkTimer > 3 + Math.random() * 2) {
      this.isBlinking = true;
      this.blinkTimer = 0;
    }
    if (this.isBlinking) {
      const blinkScale = Math.max(0.05, 1 - Math.sin(t * 20) * 0.5);
      this.eyeL.scale.y = blinkScale;
      this.eyeR.scale.y = blinkScale;
      if (blinkScale > 0.95) this.isBlinking = false;
    } else {
      this.eyeL.scale.y = 1;
      this.eyeR.scale.y = 1;
    }

    if (this.talking) {
      const jaw = 0.55 + Math.abs(Math.sin(t * 14)) * 0.45;
      this.mouth.scale.y = jaw;
      this.mouth.scale.x = 0.9 + Math.sin(t * 7) * 0.08;
      this.head.rotation.y = Math.sin(t * 2.5) * 0.08;
      this.head.rotation.x = Math.sin(t * 1.8) * 0.04;
      this.group.position.y = Math.sin(t * 3) * 0.03;
    } else if (this.mood === 'angry') {
      this.mouth.scale.y = 0.3;
      this.head.rotation.y = Math.sin(t * 4) * 0.05;
      this.group.position.y = Math.sin(t * 6) * 0.02;
    } else if (this.mood === 'happy') {
      this.mouth.scale.y = 1.1 + Math.sin(t * 3) * 0.08;
      this.mouth.scale.x = 1.15;
      this.head.rotation.y = Math.sin(t * 1.5) * 0.06;
      this.group.position.y = Math.sin(t * 2.5) * 0.025;
    } else {
      this.mouth.scale.y = THREE.MathUtils.lerp(this.mouth.scale.y, 0.7, 0.08);
      this.mouth.scale.x = THREE.MathUtils.lerp(this.mouth.scale.x, 1, 0.08);
      this.head.rotation.y = Math.sin(t * 0.8) * 0.04;
      this.group.position.y = Math.sin(t * 1.2) * 0.015;
    }

    this.pupilL.position.x = Math.sin(t * 0.5) * 0.02;
    this.pupilR.position.x = Math.sin(t * 0.5) * 0.02;

    this.renderer.render(this.scene, this.camera);
  }
}
