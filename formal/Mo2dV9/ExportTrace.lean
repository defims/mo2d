-- SPDX-License-Identifier: MIT OR Apache-2.0
import Mo2dV9.WorldMachine

/-!
# mo2d v9.1 Executable Lean 4 Golden Trace & 1,000-Step Differential Fuzz Exporter

Generates `verify/vectors/world_machine_trace.json` directly from the formally verified
`Mo2dV9.worldStep` state machine by streaming each step to disk (O(1) memory) so Rust
(`crates/mo2d-core`) and TypeScript (`packages/mo2d-ts`) can replay every curated
transition and all 1,000 pseudo-random transitions with 100% exact outcome & state parity.
-/

namespace Mo2dV9.ExportTrace

/-! ### Minimal Deterministic JSON Helpers -/

private def jsonBool (b : Bool) : String :=
  if b then "true" else "false"

private def jsonNat (n : Nat) : String :=
  toString n

private def jsonInt (i : Int) : String :=
  toString i

private def jsonStr (s : String) : String :=
  "\"" ++ s ++ "\""

private def joinComma : List String → String
  | []      => ""
  | [x]     => x
  | x :: xs => x ++ "," ++ joinComma xs

private def jsonArr (xs : List String) : String :=
  "[" ++ joinComma xs ++ "]"

private def jsonObj (fields : List (String × String)) : String :=
  "{" ++ joinComma (fields.map (fun (k, v) => jsonStr k ++ ":" ++ v)) ++ "}"

private def jsonOptNat : Option Nat → String
  | none   => "null"
  | some n => jsonNat n

private def jsonCapability : Capability → String
  | .builder => jsonStr "builder"
  | .driver  => jsonStr "driver"

private def jsonAgent : AgentKind → String
  | .human => jsonStr "human"
  | .code  => jsonStr "code"
  | .ai    => jsonStr "ai"

private def jsonBlend : BlendMode → String
  | .normal   => jsonStr "normal"
  | .multiply => jsonStr "multiply"
  | .screen   => jsonStr "screen"
  | .add      => jsonStr "add"

private def jsonColor (c : ColorRGBA) : String :=
  jsonArr [jsonNat c.r, jsonNat c.g, jsonNat c.b, jsonNat c.a]

private def jsonBilateralColor (c : BilateralColor) : String :=
  jsonObj [
    ("left", jsonColor c.left),
    ("right", jsonColor c.right),
    ("softness", jsonNat c.softness)
  ]

private def jsonVertexRaw (v : Vertex) : String :=
  jsonObj [
    ("id", jsonNat v.id),
    ("x", jsonInt v.x),
    ("y", jsonInt v.y),
    ("rho", jsonInt v.rho),
    ("prevX", jsonInt v.prevX),
    ("prevY", jsonInt v.prevY),
    ("prevRho", jsonInt v.prevRho)
  ]

private def jsonHalfEdge (he : HalfEdge) : String :=
  jsonObj [
    ("edge", jsonNat he.edgeId),
    ("forward", jsonBool he.forward)
  ]

private def jsonFillStyle : FillStyle → String
  | .solid c           => jsonObj [("kind", jsonStr "solid"), ("color", jsonColor c)]
  | .diffusionHarmonic => jsonObj [("kind", jsonStr "diffusionHarmonic")]
  | .matterTexture mid => jsonObj [("kind", jsonStr "matterTexture"), ("matterId", jsonNat mid)]

private def jsonDrawPayload : DrawPayload → String
  | .empty            => jsonObj [("kind", jsonStr "empty")]
  | .edges eids       => jsonObj [("kind", jsonStr "edges"), ("edgeIds", jsonArr (eids.map jsonNat))]
  | .faces fids       => jsonObj [("kind", jsonStr "faces"), ("faceIds", jsonArr (fids.map jsonNat))]
  | .matterVisual mid => jsonObj [("kind", jsonStr "matterVisual"), ("matterId", jsonNat mid)]

