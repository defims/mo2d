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
  canDiveIntoSceneNode,
  findVertex,
  isExternalAssetLeaf,
  isVertexHumanProtected,
  runExact3DGridSweep,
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
  assert.equal(seamProp.targetVertex, 2);

  // Human splits edge 2 (incident to v2) -> atomically bumps v2's vertexTopoEpoch on committed world
  const splitRes = ctrl.splitEdge(2, 0.5);
  assert.equal(splitRes.kind, 'ok');
  assert.equal(ctrl.world.complex.vertices.length, 7);
  assert.equal(ctrl.world.complex.edges.length, 8);

  // Merging the earlier AI branch targeting v2 MUST now be rejected with rejectedStaleTopology!
  const staleMerge = ctrl.checkMergeProposal();
  assert.equal(staleMerge.kind, 'rejectedStaleTopology');
  if (staleMerge.kind === 'rejectedStaleTopology') {
    assert.equal(staleMerge.id, 2);
    assert.equal(staleMerge.expected, seamProp.expectedEpoch);
    assert.equal(staleMerge.actual, seamProp.expectedEpoch + 1);
  }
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
    'showcase/exact_3d_proof',
  ] as const) {
    ctrl.selectAsset(id);
    const d = ctrl.getDigest();
    assert.ok(d.vertexCount >= 40, `${id} should be a high-density multi-region illustration (got ${d.vertexCount} verts)`);
    assert.ok(d.edgeCount >= 45, `${id} should have >= 45 rational curves (got ${d.edgeCount} edges)`);
    assert.ok(d.publicPorts.length >= 5, `${id} should declare >= 5 typed ports`);
    const frame = ctrl.evaluateInteractiveFrame(320, 240, 80, 12);
    assert.ok(frame.evalC.edges.length >= 45, `${id} should evaluate edges cleanly`);
  }

  // Verify semantic 2D lighting role resolution + mother-curve tear + .heteromorphic step visibility on Showcase 01
  ctrl.selectAsset('showcase/crimson_gallery');
  const f1 = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  assert.ok(f1.view.lighting2D?.enabled === true, 'crimson_gallery must enable analytical 2D lighting');
  assert.ok((f1.view.lighting2D?.occluderFaceIds.length ?? 0) >= 3, 'occluder faces resolved semantically');
  assert.ok((f1.view.lighting2D?.characterFaceIds.length ?? 0) >= 6, '2.5D receiver faces resolved semantically');
  const baseTopoVerts = ctrl.world.complex.vertices.length;
  const baseTopoEdges = ctrl.world.complex.edges.length;
  const baseRevealTl = ctrl.world.matters.find((m) => m.kind === 'actionTimeline' && m.id === 50);
  assert.ok(baseRevealTl && baseRevealTl.kind === 'actionTimeline' && baseRevealTl.topoEpoch === 0, 'crimson_gallery reveal timeline starts at topoEpoch=0');
  const findHiddenFracture = (node: typeof ctrl.world.scene): boolean | undefined => {
    if (node.visible === false) return false;
    for (const c of node.children) {
      const hit = findHiddenFracture(c);
      if (hit !== undefined) return hit;
    }
    return undefined;
  };
  assert.equal(findHiddenFracture(f1.view.renderWorld.scene), false, 'fracture node hidden before reveal threshold');
  assert.ok(f1.view.guideLines.some((g) => g.tag === 'tear.shared_seam'), 'gap=0 must project single shared mother curve seam');

  ctrl.drivePort(8, 720); // Separate view bindings T_L(c) / T_R(c) without mutating stored world.complex
  ctrl.drivePort(9, 750); // Cross .heteromorphic step threshold (>= 500)
  const f1Open = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  assert.equal(ctrl.world.complex.vertices.length, baseTopoVerts, 'stored world.complex must never clone vertices during tear');
  assert.equal(ctrl.world.complex.edges.length, baseTopoEdges, 'stored world.complex must never clone edges during tear');
  assert.ok(f1Open.view.guideLines.some((g) => g.tag === 'tear.lip_left'), 'gap>0 must emit T_L(c) lip');
  assert.ok(f1Open.view.guideLines.some((g) => g.tag === 'tear.lip_right'), 'gap>0 must emit T_R(c) lip');
  assert.ok(f1Open.view.guideLines.some((g) => g.tag === 'tear.heteromorphic_revealed'), 'tick>=500 must reveal step-hidden fracture stroke');
  const afterRevealTl = ctrl.world.matters.find((m) => m.kind === 'actionTimeline' && m.id === 50);
  assert.ok(afterRevealTl && afterRevealTl.kind === 'actionTimeline' && afterRevealTl.topoEpoch === 0, 'timeline_topo_invariant: topoEpoch stays strictly 0');
  assert.equal(afterRevealTl.cursorTick, 750, 'LawfulLens must sync reveal timeline cursorTick');
  ctrl.drivePort(8, 0);
  ctrl.drivePort(9, 240);

  // Verify real SkeletonMatter 2-bone IK/FK lines & oneHotSimplex activeVariant sync on Showcase 03
  ctrl.selectAsset('showcase/multiverse_dance');
  const skel0 = ctrl.world.matters.find((m) => m.kind === 'skeleton');
  assert.ok(skel0 && skel0.kind === 'skeleton', 'multiverse_dance must mount a real SkeletonMatter');
  assert.equal(skel0.activeVariant, 0, 'default clip port 0 maps to SkeletonMatter activeVariant=0');
  ctrl.drivePort(3, 2); // Switch mutually exclusive bone/action variant to v2
  const skel2 = ctrl.world.matters.find((m) => m.kind === 'skeleton');
  assert.ok(skel2 && skel2.kind === 'skeleton' && skel2.activeVariant === 2, 'clip port 2 must sync SkeletonMatter activeVariant=2');
  const danceSel = ctrl.world.matters.find((m) => m.kind === 'frameSelector' && m.id === 44);
  assert.ok(
    danceSel &&
      danceSel.kind === 'frameSelector' &&
      danceSel.targetTimeline === 43 &&
      danceSel.entries?.length === 4,
    'clip port 2 must sync Dance_Selector targetTimeline to 43 while containing all 4 timelines',
  );
  const f3 = ctrl.evaluateInteractiveFrame(320, 240, 80, 10);
  assert.ok(f3.view.guideLines.some((g) => g.tag === 'skeleton.spine'), 'must project skeleton spine 2D line');
  assert.ok(f3.view.guideLines.some((g) => g.tag === 'skeleton.arm.L') && f3.view.guideLines.some((g) => g.tag === 'skeleton.arm.R'), 'must project 2-bone IK arm lines');
  assert.ok(f3.view.guideLines.some((g) => g.tag === 'skeleton.leg.L') && f3.view.guideLines.some((g) => g.tag === 'skeleton.leg.R'), 'must project 2-bone IK leg lines');
  ctrl.drivePort(3, 0);

  // Verify RFC-003 §2.4 orthogonal ActionTimeline architecture on Showcase 02:
  // 1 root Main_Idle + 7 orthogonal 1D continuous manifolds contained inside ONE unified FrameSelector
  // + SphereRig (heteromorphic Front/Back seam) + PhysicsStepMatter + live LawfulLens sync.
  ctrl.selectAsset('showcase/sphere_doll');
  const sphereTimelines = ctrl.world.matters.filter((m) => m.kind === 'actionTimeline');
  const sphereSelectors = ctrl.world.matters.filter((m) => m.kind === 'frameSelector');
  const mainTls = sphereTimelines.filter((m) => m.kind === 'actionTimeline' && m.isMainDefault);
  const physMatters = ctrl.world.matters.filter((m) => m.kind === 'physicsStep');
  assert.equal(sphereTimelines.length, 8, 'sphere_doll must carry 8 ActionTimelines (Main_Idle + 7 orthogonal 1D manifolds)');
  assert.equal(mainTls.length, 1, 'sphere_doll must have exactly 1 isMainDefault root timeline');
  assert.equal(sphereSelectors.length, 1, 'sphere_doll must carry 1 unified multi-timeline FrameSelector');
  assert.equal(
    sphereSelectors[0].kind === 'frameSelector' ? sphereSelectors[0].entries?.length : 0,
    7,
    'Head_FrameSelector must contain all 7 orthogonal timeline entries',
  );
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
  const headSel = ctrl.world.matters.find((m) => m.kind === 'frameSelector' && m.id === 13);
  const blinkEntry =
    headSel && headSel.kind === 'frameSelector'
      ? headSel.entries?.find((e) => e.timelineId === 23)
      : undefined;
  assert.ok(blinkEntry && blinkEntry.frameTick === 1000, 'independent blink port must sync Blink entry inside Head_FrameSelector');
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

