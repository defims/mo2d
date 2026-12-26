// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Milestone M3 Acceptance & Upgrade Regression Gate (Node.js / TypeScript, RFC-003).
 *
 * Verifies:
 * 1. All 7 standard `Matter` module evaluators & `Visualizable` 2D control-line projections.
 * 2. All 8 canonical `@std/*` starter `EncapsulatedAsset` presets & exact RFC-003 §5 port tables.
 * 3. `Driver` private-rig isolation (`driver_preserves_private_rig`) + live M2 CPU rendering.
 * 4. Automated `worldUpgrade_preserves_driver_script` regression across all 8 `@std/*` assets
 *    (v1 -> v2 artwork overhaul preserving identical Driver script execution & `portValues`).
 */

import assert from 'node:assert/strict';

import {
  applyAssetOp,
  applyAssetScript,
  createAllStarterAssets,
  createPosWeight,
  createRenderOptsV9,
  createStarterAsset,
  evalFrameSelectorCollapse,
  evalParticlesSeeded,
  evalSkeletonPose,
  evalSphereCarrierFusion,
  evalSphereCarrierFusionF64,
  evalSphereDualHeadPose,
  evalSphereDualSelector,
  evalSphereRigAnchors,
  evalStage3DProjection,
  estZOrtho,
  rotXYOrtho,
  evalTimelineO1,
  evaluateWorldWithPorts,
  frameSelectorEntryLens,
  generateProceduralBitmap,
  materializeStarterWorld,
  PhysicsCheckpointCache,
  PhysicsRibbonState,
  projectMatterVisuals,
  renderWorldCpu,
  sphereRigSimplexWeights,
  stageAndSphereCamPosLens,
  STD_STARTER_IDS,
  TICKS_PER_SECOND,
  upgradeMaterializedWorldV2,
  upgradeStarterAssetV2,
  validateWorldWellFormed,
  type ActionTimelineMatter,
  type AssetOp,
  type BitmapMatter,
  type FrameSelectorMatter,
  type ParticleMatter,
  type SkeletonMatter,
  type StageAndSphereRig,
  type TimelineMatter,
} from '../packages/mo2d-ts/src/index.ts';

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log('=== mo2d v9.0 Milestone M3 Gate: Standard Matter Library & 8 @std/* Starter Assets ===');

test('M3.1 SphereRigMatter corner anchor_reproduction_exact via SimplexWeights', () => {
  const ax = [-800, 800, -600, 600] as const;
  const ay = [-700, -500, 700, 900] as const;
  assert.deepEqual(evalSphereRigAnchors(-1000, -1000, ax, ay), [-800, -700]);
  assert.deepEqual(evalSphereRigAnchors(1000, -1000, ax, ay), [800, -500]);
  assert.deepEqual(evalSphereRigAnchors(-1000, 1000, ax, ay), [-600, 700]);
  assert.deepEqual(evalSphereRigAnchors(1000, 1000, ax, ay), [600, 900]);
});

test('M3.2 SkeletonMatter analytic 2-bone IK + heteromorphic Fin(3) one-hot simplex', () => {
  const skel: SkeletonMatter = {
    kind: 'skeleton',
    id: 20,
    numVariants: 3,
    activeVariant: 2,
    jointAngles: [0, 0],
    boneRadii: [200, 160],
    bendSigns: [true, false],
  };
  const pose = evalSkeletonPose(skel, [0, 0], [80, 70], [110, 20]);
  assert.equal(pose.activeVariant, 2);
  assert.deepEqual(pose.variantSimplex.weights, [0, 0, 1000]);
  assert.equal(pose.joints.length, 3);
});

