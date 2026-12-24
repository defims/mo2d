// SPDX-License-Identifier: MIT OR Apache-2.0
/**
 * Verification gate for Whitepaper v9.1 §6.4 Runtime Invariants:
 *   1. `single_sink_no_direct_carrier_rgb`
 *   2. `binding_single_source_of_truth`
 *   3. `timeline_topo_invariant`
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { StageControllerV9 } from '../packages/mo2d-ts/src/stage_controller.ts';
import { worldFromJsonString } from '../packages/mo2d-ts/src/format_v9.ts';
import {
  createCarrierChannel,
  evalSingleStylizedSink,
  verifyBindingSingleSourceOfTruth,
  verifyTimelineTopoInvariant,
} from '../packages/mo2d-ts/src/v91_invariants.ts';

test('v9.1 §6.4 single_sink_no_direct_carrier_rgb enforces pure geometry carrier -> single 2D stylized sink', () => {
  const carrierLit = createCarrierChannel(120, -40, 80, 0.2, -0.3, 0.9, 0.92);
  const carrierShade = createCarrierChannel(120, -40, 80, 0.2, -0.3, 0.9, 0.12);
  const params = {
    baseStrokeRgba: [0.85, 0.55, 0.65, 1.0] as const,
    shadowTint: [0.42, 0.45, 0.68] as const,
    keyTint: [1.0, 0.92, 0.82] as const,
    rimTint: [0.2, 0.88, 1.0] as const,
    celTerminator: 0.45,
    rimStrength: 0.8,
  };
  const lit = evalSingleStylizedSink(carrierLit, params);
  const shade = evalSingleStylizedSink(carrierShade, params);
  assert.ok(lit[0] > shade[0], 'lit cel band must be brighter than shadow band');
  assert.equal(lit[3], 1.0, 'alpha preserved through single sink');

  // Negative check: runtime guard rejects forged direct RGB payload bypassing the sink
  const forged = { ...carrierLit, rgb: [1, 0, 0] } as unknown as typeof carrierLit;
  assert.throws(
    () => evalSingleStylizedSink(forged, params),
    /single_sink_no_direct_carrier_rgb/,
    'direct RGB injection on carrier must be rejected',
  );
});

test('v9.1 §6.4 binding_single_source_of_truth verifies +c/-c zero-gap seam & T_L(c)/T_R(c) complementarity', () => {
  const ctrl = new StageControllerV9('showcase/crimson_gallery');
  const rig = ctrl.getActiveRigSpec();
  const tear = rig?.lighting2D?.tear;
  assert.ok(tear, 'crimson_gallery must declare tear spec');

  // Gap = 0: exact shared +c / -c seam
  const res0 = verifyBindingSingleSourceOfTruth(
    ctrl.world,
    tear.leftFaceId,
    tear.rightFaceId,
    tear.seamEdgeIds,
    tear.seamVertexIds,
  );
  assert.equal(res0.ok, true, `expected shared +c/-c seam ok, got ${res0.reason}`);
  assert.ok(res0.sharedSeamEdgeCount >= 2, 'coat lapel seam should have >= 2 shared mother-curve edges');

  // Gap > 0: separated view bindings T_L(c) / T_R(c) stay strictly complementary around mother curve c
  ctrl.drivePort(tear.tearPort, 800);
  const f = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  const mother = f.view.guideLines.find((g) => g.tag === 'tear.mother_curve')?.pts ?? [];
  const left = f.view.guideLines.find((g) => g.tag === 'tear.lip_left')?.pts ?? [];
  const right = f.view.guideLines.find((g) => g.tag === 'tear.lip_right')?.pts ?? [];
  assert.ok(mother.length >= 3 && left.length === mother.length && right.length === mother.length);

  const resOpen = verifyBindingSingleSourceOfTruth(
    ctrl.world,
    tear.leftFaceId,
    tear.rightFaceId,
    tear.seamEdgeIds,
    tear.seamVertexIds,
    { motherPts: mother, lipLeft: left, lipRight: right, tolerance: 1e-6 },
  );
  assert.equal(resOpen.ok, true, `expected complementary T_L/T_R lips, got ${resOpen.reason}`);
  assert.ok(resOpen.maxComplementaryErr <= 1e-6, 'lip midpoint must match mother curve c exactly');

  // Negative check: drifting right lip triggers invariant failure
  const driftedRight = right.map(([x, y]) => [x + 12, y] as const);
  const resBad = verifyBindingSingleSourceOfTruth(
    ctrl.world,
    tear.leftFaceId,
    tear.rightFaceId,
    tear.seamEdgeIds,
    tear.seamVertexIds,
    { motherPts: mother, lipLeft: left, lipRight: driftedRight, tolerance: 1e-6 },
  );
  assert.equal(resBad.ok, false, 'drifted lip must violate binding_single_source_of_truth');
});

test('v9.1 §6.4 timeline_topo_invariant holds across step visibility switches and multiverse scrubs', () => {
  // Showcase 01: `.heteromorphic` step-hidden fracture stroke across [0, 1000]
  const ctrl1 = new StageControllerV9('showcase/crimson_gallery');
  const inv1 = verifyTimelineTopoInvariant(
    ctrl1.world,
    [0, 120, 499, 500, 750, 1000],
    (tick) => {
      ctrl1.drivePort(9, tick);
      return ctrl1.world;
    },
  );
  assert.equal(inv1.ok, true, `crimson_gallery violated timeline_topo_invariant: ${inv1.reason}`);

  // Showcase 03: multiverse ActionTimeline + SkeletonMatter variant switches
  const ctrl3 = new StageControllerV9('showcase/multiverse_dance');
  const inv3 = verifyTimelineTopoInvariant(
    ctrl3.world,
    [0, 250, 500, 750, 1000],
    (tick) => {
      ctrl3.drivePort(1, tick);
      ctrl3.drivePort(3, tick < 333 ? 0 : tick < 666 ? 1 : 2);
      return ctrl3.world;
    },
  );
  assert.equal(inv3.ok, true, `multiverse_dance violated timeline_topo_invariant: ${inv3.reason}`);

  // Showcase 02: sphere_doll with protected keyframe + full 360° scrub
  const ctrl2 = new StageControllerV9('showcase/sphere_doll');
  ctrl2.toggleProtectKeyframe({ timelineId: 11, targetKey: 'portValue:head.yaw', tick: 500 });
  const inv2 = verifyTimelineTopoInvariant(
    ctrl2.world,
    [-900, -500, 0, 500, 900],
    (tick) => {
      ctrl2.drivePort(1, tick);
      return ctrl2.world;
    },
  );
  assert.equal(inv2.ok, true, `sphere_doll violated timeline_topo_invariant: ${inv2.reason}`);
});

test('Showcase 01 direct drag on mother curve c moves T_L(c) & T_R(c) in locked complementary sync', () => {
  const ctrl = new StageControllerV9('showcase/crimson_gallery');
  ctrl.drivePort(8, 720);
  const fBefore = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  assert.ok(fBefore.view.tearInfo, 'tearInfo must be exposed on crimson_gallery');
  const midVid = fBefore.view.tearInfo.seamMidVertexId;
  const origMidX = fBefore.view.tearInfo.motherMidPt[0];
  const origVertCount = ctrl.world.complex.vertices.length;

  ctrl.beginVertexDrag(midVid);
  ctrl.stepVertexDrag(60, -10);
  ctrl.endVertexDrag();

  assert.equal(ctrl.world.complex.vertices.length, origVertCount, 'dragging mother curve must not duplicate vertices');
  const fAfter = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  assert.ok(fAfter.view.tearInfo);
  assert.equal(fAfter.view.tearInfo.motherMidPt[0], origMidX + 60, 'mother curve midpoint shifts by exact drag delta');

  const mother = fAfter.view.guideLines.find((g) => g.tag === 'tear.mother_curve')?.pts ?? [];
  const left = fAfter.view.guideLines.find((g) => g.tag === 'tear.lip_left')?.pts ?? [];
  const right = fAfter.view.guideLines.find((g) => g.tag === 'tear.lip_right')?.pts ?? [];
  const rig = ctrl.getActiveRigSpec()!;
  const check = verifyBindingSingleSourceOfTruth(
    ctrl.world,
    rig.lighting2D!.tear!.leftFaceId,
    rig.lighting2D!.tear!.rightFaceId,
    rig.lighting2D!.tear!.seamEdgeIds,
    rig.lighting2D!.tear!.seamVertexIds,
    { motherPts: mother, lipLeft: left, lipRight: right, tolerance: 1e-6 },
  );
  assert.equal(check.ok, true, `T_L/T_R drifted after dragging mother curve c: ${check.reason}`);
});

test('Showcase 06 Workflow B preserves human-protected residual across H/V scrubs and blocks AI overwrite', () => {
  const ctrl = new StageControllerV9('showcase/exact_3d_proof');
  const f0 = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  const rig = f0.view.exact3DProof!.rigRef;
  const targetVid = rig.landmarks[0].vertexId;
  const baseV0 = f0.view.renderWorld.complex.vertices.find((v) => v.id === targetVid)!;

  ctrl.pinExact3DResidual(targetVid, 48, -36);
  const fPinned = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  const pinnedV = fPinned.view.renderWorld.complex.vertices.find((v) => v.id === targetVid)!;
  assert.equal(pinnedV.x - baseV0.x, 48, 'residual dx applied on top of carrier');
  assert.equal(pinnedV.y - baseV0.y, -36, 'residual dy applied on top of carrier');
  assert.equal(fPinned.view.exact3DProof!.protectedResiduals.length, 1);

  // Scrub H/V timelines — protected residual must survive intact
  ctrl.drivePort(1, -420);
  ctrl.drivePort(2, 510);
  const fMoved = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  assert.equal(fMoved.view.exact3DProof!.protectedResiduals[0].dx, 48);
  assert.equal(fMoved.view.exact3DProof!.protectedResiduals[0].dy, -36);

  // AI attempt to overwrite protected landmark must be blocked
  ctrl.forkAiProposal('touch_protected');
  assert.equal(ctrl.checkMergeProposal().kind, 'rejectedProtected');

  // Verify lossless .mo2d/v9.0 JSON round-trip persists exact3DResiduals
  const json = ctrl.exportMo2dJson();
  const parsed = worldFromJsonString(json);
  assert.deepEqual(parsed.world.exact3DResiduals, [{ vertexId: targetVid, dx: 48, dy: -36 }]);
  ctrl.clearExact3DResiduals();
  assert.equal(ctrl.world.exact3DResiduals, undefined);
  assert.ok(!ctrl.exportMo2dJson().includes('exact3DResiduals'), 'empty exact3DResiduals omitted for byte compatibility');

  // Verify controller.importMo2dJson restores both world state & in-memory residual map
  const imp = ctrl.importMo2dJson(json);
  assert.equal(imp.ok, true, imp.message);
  assert.deepEqual(ctrl.getExact3DResiduals().get(targetVid), { dx: 48, dy: -36 });
  assert.equal(ctrl.importMo2dJson('{broken').ok, false);

  // Verify angle-anchored residual has 100% weight at anchor and smooth Gaussian falloff away from it
  ctrl.clearExact3DResiduals();
  ctrl.drivePort(1, 0);
  ctrl.drivePort(2, 0);
  ctrl.pinExact3DResidual(targetVid, 50, -40, { yawDeg: 0, pitchDeg: 0 });
  const fAtAnchor = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  assert.equal(fAtAnchor.view.exact3DProof!.protectedResiduals[0].weightPct, 100);
  ctrl.drivePort(1, 1000); // 90 deg away (2 * sigma)
  const fFar = ctrl.evaluateInteractiveFrame(320, 240, 80, 0);
  assert.ok(fFar.view.exact3DProof!.protectedResiduals[0].weightPct < 25, 'far angle should fall off smoothly');
  const anchoredJson = ctrl.exportMo2dJson();
  const compactAnchored = anchoredJson.replace(/\s+/g, '');
  assert.ok(compactAnchored.includes('"yawDeg":0') && compactAnchored.includes('"pitchDeg":0'));
  assert.deepEqual(ctrl.importMo2dJson(anchoredJson).ok, true);
  assert.equal(ctrl.getExact3DResiduals().get(targetVid)?.yawDeg, 0);
});

test('Showcase 03 flipSkeletonBendSigns flips real SkeletonMatter IK bendSigns live', () => {
  const ctrl = new StageControllerV9('showcase/multiverse_dance');
  const before = ctrl.world.matters.find((m) => m.kind === 'skeleton');
  assert.ok(before && before.kind === 'skeleton');
  const origSigns = [...before.bendSigns];

  const res = ctrl.flipSkeletonBendSigns();
  assert.equal(res.kind, 'ok');
  const after = ctrl.world.matters.find((m) => m.kind === 'skeleton');
  assert.ok(after && after.kind === 'skeleton');
  assert.deepEqual(
    after.bendSigns,
    origSigns.map((s) => !s),
    'bendSigns must be inverted on the real SkeletonMatter',
  );
});