test('M6.1 Structural Scope = Capability (External Reference Leaf, Current-Node-Only Editing, 3-Level Timeline & Keyframe Protection)', () => {
  const ctrl = new StageControllerV9('showcase/sphere_doll');

  // Owned asset is a drillable branch SceneNode with assetRef
  assert.ok(ctrl.world.scene.assetRef !== undefined, 'root asset must be a native SceneNode with assetRef');
  assert.equal(ctrl.isNodeExternalLeaf(ctrl.rootAssetNodeId), false, 'owned branch asset is not an external leaf');
  assert.equal(ctrl.canDiveIntoNode(ctrl.rootAssetNodeId), true, 'owned branch asset is drillable');

  // Starts at World outside the root asset SceneNode (read-only port driving; zero manual seal toggle)
  assert.equal(ctrl.isInsideAsset, false);
  assert.equal(ctrl.activeScopeNodeId, null);
  assert.equal(ctrl.capability, 'driver');
  assert.equal(ctrl.timelineExpandLevel, 0);
  assert.equal(ctrl.zoomStack.length, 1);
  assert.equal(ctrl.currentZoomScope.domain, 'world');

  // Direct dive from World into Level 1 (HeadTurn_360 Sparse Dope Sheet) auto-enters [World, RootAssetNode, Timeline L1]
  assert.equal(ctrl.openTimelineLevel(11, 1).ok, true);
  assert.equal(ctrl.isInsideAsset, true);
  assert.equal(ctrl.capability, 'builder');
  assert.equal(ctrl.timelineExpandLevel, 1);
  assert.equal(ctrl.zoomStack.length, 3);
  assert.equal(ctrl.zoomStack[1].domain, 'sceneNode');
  const activeTl = ctrl.getActiveTimeline();
  assert.ok(activeTl && activeTl.id === 11);
  assert.equal(activeTl.tracks?.length, 3, 'HeadTurn_360 must expose 1 isomorphic + 2 heteromorphic tracks');

  // Dive Level 1 -> Level 2 (Cubic Bézier Curve Editor on portValue:head.yaw)
  assert.equal(ctrl.openTimelineLevel(11, 2, 'portValue:head.yaw').ok, true);
  assert.equal(ctrl.timelineExpandLevel, 2);
  assert.equal(ctrl.zoomStack.length, 4);
  assert.equal(ctrl.getActiveTrack()?.domain, 'isomorphic');

  // Esc Collapse cleanly pops Level 2 -> Level 1 -> Root Asset SceneNode -> World (clean driving view)
  assert.equal(ctrl.collapseZoom(), true);
  assert.equal(ctrl.timelineExpandLevel, 1);
  assert.equal(ctrl.zoomStack.length, 3);
  assert.equal(ctrl.collapseZoom(), true);
  assert.equal(ctrl.timelineExpandLevel, 0);
  assert.equal(ctrl.zoomStack.length, 2);
  assert.equal(ctrl.currentZoomScope.domain, 'sceneNode');
  assert.equal(ctrl.isInsideAsset, true);
  assert.equal(ctrl.capability, 'builder');
  assert.equal(ctrl.collapseZoom(), true);
  assert.equal(ctrl.zoomStack.length, 1);
  assert.equal(ctrl.currentZoomScope.domain, 'world');
  assert.equal(ctrl.isInsideAsset, false);
  assert.equal(ctrl.capability, 'driver');

  // Direct double-click interior expand into RootAssetNode
  assert.equal(ctrl.expandAssetInterior().ok, true);
  assert.equal(ctrl.isInsideAsset, true);
  assert.equal(ctrl.capability, 'builder');
  assert.equal(ctrl.zoomStack.length, 2);
  assert.equal(ctrl.activeScopeNodeId, ctrl.rootAssetNodeId);

  // Current-node-only editing invariant: standing in RootAssetNode allows editing Root,
  // while direct mutations on child SceneNodes are rejected until dived into!
  assert.ok(ctrl.world.scene.children.length >= 2, 'sphere_doll must have at least 2 child SceneNodes');
  const childA = ctrl.world.scene.children[0];
  const childB = ctrl.world.scene.children[1];
  assert.equal(ctrl.isNodeEditableInCurrentScope(ctrl.rootAssetNodeId), true);
  assert.equal(ctrl.isNodeEditableInCurrentScope(childA.id), false);
  assert.equal(ctrl.isNodeEditableInCurrentScope(childB.id), false);
  assert.equal(
    ctrl.setSceneNodeVisible(childB.id, !childB.visible).kind,
    'rejectedCapability',
    'parent scope must reject direct mutations on child SceneNodes',
  );

  // Dive into owned childB -> childB becomes the active editable node, while sibling childA remains read-only
  assert.equal(
    ctrl.diveInto({ domain: 'sceneNode', nodeId: childB.id, label: `SceneNode #${childB.id}` }).ok,
    true,
  );
  assert.equal(ctrl.zoomStack.length, 3);
  assert.equal(ctrl.activeScopeNodeId, childB.id);
  assert.equal(ctrl.isNodeEditableInCurrentScope(childB.id), true);
  assert.equal(ctrl.isNodeEditableInCurrentScope(childA.id), false);

  const origBVisible = childB.visible;
  assert.equal(
    ctrl.setSceneNodeVisible(childB.id, !origBVisible).kind,
    'ok',
    'diving into childB must unlock editing on childB itself',
  );
  assert.equal(ctrl.setSceneNodeVisible(childB.id, origBVisible).kind, 'ok');
  assert.equal(
    ctrl.setSceneNodeVisible(childA.id, !childA.visible).kind,
    'rejectedCapability',
    'sibling childA must stay read-only while focused inside childB',
  );

  // External reference asset = port-bearing leaf SceneNode (assetRef !== undefined && children.length === 0):
  // structurally non-drillable, cannot be entered or edited internally, ports only.
  const extLeaf = {
    id: 9990,
    visible: true,
    opacity: 1000,
    blend: 'normal' as const,
    clipFace: null,
    payload: { kind: 'empty' as const },
    children: [],
    assetRef: 999,
  };
  assert.equal(isExternalAssetLeaf(extLeaf), true);
  // Explicit assetKind discriminates newly created empty owned assets from external references:
  assert.equal(isExternalAssetLeaf({ ...extLeaf, assetKind: 'external' }), true);
  assert.equal(isExternalAssetLeaf({ ...extLeaf, assetKind: 'owned' }), false);
  const sceneWithExt = {
    ...ctrl.world.scene,
    children: [...ctrl.world.scene.children, extLeaf],
  };
  assert.equal(canDiveIntoSceneNode(sceneWithExt, extLeaf.id), false);
  ctrl.mvcc.committed = { ...ctrl.mvcc.committed, scene: sceneWithExt };
  assert.equal(ctrl.isNodeExternalLeaf(extLeaf.id), true);
  assert.equal(ctrl.canDiveIntoNode(extLeaf.id), false);
  assert.equal(ctrl.isNodeEditableInCurrentScope(extLeaf.id), false);
  const extDive = ctrl.diveInto({
    domain: 'sceneNode',
    nodeId: extLeaf.id,
    assetRef: 999,
    label: 'ExternalRig',
  });
  assert.equal(extDive.ok, false, 'external reference leaf must not be drillable');
  if (!extDive.ok) {
    assert.equal(extDive.reason, 'externalAssetLeaf');
  }
  assert.equal(
    ctrl.setSceneNodeVisible(extLeaf.id, false).kind,
    'rejectedCapability',
    'external reference leaf must reject internal edits from parent scope',
  );

  // Remove synthetic external leaf before timeline & legacy compat checks
  ctrl.mvcc.committed = {
    ...ctrl.mvcc.committed,
    scene: {
      ...ctrl.world.scene,
      children: ctrl.world.scene.children.filter((c) => c.id !== extLeaf.id),
    },
  };
  ctrl.collapseToAssetBoundary();
  assert.equal(ctrl.isInsideAsset, false);

  // Scrubbing HeadTurn_360 live-evaluates continuous port + discrete front/back visibility tracks
  ctrl.openTimelineLevel(11, 1);
  const visTracks = (ctrl.getActiveTimeline()?.tracks ?? []).filter((t) => t.target.kind === 'sceneVisible');
  assert.equal(visTracks.length, 2);
  const frontNodeId = visTracks[0].target.kind === 'sceneVisible' ? visTracks[0].target.nodeId : -1;
  const backNodeId = visTracks[1].target.kind === 'sceneVisible' ? visTracks[1].target.nodeId : -1;

  ctrl.scrubTimeline(11, 100);
  const findSceneVisible = (node: typeof ctrl.world.scene, targetId: number): boolean | undefined => {
    if (node.id === targetId) return node.visible;
    for (const c of node.children) {
      const hit = findSceneVisible(c, targetId);
      if (hit !== undefined) return hit;
    }
    return undefined;
  };
  assert.equal(findSceneVisible(ctrl.world.scene, frontNodeId), false, 'tick 100 (back 180°) hides front face');
  assert.equal(findSceneVisible(ctrl.world.scene, backNodeId), true, 'tick 100 (back 180°) shows back head');

  ctrl.scrubTimeline(11, 500);
  assert.equal(findSceneVisible(ctrl.world.scene, frontNodeId), true, 'tick 500 (front 180°) shows front face');
  assert.equal(findSceneVisible(ctrl.world.scene, backNodeId), false, 'tick 500 (front 180°) hides back head');

  // Keyframe protection blocks AI overwrite
  const pinRes = ctrl.toggleProtectKeyframe({
    timelineId: 11,
    targetKey: 'portValue:head.yaw',
    tick: 500,
  });
  assert.equal(pinRes.kind, 'ok');
  ctrl.selectedTrackKey = 'portValue:head.yaw';
  ctrl.selectedKeyframeTick = 500;
  const aiRes = ctrl.testAiOverwriteProtectedKeyframe();
  assert.equal(aiRes.kind, 'rejectedProtectedKeyframe');

  // Legacy .mo2d/v9.0 `sealed` wire compatibility round-trips cleanly while World remains read-only port driving
  ctrl.collapseToAssetBoundary();
  assert.equal(ctrl.isInsideAsset, false);
  assert.equal(ctrl.capability, 'driver');
  assert.equal(ctrl.zoomStack.length, 1);
  // Collapsing to World clears selection -> zero-overlay pure World preview; selecting asset surfaces port control lines
  assert.equal(ctrl.selectedNodeId, null);
  assert.equal(ctrl.showPortControlLines, false, 'unselected World must be a pure artwork preview');
  ctrl.selectSceneNode(ctrl.rootAssetNodeId);
  assert.equal(ctrl.showPortControlLines, true, 'selecting asset in World must surface port control lines');
  ctrl.selectSceneNode(null);
  assert.equal(ctrl.showPortControlLines, false, 'deselecting in World must return to pure preview');
  assert.equal(ctrl.drivePort(1, 320).kind, 'ok', 'World scope still drives public ports');

  assert.equal(ctrl.setNodeSealed(childA.id, true).kind, 'ok');
  const legacyJson = ctrl.exportMo2dJson();
  const parsedLegacy = worldFromJsonString(legacyJson);
  assert.equal(parsedLegacy.world.scene.assetRef, ctrl.world.scene.assetRef);
  assert.equal(parsedLegacy.world.scene.children[0].sealed, true);
  assert.equal(parsedLegacy.world.scene.children[1].sealed, undefined);
  assert.equal(ctrl.setNodeSealed(childA.id, false).kind, 'ok');

  // Hiding a specific MatterVisual SceneNode in SceneTree directly suppresses its projected control lines
  const stdCtrl = new StageControllerV9('@std/timeline_clip_rig');
  const matterNode = stdCtrl.world.scene.children.find((c) => c.payload.kind === 'matterVisual');
  assert.ok(matterNode, '@std/timeline_clip_rig must mount MatterVisual SceneNodes');
  const linesBefore = stdCtrl.evaluateInteractiveFrame(320, 240, 80, 0).view.guideLines.length;
  assert.equal(
    stdCtrl.diveInto({ domain: 'sceneNode', nodeId: matterNode.id, label: `MatterVisual #${matterNode.id}` }).ok,
    true,
  );
  assert.equal(stdCtrl.setSceneNodeVisible(matterNode.id, false).kind, 'ok');
  const linesAfter = stdCtrl.evaluateInteractiveFrame(320, 240, 80, 0).view.guideLines.length;
  assert.ok(linesAfter < linesBefore, 'hiding a MatterVisual SceneNode must suppress its projected control lines');
});