test('M3.3 Stage3DMatter ComposedLens GetPut/PutGet/PutPut + PosWeight near-plane guard', () => {
  const pair: StageAndSphereRig = {
    stage: {
      kind: 'stage3D',
      id: 30,
      camX: 100,
      camY: -50,
      camZ: 900,
      camYaw: 0,
      camPitch: 0,
      focusDist: 750,
      zNear: 10,
    },
    rig: {
      kind: 'sphereRig',
      id: 31,
      yaw: 100,
      pitch: -50,
      roll: 0,
      anchorCount: 4,
      blendMode: { kind: 'isomorphic', weights: sphereRigSimplexWeights(100, -50) },
    },
  };
  assert.deepEqual(stageAndSphereCamPosLens.put(pair, stageAndSphereCamPosLens.get(pair)), pair);
  const moved = stageAndSphereCamPosLens.put(pair, [220, -120, 1100]);
  assert.deepEqual(stageAndSphereCamPosLens.get(moved), [220, -120, 1100]);
  assert.deepEqual(
    stageAndSphereCamPosLens.put(moved, [-40, 30, 820]),
    stageAndSphereCamPosLens.put(pair, [-40, 30, 820]),
  );

  const proj = evalStage3DProjection(moved.stage, 400, [120, -40], createPosWeight(2.0), 600);
  assert.ok(proj.projectedWeight.value > 0);
  assert.throws(() => evalStage3DProjection(moved.stage, 10, [0, 0], createPosWeight(1.0), 600));
});

test('M3.4 Timeline O(1) scrub + Seeded Particles outside opLog + Procedural Bitmap', () => {
  const tl: TimelineMatter = {
    kind: 'timeline',
    id: 40,
    cursorTick: Math.trunc(TICKS_PER_SECOND / 2),
    durationTicks: TICKS_PER_SECOND,
    looping: true,
  };
  const ev = evalTimelineO1(tl, 1);
  assert.ok(Math.abs(ev.normalizedPhase - 0.5) < 1e-12);

  const pm: ParticleMatter = { kind: 'particle', id: 60, seed: 42, capacity: 32, rate: 500 };
  const s1 = evalParticlesSeeded(pm, [0, 0], 120, 15);
  const s2 = evalParticlesSeeded(pm, [0, 0], 120, 15);
  assert.deepEqual(s1, s2);
  assert.equal(s1.length, 16);

  const bm: BitmapMatter = { kind: 'bitmap', id: 50, blobRef: 'blobs/test.rgba', width: 16, height: 16 };
  const tex = generateProceduralBitmap(bm);
  assert.equal(tex.rgba.length, 16 * 16 * 4);
});

test('M3.5 Decoupled stateful PhysicsStep Verlet ribbon & checkpoint cache exact replay', () => {
  const init = new PhysicsRibbonState([0, 0], 6, 120);
  const full = init.clone();
  const cache = new PhysicsCheckpointCache();
  for (let t = 1; t <= 25; t++) {
    full.step([0, 0], [180, -20], 0.88);
    if (t === 10) cache.bake(full);
  }
  const replayed = cache.replayTo(init, 25, [0, 0], [180, -20], 0.88);
  assert.equal(replayed.tick, full.tick);
  assert.deepEqual(replayed.positions, full.positions);
  assert.deepEqual(replayed.prevPositions, full.prevPositions);
});

test('M3.6 All 8 canonical @std/* starter assets match RFC-003 §5 port tables & render cleanly', () => {
  const expectedPorts: Record<string, readonly string[]> = {
    '@std/portrait_diffusion_canvas': ['shading.softness', 'shadow.opacity'],
    '@std/avatar_sphere_head': ['head.yaw', 'head.pitch', 'head.roll', 'mouth.open', 'blink.left', 'blink.right'],
    '@std/character_multiskeleton': ['arm.ik_x', 'arm.ik_y', 'body.pose_variant'],
    '@std/stage3d_parallax_camera': ['cam.x', 'cam.y', 'cam.z', 'cam.fov', 'cam.focus_dist'],
    '@std/timeline_clip_rig': ['timeline.tick', 'clip.active', 'selector.weight'],
    '@std/bitmap_warp_card': ['warp.bend', 'warp.twist', 'opacity'],
    '@std/particle_fx_emitter': ['emit.rate', 'emit.angle', 'emit.seed'],
    '@std/hair_ribbon_physics': ['wind.x', 'wind.y', 'sim.damping', 'sim.bake_checkpoint'],
  };

  const assets = createAllStarterAssets();
  assert.equal(assets.length, 8);

  for (const id of STD_STARTER_IDS) {
    const asset = createStarterAsset(id);
    assert.deepEqual(
      asset.publicPorts.map((p) => p.name),
      expectedPorts[id],
      `port signature mismatch on ${id}`,
    );
    const world = materializeStarterWorld(id);
    validateWorldWellFormed(world);

    // Every Matter must project pure 2D Visualizable guide lines
    for (const m of world.matters) {
      const guides = projectMatterVisuals(m, world.portValues, 10);
      assert.ok(guides.length > 0, `Matter ${m.kind} in ${id} must project 2D control lines`);
    }

    // Pure port-driven evaluation + M2 deterministic CPU render
    const view = evaluateWorldWithPorts(world, id, 12);
    const opts = createRenderOptsV9(64, 64, {
      originX: -32 / 24,
      originY: -32 / 24,
      pxPerUnit: 24,
      rUnitPx: 2,
      background: [12 / 255, 17 / 255, 27 / 255, 1],
      extraHandles: view.svfHandles,
      textures: view.textures,
    });
    const img = renderWorldCpu(view.renderWorld, opts);
    assert.equal(img.px.length, 64 * 64 * 4);
    assert.equal(world.opLog.length, 0, `evaluating ${id} must never pollute opLog`);
  }
});