mutual
  private def jsonSceneNode : SceneNode → String
    | .mk nid vis op bl cl pay cs =>
        jsonObj [
          ("id", jsonNat nid),
          ("visible", jsonBool vis),
          ("opacity", jsonNat op),
          ("blend", jsonBlend bl),
          ("clipFace", jsonOptNat cl),
          ("payload", jsonDrawPayload pay),
          ("children", jsonArr (jsonSceneNodeList cs))
        ]

  private def jsonSceneNodeList : List SceneNode → List String
    | []      => []
    | c :: cs => jsonSceneNode c :: jsonSceneNodeList cs
end

private def jsonWarpEdge (e : WarpEdge) : String :=
  jsonObj [("driver", jsonNat e.driver), ("target", jsonNat e.target)]

private def jsonPortSpec (p : PortSpec) : String :=
  jsonObj [
    ("portId", jsonNat p.portId),
    ("minVal", jsonInt p.minVal),
    ("maxVal", jsonInt p.maxVal)
  ]

private def jsonWorldOp : WorldOp → String
  | .drivePort pid val =>
      jsonObj [
        ("kind", jsonStr "drivePort"),
        ("portId", jsonNat pid),
        ("val", jsonInt val)
      ]
  | .deformVertex author vid expectedEpoch delta prevOnly =>
      jsonObj [
        ("kind", jsonStr "deformVertex"),
        ("author", jsonAgent author),
        ("vertexId", jsonNat vid),
        ("expectedEpoch", jsonNat expectedEpoch),
        ("delta", jsonObj [
          ("dx", jsonInt delta.dx),
          ("dy", jsonInt delta.dy),
          ("drho", jsonInt delta.drho)
        ]),
        ("prevOnly", jsonBool prevOnly)
      ]
  | .splitEdge targetId vMid e1Id e2Id c1x c1y c1r c2x c2y c2r w1 w2 cMid =>
      jsonObj [
        ("kind", jsonStr "splitEdge"),
        ("targetId", jsonNat targetId),
        ("vMid", jsonVertexRaw vMid),
        ("e1Id", jsonNat e1Id),
        ("e2Id", jsonNat e2Id),
        ("ctrl1", jsonArr [jsonInt c1x, jsonInt c1y, jsonInt c1r]),
        ("ctrl2", jsonArr [jsonInt c2x, jsonInt c2y, jsonInt c2r]),
        ("w1PosVal", jsonNat w1.posVal),
        ("w2PosVal", jsonNat w2.posVal),
        ("cMid", jsonBilateralColor cMid)
      ]
  | .setNodeVisible nid vis =>
      jsonObj [
        ("kind", jsonStr "setNodeVisible"),
        ("nodeId", jsonNat nid),
        ("visible", jsonBool vis)
      ]
  | .setNodeBlend nid blend =>
      jsonObj [
        ("kind", jsonStr "setNodeBlend"),
        ("nodeId", jsonNat nid),
        ("blend", jsonBlend blend)
      ]
  | .addWarpEdge e =>
      jsonObj [
        ("kind", jsonStr "addWarpEdge"),
        ("edge", jsonWarpEdge e)
      ]
  | .protectVertex vid =>
      jsonObj [
        ("kind", jsonStr "protectVertex"),
        ("vertexId", jsonNat vid)
      ]

/-! ### Simple Total List Helpers -/

private def insertBy {α : Type} (lt : α → α → Bool) (x : α) : List α → List α
  | []      => [x]
  | y :: ys => if lt x y then x :: y :: ys else y :: insertBy lt x ys

private def sortBy {α : Type} (lt : α → α → Bool) : List α → List α
  | []      => []
  | x :: xs => insertBy lt x (sortBy lt xs)

private def sortByNatKey {α : Type} (key : α → Nat) (xs : List α) : List α :=
  sortBy (fun a b => key a < key b) xs

private def sortWarpEdges (es : List WarpEdge) : List WarpEdge :=
  sortBy (fun a b =>
    if a.driver != b.driver then a.driver < b.driver else a.target < b.target) es

private def dedupSortedNat : List Nat → List Nat
  | []           => []
  | [x]          => [x]
  | x :: y :: xs => if x == y then dedupSortedNat (y :: xs) else x :: dedupSortedNat (y :: xs)