test('M4.8 Exact 3D proof showcase satisfies Lean Theorems 5.1-5.7 across 121-point hemisphere sweep', () => {
  const ctrl = new StageControllerV9('showcase/exact_3d_proof');

  // 1) Rigid oblique angle (default ~46.8°, ~36.0°) — exact depth lifting & zero carrier error
  const fRigid = ctrl.evaluateInteractiveFrame(640, 480, 120, 0);
  const pRigid = fRigid.view.exact3DProof;
  assert.ok(pRigid, 'exact3DProof telemetry must be populated');
  assert.ok(pRigid.vertexCount >= 60, `expected >= 60 tracked 3D vertices, got ${pRigid.vertexCount}`);
  assert.ok(pRigid.isometryMaxErrSq < 1e-6, `Thm 5.1 isometry err too high: ${pRigid.isometryMaxErrSq}`);
  assert.ok(pRigid.estZMaxErr < 1e-9, `Thm 5.3 estZ max err too high: ${pRigid.estZMaxErr}`);
  assert.ok(pRigid.carrierMaxErr < 1e-9, `Thm 5.4 carrier max err too high: ${pRigid.carrierMaxErr}`);
  assert.ok(pRigid.naiveMaxErr > 100, `naive 2D additive must exhibit large oblique error, got ${pRigid.naiveMaxErr}`);
  assert.ok(pRigid.naiveFormulaMismatch < 1e-9, `Thm 5.7 formula mismatch too high: ${pRigid.naiveFormulaMismatch}`);
  assert.ok(pRigid.boundSatisfied, 'Thm 5.6 bound must hold');
  // Multi-timeline fusion authenticity: synchronized OrthoView_H/V + single canonical rails (zero duplicate selector rails)
  assert.equal(pRigid.timelines.length, 2, 'mode 0 must expose both OrthoView_H and OrthoView_V timelines');
  assert.equal(pRigid.flowBeams.length, 2, 'mode 0 must expose both WarpDAG fusion flow beams');
  assert.equal(
    fRigid.view.guideLines.filter((g) => g.tag.startsWith('selector.')).length,
    0,
    'exact_3d_proof must not project duplicate generic FrameSelector rails beneath its canonical OrthoView_H/V rails',
  );
  assert.equal(pRigid.timelines[0].sampleTicks.length, 4, 'least-squares estZ must mark 4 H sample keyframes');
  assert.equal(pRigid.timelines[1].sampleTicks.length, 2, 'least-squares estZ must mark 2 V sample keyframes');
  const tlH = fRigid.view.renderWorld.matters.find((m) => m.kind === 'actionTimeline' && m.id === 11);
  const tlV = fRigid.view.renderWorld.matters.find((m) => m.kind === 'actionTimeline' && m.id === 12);
  const sel = fRigid.view.renderWorld.matters.find((m) => m.kind === 'frameSelector' && m.id === 21);
  const entryH = sel?.kind === 'frameSelector' ? sel.entries?.find((e) => e.timelineId === 11) : undefined;
  const entryV = sel?.kind === 'frameSelector' ? sel.entries?.find((e) => e.timelineId === 12) : undefined;
  assert.equal(tlH?.kind === 'actionTimeline' ? tlH.cursorTick : -1, pRigid.timelines[0].tick);
  assert.equal(entryH?.frameTick ?? -1, pRigid.timelines[0].tick);
  assert.equal(tlV?.kind === 'actionTimeline' ? tlV.cursorTick : -1, pRigid.timelines[1].tick);
  assert.equal(entryV?.frameTick ?? -1, pRigid.timelines[1].tick);

  // 2) Full 121-point rigid hemisphere sweep (both least-squares estZ and minimal H-only lift)
  const sweepRigid = runExact3DGridSweep(pRigid.rigRef, 0, 0, 0);
  assert.equal(sweepRigid.cells.length, 121);
  assert.equal(sweepRigid.allPassed, true, 'all 121 rigid cells must pass');
  assert.ok(sweepRigid.worstCarrierErr < 1e-9, `worst rigid carrier err across 121 angles: ${sweepRigid.worstCarrierErr}`);
  assert.ok(sweepRigid.worstNaiveErr > 200, `worst naive additive err across 121 angles: ${sweepRigid.worstNaiveErr}`);
  assert.ok(sweepRigid.worstFormulaMismatch < 1e-9);

  const sweepSingleH = runExact3DGridSweep(pRigid.rigRef, 1, 0, 0);
  assert.equal(sweepSingleH.allPassed, true, 'Thm 5.2 single-H 2-view lift must pass all 121 angles');
  assert.ok(sweepSingleH.worstCarrierErr < 1e-9);

  // 3) Flat prior zRef=0 collapses depth & proves why depth lifting is essential
  const sweepFlat = runExact3DGridSweep(pRigid.rigRef, 2, 0, 0);
  assert.ok(sweepFlat.worstCarrierErr > 100, 'flat zRef=0 must deviate sharply from true 3D');

  // 4) Non-rigid artistic deformation (delta = 720) — exact axis interpolation (Thm 5.5) & strict bound (Thm 5.6)
  ctrl.drivePort(4, 720);
  const fArt = ctrl.evaluateInteractiveFrame(640, 480, 120, 0);
  const pArt = fArt.view.exact3DProof!;
  assert.ok(pArt.axisErrH < 1e-9, `Thm 5.5 H-axis exactness broken: ${pArt.axisErrH}`);
  assert.ok(pArt.axisErrV < 1e-9, `Thm 5.5 V-axis exactness broken: ${pArt.axisErrV}`);
  assert.ok(pArt.boundSatisfied && pArt.boundRatio <= 1.000001, `Thm 5.6 bound broken: ratio=${pArt.boundRatio}`);
  const sweepArt = runExact3DGridSweep(pRigid.rigRef, 0, 720, 0);
  assert.equal(sweepArt.allPassed, true, 'all 121 artistic cells must satisfy Thm 5.6 bound');
  assert.ok(sweepArt.worstBoundRatio <= 1.000001);

  // 5) Side-by-side 3-way comparison mode produces panel labels, arrows & paired timeline scrubbers
  ctrl.drivePort(3, 1);
  ctrl.drivePort(4, 0);
  const fSbs = ctrl.evaluateInteractiveFrame(640, 480, 120, 0);
  assert.ok((fSbs.view.exact3DProof?.labels.length ?? 0) >= 6);
  assert.ok((fSbs.view.exact3DProof?.arrows.length ?? 0) >= 1);
  assert.equal(fSbs.view.exact3DProof?.timelines.length, 2);
});

