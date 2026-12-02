// Plays the game's loading-scene Spine idles (SD character and fire spirit) over the hero images of /jp/.
// The <img> elements stay in the layout as anchors and fallbacks: each skeleton is fitted to its image box
// (rect = the opaque bounds of the artist's PSD composite in skeleton units, the same crop as the images),
// and the images are hidden only after the first frame is drawn. No WebGL, a failed download or reduced
// motion leaves the static images. Skeletons: the game's LoadingCharacter / LoadingFireSpirit .skel
// (Spine 4.3); atlases re-packed for the web at 0.5x / 0.35x; time scales as in LoadingScene.
(() => {
  "use strict";
  const stage = document.querySelector(".hero .spine-stage");
  if (!stage || !window.spine || !window.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const hero = stage.closest(".hero");
  const rigs = [
    { img: hero.querySelector(".char"), name: "character", rect: [-645, 0, 1265, 1920], timeScale: 1 },
    { img: hero.querySelector(".fire"), name: "fire", rect: [-657, 0, 1623, 1532], timeScale: 0.53333336 },
  ];
  if (rigs.some((r) => !r.img)) return;
  const PAD = 0.14; // room around the image boxes (hair sway, the spirit's hop), x the character box height
  const MAX_DPR = 2;

  let context, gl, renderer, assets;
  try {
    context = new spine.ManagedWebGLRenderingContext(stage, { alpha: true, premultipliedAlpha: true });
    gl = context.gl;
    if (!gl) return;
    renderer = new spine.SceneRenderer(stage, context);
    assets = new spine.AssetManager(context, "/assets/neko/spine/");
  } catch (e) {
    return;
  }
  for (const r of rigs) {
    assets.loadBinary(r.name + ".skel");
    assets.loadTextureAtlas(r.name + ".atlas");
  }

  // Image box from its CSS right/bottom/height and the crop's aspect (the width is 0 until the image loads).
  function box(r) {
    const b = r.img.getBoundingClientRect();
    const h = b.height, w = h * r.rect[2] / r.rect[3];
    return { left: b.right - w, right: b.right, top: b.bottom - h, bottom: b.bottom, height: h };
  }

  function layout() {
    const parent = stage.offsetParent || stage.parentElement;
    const p = parent.getBoundingClientRect();
    const boxes = rigs.map(box);
    const pad = boxes[0].height * PAD;
    const left = Math.min(...boxes.map((b) => b.left)) - pad, right = Math.max(...boxes.map((b) => b.right)) + pad;
    const top = Math.min(...boxes.map((b) => b.top)) - pad, bottom = Math.max(...boxes.map((b) => b.bottom)) + pad * 0.5;
    Object.assign(stage.style, { left: left - p.left + "px", top: top - p.top + "px", width: right - left + "px", height: bottom - top + "px" });
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const w = Math.max(1, Math.round((right - left) * dpr)), h = Math.max(1, Math.round((bottom - top) * dpr));
    if (stage.width !== w || stage.height !== h) { stage.width = w; stage.height = h; }
    const cam = renderer.camera;
    cam.setViewport(w, h);
    cam.position.x = w / 2;
    cam.position.y = h / 2;
    cam.update();
    gl.viewport(0, 0, w, h);
    rigs.forEach((r, i) => {
      const b = boxes[i], s = b.height * dpr / r.rect[3];
      r.skeleton.scaleX = r.skeleton.scaleY = s;
      r.skeleton.x = (b.left - left) * dpr - r.rect[0] * s;
      r.skeleton.y = (bottom - b.bottom) * dpr - r.rect[1] * s;
    });
  }

  let running = false, last = 0, shown = false;
  function frame(now) {
    if (!running) return;
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    try {
      for (const r of rigs) {
        r.state.update(dt);
        r.state.apply(r.skeleton);
        r.skeleton.update(dt);
        r.skeleton.updateWorldTransform(spine.Physics.update);
      }
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      renderer.begin();
      for (const r of rigs) renderer.drawSkeleton(r.skeleton);
      renderer.end();
    } catch (e) {
      // Back to the static images for good.
      running = false;
      stage.style.display = "none";
      hero.classList.remove("spine-on");
      return;
    }
    if (!shown) { shown = true; hero.classList.add("spine-on"); }
    requestAnimationFrame(frame);
  }
  function setRunning(on) {
    if (on === running || stage.style.display === "none") return;
    running = on;
    last = 0;
    if (on) requestAnimationFrame(frame);
  }

  assets.loadAll().then(() => {
    for (const r of rigs) {
      const atlas = assets.require(r.name + ".atlas");
      const data = new spine.SkeletonBinary(new spine.AtlasAttachmentLoader(atlas)).readSkeletonData(assets.require(r.name + ".skel"));
      r.skeleton = new spine.Skeleton(data);
      r.state = new spine.AnimationState(new spine.AnimationStateData(data));
      r.state.timeScale = r.timeScale;
      r.state.setAnimation(0, "대기", true);
    }
    layout();
    if (window.ResizeObserver) new ResizeObserver(layout).observe(hero);
    else window.addEventListener("resize", layout);
    if (window.IntersectionObserver) new IntersectionObserver((e) => setRunning(e[e.length - 1].isIntersecting)).observe(hero);
    else setRunning(true);
  }).catch(() => {});
})();