private def listGet? {α : Type} : List α → Nat → Option α
  | [], _          => none
  | x :: _, 0      => some x
  | _ :: xs, k + 1 => listGet? xs k

/-- Canonical post-step state digest serialized for exact cross-runtime parity comparison. -/
private def jsonWorldDigest (w : World) : String :=
  let verts := sortByNatKey (·.id) w.complex.vertices
  let edges := sortByNatKey (·.id) w.complex.edges
  let faces := sortByNatKey (·.id) w.complex.faces
  let ports := sortByNatKey (·.portId) w.publicPorts
  let warps := sortWarpEdges w.warpEdges
  let protectedIds := dedupSortedNat <|
    sortByNatKey id <|
      (verts.map (·.id)).filter (fun vid => w.isHumanProtected vid)
  jsonObj [
    ("vertices", jsonArr (verts.map (fun v =>
      jsonObj [
        ("id", jsonNat v.id),
        ("x", jsonInt v.x),
        ("y", jsonInt v.y),
        ("rho", jsonInt v.rho),
        ("prevX", jsonInt v.prevX),
        ("prevY", jsonInt v.prevY),
        ("prevRho", jsonInt v.prevRho),
        ("epoch", jsonNat (w.vertexTopoEpoch v.id))
      ]))),
    ("edges", jsonArr (edges.map (fun e =>
      jsonObj [
        ("id", jsonNat e.id),
        ("vStart", jsonNat e.vStart),
        ("vEnd", jsonNat e.vEnd),
        ("ctrlX", jsonInt e.ctrlX),
        ("ctrlY", jsonInt e.ctrlY),
        ("ctrlRho", jsonInt e.ctrlRho),
        ("weight", jsonNat e.weight.toNat),
        ("topoEpoch", jsonNat e.topoEpoch)
      ]))),
    ("faces", jsonArr (faces.map (fun f =>
      jsonObj [
        ("id", jsonNat f.id),
        ("boundary", jsonArr (f.boundary.map jsonHalfEdge)),
        ("topoEpoch", jsonNat f.topoEpoch)
      ]))),
    ("scene", jsonSceneNode w.scene),
    ("portValues", jsonArr (ports.map (fun p =>
      jsonObj [("portId", jsonNat p.portId), ("val", jsonInt (w.portValues p.portId))]))),
    ("warpEdges", jsonArr (warps.map jsonWarpEdge)),
    ("protectedVertices", jsonArr (protectedIds.map jsonNat))
  ]