test('M3.7 Automated worldUpgrade_preserves_driver_script across all 8 @std/* assets (v1 -> v2)', () => {
  for (const id of STD_STARTER_IDS) {
    const assetV1 = createStarterAsset(id);

    // Driver cannot mutate private geometry (`driver_preserves_private_rig`)
    const blocked = applyAssetOp('driver', assetV1, {
      kind: 'editPrivateVertex',
      vertexId: 1,
      delta: { dx: 45, dy: -20, drho: 0 },
      prevOnly: false,
    });
    assert.equal(blocked, null, `Driver must be blocked from private edit on ${id}`);

    // Build deterministic Driver script exercising every public port
    const script: AssetOp[] = assetV1.publicPorts.map((p) => ({
      kind: 'drivePort',
      portId: p.portId,
      val: p.domain.kind === 'discreteFin' ? p.domain.count - 1 : Math.trunc((p.minVal + p.maxVal) / 2),
    }));

    // Builder v1 -> v2 artwork overhaul (atomic seam split + vertex 99)
    const assetV2 = upgradeStarterAssetV2(assetV1);
    assert.ok(
      assetV2.privateComplex.vertices.length > assetV1.privateComplex.vertices.length,
      `v2 overhaul must enrich geometry on ${id}`,
    );
    assert.deepEqual(assetV2.publicPorts, assetV1.publicPorts);

    const outV1 = applyAssetScript('driver', assetV1, script);
    const outV2 = applyAssetScript('driver', assetV2, script);
    assert.ok(outV1 && outV2, `Driver script must succeed identically on v1 & v2 of ${id}`);
    assert.deepEqual(outV2.portValues, outV1.portValues);

    // Materialized world upgrade must also preserve WorldWellFormed & publicPorts
    const worldV1 = materializeStarterWorld(id);
    const worldV2 = upgradeMaterializedWorldV2(worldV1);
    validateWorldWellFormed(worldV2);
    assert.deepEqual(worldV2.publicPorts, worldV1.publicPorts);
    assert.ok(worldV2.complex.vertices.length > worldV1.complex.vertices.length);
  }
});

