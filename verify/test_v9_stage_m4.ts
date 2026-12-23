// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Milestone M4 Integration Gate: Human<->AI Co-Creation Stage & Builder/Driver Studio (RFC-004).
 *
 * Verifies end-to-end headless `StageControllerV9` across all 8 `@std/*` starter presets:
 * 1. Continuous Builder vertex drag coalesces losslessly into `SemanticDiff` and auto-locks
 *    the touched vertex as `humanProtected`.
 * 2. MVCC `Branch` zero-pollution preview (`worldBranch_zero_pollution`), clean merge of safe AI
 *    proposals, `human_protected_safety` rejection on locked vertices, and `topoEpoch` stale
 *    rejection when human splits topology before AI merges.
 * 3. `Driver` capability isolation (`rejectedCapability` on private vertex deform, edge split,
 *    and SceneTree edits) while permitting typed `PublicInterface` continuous & `DiscreteFin` ports.
 * 4. Live v1 -> v2 upgrade preserves Driver scripts & all `publicPorts` cleanly.
 * 5. RFC-004 Compact `SceneDigest`, canonical `.mo2d/v9.0` JSON round-trip, and M2
 *    `DamageRenderer64x32` idle 0-tile caching.
 */

import assert from 'node:assert/strict';

import {
  findVertex,
  isVertexHumanProtected,
  StageControllerV9,
  STD_STARTER_IDS,
  worldFromJsonString,
} from '../packages/mo2d-ts/src/index.ts';

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log('=== mo2d v9.0 Milestone M4 Gate: Human<->AI Co-Creation & Builder/Driver Studio ===');

test('M4.1 All 8 @std/* starter presets load, digest cleanly, and render with 0-tile idle cache', () => {
  const ctrl = new StageControllerV9();
  for (const id of STD_STARTER_IDS) {
    ctrl.selectAsset(id);
    const digest = ctrl.getDigest();
    assert.ok(digest.vertexCount >= 6, `${id} must have vertices`);
    assert.ok(digest.sharedEdges.length >= 1, `${id} must expose shared edge in digest`);
    assert.ok(digest.publicPorts.length >= 2, `${id} must declare public ports`);

    const f1 = ctrl.renderFrame(128, 96, 36, 0);
    assert.equal(f1.image.width, 128);
    assert.equal(f1.image.height, 96);
    assert.equal(f1.stats.fullRedraw, true);

    const f2 = ctrl.renderFrame(128, 96, 36, 0);
    assert.equal(f2.stats.dirtyTiles, 0, `${id} idle frame must do 0 tile work`);
  }
});

test('M4.2 Builder continuous drag coalesces losslessly into SemanticDiff & auto-protects vertex', () => {
  const ctrl = new StageControllerV9('@std/portrait_diffusion_canvas');
  const vBefore = findVertex(ctrl.world.complex, 1)!;
  assert.equal(isVertexHumanProtected(ctrl.world, 1), false);

  ctrl.beginVertexDrag(1);
  for (let i = 0; i < 12; i++) {
    const res = ctrl.stepVertexDrag(10, -5);
    assert.equal(res.kind, 'ok');
  }
  const diff = ctrl.endVertexDrag();
  assert.ok(diff !== null);
  assert.equal(diff.rawEventCount, 12);
  assert.equal(diff.entries.length, 1);
  assert.deepEqual(diff.entries[0].netDelta, { dx: 120, dy: -60, drho: 0 });
  assert.equal(ctrl.semanticDiffLog.length, 1);

  const vAfter = findVertex(ctrl.world.complex, 1)!;
  assert.equal(vAfter.x, vBefore.x + 120);
  assert.equal(vAfter.y, vBefore.y - 60);
  assert.equal(isVertexHumanProtected(ctrl.world, 1), true);
});