test('M4.9 Undo/Redo history stack: drag coalescing, splitEdge, residuals, batching & undoable reset', () => {
  const ctrl = new StageControllerV9('showcase/crimson_gallery');
  assert.equal(ctrl.canUndo, false);
  assert.equal(ctrl.canRedo, false);

  // Silent playback / port drive outside batch must not pollute history
  ctrl.drivePort(8, 500);
  assert.equal(ctrl.undoCount, 0);

  // Discrete multi-port batch records exactly 1 undo step
  const beforeBatchPort = ctrl.world.portValues[8] ?? 0;
  ctrl.runHistoryBatch('撕开母线', () => {
    ctrl.drivePort(8, 720);
    ctrl.drivePort(9, 750);
  });
  assert.equal(ctrl.undoCount, 1);
  assert.equal(ctrl.world.portValues[8], 720);
  assert.equal(ctrl.undo(), true);
  assert.equal(ctrl.world.portValues[8] ?? 0, beforeBatchPort);
  assert.equal(ctrl.canRedo, true);
  assert.equal(ctrl.redo(), true);
  assert.equal(ctrl.world.portValues[8], 720);

  // Multi-frame vertex drag coalesces into 1 single Undo step
  const v0 = ctrl.world.complex.vertices[0];
  const origX = v0.x;
  const origY = v0.y;
  ctrl.beginVertexDrag(v0.id);
  ctrl.stepVertexDrag(100, -50);
  ctrl.stepVertexDrag(200, 30);
  ctrl.stepVertexDrag(-40, 20);
  ctrl.endVertexDrag();
  assert.equal(ctrl.undoCount, 2);
  const movedV = ctrl.world.complex.vertices.find((v) => v.id === v0.id)!;
  assert.equal(movedV.x, origX + 260);
  assert.equal(movedV.y, origY);

  // Split edge pushes 1 step and restores topology on undo
  const prevEdgeCount = ctrl.world.complex.edges.length;
  const splitRes = ctrl.splitEdge(ctrl.world.complex.edges[0].id, 0.5);
  assert.equal(splitRes.kind, 'ok');
  assert.equal(ctrl.world.complex.edges.length, prevEdgeCount + 1);
  assert.equal(ctrl.undoCount, 3);
  assert.equal(ctrl.undo(), true);
  assert.equal(ctrl.world.complex.edges.length, prevEdgeCount);

  // Undo drag restores exact vertex coordinates
  assert.equal(ctrl.undo(), true);
  const revertedV = ctrl.world.complex.vertices.find((v) => v.id === v0.id)!;
  assert.equal(revertedV.x, origX);
  assert.equal(revertedV.y, origY);

  // New mutation clears redo stack
  assert.equal(ctrl.canRedo, true);
  ctrl.toggleProtectVertex(v0.id);
  assert.equal(ctrl.canRedo, false);

  // Accidental reset is undoable
  ctrl.resetCurrentAsset();
  assert.equal(ctrl.canUndo, true);
  assert.equal(ctrl.undo(), true);

  // Switching assets clears history cleanly
  ctrl.selectAsset('showcase/exact_3d_proof');
  assert.equal(ctrl.canUndo, false);
  assert.equal(ctrl.canRedo, false);

  // Workflow B anchored residuals round-trip through undo/redo
  const proofV0 = ctrl.world.complex.vertices[0].id;
  ctrl.pinExact3DResidual(proofV0, 48, -36, { yawDeg: 30, pitchDeg: -15 });
  assert.equal(ctrl.getExact3DResiduals().size, 1);
  assert.equal(ctrl.undo(), true);
  assert.equal(ctrl.getExact3DResiduals().size, 0);
  assert.equal(ctrl.redo(), true);
  const restored = ctrl.getExact3DResiduals().get(proofV0);
  assert.ok(restored && restored.dx === 48 && restored.dy === -36 && restored.yawDeg === 30 && restored.pitchDeg === -15);
});

console.log(`=== M4+M6 Gate Complete: ${passed}/${passed} checks PASSED ===`);