test('M3.8 v9.1 Dual-Selector 180° Head Turn (@std/avatar_sphere_head) & Multiverse (@std/timeline_clip_rig)', () => {
  // 1. @std/avatar_sphere_head uses SphereRig + H/V ActionTimelines contained inside ONE FrameSelector (zero dummy bones!)
  const headWorld = materializeStarterWorld('@std/avatar_sphere_head');
  assert.equal(headWorld.matters.filter((m) => m.kind === 'skeleton').length, 0);
  assert.equal(headWorld.matters.filter((m) => m.kind === 'actionTimeline').length, 2);
  const headSelectors = headWorld.matters.filter((m) => m.kind === 'frameSelector');
  assert.equal(headSelectors.length, 1);
  assert.equal(headSelectors[0].kind === 'frameSelector' ? headSelectors[0].entries?.length : 0, 2);

  const headView = evaluateWorldWithPorts(headWorld, '@std/avatar_sphere_head', 0);
  const headSlots = headView.guideLines.filter((g) => g.tag === 'frameSelector.slot');
  assert.equal(headSlots.length, 2);
  assert.equal(headView.guideLines.some((g) => g.tag.startsWith('actionTimeline.')), false);
  for (const s of headSlots) {
    assert.ok(s.slotMeta);
    assert.equal(s.slotMeta.selectorId, 13);
  }
  assert.deepEqual(
    headSlots.map((s) => s.slotMeta?.timelineId),
    [11, 12],
  );
  // Loomis 3D SO(3) sphere projection (front/back hemisphere arcs + gaze normal) & articulated head geometry
  assert.ok(headWorld.complex.vertices.length >= 30, 'avatar_sphere_head should be a full Loomis 2D head');
  assert.ok(headWorld.complex.faces.length >= 9, 'avatar_sphere_head should include cranium, neck, ears, hair, eyes, mouth');
  assert.ok(headView.guideLines.some((g) => g.tag === 'sphere.rim'));
  assert.ok(headView.guideLines.some((g) => g.tag === 'sphere.meridian'));
  assert.ok(headView.guideLines.some((g) => g.tag === 'sphere.equator'));
  assert.ok(headView.guideLines.some((g) => g.tag === 'sphere.grid'));
  assert.ok(headView.guideLines.some((g) => g.tag === 'sphere.normal'));
  // Turning right brings left ear (node 2) in front of cranium outline (node 6) and tucks right ear (node 3) behind
  const turnRightView = evaluateWorldWithPorts(
    { ...headWorld, portValues: { ...headWorld.portValues, 1: 620, 2: 0 } },
    '@std/avatar_sphere_head',
    0,
  );
  const orderRight = turnRightView.renderWorld.scene.children.map((c) => c.id);
  assert.ok(orderRight.indexOf(3) < orderRight.indexOf(4), 'far ear (right) must tuck behind cranium when turning right');
  assert.ok(orderRight.indexOf(2) > orderRight.indexOf(6), 'near ear (left) must sort in front of cranium when turning right');

  // Dual-selector math: rest pose exact, equator pure H, pole cos(±90°)=0 suppresses H
  const restPose = evalSphereDualHeadPose(0, 0, [10, 20], [0, 0], [0, 0], [50, 50]);
  assert.equal(restPose.x, 10);
  assert.equal(restPose.y, 20);
  const polePose = evalSphereDualHeadPose(1000, 1000, [0, 0], [300, 0], [0, -200], [25, -15]);
  assert.equal(polePose.selectors.weightH, 0);
  assert.equal(polePose.x, 25);
  assert.equal(polePose.y, -215);

  // 2. @std/timeline_clip_rig models Main Timeline (isMainDefault=true) + forked child actions inside ONE FrameSelector
  const tlWorld = materializeStarterWorld('@std/timeline_clip_rig');
  const mainTls = tlWorld.matters.filter((m) => m.kind === 'actionTimeline' && m.isMainDefault);
  assert.equal(mainTls.length, 1);
  const clipSel = tlWorld.matters.find((m) => m.kind === 'frameSelector');
  assert.ok(clipSel && clipSel.kind === 'frameSelector' && clipSel.entries?.length === 3);
  const tlViewZero = evaluateWorldWithPorts(
    { ...tlWorld, portValues: { ...tlWorld.portValues, 3: 0 } },
    '@std/timeline_clip_rig',
    0,
  );
  // Zero selector.weight reproduces exact Frame 0 vertices
  assert.deepEqual(tlViewZero.renderWorld.complex.vertices, tlWorld.complex.vertices);

  // Pure Reference Slot projection: no duplicate actionTimeline.* or timeline-playhead handle,
  // active slot solid & inactive dashed, left-end action labels with clickable selectPort,
  // and slotMeta carrying single-truth slot weight.
  const expectedLabels = ['Main', 'Wave', 'Jump'] as const;
  for (const [clipIdx, expectedY] of [[0, 800], [1, 856], [2, 912]] as const) {
    const view = evaluateWorldWithPorts(
      { ...tlWorld, portValues: { ...tlWorld.portValues, 2: clipIdx, 3: 650 } },
      '@std/timeline_clip_rig',
      0,
    );
    assert.equal(view.guideLines.some((g) => g.tag === 'frameSelector.rail'), false);
    assert.equal(view.guideLines.some((g) => g.tag.startsWith('actionTimeline.')), false);
    const slots = view.guideLines.filter((g) => g.tag === 'frameSelector.slot');
    assert.equal(slots.length, 3);
    assert.deepEqual(slots.map((g) => g.label), expectedLabels);
    assert.deepEqual(
      slots.map((g) => g.selectPort),
      [
        { portId: 2, value: 0 },
        { portId: 2, value: 1 },
        { portId: 2, value: 2 },
      ],
    );
    assert.equal(slots.filter((g) => !g.dashed).length, 1);
    assert.equal(slots.filter((g) => g.dashed).length, 2);
    for (const r of slots) {
      assert.ok(r.keyframes && r.keyframes.length >= 3 && r.keyframes[0] === 0);
      assert.ok(r.filmstrip && r.filmstrip.scrubPort === 1 && r.filmstrip.selectorId === 43);
      assert.ok(r.slotMeta && r.slotMeta.selectorId === 43);
      assert.deepEqual(r.selectorGroup, { id: 43, name: 'selector.clip' });
    }
    const activeSlot = slots.find((g) => !g.dashed);
    assert.equal(activeSlot?.pts[0][1], expectedY);
    assert.equal(activeSlot?.slotMeta?.weight, 650);
    assert.equal(view.lensHandles.some((h) => h.id === 'timeline-playhead'), false);
  }

  // 3. Articulated @std/timeline_clip_rig semantics: Δ(0)=0, sparse Wave, stack order, & airborne shadow
  const withEntries = (
    entries: readonly {
      timelineId: number;
      frameTick: number;
      weight: number;
      blendMode?: 'relative' | 'absolute';
    }[],
  ) => ({
    ...tlWorld,
    matters: tlWorld.matters.map((m) =>
      m.kind === 'frameSelector'
        ? {
            ...m,
            targetTimeline: entries[0].timelineId,
            frameTick: entries[0].frameTick,
            weight: entries[0].weight,
            entries: entries.map((e) => ({
              timelineId: e.timelineId,
              frameTick: e.frameTick,
              weight: e.weight,
              minTick: 0,
              maxTick: 1000,
              blendMode: e.blendMode,
            })),
          }
        : m,
    ),
  });
  const byIds = (verts: readonly { id: number; x: number; y: number }[], minId: number, maxId: number) =>
    verts.filter((v) => v.id >= minId && v.id <= maxId).map((v) => [v.x, v.y]);

  // 3a. Strict Δ(0) = 0 across Main(40), Wave(41), Jump(42)
  for (const clipIdx of [0, 1, 2]) {
    const atZero = evaluateWorldWithPorts(
      { ...tlWorld, portValues: { 1: 0, 2: clipIdx, 3: 1000 } },
      '@std/timeline_clip_rig',
      0,
    );
    assert.deepEqual(atZero.renderWorld.complex.vertices, tlWorld.complex.vertices);
  }

  // 3b. Sparse Wave(=) over Main(+) preserves Main's walking legs identically while overriding right arm
  const mainOnly = evaluateWorldWithPorts(
    withEntries([
      { timelineId: 40, frameTick: 250, weight: 1000, blendMode: 'relative' },
      { timelineId: 41, frameTick: 250, weight: 0, blendMode: 'relative' },
      { timelineId: 42, frameTick: 0, weight: 0, blendMode: 'relative' },
    ]),
    '@std/timeline_clip_rig',
    0,
  );
  const mainPlusWaveAbs = evaluateWorldWithPorts(
    withEntries([
      { timelineId: 40, frameTick: 250, weight: 1000, blendMode: 'relative' },
      { timelineId: 41, frameTick: 250, weight: 1000, blendMode: 'absolute' },
      { timelineId: 42, frameTick: 0, weight: 0, blendMode: 'relative' },
    ]),
    '@std/timeline_clip_rig',
    0,
  );
  const mainPlusWaveRel = evaluateWorldWithPorts(
    withEntries([
      { timelineId: 40, frameTick: 250, weight: 1000, blendMode: 'relative' },
      { timelineId: 41, frameTick: 250, weight: 1000, blendMode: 'relative' },
      { timelineId: 42, frameTick: 0, weight: 0, blendMode: 'relative' },
    ]),
    '@std/timeline_clip_rig',
    0,
  );
  // Legs (v21..28) stay bit-identical under sparse Wave(=)
  assert.deepEqual(
    byIds(mainPlusWaveAbs.renderWorld.complex.vertices, 21, 28),
    byIds(mainOnly.renderWorld.complex.vertices, 21, 28),
  );
  // Right waving arm (v35..38) moves dramatically & distinguishes Wave(=) from Main+Wave(+)
  assert.notDeepEqual(
    byIds(mainPlusWaveAbs.renderWorld.complex.vertices, 35, 38),
    byIds(mainOnly.renderWorld.complex.vertices, 35, 38),
  );
  assert.notDeepEqual(
    byIds(mainPlusWaveAbs.renderWorld.complex.vertices, 35, 38),
    byIds(mainPlusWaveRel.renderWorld.complex.vertices, 35, 38),
  );

  // 3c. Ordered stack semantics: [Wave, Jump(=)] == solo Jump, whereas [Jump(=), Wave(=)] waves mid-air
  const jumpSolo = evaluateWorldWithPorts(
    withEntries([
      { timelineId: 42, frameTick: 500, weight: 1000, blendMode: 'absolute' },
    ]),
    '@std/timeline_clip_rig',
    0,
  );
  const waveBeforeJumpAbs = evaluateWorldWithPorts(
    withEntries([
      { timelineId: 41, frameTick: 250, weight: 1000, blendMode: 'relative' },
      { timelineId: 42, frameTick: 500, weight: 1000, blendMode: 'absolute' },
    ]),
    '@std/timeline_clip_rig',
    0,
  );
  const waveAfterJumpAbs = evaluateWorldWithPorts(
    withEntries([
      { timelineId: 42, frameTick: 500, weight: 1000, blendMode: 'absolute' },
      { timelineId: 41, frameTick: 250, weight: 1000, blendMode: 'absolute' },
    ]),
    '@std/timeline_clip_rig',
    0,
  );
  assert.deepEqual(waveBeforeJumpAbs.renderWorld.complex.vertices, jumpSolo.renderWorld.complex.vertices);
  assert.deepEqual(
    byIds(waveAfterJumpAbs.renderWorld.complex.vertices, 21, 28),
    byIds(jumpSolo.renderWorld.complex.vertices, 21, 28),
  );
  assert.notDeepEqual(
    byIds(waveAfterJumpAbs.renderWorld.complex.vertices, 35, 38),
    byIds(jumpSolo.renderWorld.complex.vertices, 35, 38),
  );

  // 3d. Airborne Jump apex lifts feet & shrinks ground shadow horizontally on y=548
  const restShadowLeft = tlWorld.complex.vertices.find((v) => v.id === 11)!;
  const jumpShadowLeft = jumpSolo.renderWorld.complex.vertices.find((v) => v.id === 11)!;
  assert.equal(jumpShadowLeft.y, 548);
  assert.ok(Math.abs(jumpShadowLeft.x) < Math.abs(restShadowLeft.x));
});