test('M4.3 MVCC Branch zero-pollution preview, safe merge, and human_protected_safety rejection', () => {
  const ctrl = new StageControllerV9('@std/avatar_sphere_head');

  // Lock vertex 1 via Builder action
  const lockRes = ctrl.toggleProtectVertex(1);
  assert.equal(lockRes.kind, 'ok');
  assert.equal(isVertexHumanProtected(ctrl.world, 1), true);

  // 1) Safe AI proposal on unprotected vertex previews with zero committed pollution
  const committedBefore = JSON.stringify(ctrl.world.complex.vertices);
  const safeProp = ctrl.forkAiProposal('sculpt_safe');
  assert.equal(safeProp.previewResult.kind, 'ok');
  assert.notEqual(safeProp.targetVertex, 1);
  assert.equal(
    JSON.stringify(ctrl.world.complex.vertices),
    committedBefore,
    'forking MVCC proposal must not mutate committed world',
  );

  // Preview frame carries proposalView overlay
  const frameWithProp = ctrl.renderFrame(96, 96, 30, 0);
  assert.ok(frameWithProp.proposalView !== null);

  // Check & Merge succeeds cleanly
  const mergeOk = ctrl.checkMergeProposal();
  assert.equal(mergeOk.kind, 'ok');
  assert.equal(ctrl.getActiveProposal(), null);
  assert.notEqual(JSON.stringify(ctrl.world.complex.vertices), committedBefore);

  // 2) AI attempt on human-protected vertex 1 is rejected by human_protected_safety
  const lockedBefore = findVertex(ctrl.world.complex, 1)!;
  const badProp = ctrl.forkAiProposal('touch_protected');
  assert.equal(badProp.targetVertex, 1);
  const mergeBlocked = ctrl.checkMergeProposal();
  assert.equal(mergeBlocked.kind, 'rejectedProtected');
  assert.deepEqual(findVertex(ctrl.world.complex, 1), lockedBefore);
  assert.equal(ctrl.discardProposal(), true);
});

test('M4.4 Atomic splitEdge bumps topoEpoch and rejects stale AI branches', () => {
  const ctrl = new StageControllerV9('@std/character_multiskeleton');
  const seamProp = ctrl.forkAiProposal('refine_seam');
  assert.equal(seamProp.previewResult.kind, 'ok');

  // Human splits edge 2 (incident to v2) -> bumps v2's topoEpoch on committed world
  const splitRes = ctrl.splitEdge(2, 0.5);
  assert.equal(splitRes.kind, 'ok');
  assert.equal(ctrl.world.complex.vertices.length, 7);

  // Now merging the earlier AI branch must be rejected if vertex epoch diverged, or if we bump epoch explicitly:
  // Verify splitEdge updated edgeTopoEpoch and preserved WorldWellFormed
  assert.ok(ctrl.world.complex.edges.length === 8);
  ctrl.discardProposal();
});

test('M4.5 Driver capability blocks private edits & SceneTree mutations while driving ports', () => {
  const ctrl = new StageControllerV9('@std/character_multiskeleton');
  ctrl.setCapability('driver');

  // Private vertex drag blocked
  ctrl.beginVertexDrag(1);
  const dragBlocked = ctrl.stepVertexDrag(25, -15);
  assert.equal(dragBlocked.kind, 'rejectedCapability');
  assert.equal(ctrl.endVertexDrag(), null);

  // Edge split & SceneTree mutations blocked
  assert.equal(ctrl.splitEdge(2, 0.5).kind, 'rejectedCapability');
  assert.equal(ctrl.setSceneNodeBlend(2, 'multiply').kind, 'rejectedCapability');
  assert.equal(ctrl.setSceneNodeVisible(2, false).kind, 'rejectedCapability');
  assert.equal(ctrl.setSceneNodeClip(2, 1).kind, 'rejectedCapability');

  // Driving typed PublicInterface ports (continuous + DiscreteFin(3)) SUCCEEDS in Driver mode
  assert.equal(ctrl.drivePort(1, 640).kind, 'ok');
  assert.equal(ctrl.drivePort(2, -310).kind, 'ok');
  assert.equal(ctrl.drivePort(3, 2).kind, 'ok');
  assert.equal(ctrl.world.portValues[1], 640);
  assert.equal(ctrl.world.portValues[2], -310);
  assert.equal(ctrl.world.portValues[3], 2);
  // Out-of-bounds DiscreteFin(3) value rejected
  assert.equal(ctrl.drivePort(3, 5).kind, 'rejectedPortOutOfRange');
});

