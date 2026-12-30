/* Raw GLB render probe: draw the untouched gltf.scene next to the converted geometry. */
const { chromium: pw } = require('playwright-core');
const spartacus = require('@sparticuz/chromium').default;
(async () => {
  const exe = await spartacus.executablePath();
  const browser = await pw.launch({ executablePath: exe, args: spartacus.args, headless: true, timeout: 60000 });
  const page = await (await browser.newContext({ viewport: { width: 900, height: 560 } })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:4173/#debug', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('!!window.game', null, { timeout: 120000, polling: 500 });
  const stats = await page.evaluate(async () => {
    const THREE = window.THREE;
    const mod = await import('/src/game/cars/glb.ts');
    // fetch + parse the sedan directly
    const res = await fetch('/src/assets/cars/silver-sedan-car.glb');
    const buf = await res.arrayBuffer();
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().parseAsync(buf, '');
    let mesh = null;
    gltf.scene.traverse((o) => { if (!mesh && o.isMesh) mesh = o; });
    const g = mesh.geometry;
    const uv = g.getAttribute('uv'), pos = g.getAttribute('position');
    let uvMin = [9, 9], uvMax = [-9, -9];
    for (let i = 0; i < uv.count; i++) {
      uvMin[0] = Math.min(uvMin[0], uv.getX(i)); uvMin[1] = Math.min(uvMin[1], uv.getY(i));
      uvMax[0] = Math.max(uvMax[0], uv.getX(i)); uvMax[1] = Math.max(uvMax[1], uv.getY(i));
    }
    const tex = mesh.material.map;
    // render both variants into a small scene using the game renderer
    const r = window.game.r;
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0x223344);
    const cam = new THREE.PerspectiveCamera(35, 1.6, 0.1, 50); cam.position.set(0, 1.2, 5.2); cam.lookAt(0, 0.6, 0);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2));
    const dir = new THREE.DirectionalLight(0xffffff, 2.5); dir.position.set(3, 6, 4); sc.add(dir);
    const raw = mesh.clone(); raw.material = new THREE.MeshStandardMaterial({ map: tex }); sc.add(raw);
    const conv = new THREE.Mesh(mod.TEX.samand.geo, new THREE.MeshStandardMaterial({ map: mod.TEX.samand.map }));
    conv.position.x = 2.6; sc.add(conv);
    r.render(sc, cam);
    await new Promise((res) => setTimeout(res, 400));
    r.render(sc, cam);
    document.title = 'probed';
    return {
      uvMin, uvMax, uvCount: uv.count, posCount: pos.count,
      flipY: tex.flipY, texSize: [tex.image.width, tex.image.height],
      convBB: (() => { const bb = mod.TEX.samand.geo.boundingBox || {}; return [bb.min && bb.min.x, bb.max && bb.max.x]; })(),
    };
  });
  console.log('STATS', JSON.stringify(stats));
  await page.screenshot({ path: 'test/shots3/raw-probe.png', timeout: 30000 }).catch((e) => console.log('shot fail', e.message));
  await browser.close();
  console.log('DONE');
})().catch((e) => { console.error('CRASH', e); process.exit(1); });