test('M3.9 RFC-003 §2.3.1 Rigid SO(3) Carrier + Covariant Artistic Residual Fusion', () => {
  const [x0, y0, z0] = [120, -45, 210];
  const hSamples: ReadonlyArray<readonly [number, number, number]> = [
    [0.4, rotXYOrtho(x0, y0, z0, 0.4, 0)[0], rotXYOrtho(x0, y0, z0, 0.4, 0)[1]],
    [-0.6, rotXYOrtho(x0, y0, z0, -0.6, 0)[0], rotXYOrtho(x0, y0, z0, -0.6, 0)[1]],
  ];
  const vSamples: ReadonlyArray<readonly [number, number, number]> = [
    [0.35, rotXYOrtho(x0, y0, z0, 0, 0.35)[0], rotXYOrtho(x0, y0, z0, 0, 0.35)[1]],
  ];

  // 1. Exact depth lifting + fallback on zero denominator
  const zHat = estZOrtho(x0, y0, 999, hSamples, vSamples);
  assert.ok(Math.abs(zHat - z0) < 1e-10);
  assert.equal(estZOrtho(x0, y0, 77, [], []), 77);

  // 2. Exact 3D reconstruction on rigid inputs across arbitrary diagonal angles
  const [yaw, pitch] = [0.7, -0.5];
  const [fx, fy] = rotXYOrtho(x0, y0, zHat, yaw, pitch);
  const rigid = evalSphereCarrierFusionF64([fx, fy], [0, 0], [0, 0], yaw, pitch);
  const [tx, ty] = rotXYOrtho(x0, y0, z0, yaw, pitch);
  assert.ok(Math.abs(rigid[0] - tx) < 1e-10);
  assert.ok(Math.abs(rigid[1] - ty) < 1e-10);

  // 3. Exact axis fidelity + strict diagonal residual bound
  const dH: readonly [number, number] = [18, -9];
  const dV: readonly [number, number] = [-12, 24];
  const [hx, hy] = rotXYOrtho(x0, y0, zHat, yaw, 0);
  const axisH = evalSphereCarrierFusionF64([hx, hy], dH, [0, 0], yaw, 0);
  assert.ok(Math.abs(axisH[0] - (hx + dH[0])) < 1e-12);
  assert.ok(Math.abs(axisH[1] - (hy + dH[1])) < 1e-12);

  const diag = evalSphereCarrierFusionF64([fx, fy], dH, dV, yaw, pitch);
  const errSq = (diag[0] - fx) ** 2 + (diag[1] - fy) ** 2;
  const boundSq = 2 * (dH[0] ** 2 + dH[1] ** 2 + dV[0] ** 2 + dV[1] ** 2);
  assert.ok(errSq <= boundSq + 1e-12);

  // 4. Flat zero-angle degeneration matches evalSphereDualSelector bit-for-bit
  const flat = evalSphereCarrierFusion([10, 20], [30, -40], [-15, 25], 0, 0, [7, -3], 400);
  assert.equal(flat[0], evalSphereDualSelector(10, 30, 1000, -15, 1000, 7, 400));
  assert.equal(flat[1], evalSphereDualSelector(20, -40, 1000, 25, 1000, -3, 400));
});