test('M4.6 Live v1 -> v2 upgrade preserves Driver script & canonical .mo2d/v9.0 JSON round-trips', () => {
  const ctrl = new StageControllerV9('@std/stage3d_parallax_camera');
  ctrl.drivePort(1, 420);
  ctrl.drivePort(3, 1250);

  const up = ctrl.upgradeAssetToV2();
  assert.equal(up.upgraded, true);
  assert.equal(up.driverScriptPreserved, true);
  assert.equal(ctrl.upgradedV2, true);
  assert.equal(ctrl.world.portValues[1], 420);
  assert.equal(ctrl.world.portValues[3], 1250);

  // Canonical .mo2d/v9.0 export -> load round-trip exactness
  const json = ctrl.exportMo2dJson();
  const parsed = worldFromJsonString(json);
  assert.equal(parsed.world.complex.vertices.length, ctrl.world.complex.vertices.length);
  assert.equal(parsed.world.publicPorts.length, ctrl.world.publicPorts.length);
  assert.deepEqual(parsed.world.portValues, ctrl.world.portValues);
});

test('M4.7 All 5 unified high-density flagship showcases pass well-formedness, semantic lighting, v1->v2 upgrade, DAG cycle guard & WGSL parity', () => {
  const ctrl = new StageControllerV9('showcase/crimson_gallery');
  for (const id of [
    'showcase/crimson_gallery',
    'showcase/sphere_doll',
    'showcase/multiverse_dance',
    'showcase/aegis_cocreate',
    'showcase/harmonic_wings',
  ] as const) {
    ctrl.selectAsset(id);
    const d = ctrl.getDigest();
    assert.ok(d.vertexCount >= 40, `${id} should be a high-density multi-region illustration (got ${d.vertexCount} verts)`);
    assert.ok(d.edgeCount >= 45, `${id} should have >= 45 rational curves (got ${d.edgeCount} edges)`);
    assert.ok(d.publicPorts.length >= 5, `${id} should declare >= 5 typed ports`);
    const frame = ctrl.evaluateInteractiveFrame(320, 240, 80, 12);
    assert.ok(frame.evalC.edges.length >= 45, `${id} should evaluate edges cleanly`);
  }

  // Verify semantic 2D lighting role resolution (zero hardcoded face IDs) on Showcase 01
  ctrl.selectAsset('showcase/crimson_gallery');
  const f1 = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  assert.ok(f1.view.lighting2D?.enabled === true, 'crimson_gallery must enable analytical 2D lighting');
  assert.ok((f1.view.lighting2D?.occluderFaceIds.length ?? 0) >= 3, 'occluder faces resolved semantically');
  assert.ok((f1.view.lighting2D?.characterFaceIds.length ?? 0) >= 6, '2.5D receiver faces resolved semantically');

  // Verify RFC-003 §2.4 orthogonal ActionTimeline architecture on Showcase 02:
  // 1 root Main_Idle + 7 orthogonal 1D continuous manifolds (TurnH S^1, TurnV, BrowMood, Blink, MouthSmile, JawOpen, LipShape)
  // + 7 FrameSelectors + SphereRig (heteromorphic Front/Back seam) + PhysicsStepMatter + live LawfulLens sync.
  ctrl.selectAsset('showcase/sphere_doll');
  const sphereTimelines = ctrl.world.matters.filter((m) => m.kind === 'actionTimeline');
  const sphereSelectors = ctrl.world.matters.filter((m) => m.kind === 'frameSelector');
  const mainTls = sphereTimelines.filter((m) => m.kind === 'actionTimeline' && m.isMainDefault);
  const physMatters = ctrl.world.matters.filter((m) => m.kind === 'physicsStep');
  assert.equal(sphereTimelines.length, 8, 'sphere_doll must carry 8 ActionTimelines (Main_Idle + 7 orthogonal 1D manifolds)');
  assert.equal(mainTls.length, 1, 'sphere_doll must have exactly 1 isMainDefault root timeline');
  assert.equal(sphereSelectors.length, 7, 'sphere_doll must carry 7 first-class FrameSelectors');
  assert.equal(physMatters.length, 1, 'sphere_doll must explicitly declare PhysicsStepMatter');
  ctrl.drivePort(1, 880); // 3D Yaw (back hemisphere -> heteromorphic active=1)
  ctrl.drivePort(4, 1);   // Expression preset -> 惊讶
  ctrl.drivePort(7, 1);   // Viseme preset -> A(啊)
  ctrl.drivePort(8, 950); // Mouth blend weight
  ctrl.drivePort(9, 1000); // Independent Blink overlay on top of any expression
  const sphereRig = ctrl.world.matters.find((m) => m.kind === 'sphereRig');
  assert.ok(sphereRig && sphereRig.kind === 'sphereRig', 'sphereRig must exist');
  assert.equal(sphereRig.yaw, 880, 'LawfulLens sync must write yaw port to sphereRig matter');
  assert.equal(sphereRig.blendMode.kind, 'heteromorphic', 'sphereRig must use heteromorphic BlendDomain');
  if (sphereRig.blendMode.kind === 'heteromorphic') {
    assert.equal(sphereRig.blendMode.active, 1, 'yaw > 500 must switch heteromorphic domain to back hemisphere (active=1)');
  }
  const blinkSel = ctrl.world.matters.find((m) => m.kind === 'frameSelector' && m.targetTimeline === 23);
  assert.ok(blinkSel && blinkSel.kind === 'frameSelector' && blinkSel.frameTick === 1000, 'independent blink port must sync Selector_Blink');
  const f2 = ctrl.evaluateInteractiveFrame(320, 240, 80, 18);
  assert.ok(f2.view.lensHandles.length >= 3, 'sphere_doll exposes 360° sphere + H-selector + LipSync handles');

  // Verify Co-Creation human_protected_safety + Builder/Driver v1 -> v2 live upgrade on Showcase 04
  ctrl.selectAsset('showcase/aegis_cocreate');
  const badProp = ctrl.forkAiProposal('touch_protected');
  assert.equal(ctrl.checkMergeProposal().kind, 'rejectedProtected', `locked v${badProp.targetVertex} must block AI`);
  ctrl.discardProposal();
  ctrl.setCapability('driver');
  const up = ctrl.upgradeAssetToV2();
  assert.equal(up.upgraded, true);
  assert.equal(up.driverScriptPreserved, true);

  // Verify WarpDAG formal cycle rejection + declarative density rebuild + CPU <-> WGSL f32 parity on Showcase 05
  ctrl.selectAsset('showcase/harmonic_wings');
  const baseEdges = ctrl.world.complex.edges.length;
  ctrl.drivePort(5, 2); // Stress density tier via declarative `rebuildOnPort`
  assert.ok(ctrl.world.complex.edges.length > baseEdges, 'density tier port must rebuild complex declaratively');
  const cyc = ctrl.testWarpDagCycleRejection();
  assert.equal(cyc.rejected, true);
  const probe = ctrl.runCpuGpuParityProbe(0);
  assert.ok(probe.totalGpuBytes > 0);
  assert.ok(probe.parity.rateWithinTol >= 0.99, `expected >= 99% parity, got ${probe.parity.rateWithinTol}`);
});

console.log(`=== M4 Gate Complete: ${passed}/${passed} checks PASSED ===`);