private def jsonOutcome : WorldStepResult → String
  | .ok w' =>
      jsonObj [("kind", jsonStr "ok"), ("digest", jsonWorldDigest w')]
  | .rejectedCapability =>
      jsonObj [("kind", jsonStr "rejectedCapability")]
  | .rejectedUnknownPort pid =>
      jsonObj [("kind", jsonStr "rejectedUnknownPort"), ("portId", jsonNat pid)]
  | .rejectedPortOutOfRange pid val minVal maxVal =>
      jsonObj [
        ("kind", jsonStr "rejectedPortOutOfRange"),
        ("portId", jsonNat pid),
        ("val", jsonInt val),
        ("minVal", jsonInt minVal),
        ("maxVal", jsonInt maxVal)
      ]
  | .rejectedProtected vid =>
      jsonObj [("kind", jsonStr "rejectedProtected"), ("vertexId", jsonNat vid)]
  | .rejectedStaleTopology eid expected actual =>
      jsonObj [
        ("kind", jsonStr "rejectedStaleTopology"),
        ("id", jsonNat eid),
        ("expected", jsonNat expected),
        ("actual", jsonNat actual)
      ]
  | .rejectedInvalidSplit =>
      jsonObj [("kind", jsonStr "rejectedInvalidSplit")]
  | .rejectedWarpCycle e =>
      jsonObj [("kind", jsonStr "rejectedWarpCycle"), ("edge", jsonWarpEdge e)]

/-! ### Initial Well-Formed Reference World -/

private def colorInk : ColorRGBA := { r := 24, g := 28, b := 36, a := 255 }
private def colorSkin : ColorRGBA := { r := 230, g := 190, b := 160, a := 255 }
private def colorShade : ColorRGBA := { r := 180, g := 130, b := 110, a := 255 }

private def bilateralInk : BilateralColor :=
  { left := colorInk, right := colorInk, softness := 2 }

private def bilateralSeam : BilateralColor :=
  { left := colorSkin, right := colorShade, softness := 6 }

private def wUnit : PosWeight := { posVal := 999 }

private def initialVertices : List Vertex := [
  { id := 1, x := 0,    y := 0,    rho := 100, prevX := 0,    prevY := 0,    prevRho := 100 },
  { id := 2, x := 1000, y := 0,    rho := 100, prevX := 1000, prevY := 0,    prevRho := 100 },
  { id := 3, x := 1000, y := 1000, rho := 100, prevX := 1000, prevY := 1000, prevRho := 100 },
  { id := 4, x := 0,    y := 1000, rho := 100, prevX := 0,    prevY := 1000, prevRho := 100 }
]

private def initialEdges : List CurveEdge := [
  { id := 1, vStart := 1, vEnd := 2, ctrlX := 500,  ctrlY := -50,  ctrlRho := 100, weight := wUnit, color0 := bilateralInk,  color1 := bilateralInk,  topoEpoch := 1 },
  { id := 2, vStart := 2, vEnd := 3, ctrlX := 1050, ctrlY := 500,  ctrlRho := 100, weight := wUnit, color0 := bilateralInk,  color1 := bilateralInk,  topoEpoch := 1 },
  { id := 3, vStart := 3, vEnd := 4, ctrlX := 500,  ctrlY := 1050, ctrlRho := 100, weight := wUnit, color0 := bilateralInk,  color1 := bilateralInk,  topoEpoch := 1 },
  { id := 4, vStart := 4, vEnd := 1, ctrlX := -50,  ctrlY := 500,  ctrlRho := 100, weight := wUnit, color0 := bilateralInk,  color1 := bilateralInk,  topoEpoch := 1 },
  { id := 5, vStart := 1, vEnd := 3, ctrlX := 500,  ctrlY := 500,  ctrlRho := 120, weight := wUnit, color0 := bilateralSeam, color1 := bilateralSeam, topoEpoch := 1 }
]

private def face1Boundary : List HalfEdge := [
  { edgeId := 1, forward := true },
  { edgeId := 2, forward := true },
  { edgeId := 5, forward := false }
]

private def face2Boundary : List HalfEdge := [
  { edgeId := 5, forward := true },
  { edgeId := 3, forward := true },
  { edgeId := 4, forward := true }
]

private def initialFaces : List Face := [
  { id := 1
    boundary := face1Boundary
    nonEmpty := List.cons_ne_nil _ _
    fill := .solid colorSkin
    topoEpoch := 1 },
  { id := 2
    boundary := face2Boundary
    nonEmpty := List.cons_ne_nil _ _
    fill := .diffusionHarmonic
    topoEpoch := 1 }
]

private def initialScene : SceneNode :=
  .mk 1 true 1000 .normal none .empty [
    .mk 2 true 1000 .normal none (.faces [1, 2]) [],
    .mk 3 true 800 .multiply (some 1) (.edges [1, 5, 3]) []
  ]

private def initialPorts : List PortSpec := [
  { portId := 101, minVal := -1000, maxVal := 1000 },
  { portId := 102, minVal := 0,     maxVal := 1000 },
  { portId := 103, minVal := -500,  maxVal := 500 }
]

private def initialWarpRank : MatterId → Nat
  | 1 => 10
  | 2 => 20
  | 3 => 30
  | 4 => 40
  | _ => 0

private def initialWarpRankList : List (MatterId × Nat) :=
  [(1, 10), (2, 20), (3, 30), (4, 40)]

private def initialWorld : World :=
  { complex          := { vertices := initialVertices, edges := initialEdges, faces := initialFaces }
    scene            := initialScene
    warpEdges        := [{ driver := 1, target := 2 }]
    warpRank         := initialWarpRank
    publicPorts      := initialPorts
    portValues       := fun _ => 0
    vertexTopoEpoch  := fun _ => 1
    edgeTopoEpoch    := fun _ => 1
    isHumanProtected := fun _ => false }

private def jsonInitialWorld : String :=
  jsonObj [
    ("vertices", jsonArr (initialVertices.map (fun v =>
      jsonObj [
        ("id", jsonNat v.id),
        ("x", jsonInt v.x),
        ("y", jsonInt v.y),
        ("rho", jsonInt v.rho),
        ("prevX", jsonInt v.prevX),
        ("prevY", jsonInt v.prevY),
        ("prevRho", jsonInt v.prevRho),
        ("topoEpoch", jsonNat 1)
      ]))),
    ("edges", jsonArr (initialEdges.map (fun e =>
      jsonObj [
        ("id", jsonNat e.id),
        ("vStart", jsonNat e.vStart),
        ("vEnd", jsonNat e.vEnd),
        ("ctrlX", jsonInt e.ctrlX),
        ("ctrlY", jsonInt e.ctrlY),
        ("ctrlRho", jsonInt e.ctrlRho),
        ("weightPosVal", jsonNat e.weight.posVal),
        ("color0", jsonBilateralColor e.color0),
        ("color1", jsonBilateralColor e.color1),
        ("topoEpoch", jsonNat e.topoEpoch)
      ]))),
    ("faces", jsonArr (initialFaces.map (fun f =>
      jsonObj [
        ("id", jsonNat f.id),
        ("boundary", jsonArr (f.boundary.map jsonHalfEdge)),
        ("fill", jsonFillStyle f.fill),
        ("topoEpoch", jsonNat f.topoEpoch)
      ]))),
    ("scene", jsonSceneNode initialScene),
    ("publicPorts", jsonArr (initialPorts.map jsonPortSpec)),
    ("warpEdges", jsonArr (initialWorld.warpEdges.map jsonWarpEdge)),
    ("warpRanks", jsonArr (initialWarpRankList.map (fun (mid, r) =>
      jsonObj [("matterId", jsonNat mid), ("rank", jsonNat r)]))),
    ("initialDigest", jsonWorldDigest initialWorld)
  ]

/-! ### 1. Curated Exhaustive Invariant Trace (chunked lists to keep Lean elaboration linear) -/

private def vMid10 : Vertex :=
  { id := 10, x := 500, y := 500, rho := 110, prevX := 500, prevY := 500, prevRho := 110 }

private def vMidDup : Vertex :=
  { id := 1, x := 500, y := 500, rho := 110, prevX := 500, prevY := 500, prevRho := 110 }

private def curatedPorts : List (Capability × WorldOp) := [
  (.driver,  .drivePort 101 250),
  (.driver,  .drivePort 101 (-1000)),
  (.driver,  .drivePort 101 1000),
  (.driver,  .drivePort 101 (-1001)),
  (.driver,  .drivePort 101 1001),
  (.builder, .drivePort 102 (-1)),
  (.builder, .drivePort 102 0),
  (.builder, .drivePort 102 1000),
  (.builder, .drivePort 999 0)
]

private def curatedCaps : List (Capability × WorldOp) := [
  (.driver, .deformVertex .human 1 1 { dx := 5, dy := 5, drho := 0 } false),
  (.driver, .splitEdge 5 vMid10 10 11 250 250 110 750 750 110 wUnit wUnit bilateralSeam),
  (.driver, .setNodeVisible 2 false),
  (.driver, .setNodeBlend 3 .screen),
  (.driver, .addWarpEdge { driver := 2, target := 3 }),
  (.driver, .protectVertex 1)
]

private def curatedDeformAndProtect : List (Capability × WorldOp) := [
  (.builder, .deformVertex .human 2 1 { dx := 25, dy := -15, drho := 5 } false),
  (.builder, .deformVertex .ai 2 1 { dx := 10, dy := 10, drho := 0 } true),
  (.builder, .deformVertex .human 2 99 { dx := 1, dy := 1, drho := 0 } false),
  (.builder, .protectVertex 1),
  (.builder, .deformVertex .ai 1 1 { dx := 40, dy := 0, drho := 0 } false),
  (.builder, .deformVertex .human 1 1 { dx := -20, dy := 15, drho := 2 } false)
]

private def curatedSplits : List (Capability × WorldOp) := [
  (.builder, .splitEdge 999 vMid10 10 11 250 250 110 750 750 110 wUnit wUnit bilateralSeam),
  (.builder, .splitEdge 5 vMid10 10 10 250 250 110 750 750 110 wUnit wUnit bilateralSeam),
  (.builder, .splitEdge 5 vMid10 1 11 250 250 110 750 750 110 wUnit wUnit bilateralSeam),
  (.builder, .splitEdge 5 vMidDup 10 11 250 250 110 750 750 110 wUnit wUnit bilateralSeam),
  (.builder, .splitEdge 5 vMid10 10 11 250 250 110 750 750 110 wUnit wUnit bilateralSeam)
]

private def curatedPostSplit : List (Capability × WorldOp) := [
  (.builder, .deformVertex .human 1 1 { dx := 5, dy := 5, drho := 0 } false),
  (.builder, .deformVertex .ai 3 1 { dx := 5, dy := 5, drho := 0 } false),
  (.builder, .deformVertex .ai 1 2 { dx := 5, dy := 5, drho := 0 } false),
  (.builder, .deformVertex .human 1 2 { dx := 5, dy := 5, drho := 0 } false),
  (.builder, .deformVertex .ai 3 2 { dx := -12, dy := 8, drho := -3 } false),
  (.builder, .deformVertex .ai 10 1 { dx := 0, dy := -10, drho := 4 } true)
]

private def curatedSceneAndWarp : List (Capability × WorldOp) := [
  (.builder, .setNodeVisible 3 false),
  (.builder, .setNodeBlend 2 .add),
  (.builder, .setNodeVisible 3 true),
  (.builder, .setNodeBlend 3 .screen),
  (.builder, .addWarpEdge { driver := 2, target := 3 }),
  (.builder, .addWarpEdge { driver := 3, target := 4 }),
  (.builder, .addWarpEdge { driver := 2, target := 2 }),
  (.builder, .addWarpEdge { driver := 3, target := 2 }),
  (.builder, .addWarpEdge { driver := 4, target := 1 })
]

private def curatedSteps : List (Capability × WorldOp) :=
  curatedPorts ++ curatedCaps ++ curatedDeformAndProtect ++
  curatedSplits ++ curatedPostSplit ++ curatedSceneAndWarp

/-! ### 2. 1,000-Step Deterministic LCG Pseudo-Random Differential Fuzz Trace -/

private def lcgNext (seed : Nat) : Nat :=
  (seed * 1664525 + 1013904223) % 4294967296

private def lcgRange (seed bound : Nat) : Nat × Nat :=
  let s' := lcgNext seed
  let v := if bound == 0 then 0 else (s' / 65536) % bound
  (v, s')

private def lcgSigned (seed halfRange : Nat) : Int × Nat :=
  let (v, s') := lcgRange seed (2 * halfRange + 1)
  (Int.ofNat v - Int.ofNat halfRange, s')

private def pickBlend (k : Nat) : BlendMode :=
  match k % 4 with
  | 0 => .normal
  | 1 => .multiply
  | 2 => .screen
  | _ => .add

private structure FuzzState where
  world      : World
  seed       : Nat
  nextVid    : Nat
  nextEid    : Nat
  splitsDone : Nat

private structure FuzzGenResult where
  op         : WorldOp
  nextVid    : Nat
  nextEid    : Nat
  splitsDone : Nat
  seed       : Nat

private def genDrivePort (seed nextVid nextEid splitsDone : Nat) : FuzzGenResult :=
  let (pRoll, s3) := lcgRange seed 4
  let (val, s4) := lcgSigned s3 1300
  { op := .drivePort (101 + pRoll) val, nextVid, nextEid, splitsDone, seed := s4 }

private def genDeformVertex (w : World) (seed nextVid nextEid splitsDone : Nat) : FuzzGenResult :=
  let (aRoll, s3) := lcgRange seed 2
  let author : AgentKind := if aRoll == 0 then .human else .ai
  let verts := w.complex.vertices
  let (vIdx, s4) := lcgRange s3 verts.length
  let vid := match listGet? verts vIdx with | some v => v.id | none => 1
  let actualEp := w.vertexTopoEpoch vid
  let (epRoll, s5) := lcgRange s4 10
  let expectedEp :=
    if epRoll < 2 then actualEp + 1
    else if epRoll == 2 && actualEp > 0 then actualEp - 1
    else actualEp
  let (dx, s6) := lcgSigned s5 50
  let (dy, s7) := lcgSigned s6 50
  let (drho, s8) := lcgSigned s7 10
  let (pRoll, s9) := lcgRange s8 2
  { op := .deformVertex author vid expectedEp { dx := dx, dy := dy, drho := drho } (pRoll == 1)
    nextVid, nextEid, splitsDone, seed := s9 }

private def genSplitEdge (w : World) (seed nextVid nextEid splitsDone : Nat) : FuzzGenResult :=
  let (badRoll, s3) := lcgRange seed 10
  let edges := w.complex.edges
  let (eIdx, s4) := lcgRange s3 edges.length
  let targetId := match listGet? edges eIdx with | some e => e.id | none => 1
  let (mx, s5) := lcgSigned s4 500
  let (my, s6) := lcgSigned s5 500
  let (w1p, s7) := lcgRange s6 1500
  let (w2p, s8) := lcgRange s7 1500
  let vMid : Vertex :=
    { id := nextVid, x := 500 + mx, y := 500 + my, rho := 105
      prevX := 500 + mx, prevY := 500 + my, prevRho := 105 }
  if badRoll == 0 then
    { op := .splitEdge 9999 vMid nextEid (nextEid + 1) 250 250 100 750 750 100
        { posVal := w1p } { posVal := w2p } bilateralSeam
      nextVid, nextEid, splitsDone, seed := s8 }
  else if badRoll == 1 then
    { op := .splitEdge targetId vMid nextEid nextEid 250 250 100 750 750 100
        { posVal := w1p } { posVal := w2p } bilateralSeam
      nextVid, nextEid, splitsDone, seed := s8 }
  else if splitsDone >= 16 then
    { op := .splitEdge targetId { vMid with id := 1 } nextEid (nextEid + 1) 250 250 100 750 750 100
        { posVal := w1p } { posVal := w2p } bilateralSeam
      nextVid, nextEid, splitsDone, seed := s8 }
  else
    { op := .splitEdge targetId vMid nextEid (nextEid + 1)
        (250 + mx / 2) (250 + my / 2) 105
        (750 + mx / 2) (750 + my / 2) 105
        { posVal := w1p } { posVal := w2p } bilateralSeam
      nextVid := nextVid + 1, nextEid := nextEid + 2, splitsDone := splitsDone + 1, seed := s8 }

private def genFuzzOp (w : World) (opRoll seed nextVid nextEid splitsDone : Nat) : FuzzGenResult :=
  if opRoll < 22 then
    genDrivePort seed nextVid nextEid splitsDone
  else if opRoll < 52 then
    genDeformVertex w seed nextVid nextEid splitsDone
  else if opRoll < 62 then
    genSplitEdge w seed nextVid nextEid splitsDone
  else if opRoll < 74 then
    let (nRoll, s3) := lcgRange seed 4
    let (vRoll, s4) := lcgRange s3 2
    { op := .setNodeVisible (1 + nRoll) (vRoll == 1), nextVid, nextEid, splitsDone, seed := s4 }
  else if opRoll < 86 then
    let (nRoll, s3) := lcgRange seed 4
    let (bRoll, s4) := lcgRange s3 4
    { op := .setNodeBlend (1 + nRoll) (pickBlend bRoll), nextVid, nextEid, splitsDone, seed := s4 }
  else if opRoll < 94 then
    let (uRoll, s3) := lcgRange seed 4
    let (vRoll, s4) := lcgRange s3 4
    let u := 1 + uRoll
    let v := 1 + vRoll
    let e : WarpEdge :=
      if w.warpEdges.length >= 24 && u < v then { driver := v, target := u }
      else { driver := u, target := v }
    { op := .addWarpEdge e, nextVid, nextEid, splitsDone, seed := s4 }
  else
    let verts := w.complex.vertices
    let (vIdx, s3) := lcgRange seed verts.length
    let vid := match listGet? verts vIdx with | some v => v.id | none => 1
    { op := .protectVertex vid, nextVid, nextEid, splitsDone, seed := s3 }

private def stepEntryJson (idx : Nat) (cap : Capability) (op : WorldOp) (res : WorldStepResult) :
    String :=
  jsonObj [
    ("index", jsonNat idx),
    ("cap", jsonCapability cap),
    ("op", jsonWorldOp op),
    ("result", jsonOutcome res)
  ]

private def writeCuratedStream (h : IO.FS.Handle) (w : World) (idx : Nat) :
    List (Capability × WorldOp) → IO Unit
  | [] => pure ()
  | (cap, op) :: rest => do
      if idx > 0 then h.putStr ","
      let res := worldStep cap w op
      h.putStr (stepEntryJson idx cap op res)
      let wNext := match res with | .ok w' => w' | _ => w
      writeCuratedStream h wNext (idx + 1) rest

private def fuzzOneStep (idx : Nat) (st : FuzzState) : String × FuzzState :=
  let (capRoll, s1) := lcgRange st.seed 100
  let cap : Capability := if capRoll < 18 then .driver else .builder
  let (opRoll, s2) := lcgRange s1 100
  let gen := genFuzzOp st.world opRoll s2 st.nextVid st.nextEid st.splitsDone
  let res := worldStep cap st.world gen.op
  let entry := stepEntryJson idx cap gen.op res
  let stNext : FuzzState :=
    match res with
    | .ok w' => { world := w', seed := gen.seed, nextVid := gen.nextVid, nextEid := gen.nextEid, splitsDone := gen.splitsDone }
    | _      => { st with seed := gen.seed }
  (entry, stNext)

private def writeFuzzStream (h : IO.FS.Handle) (idx : Nat) (st : FuzzState) : Nat → IO Unit
  | 0 => pure ()
  | remaining + 1 => do
      if idx > 0 then h.putStr ","
      let (entry, stNext) := fuzzOneStep idx st
      h.putStr entry
      writeFuzzStream h (idx + 1) stNext remaining

def exportTraceToFile (outPath : System.FilePath) (fuzzCount : Nat := 1000) : IO Unit := do
  let seed0 : Nat := 1592627457
  let h ← IO.FS.Handle.mk outPath IO.FS.Mode.write
  h.putStr "{"
  h.putStr ("\"schemaVersion\":" ++ jsonStr "mo2d-v9.1-lean-golden-trace-v1" ++ ",")
  h.putStr ("\"seed\":" ++ jsonNat seed0 ++ ",")
  h.putStr ("\"curatedCount\":" ++ jsonNat curatedSteps.length ++ ",")
  h.putStr ("\"fuzzCount\":" ++ jsonNat fuzzCount ++ ",")
  h.putStr ("\"initialWorld\":" ++ jsonInitialWorld ++ ",")
  h.putStr "\"curated\":["
  writeCuratedStream h initialWorld 0 curatedSteps
  h.putStr "],\"randomFuzz\":["
  let st0 : FuzzState := { world := initialWorld, seed := seed0, nextVid := 20, nextEid := 20, splitsDone := 0 }
  writeFuzzStream h 0 st0 fuzzCount
  h.putStr "]}\n"
  h.flush

end Mo2dV9.ExportTrace

def main (args : List String) : IO Unit := do
  let outPath := match args with
    | p :: _ => p
    | []     => "verify/vectors/world_machine_trace.json"
  Mo2dV9.ExportTrace.exportTraceToFile outPath 1000
  IO.println s!"Wrote Lean 4 Golden Trace to {outPath}"