test('M3.10 frameSelectorEntryLens laws, linear additive superposition & many-to-many Reference Slots', () => {
  const baseSel: FrameSelectorMatter = {
    kind: 'frameSelector',
    id: 90,
    name: 'selector.multi',
    targetTimeline: 1,
    frameTick: 250,
    weight: 800,
    minTick: 0,
    maxTick: 1000,
    entries: [
      { timelineId: 1, frameTick: 250, weight: 800, minTick: 0, maxTick: 1000 },
      { timelineId: 2, frameTick: 600, weight: 600, minTick: 0, maxTick: 1000 },
    ],
  };

  // 1. LawfulLens laws on second slot without mutating sibling slot 1
  const lens2 = frameSelectorEntryLens(2);
  assert.deepEqual(lens2.put(baseSel, lens2.get(baseSel)), baseSel);
  const updated2 = lens2.put(baseSel, [420, 900]);
  assert.deepEqual(lens2.get(updated2), [420, 900]);
  assert.deepEqual(frameSelectorEntryLens(1).get(updated2), [250, 800]);
  assert.deepEqual(
    lens2.put(updated2, [100, 300]),
    lens2.put(baseSel, [100, 300]),
  );

  // 2. Per-slot ordered affine fold: relative (`+`) vs absolute (`=`) & sparse-channel pass-through
  const overEntries = [
    { timelineId: 1, frameTick: 200, weight: 1000, blendMode: 'relative' as const },
    { timelineId: 2, frameTick: 800, weight: 1000, blendMode: 'relative' as const },
  ] as const;
  assert.equal(
    evalFrameSelectorCollapse(100, overEntries, (tid) => (tid === 1 ? 40 : 60)),
    200,
  );
  // Absolute slot at w=1000 completely overrides incoming state to exact current frame value (restVal + delta)
  const absOverride = [
    { timelineId: 1, frameTick: 200, weight: 1000, blendMode: 'relative' as const },
    { timelineId: 2, frameTick: 800, weight: 1000, blendMode: 'absolute' as const },
  ] as const;
  assert.equal(
    evalFrameSelectorCollapse(100, absOverride, (tid) => (tid === 1 ? 40 : 60)),
    160,
  );
  // Absolute slot at w=500 smoothly crossfades 50/50 from incoming state (140) to target frame (160) -> 150
  const absHalfCrossfade = [
    { timelineId: 1, frameTick: 200, weight: 1000, blendMode: 'absolute' as const },
    { timelineId: 2, frameTick: 800, weight: 500, blendMode: 'absolute' as const },
  ] as const;
  assert.equal(
    evalFrameSelectorCollapse(100, absHalfCrossfade, (tid) => (tid === 1 ? 40 : 60)),
    150,
  );
  // Mixed stack order semantics: absolute base (160) followed by relative overlay (+40) -> 200
  const absThenRel = [
    { timelineId: 2, frameTick: 800, weight: 1000, blendMode: 'absolute' as const },
    { timelineId: 1, frameTick: 200, weight: 1000, blendMode: 'relative' as const },
  ] as const;
  assert.equal(
    evalFrameSelectorCollapse(100, absThenRel, (tid) => (tid === 1 ? 40 : 60)),
    200,
  );
  // Sparse-channel pass-through: unkeyed channel (`undefined`) on an absolute slot preserves lower state
  assert.equal(
    evalFrameSelectorCollapse(100, absOverride, (tid) => (tid === 1 ? 40 : undefined)),
    140,
  );
  const subEntries = [
    { timelineId: 1, frameTick: 200, weight: 300 },
    { timelineId: 2, frameTick: 800, weight: 200 },
  ] as const;
  assert.equal(
    evalFrameSelectorCollapse(100, subEntries, (tid) => (tid === 1 ? 100 : 50)),
    140,
  );

  // 3. Many-to-many Slot model: two FrameSelectors sharing the same ActionTimeline
  const sharedTl: ActionTimelineMatter = {
    kind: 'actionTimeline',
    id: 70,
    name: 'SharedWalk',
    parentOrigin: null,
    isMainDefault: true,
    cursorTick: 0,
    durationTicks: 1000,
    looping: true,
    topoEpoch: 0,
  };
  const selA: FrameSelectorMatter = {
    kind: 'frameSelector',
    id: 71,
    name: 'selector.A',
    targetTimeline: 70,
    frameTick: 200,
    weight: 1000,
    minTick: 0,
    maxTick: 1000,
    entries: [{ timelineId: 70, frameTick: 200, weight: 1000, minTick: 0, maxTick: 1000 }],
  };
  const selB: FrameSelectorMatter = {
    kind: 'frameSelector',
    id: 72,
    name: 'selector.B',
    targetTimeline: 70,
    frameTick: 750,
    weight: 500,
    minTick: 0,
    maxTick: 1000,
    entries: [{ timelineId: 70, frameTick: 750, weight: 500, minTick: 0, maxTick: 1000 }],
  };
  const matters = [sharedTl, selA, selB] as const;
  const ctx = { matters };
  const tlGuides = projectMatterVisuals(sharedTl, {}, 0, ctx);
  assert.equal(tlGuides.length, 0, 'referenced ActionTimeline must not emit duplicate rail');
  const slotsA = projectMatterVisuals(selA, {}, 0, ctx);
  const slotsB = projectMatterVisuals(selB, {}, 0, ctx);
  assert.equal(slotsA.length, 1);
  assert.equal(slotsB.length, 1);
  assert.equal(slotsA[0].tag, 'frameSelector.slot');
  assert.equal(slotsB[0].tag, 'frameSelector.slot');
  assert.equal(slotsA[0].slotMeta?.selectorId, 71);
  assert.equal(slotsB[0].slotMeta?.selectorId, 72);
  assert.notEqual(
    slotsA[0].pts[0][1],
    slotsB[0].pts[0][1],
    'two selectors sharing one timeline must render at distinct Y lanes',
  );
});

console.log(`=== M3 Gate Complete: ${passed}/${passed} checks PASSED ===`);

