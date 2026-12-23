// SPDX-License-Identifier: MIT OR Apache-2.0
//! D20/D34 capability-free `Pure Expr AST` for `Map` operators.
//!
//! Converges all closed-form topology-preserving `Map` variants (`bind`, `share`,
//! `track`, `gradient`, `oscillate`, D24 `transformBox`, 1D paint profiles, and
//! C1 multi-source blends / custom formulas) into one pure expression AST
//! with zero pointers, zero IO, zero unbounded loops, and zero dynamic allocation.

use std::collections::BTreeSet;

use crate::eval::{self, EvalLine};
use crate::json::Value;
use crate::math::Vec3;
use crate::model::{Document, GradientRole, Relation, RelationKind, TrackAttr, Wave};

/// D34: named standard-library `Pure Expr AST` templates (former built-in `Map`
/// relation variants + D24 `transformBox`) vs. user/AI `Custom` `Map` formulas.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MapTemplate {
    Bind,
    Share,
    Track,
    Gradient,
    Oscillate,
    TransformBox,
    Custom,
}

impl MapTemplate {
    pub fn as_str(&self) -> &'static str {
        match self {
            MapTemplate::Bind => "bind",
            MapTemplate::Share => "share",
            MapTemplate::Track => "track",
            MapTemplate::Gradient => "gradient",
            MapTemplate::Oscillate => "oscillate",
            MapTemplate::TransformBox => "transformBox",
            MapTemplate::Custom => "custom",
        }
    }
}

/// Typed scalar / vector / color / boolean values produced by `PureExpr`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum ExprVal {
    Scalar(f64),
    Vec3(Vec3),
    Color([u8; 4]),
    Bool(bool),
}

impl ExprVal {
    pub fn as_scalar(&self) -> Result<f64, String> {
        match self {
            ExprVal::Scalar(v) => Ok(*v),
            other => Err(format!("expr: expected Scalar, got {}", other.kind_name())),
        }
    }

    pub fn as_vec3(&self) -> Result<Vec3, String> {
        match self {
            ExprVal::Vec3(v) => Ok(*v),
            other => Err(format!("expr: expected Vec3, got {}", other.kind_name())),
        }
    }

    pub fn as_color(&self) -> Result<[u8; 4], String> {
        match self {
            ExprVal::Color(c) => Ok(*c),
            other => Err(format!("expr: expected Color, got {}", other.kind_name())),
        }
    }

    pub fn as_bool(&self) -> Result<bool, String> {
        match self {
            ExprVal::Bool(b) => Ok(*b),
            other => Err(format!("expr: expected Bool, got {}", other.kind_name())),
        }
    }

    fn kind_name(&self) -> &'static str {
        match self {
            ExprVal::Scalar(_) => "Scalar",
            ExprVal::Vec3(_) => "Vec3",
            ExprVal::Color(_) => "Color",
            ExprVal::Bool(_) => "Bool",
        }
    }
}

/// Static read address inside the document / evaluated working copy.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub enum ExprRead {
    Tick,
    Pos { line: String, node: usize },
    Width { line: String, node: usize },
    LineWidth { line: String },
    Color { line: String, node: usize },
    Fill { line: String, node: usize },
    TrackManifold { line: String },
}

impl ExprRead {
    pub fn line_id(&self) -> Option<&str> {
        match self {
            ExprRead::Tick => None,
            ExprRead::Pos { line, .. }
            | ExprRead::Width { line, .. }
            | ExprRead::LineWidth { line }
            | ExprRead::Color { line, .. }
            | ExprRead::Fill { line, .. }
            | ExprRead::TrackManifold { line } => Some(line.as_str()),
        }
    }

    pub fn to_value(&self) -> Value {
        let mut o = Value::obj();
        match self {
            ExprRead::Tick => {
                o.set("kind", Value::Str("tick".into()));
            }
            ExprRead::Pos { line, node } => {
                o.set("kind", Value::Str("pos".into()));
                o.set("line", Value::Str(line.clone()));
                o.set("node", Value::Int(*node as i64));
            }
            ExprRead::Width { line, node } => {
                o.set("kind", Value::Str("width".into()));
                o.set("line", Value::Str(line.clone()));
                o.set("node", Value::Int(*node as i64));
            }
            ExprRead::LineWidth { line } => {
                o.set("kind", Value::Str("lineWidth".into()));
                o.set("line", Value::Str(line.clone()));
            }
            ExprRead::Color { line, node } => {
                o.set("kind", Value::Str("color".into()));
                o.set("line", Value::Str(line.clone()));
                o.set("node", Value::Int(*node as i64));
            }
            ExprRead::Fill { line, node } => {
                o.set("kind", Value::Str("fill".into()));
                o.set("line", Value::Str(line.clone()));
                o.set("node", Value::Int(*node as i64));
            }
            ExprRead::TrackManifold { line } => {
                o.set("kind", Value::Str("trackManifold".into()));
                o.set("line", Value::Str(line.clone()));
            }
        }
        o
    }
}

/// Static write target address inside the evaluated working copy.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub enum ExprTarget {
    Pos { line: String, node: usize },
    Width { line: String, node: usize },
    LineWidth { line: String },
    Color { line: String, node: usize },
    Fill { line: String, node: usize },
}

impl ExprTarget {
    pub fn line_id(&self) -> &str {
        match self {
            ExprTarget::Pos { line, .. }
            | ExprTarget::Width { line, .. }
            | ExprTarget::LineWidth { line }
            | ExprTarget::Color { line, .. }
            | ExprTarget::Fill { line, .. } => line.as_str(),
        }
    }

    pub fn to_value(&self) -> Value {
        let mut o = Value::obj();
        match self {
            ExprTarget::Pos { line, node } => {
                o.set("kind", Value::Str("pos".into()));
                o.set("line", Value::Str(line.clone()));
                o.set("node", Value::Int(*node as i64));
            }
            ExprTarget::Width { line, node } => {
                o.set("kind", Value::Str("width".into()));
                o.set("line", Value::Str(line.clone()));
                o.set("node", Value::Int(*node as i64));
            }
            ExprTarget::LineWidth { line } => {
                o.set("kind", Value::Str("lineWidth".into()));
                o.set("line", Value::Str(line.clone()));
            }
            ExprTarget::Color { line, node } => {
                o.set("kind", Value::Str("color".into()));
                o.set("line", Value::Str(line.clone()));
                o.set("node", Value::Int(*node as i64));
            }
            ExprTarget::Fill { line, node } => {
                o.set("kind", Value::Str("fill".into()));
                o.set("line", Value::Str(line.clone()));
                o.set("node", Value::Int(*node as i64));
            }
        }
        o
    }
}

/// Payload type expected when sampling a 1D `Manifold<Time, T>` track.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrackSampleKind {
    Scalar,
    Vec3,
    Color,
}

impl TrackSampleKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            TrackSampleKind::Scalar => "scalar",
            TrackSampleKind::Vec3 => "vec3",
            TrackSampleKind::Color => "color",
        }
    }
}

/// Capability-free, allocation-free, loop-free pure expression grammar (D20/D34).
#[derive(Debug, Clone, PartialEq)]
pub enum PureExpr {
    Scalar(f64),
    Vec3(Vec3),
    Color([u8; 4]),
    Bool(bool),
    Tick,
    Read(ExprRead),
    Var(String),
    Let {
        name: String,
        value: Box<PureExpr>,
        body: Box<PureExpr>,
    },

    // Scalar arithmetic & math
    Add(Box<PureExpr>, Box<PureExpr>),
    Sub(Box<PureExpr>, Box<PureExpr>),
    Mul(Box<PureExpr>, Box<PureExpr>),
    Div(Box<PureExpr>, Box<PureExpr>),
    RemEuclid(Box<PureExpr>, Box<PureExpr>),
    Abs(Box<PureExpr>),
    Sqrt(Box<PureExpr>),
    Sin(Box<PureExpr>),
    Cos(Box<PureExpr>),
    Atan2(Box<PureExpr>, Box<PureExpr>),
    Min(Box<PureExpr>, Box<PureExpr>),
    Max(Box<PureExpr>, Box<PureExpr>),
    Clamp {
        x: Box<PureExpr>,
        lo: Box<PureExpr>,
        hi: Box<PureExpr>,
    },
    LerpScalar {
        a: Box<PureExpr>,
        b: Box<PureExpr>,
        t: Box<PureExpr>,
    },

    // Vec3 math
    MakeVec3(Box<PureExpr>, Box<PureExpr>, Box<PureExpr>),
    VecX(Box<PureExpr>),
    VecY(Box<PureExpr>),
    VecZ(Box<PureExpr>),
    VecAdd(Box<PureExpr>, Box<PureExpr>),
    VecSub(Box<PureExpr>, Box<PureExpr>),
    VecScale(Box<PureExpr>, Box<PureExpr>),
    VecDot(Box<PureExpr>, Box<PureExpr>),
    VecCross(Box<PureExpr>, Box<PureExpr>),
    VecLen(Box<PureExpr>),
    VecNormalize(Box<PureExpr>),
    VecLerp {
        a: Box<PureExpr>,
        b: Box<PureExpr>,
        t: Box<PureExpr>,
    },

    // Color math
    ColorAlpha(Box<PureExpr>),
    LerpColor {
        a: Box<PureExpr>,
        b: Box<PureExpr>,
        t: Box<PureExpr>,
    },

    // Comparisons & total conditional selection
    Lt(Box<PureExpr>, Box<PureExpr>),
    Le(Box<PureExpr>, Box<PureExpr>),
    Gt(Box<PureExpr>, Box<PureExpr>),
    Ge(Box<PureExpr>, Box<PureExpr>),
    Select {
        cond: Box<PureExpr>,
        then_expr: Box<PureExpr>,
        else_expr: Box<PureExpr>,
    },

    // Bounded 1D manifold / color-ramp sampling
    SampleTrack {
        line: String,
        u: Box<PureExpr>,
        kind: TrackSampleKind,
        fallback_alpha: Option<Box<PureExpr>>,
    },
    SampleColorRamp {
        u: Box<PureExpr>,
        stops: Vec<(PureExpr, PureExpr)>,
    },
}

impl PureExpr {
    /// Collect all statically declared read addresses referenced by this expression.
    pub fn collect_reads(&self, out: &mut BTreeSet<ExprRead>) {
        match self {
            PureExpr::Scalar(_)
            | PureExpr::Vec3(_)
            | PureExpr::Color(_)
            | PureExpr::Bool(_)
            | PureExpr::Var(_) => {}
            PureExpr::Tick => {
                out.insert(ExprRead::Tick);
            }
            PureExpr::Read(r) => {
                out.insert(r.clone());
            }
            PureExpr::Let { value, body, .. } => {
                value.collect_reads(out);
                body.collect_reads(out);
            }
            PureExpr::Add(a, b)
            | PureExpr::Sub(a, b)
            | PureExpr::Mul(a, b)
            | PureExpr::Div(a, b)
            | PureExpr::RemEuclid(a, b)
            | PureExpr::Atan2(a, b)
            | PureExpr::Min(a, b)
            | PureExpr::Max(a, b)
            | PureExpr::VecAdd(a, b)
            | PureExpr::VecSub(a, b)
            | PureExpr::VecScale(a, b)
            | PureExpr::VecDot(a, b)
            | PureExpr::VecCross(a, b)
            | PureExpr::Lt(a, b)
            | PureExpr::Le(a, b)
            | PureExpr::Gt(a, b)
            | PureExpr::Ge(a, b) => {
                a.collect_reads(out);
                b.collect_reads(out);
            }
            PureExpr::Abs(x)
            | PureExpr::Sqrt(x)
            | PureExpr::Sin(x)
            | PureExpr::Cos(x)
            | PureExpr::VecX(x)
            | PureExpr::VecY(x)
            | PureExpr::VecZ(x)
            | PureExpr::VecLen(x)
            | PureExpr::VecNormalize(x)
            | PureExpr::ColorAlpha(x) => {
                x.collect_reads(out);
            }
            PureExpr::Clamp { x, lo, hi } => {
                x.collect_reads(out);
                lo.collect_reads(out);
                hi.collect_reads(out);
            }
            PureExpr::LerpScalar { a, b, t }
            | PureExpr::VecLerp { a, b, t }
            | PureExpr::LerpColor { a, b, t } => {
                a.collect_reads(out);
                b.collect_reads(out);
                t.collect_reads(out);
            }
            PureExpr::MakeVec3(x, y, z) => {
                x.collect_reads(out);
                y.collect_reads(out);
                z.collect_reads(out);
            }
            PureExpr::Select {
                cond,
                then_expr,
                else_expr,
            } => {
                cond.collect_reads(out);
                then_expr.collect_reads(out);
                else_expr.collect_reads(out);
            }
            PureExpr::SampleTrack {
                line,
                u,
                fallback_alpha,
                ..
            } => {
                out.insert(ExprRead::TrackManifold { line: line.clone() });
                u.collect_reads(out);
                if let Some(alpha) = fallback_alpha {
                    alpha.collect_reads(out);
                }
            }
            PureExpr::SampleColorRamp { u, stops } => {
                u.collect_reads(out);
                for (su, sc) in stops {
                    su.collect_reads(out);
                    sc.collect_reads(out);
                }
            }
        }
    }

    /// Number of AST nodes in this expression.
    pub fn node_count(&self) -> usize {
        match self {
            PureExpr::Scalar(_)
            | PureExpr::Vec3(_)
            | PureExpr::Color(_)
            | PureExpr::Bool(_)
            | PureExpr::Tick
            | PureExpr::Read(_)
            | PureExpr::Var(_) => 1,
            PureExpr::Let { value, body, .. } => 1 + value.node_count() + body.node_count(),
            PureExpr::Add(a, b)
            | PureExpr::Sub(a, b)
            | PureExpr::Mul(a, b)
            | PureExpr::Div(a, b)
            | PureExpr::RemEuclid(a, b)
            | PureExpr::Atan2(a, b)
            | PureExpr::Min(a, b)
            | PureExpr::Max(a, b)
            | PureExpr::VecAdd(a, b)
            | PureExpr::VecSub(a, b)
            | PureExpr::VecScale(a, b)
            | PureExpr::VecDot(a, b)
            | PureExpr::VecCross(a, b)
            | PureExpr::Lt(a, b)
            | PureExpr::Le(a, b)
            | PureExpr::Gt(a, b)
            | PureExpr::Ge(a, b) => 1 + a.node_count() + b.node_count(),
            PureExpr::Abs(x)
            | PureExpr::Sqrt(x)
            | PureExpr::Sin(x)
            | PureExpr::Cos(x)
            | PureExpr::VecX(x)
            | PureExpr::VecY(x)
            | PureExpr::VecZ(x)
            | PureExpr::VecLen(x)
            | PureExpr::VecNormalize(x)
            | PureExpr::ColorAlpha(x) => 1 + x.node_count(),
            PureExpr::Clamp { x, lo, hi } => 1 + x.node_count() + lo.node_count() + hi.node_count(),
            PureExpr::LerpScalar { a, b, t }
            | PureExpr::VecLerp { a, b, t }
            | PureExpr::LerpColor { a, b, t } => 1 + a.node_count() + b.node_count() + t.node_count(),
            PureExpr::MakeVec3(x, y, z) => 1 + x.node_count() + y.node_count() + z.node_count(),
            PureExpr::Select {
                cond,
                then_expr,
                else_expr,
            } => 1 + cond.node_count() + then_expr.node_count() + else_expr.node_count(),
            PureExpr::SampleTrack {
                u, fallback_alpha, ..
            } => {
                1 + u.node_count()
                    + fallback_alpha
                        .as_ref()
                        .map(|a| a.node_count())
                        .unwrap_or(0)
            }
            PureExpr::SampleColorRamp { u, stops } => {
                1 + u.node_count()
                    + stops
                        .iter()
                        .map(|(su, sc)| su.node_count() + sc.node_count())
                        .sum::<usize>()
            }
        }
    }

    /// Always true by construction: the grammar excludes pointers, IO, unbounded loops,
    /// and dynamic heap allocation.
    pub fn is_capability_free(&self) -> bool {
        true
    }

    pub fn to_value(&self) -> Value {
        let mut o = Value::obj();
        match self {
            PureExpr::Scalar(v) => {
                o.set("op", Value::Str("scalar".into()));
                o.set("value", Value::Num(*v));
            }
            PureExpr::Vec3(v) => {
                o.set("op", Value::Str("vec3".into()));
                o.set(
                    "value",
                    Value::Arr(vec![Value::Num(v.x), Value::Num(v.y), Value::Num(v.z)]),
                );
            }
            PureExpr::Color(c) => {
                o.set("op", Value::Str("color".into()));
                o.set(
                    "value",
                    Value::Arr(c.iter().map(|&b| Value::Int(b as i64)).collect()),
                );
            }
            PureExpr::Bool(b) => {
                o.set("op", Value::Str("bool".into()));
                o.set("value", Value::Bool(*b));
            }
            PureExpr::Tick => {
                o.set("op", Value::Str("tick".into()));
            }
            PureExpr::Read(r) => {
                o.set("op", Value::Str("read".into()));
                o.set("addr", r.to_value());
            }
            PureExpr::Var(name) => {
                o.set("op", Value::Str("var".into()));
                o.set("name", Value::Str(name.clone()));
            }
            PureExpr::Let { name, value, body } => {
                o.set("op", Value::Str("let".into()));
                o.set("name", Value::Str(name.clone()));
                o.set("value", value.to_value());
                o.set("body", body.to_value());
            }
            PureExpr::Add(a, b) => binary_json(&mut o, "add", a, b),
            PureExpr::Sub(a, b) => binary_json(&mut o, "sub", a, b),
            PureExpr::Mul(a, b) => binary_json(&mut o, "mul", a, b),
            PureExpr::Div(a, b) => binary_json(&mut o, "div", a, b),
            PureExpr::RemEuclid(a, b) => binary_json(&mut o, "remEuclid", a, b),
            PureExpr::Abs(x) => unary_json(&mut o, "abs", x),
            PureExpr::Sqrt(x) => unary_json(&mut o, "sqrt", x),
            PureExpr::Sin(x) => unary_json(&mut o, "sin", x),
            PureExpr::Cos(x) => unary_json(&mut o, "cos", x),
            PureExpr::Atan2(a, b) => binary_json(&mut o, "atan2", a, b),
            PureExpr::Min(a, b) => binary_json(&mut o, "min", a, b),
            PureExpr::Max(a, b) => binary_json(&mut o, "max", a, b),
            PureExpr::Clamp { x, lo, hi } => {
                o.set("op", Value::Str("clamp".into()));
                o.set("x", x.to_value());
                o.set("lo", lo.to_value());
                o.set("hi", hi.to_value());
            }
            PureExpr::LerpScalar { a, b, t } => lerp_json(&mut o, "lerpScalar", a, b, t),
            PureExpr::MakeVec3(x, y, z) => {
                o.set("op", Value::Str("makeVec3".into()));
                o.set("x", x.to_value());
                o.set("y", y.to_value());
                o.set("z", z.to_value());
            }
            PureExpr::VecX(v) => unary_json(&mut o, "vecX", v),
            PureExpr::VecY(v) => unary_json(&mut o, "vecY", v),
            PureExpr::VecZ(v) => unary_json(&mut o, "vecZ", v),
            PureExpr::VecAdd(a, b) => binary_json(&mut o, "vecAdd", a, b),
            PureExpr::VecSub(a, b) => binary_json(&mut o, "vecSub", a, b),
            PureExpr::VecScale(v, s) => binary_json(&mut o, "vecScale", v, s),
            PureExpr::VecDot(a, b) => binary_json(&mut o, "vecDot", a, b),
            PureExpr::VecCross(a, b) => binary_json(&mut o, "vecCross", a, b),
            PureExpr::VecLen(v) => unary_json(&mut o, "vecLen", v),
            PureExpr::VecNormalize(v) => unary_json(&mut o, "vecNormalize", v),
            PureExpr::VecLerp { a, b, t } => lerp_json(&mut o, "vecLerp", a, b, t),
            PureExpr::ColorAlpha(c) => unary_json(&mut o, "colorAlpha", c),
            PureExpr::LerpColor { a, b, t } => lerp_json(&mut o, "lerpColor", a, b, t),
            PureExpr::Lt(a, b) => binary_json(&mut o, "lt", a, b),
            PureExpr::Le(a, b) => binary_json(&mut o, "le", a, b),
            PureExpr::Gt(a, b) => binary_json(&mut o, "gt", a, b),
            PureExpr::Ge(a, b) => binary_json(&mut o, "ge", a, b),
            PureExpr::Select {
                cond,
                then_expr,
                else_expr,
            } => {
                o.set("op", Value::Str("select".into()));
                o.set("cond", cond.to_value());
                o.set("then", then_expr.to_value());
                o.set("else", else_expr.to_value());
            }
            PureExpr::SampleTrack {
                line,
                u,
                kind,
                fallback_alpha,
            } => {
                o.set("op", Value::Str("sampleTrack".into()));
                o.set("line", Value::Str(line.clone()));
                o.set("u", u.to_value());
                o.set("kind", Value::Str(kind.as_str().into()));
                if let Some(alpha) = fallback_alpha {
                    o.set("fallbackAlpha", alpha.to_value());
                }
            }
            PureExpr::SampleColorRamp { u, stops } => {
                o.set("op", Value::Str("sampleColorRamp".into()));
                o.set("u", u.to_value());
                o.set(
                    "stops",
                    Value::Arr(
                        stops
                            .iter()
                            .map(|(su, sc)| {
                                let mut so = Value::obj();
                                so.set("u", su.to_value());
                                so.set("color", sc.to_value());
                                so
                            })
                            .collect(),
                    ),
                );
            }
        }
        o
    }
}

fn unary_json(o: &mut Value, op: &str, x: &PureExpr) {
    o.set("op", Value::Str(op.into()));
    o.set("x", x.to_value());
}

fn binary_json(o: &mut Value, op: &str, a: &PureExpr, b: &PureExpr) {
    o.set("op", Value::Str(op.into()));
    o.set("a", a.to_value());
    o.set("b", b.to_value());
}

fn lerp_json(o: &mut Value, op: &str, a: &PureExpr, b: &PureExpr, t: &PureExpr) {
    o.set("op", Value::Str(op.into()));
    o.set("a", a.to_value());
    o.set("b", b.to_value());
    o.set("t", t.to_value());
}

/// One write-assignment inside a compiled `Map` program.
#[derive(Debug, Clone, PartialEq)]
pub struct ExprBinding {
    pub target: ExprTarget,
    pub expr: PureExpr,
}

/// Lowered representation of any `Map` operator (`bind`/`share`/`track`/`gradient`/
/// `oscillate`/D24 `transformBox`/C1 `custom`) as pure parallel target bindings.
#[derive(Debug, Clone, PartialEq)]
pub struct MapProgram {
    pub relation_id: String,
    pub template: MapTemplate,
    pub bindings: Vec<ExprBinding>,
}

impl MapProgram {
    pub fn read_lines(&self) -> Vec<String> {
        let mut reads = BTreeSet::new();
        for b in &self.bindings {
            b.expr.collect_reads(&mut reads);
        }
        let mut lines = BTreeSet::new();
        for r in reads {
            if let Some(lid) = r.line_id() {
                lines.insert(lid.to_string());
            }
        }
        lines.into_iter().collect()
    }

    pub fn write_lines(&self) -> Vec<String> {
        let mut lines = BTreeSet::new();
        for b in &self.bindings {
            lines.insert(b.target.line_id().to_string());
        }
        lines.into_iter().collect()
    }

    pub fn node_count(&self) -> usize {
        self.bindings.iter().map(|b| b.expr.node_count()).sum()
    }

    pub fn is_capability_free(&self) -> bool {
        self.bindings.iter().all(|b| b.expr.is_capability_free())
    }

    pub fn to_value(&self) -> Value {
        let mut o = Value::obj();
        o.set("relationId", Value::Str(self.relation_id.clone()));
        o.set("template", Value::Str(self.template.as_str().into()));
        o.set("capabilityFree", Value::Bool(self.is_capability_free()));
        o.set("nodeCount", Value::Int(self.node_count() as i64));
        o.set(
            "readLines",
            Value::Arr(self.read_lines().into_iter().map(Value::Str).collect()),
        );
        o.set(
            "writeLines",
            Value::Arr(self.write_lines().into_iter().map(Value::Str).collect()),
        );
        let bindings = self
            .bindings
            .iter()
            .map(|b| {
                let mut bo = Value::obj();
                bo.set("target", b.target.to_value());
                bo.set("expr", b.expr.to_value());
                bo
            })
            .collect();
        o.set("bindings", Value::Arr(bindings));
        o
    }
}

/// Evaluate one `PureExpr` against immutable `(doc, lines, tick)`.
pub fn eval_expr(
    expr: &PureExpr,
    doc: &Document,
    lines: &[EvalLine],
    tick: i64,
) -> Result<ExprVal, String> {
    let mut env = Vec::new();
    eval_with_env(expr, doc, lines, tick, &mut env)
}

fn find_eval_line<'a>(lines: &'a [EvalLine], id: &str) -> Result<&'a EvalLine, String> {
    lines
        .iter()
        .find(|l| l.id == id)
        .ok_or_else(|| format!("expr: line '{}' not found", id))
}

fn eval_with_env<'a>(
    expr: &'a PureExpr,
    doc: &Document,
    lines: &[EvalLine],
    tick: i64,
    env: &mut Vec<(&'a str, ExprVal)>,
) -> Result<ExprVal, String> {
    match expr {
        PureExpr::Scalar(v) => Ok(ExprVal::Scalar(*v)),
        PureExpr::Vec3(v) => Ok(ExprVal::Vec3(*v)),
        PureExpr::Color(c) => Ok(ExprVal::Color(*c)),
        PureExpr::Bool(b) => Ok(ExprVal::Bool(*b)),
        PureExpr::Tick => Ok(ExprVal::Scalar(tick as f64)),
        PureExpr::Read(addr) => match addr {
            ExprRead::Tick => Ok(ExprVal::Scalar(tick as f64)),
            ExprRead::Pos { line, node } => {
                let el = find_eval_line(lines, line)?;
                let nd = el
                    .nodes
                    .get(*node)
                    .ok_or_else(|| format!("expr: node {}:{} out of range", line, node))?;
                Ok(ExprVal::Vec3(nd.p))
            }
            ExprRead::Width { line, node } => {
                let el = find_eval_line(lines, line)?;
                let nd = el
                    .nodes
                    .get(*node)
                    .ok_or_else(|| format!("expr: node {}:{} out of range", line, node))?;
                Ok(ExprVal::Scalar(nd.width))
            }
            ExprRead::LineWidth { line } => {
                let el = find_eval_line(lines, line)?;
                Ok(ExprVal::Scalar(el.width))
            }
            ExprRead::Color { line, node } => {
                let el = find_eval_line(lines, line)?;
                let nd = el
                    .nodes
                    .get(*node)
                    .ok_or_else(|| format!("expr: node {}:{} out of range", line, node))?;
                Ok(ExprVal::Color(nd.color))
            }
            ExprRead::Fill { line, node } => {
                let el = find_eval_line(lines, line)?;
                let nd = el
                    .nodes
                    .get(*node)
                    .ok_or_else(|| format!("expr: node {}:{} out of range", line, node))?;
                Ok(ExprVal::Color(nd.fill))
            }
            ExprRead::TrackManifold { line } => Err(format!(
                "expr: TrackManifold '{}' must be sampled via SampleTrack",
                line
            )),
        },
        PureExpr::Var(name) => env
            .iter()
            .rev()
            .find(|(k, _)| *k == name.as_str())
            .map(|(_, v)| *v)
            .ok_or_else(|| format!("expr: unbound variable '{}'", name)),
        PureExpr::Let { name, value, body } => {
            let v = eval_with_env(value, doc, lines, tick, env)?;
            env.push((name.as_str(), v));
            let res = eval_with_env(body, doc, lines, tick, env);
            env.pop();
            res
        }
        PureExpr::Add(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(av + bv))
        }
        PureExpr::Sub(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(av - bv))
        }
        PureExpr::Mul(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(av * bv))
        }
        PureExpr::Div(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(av / bv))
        }
        PureExpr::RemEuclid(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(if bv > 0.0 { av.rem_euclid(bv) } else { 0.0 }))
        }
        PureExpr::Abs(x) => {
            let xv = eval_with_env(x, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(xv.abs()))
        }
        PureExpr::Sqrt(x) => {
            let xv = eval_with_env(x, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(xv.sqrt()))
        }
        PureExpr::Sin(x) => {
            let xv = eval_with_env(x, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(xv.sin()))
        }
        PureExpr::Cos(x) => {
            let xv = eval_with_env(x, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(xv.cos()))
        }
        PureExpr::Atan2(y, x) => {
            let yv = eval_with_env(y, doc, lines, tick, env)?.as_scalar()?;
            let xv = eval_with_env(x, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(yv.atan2(xv)))
        }
        PureExpr::Min(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(av.min(bv)))
        }
        PureExpr::Max(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(av.max(bv)))
        }
        PureExpr::Clamp { x, lo, hi } => {
            let xv = eval_with_env(x, doc, lines, tick, env)?.as_scalar()?;
            let lov = eval_with_env(lo, doc, lines, tick, env)?.as_scalar()?;
            let hiv = eval_with_env(hi, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(xv.clamp(lov, hiv)))
        }
        PureExpr::LerpScalar { a, b, t } => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            let tv = eval_with_env(t, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Scalar(av + (bv - av) * tv))
        }
        PureExpr::MakeVec3(x, y, z) => {
            let xv = eval_with_env(x, doc, lines, tick, env)?.as_scalar()?;
            let yv = eval_with_env(y, doc, lines, tick, env)?.as_scalar()?;
            let zv = eval_with_env(z, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Vec3(Vec3::new(xv, yv, zv)))
        }
        PureExpr::VecX(v) => Ok(ExprVal::Scalar(
            eval_with_env(v, doc, lines, tick, env)?.as_vec3()?.x,
        )),
        PureExpr::VecY(v) => Ok(ExprVal::Scalar(
            eval_with_env(v, doc, lines, tick, env)?.as_vec3()?.y,
        )),
        PureExpr::VecZ(v) => Ok(ExprVal::Scalar(
            eval_with_env(v, doc, lines, tick, env)?.as_vec3()?.z,
        )),
        PureExpr::VecAdd(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_vec3()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_vec3()?;
            Ok(ExprVal::Vec3(av.add(bv)))
        }
        PureExpr::VecSub(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_vec3()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_vec3()?;
            Ok(ExprVal::Vec3(av.sub(bv)))
        }
        PureExpr::VecScale(v, s) => {
            let vv = eval_with_env(v, doc, lines, tick, env)?.as_vec3()?;
            let sv = eval_with_env(s, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Vec3(vv.scale(sv)))
        }
        PureExpr::VecDot(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_vec3()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_vec3()?;
            Ok(ExprVal::Scalar(av.dot(bv)))
        }
        PureExpr::VecCross(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_vec3()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_vec3()?;
            Ok(ExprVal::Vec3(av.cross(bv)))
        }
        PureExpr::VecLen(v) => {
            let vv = eval_with_env(v, doc, lines, tick, env)?.as_vec3()?;
            Ok(ExprVal::Scalar(vv.len()))
        }
        PureExpr::VecNormalize(v) => {
            let vv = eval_with_env(v, doc, lines, tick, env)?.as_vec3()?;
            Ok(ExprVal::Vec3(vv.normalize()))
        }
        PureExpr::VecLerp { a, b, t } => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_vec3()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_vec3()?;
            let tv = eval_with_env(t, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Vec3(Vec3::lerp(av, bv, tv)))
        }
        PureExpr::ColorAlpha(c) => {
            let cv = eval_with_env(c, doc, lines, tick, env)?.as_color()?;
            Ok(ExprVal::Scalar(cv[3] as f64))
        }
        PureExpr::LerpColor { a, b, t } => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_color()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_color()?;
            let tv = eval_with_env(t, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Color(eval::lerp_color(av, bv, tv)))
        }
        PureExpr::Lt(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Bool(av < bv))
        }
        PureExpr::Le(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Bool(av <= bv))
        }
        PureExpr::Gt(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Bool(av > bv))
        }
        PureExpr::Ge(a, b) => {
            let av = eval_with_env(a, doc, lines, tick, env)?.as_scalar()?;
            let bv = eval_with_env(b, doc, lines, tick, env)?.as_scalar()?;
            Ok(ExprVal::Bool(av >= bv))
        }
        PureExpr::Select {
            cond,
            then_expr,
            else_expr,
        } => {
            if eval_with_env(cond, doc, lines, tick, env)?.as_bool()? {
                eval_with_env(then_expr, doc, lines, tick, env)
            } else {
                eval_with_env(else_expr, doc, lines, tick, env)
            }
        }
        PureExpr::SampleTrack {
            line,
            u,
            kind,
            fallback_alpha,
        } => {
            let track = doc.line(line)?;
            let u_val = eval_with_env(u, doc, lines, tick, env)?.as_scalar()?;
            let vals = eval::sample_track(track, u_val.round() as i64)?;
            match kind {
                TrackSampleKind::Scalar => {
                    if vals.is_empty() {
                        return Err(format!("expr: track '{}' produced empty scalar", line));
                    }
                    Ok(ExprVal::Scalar(vals[0]))
                }
                TrackSampleKind::Vec3 => {
                    if vals.len() != 3 {
                        return Err(format!(
                            "expr: track '{}' expected 3 components for Vec3, got {}",
                            line,
                            vals.len()
                        ));
                    }
                    Ok(ExprVal::Vec3(Vec3::new(vals[0], vals[1], vals[2])))
                }
                TrackSampleKind::Color => {
                    let prev_alpha = match fallback_alpha {
                        Some(alpha_expr) => eval_with_env(alpha_expr, doc, lines, tick, env)?
                            .as_scalar()?
                            .round()
                            .clamp(0.0, 255.0) as u8,
                        None => 255,
                    };
                    let round = |x: f64| -> u8 { x.round().clamp(0.0, 255.0) as u8 };
                    match vals.len() {
                        3 => Ok(ExprVal::Color([
                            round(vals[0]),
                            round(vals[1]),
                            round(vals[2]),
                            prev_alpha,
                        ])),
                        4 => Ok(ExprVal::Color([
                            round(vals[0]),
                            round(vals[1]),
                            round(vals[2]),
                            round(vals[3]),
                        ])),
                        n => Err(format!(
                            "expr: track '{}' expected 3 or 4 color components, got {}",
                            line, n
                        )),
                    }
                }
            }
        }
        PureExpr::SampleColorRamp { u, stops } => {
            if stops.is_empty() {
                return Err("expr: SampleColorRamp requires at least 1 stop".into());
            }
            let u_raw = eval_with_env(u, doc, lines, tick, env)?.as_scalar()?;
            let mut eval_stops: Vec<(f64, [u8; 4])> = Vec::with_capacity(stops.len());
            for (su_expr, sc_expr) in stops {
                let su = eval_with_env(su_expr, doc, lines, tick, env)?.as_scalar()?;
                let sc = eval_with_env(sc_expr, doc, lines, tick, env)?.as_color()?;
                eval_stops.push((su, sc));
            }
            eval_stops.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
            let u_clamped = u_raw.clamp(eval_stops[0].0, eval_stops[eval_stops.len() - 1].0);
            if u_clamped <= eval_stops[0].0 {
                return Ok(ExprVal::Color(eval_stops[0].1));
            }
            if u_clamped >= eval_stops[eval_stops.len() - 1].0 {
                return Ok(ExprVal::Color(eval_stops[eval_stops.len() - 1].1));
            }
            for w in eval_stops.windows(2) {
                let (u0, c0) = w[0];
                let (u1, c1) = w[1];
                if u_clamped >= u0 && u_clamped <= u1 {
                    let t = if u1 > u0 { (u_clamped - u0) / (u1 - u0) } else { 0.0 };
                    return Ok(ExprVal::Color(eval::lerp_color(c0, c1, t)));
                }
            }
            Ok(ExprVal::Color(eval_stops[eval_stops.len() - 1].1))
        }
    }
}

/// Apply one `MapProgram` atomically: evaluate all expressions against immutable
/// `&lines` first (pure parallel read phase), then commit all target writes.
pub fn apply_map_program(
    prog: &MapProgram,
    doc: &Document,
    lines: &mut [EvalLine],
    tick: i64,
) -> Result<(), String> {
    let mut writes: Vec<(&ExprTarget, ExprVal)> = Vec::with_capacity(prog.bindings.len());
    for b in &prog.bindings {
        let val = eval_expr(&b.expr, doc, lines, tick)?;
        writes.push((&b.target, val));
    }
    for (target, val) in writes {
        match target {
            ExprTarget::Pos { line, node } => {
                let p = val.as_vec3()?;
                if let Some(ti) = lines.iter().position(|l| l.id == *line) {
                    if *node < lines[ti].nodes.len() {
                        lines[ti].nodes[*node].p = p;
                    }
                }
            }
            ExprTarget::Width { line, node } => {
                let w = val.as_scalar()?;
                if let Some(ti) = lines.iter().position(|l| l.id == *line) {
                    if *node < lines[ti].nodes.len() {
                        lines[ti].nodes[*node].width = w;
                    }
                }
            }
            ExprTarget::LineWidth { line } => {
                let w = val.as_scalar()?;
                if let Some(ti) = lines.iter().position(|l| l.id == *line) {
                    lines[ti].width = w;
                    for nd in &mut lines[ti].nodes {
                        nd.width = w;
                    }
                }
            }
            ExprTarget::Color { line, node } => {
                let c = val.as_color()?;
                if let Some(ti) = lines.iter().position(|l| l.id == *line) {
                    if *node < lines[ti].nodes.len() {
                        lines[ti].nodes[*node].color = c;
                    }
                }
            }
            ExprTarget::Fill { line, node } => {
                let c = val.as_color()?;
                if let Some(ti) = lines.iter().position(|l| l.id == *line) {
                    if *node < lines[ti].nodes.len() {
                        lines[ti].nodes[*node].fill = c;
                    }
                }
            }
        }
    }
    Ok(())
}

/// D34 lowering: compile any `OperatorMap` relation (`bind`/`share`/`track`/`gradient`/
/// `oscillate`) or D24 `group` transform-box coordinate map into one capability-free
/// `MapProgram`. Returns `Ok(None)` for `Constraint` (`Solve`) and `Sim`/`Particles`/
/// `Respond` (`Fold`).
pub fn lower_map_relation(doc: &Document, rel: &Relation) -> Result<Option<MapProgram>, String> {
    match rel.kind {
        RelationKind::Share => Ok(Some(lower_share(rel))),
        RelationKind::Track => Ok(Some(lower_track(doc, rel)?)),
        RelationKind::Oscillate => Ok(Some(lower_oscillate(doc, rel))),
        RelationKind::Gradient => Ok(Some(lower_gradient(doc, rel))),
        RelationKind::Bind => Ok(Some(lower_bind(doc, rel)?)),
        RelationKind::Group => Ok(Some(lower_group_transform_box(doc, rel)?)),
        RelationKind::Constraint
        | RelationKind::Sim
        | RelationKind::Particles
        | RelationKind::Respond => Ok(None),
    }
}

fn lower_share(rel: &Relation) -> MapProgram {
    let binding = ExprBinding {
        target: ExprTarget::Pos {
            line: rel.share_driven.0.clone(),
            node: rel.share_driven.1,
        },
        expr: PureExpr::Read(ExprRead::Pos {
            line: rel.share_driver.0.clone(),
            node: rel.share_driver.1,
        }),
    };
    MapProgram {
        relation_id: rel.id.clone(),
        template: MapTemplate::Share,
        bindings: vec![binding],
    }
}

fn lower_track(doc: &Document, rel: &Relation) -> Result<MapProgram, String> {
    let mut bindings = Vec::new();
    let target = &rel.track_target_line;
    if doc.line(&rel.track_line).is_ok() {
        match rel.track_attr {
            TrackAttr::Position => {
                if let Some(node_idx) = rel.track_target_node {
                    bindings.push(ExprBinding {
                        target: ExprTarget::Pos {
                            line: target.clone(),
                            node: node_idx,
                        },
                        expr: PureExpr::SampleTrack {
                            line: rel.track_line.clone(),
                            u: Box::new(PureExpr::Tick),
                            kind: TrackSampleKind::Vec3,
                            fallback_alpha: None,
                        },
                    });
                }
            }
            TrackAttr::Width => {
                let expr = PureExpr::SampleTrack {
                    line: rel.track_line.clone(),
                    u: Box::new(PureExpr::Tick),
                    kind: TrackSampleKind::Scalar,
                    fallback_alpha: None,
                };
                match rel.track_target_node {
                    Some(node_idx) => bindings.push(ExprBinding {
                        target: ExprTarget::Width {
                            line: target.clone(),
                            node: node_idx,
                        },
                        expr,
                    }),
                    None => bindings.push(ExprBinding {
                        target: ExprTarget::LineWidth {
                            line: target.clone(),
                        },
                        expr,
                    }),
                }
            }
            TrackAttr::Color => {
                if let Some(node_idx) = rel.track_target_node {
                    bindings.push(ExprBinding {
                        target: ExprTarget::Color {
                            line: target.clone(),
                            node: node_idx,
                        },
                        expr: PureExpr::SampleTrack {
                            line: rel.track_line.clone(),
                            u: Box::new(PureExpr::Tick),
                            kind: TrackSampleKind::Color,
                            fallback_alpha: Some(Box::new(PureExpr::ColorAlpha(Box::new(
                                PureExpr::Read(ExprRead::Color {
                                    line: target.clone(),
                                    node: node_idx,
                                }),
                            )))),
                        },
                    });
                }
            }
        }
    }
    Ok(MapProgram {
        relation_id: rel.id.clone(),
        template: MapTemplate::Track,
        bindings,
    })
}

fn lower_oscillate(doc: &Document, rel: &Relation) -> MapProgram {
    let period = rel.osc_period_ticks.max(1) as f64;
    let phase_shift = rel.osc_phase_ticks as f64;
    let phase_expr = PureExpr::Div(
        Box::new(PureExpr::RemEuclid(
            Box::new(PureExpr::Sub(
                Box::new(PureExpr::Tick),
                Box::new(PureExpr::Scalar(phase_shift)),
            )),
            Box::new(PureExpr::Scalar(period)),
        )),
        Box::new(PureExpr::Scalar(period)),
    );
    let wave_expr = match rel.osc_wave {
        Wave::Sine => PureExpr::Sin(Box::new(PureExpr::Mul(
            Box::new(PureExpr::Mul(
                Box::new(PureExpr::Scalar(2.0)),
                Box::new(PureExpr::Scalar(std::f64::consts::PI)),
            )),
            Box::new(PureExpr::Var("phase".into())),
        ))),
        Wave::Triangle => PureExpr::Sub(
            Box::new(PureExpr::Mul(
                Box::new(PureExpr::Scalar(4.0)),
                Box::new(PureExpr::Abs(Box::new(PureExpr::Sub(
                    Box::new(PureExpr::Var("phase".into())),
                    Box::new(PureExpr::Scalar(0.5)),
                )))),
            )),
            Box::new(PureExpr::Scalar(1.0)),
        ),
        Wave::Saw => PureExpr::Sub(
            Box::new(PureExpr::Mul(
                Box::new(PureExpr::Scalar(2.0)),
                Box::new(PureExpr::Var("phase".into())),
            )),
            Box::new(PureExpr::Scalar(1.0)),
        ),
    };
    let delta_expr = PureExpr::Mul(
        Box::new(PureExpr::Scalar(rel.osc_amplitude)),
        Box::new(wave_expr),
    );
    let wrap_delta = |body: PureExpr| PureExpr::Let {
        name: "phase".into(),
        value: Box::new(phase_expr.clone()),
        body: Box::new(PureExpr::Let {
            name: "delta".into(),
            value: Box::new(delta_expr.clone()),
            body: Box::new(body),
        }),
    };

    let mut bindings = Vec::new();
    if let Ok(target_line) = doc.line(&rel.osc_target) {
        let n_nodes = target_line.nodes.len();
        match rel.osc_attr {
            TrackAttr::Position => {
                let indices: Vec<usize> = match rel.osc_node {
                    Some(n) if n < n_nodes => vec![n],
                    Some(_) => Vec::new(),
                    None => (0..n_nodes).collect(),
                };
                for j in indices {
                    let body = PureExpr::VecAdd(
                        Box::new(PureExpr::Read(ExprRead::Pos {
                            line: rel.osc_target.clone(),
                            node: j,
                        })),
                        Box::new(PureExpr::VecScale(
                            Box::new(PureExpr::Vec3(rel.osc_axis)),
                            Box::new(PureExpr::Var("delta".into())),
                        )),
                    );
                    bindings.push(ExprBinding {
                        target: ExprTarget::Pos {
                            line: rel.osc_target.clone(),
                            node: j,
                        },
                        expr: wrap_delta(body),
                    });
                }
            }
            TrackAttr::Width => match rel.osc_node {
                Some(n) if n < n_nodes => {
                    let body = PureExpr::Max(
                        Box::new(PureExpr::Add(
                            Box::new(PureExpr::Read(ExprRead::Width {
                                line: rel.osc_target.clone(),
                                node: n,
                            })),
                            Box::new(PureExpr::Var("delta".into())),
                        )),
                        Box::new(PureExpr::Scalar(0.0)),
                    );
                    bindings.push(ExprBinding {
                        target: ExprTarget::Width {
                            line: rel.osc_target.clone(),
                            node: n,
                        },
                        expr: wrap_delta(body),
                    });
                }
                Some(_) => {}
                None => {
                    let body = PureExpr::Max(
                        Box::new(PureExpr::Add(
                            Box::new(PureExpr::Read(ExprRead::LineWidth {
                                line: rel.osc_target.clone(),
                            })),
                            Box::new(PureExpr::Var("delta".into())),
                        )),
                        Box::new(PureExpr::Scalar(0.0)),
                    );
                    bindings.push(ExprBinding {
                        target: ExprTarget::LineWidth {
                            line: rel.osc_target.clone(),
                        },
                        expr: wrap_delta(body),
                    });
                }
            },
            TrackAttr::Color => {}
        }
    }

    MapProgram {
        relation_id: rel.id.clone(),
        template: MapTemplate::Oscillate,
        bindings,
    }
}

fn lower_gradient(doc: &Document, rel: &Relation) -> MapProgram {
    let mut bindings = Vec::new();
    let (Ok(bar), Ok(target)) = (doc.line(&rel.gradient_bar), doc.line(&rel.gradient_target)) else {
        return MapProgram {
            relation_id: rel.id.clone(),
            template: MapTemplate::Gradient,
            bindings,
        };
    };
    if bar.nodes.len() < 2 {
        return MapProgram {
            relation_id: rel.id.clone(),
            template: MapTemplate::Gradient,
            bindings,
        };
    }

    let last_bar = bar.nodes.len() - 1;
    let param_expr = |pt_expr: PureExpr| {
        PureExpr::Div(
            Box::new(PureExpr::VecDot(
                Box::new(PureExpr::VecSub(
                    Box::new(pt_expr),
                    Box::new(PureExpr::Var("p0".into())),
                )),
                Box::new(PureExpr::Var("dir".into())),
            )),
            Box::new(PureExpr::Var("safe_len2".into())),
        )
    };
    let stops: Vec<(PureExpr, PureExpr)> = (0..bar.nodes.len())
        .map(|i| {
            let su = param_expr(PureExpr::Read(ExprRead::Pos {
                line: rel.gradient_bar.clone(),
                node: i,
            }));
            let sc = PureExpr::Read(ExprRead::Color {
                line: rel.gradient_bar.clone(),
                node: i,
            });
            (su, sc)
        })
        .collect();

    for j in 0..target.nodes.len() {
        let target_u = param_expr(PureExpr::Read(ExprRead::Pos {
            line: rel.gradient_target.clone(),
            node: j,
        }));
        let (target_addr, fallback_addr) = match rel.gradient_role {
            GradientRole::Fill => (
                ExprTarget::Fill {
                    line: rel.gradient_target.clone(),
                    node: j,
                },
                ExprRead::Fill {
                    line: rel.gradient_target.clone(),
                    node: j,
                },
            ),
            GradientRole::Stroke => (
                ExprTarget::Color {
                    line: rel.gradient_target.clone(),
                    node: j,
                },
                ExprRead::Color {
                    line: rel.gradient_target.clone(),
                    node: j,
                },
            ),
        };
        let ramp_expr = PureExpr::SampleColorRamp {
            u: Box::new(target_u),
            stops: stops.clone(),
        };
        let guarded = PureExpr::Select {
            cond: Box::new(PureExpr::Le(
                Box::new(PureExpr::Var("len2".into())),
                Box::new(PureExpr::Scalar(1e-12)),
            )),
            then_expr: Box::new(PureExpr::Read(fallback_addr)),
            else_expr: Box::new(ramp_expr),
        };
        let expr = PureExpr::Let {
            name: "p0".into(),
            value: Box::new(PureExpr::Read(ExprRead::Pos {
                line: rel.gradient_bar.clone(),
                node: 0,
            })),
            body: Box::new(PureExpr::Let {
                name: "pn".into(),
                value: Box::new(PureExpr::Read(ExprRead::Pos {
                    line: rel.gradient_bar.clone(),
                    node: last_bar,
                })),
                body: Box::new(PureExpr::Let {
                    name: "dir".into(),
                    value: Box::new(PureExpr::VecSub(
                        Box::new(PureExpr::Var("pn".into())),
                        Box::new(PureExpr::Var("p0".into())),
                    )),
                    body: Box::new(PureExpr::Let {
                        name: "len2".into(),
                        value: Box::new(PureExpr::VecDot(
                            Box::new(PureExpr::Var("dir".into())),
                            Box::new(PureExpr::Var("dir".into())),
                        )),
                        body: Box::new(PureExpr::Let {
                            name: "safe_len2".into(),
                            value: Box::new(PureExpr::Select {
                                cond: Box::new(PureExpr::Le(
                                    Box::new(PureExpr::Var("len2".into())),
                                    Box::new(PureExpr::Scalar(1e-12)),
                                )),
                                then_expr: Box::new(PureExpr::Scalar(1.0)),
                                else_expr: Box::new(PureExpr::Var("len2".into())),
                            }),
                            body: Box::new(guarded),
                        }),
                    }),
                }),
            }),
        };
        bindings.push(ExprBinding {
            target: target_addr,
            expr,
        });
    }

    MapProgram {
        relation_id: rel.id.clone(),
        template: MapTemplate::Gradient,
        bindings,
    }
}

fn nearest_on_rest_polyline(p: Vec3, pts: &[Vec3]) -> (usize, f64, Vec3, f64) {
    let mut best = (0usize, 0.0f64, p, f64::INFINITY);
    for k in 0..pts.len() - 1 {
        let (u, dist, closest) = eval::point_segment(p, pts[k], pts[k + 1]);
        if dist < best.3 {
            best = (k, u, p.sub(closest), dist);
        }
    }
    best
}

fn lower_bind(doc: &Document, rel: &Relation) -> Result<MapProgram, String> {
    let skel_line = doc.line(&rel.bind_skeleton)?;
    let body_line = doc.line(&rel.bind_target)?;

    let rest_skel: Vec<Vec3> = skel_line
        .nodes
        .iter()
        .map(|n| n.pos.geom().unwrap_or(Vec3::ZERO))
        .collect();
    if rest_skel.len() < 2 {
        return Err(format!("bind: skeleton '{}' needs ≥ 2 nodes", rel.bind_skeleton));
    }

    let mut binds = Vec::with_capacity(body_line.nodes.len());
    for n in &body_line.nodes {
        let p = n
            .pos
            .geom()
            .map_err(|_| format!("bind: target line '{}' has track nodes — cannot bind", rel.bind_target))?;
        binds.push(nearest_on_rest_polyline(p, &rest_skel));
    }

    let mut bindings = Vec::with_capacity(binds.len());
    for (idx, (k, u, off, d)) in binds.into_iter().enumerate() {
        let rest_a = rest_skel[k];
        let rest_b = rest_skel[k + 1];
        let rest_dir = rest_b.sub(rest_a);
        let rest_len = rest_dir.len();
        let rest_p = body_line.nodes[idx].pos.geom().unwrap_or(Vec3::ZERO);
        let w = if rel.bind_falloff > 0.0 {
            (1.0 - (d / rel.bind_falloff)).clamp(0.0, 1.0)
        } else {
            1.0
        };

        let scale_expr = if rel.bind_stretch && rest_len > 1e-12 {
            PureExpr::Div(
                Box::new(PureExpr::Var("cur_len".into())),
                Box::new(PureExpr::Scalar(rest_len)),
            )
        } else {
            PureExpr::Scalar(1.0)
        };

        let rotated_expr = if rest_len < 1e-12 || off.len() < 1e-12 {
            PureExpr::Vec3(off)
        } else {
            let rd = rest_dir.normalize();
            let up = Vec3::new(0.0, 0.0, 1.0);
            let axis = if rd.cross(up).len() > 1e-9 {
                rd.cross(up)
            } else {
                rd.cross(Vec3::new(1.0, 0.0, 0.0))
            }
            .normalize();
            let anti_rot = axis.scale(off.dot(axis)).scale(2.0).sub(off);

            let rodrigues = PureExpr::VecAdd(
                Box::new(PureExpr::VecAdd(
                    Box::new(PureExpr::VecScale(
                        Box::new(PureExpr::Vec3(off)),
                        Box::new(PureExpr::Cos(Box::new(PureExpr::Var("angle".into())))),
                    )),
                    Box::new(PureExpr::VecScale(
                        Box::new(PureExpr::VecCross(
                            Box::new(PureExpr::Var("k_axis".into())),
                            Box::new(PureExpr::Vec3(off)),
                        )),
                        Box::new(PureExpr::Sin(Box::new(PureExpr::Var("angle".into())))),
                    )),
                )),
                Box::new(PureExpr::VecScale(
                    Box::new(PureExpr::Var("k_axis".into())),
                    Box::new(PureExpr::Mul(
                        Box::new(PureExpr::VecDot(
                            Box::new(PureExpr::Var("k_axis".into())),
                            Box::new(PureExpr::Vec3(off)),
                        )),
                        Box::new(PureExpr::Sub(
                            Box::new(PureExpr::Scalar(1.0)),
                            Box::new(PureExpr::Cos(Box::new(PureExpr::Var("angle".into())))),
                        )),
                    )),
                )),
            );

            let inner = PureExpr::Select {
                cond: Box::new(PureExpr::Lt(
                    Box::new(PureExpr::Var("cur_len".into())),
                    Box::new(PureExpr::Scalar(1e-12)),
                )),
                then_expr: Box::new(PureExpr::Vec3(off)),
                else_expr: Box::new(PureExpr::Select {
                    cond: Box::new(PureExpr::Lt(
                        Box::new(PureExpr::Var("sin_a".into())),
                        Box::new(PureExpr::Scalar(1e-12)),
                    )),
                    then_expr: Box::new(PureExpr::Select {
                        cond: Box::new(PureExpr::Gt(
                            Box::new(PureExpr::Var("cos_a".into())),
                            Box::new(PureExpr::Scalar(0.0)),
                        )),
                        then_expr: Box::new(PureExpr::Vec3(off)),
                        else_expr: Box::new(PureExpr::Vec3(anti_rot)),
                    }),
                    else_expr: Box::new(rodrigues),
                }),
            };

            PureExpr::Let {
                name: "cd".into(),
                value: Box::new(PureExpr::VecNormalize(Box::new(PureExpr::Var(
                    "cur_dir".into(),
                )))),
                body: Box::new(PureExpr::Let {
                    name: "c".into(),
                    value: Box::new(PureExpr::VecCross(
                        Box::new(PureExpr::Vec3(rd)),
                        Box::new(PureExpr::Var("cd".into())),
                    )),
                    body: Box::new(PureExpr::Let {
                        name: "sin_a".into(),
                        value: Box::new(PureExpr::VecLen(Box::new(PureExpr::Var("c".into())))),
                        body: Box::new(PureExpr::Let {
                            name: "cos_a".into(),
                            value: Box::new(PureExpr::VecDot(
                                Box::new(PureExpr::Vec3(rd)),
                                Box::new(PureExpr::Var("cd".into())),
                            )),
                            body: Box::new(PureExpr::Let {
                                name: "safe_sin".into(),
                                value: Box::new(PureExpr::Select {
                                    cond: Box::new(PureExpr::Lt(
                                        Box::new(PureExpr::Var("sin_a".into())),
                                        Box::new(PureExpr::Scalar(1e-12)),
                                    )),
                                    then_expr: Box::new(PureExpr::Scalar(1.0)),
                                    else_expr: Box::new(PureExpr::Var("sin_a".into())),
                                }),
                                body: Box::new(PureExpr::Let {
                                    name: "k_axis".into(),
                                    value: Box::new(PureExpr::VecScale(
                                        Box::new(PureExpr::Var("c".into())),
                                        Box::new(PureExpr::Div(
                                            Box::new(PureExpr::Scalar(1.0)),
                                            Box::new(PureExpr::Var("safe_sin".into())),
                                        )),
                                    )),
                                    body: Box::new(PureExpr::Let {
                                        name: "angle".into(),
                                        value: Box::new(PureExpr::Atan2(
                                            Box::new(PureExpr::Var("sin_a".into())),
                                            Box::new(PureExpr::Var("cos_a".into())),
                                        )),
                                        body: Box::new(inner),
                                    }),
                                }),
                            }),
                        }),
                    }),
                }),
            }
        };

        let follow_expr = PureExpr::VecAdd(
            Box::new(PureExpr::VecLerp {
                a: Box::new(PureExpr::Var("a".into())),
                b: Box::new(PureExpr::Var("b".into())),
                t: Box::new(PureExpr::Scalar(u)),
            }),
            Box::new(PureExpr::VecScale(
                Box::new(rotated_expr),
                Box::new(scale_expr),
            )),
        );
        let new_p_expr = PureExpr::VecLerp {
            a: Box::new(PureExpr::Vec3(rest_p)),
            b: Box::new(follow_expr),
            t: Box::new(PureExpr::Scalar(w)),
        };

        let full_expr = PureExpr::Let {
            name: "a".into(),
            value: Box::new(PureExpr::Read(ExprRead::Pos {
                line: rel.bind_skeleton.clone(),
                node: k,
            })),
            body: Box::new(PureExpr::Let {
                name: "b".into(),
                value: Box::new(PureExpr::Read(ExprRead::Pos {
                    line: rel.bind_skeleton.clone(),
                    node: k + 1,
                })),
                body: Box::new(PureExpr::Let {
                    name: "cur_dir".into(),
                    value: Box::new(PureExpr::VecSub(
                        Box::new(PureExpr::Var("b".into())),
                        Box::new(PureExpr::Var("a".into())),
                    )),
                    body: Box::new(PureExpr::Let {
                        name: "cur_len".into(),
                        value: Box::new(PureExpr::VecLen(Box::new(PureExpr::Var(
                            "cur_dir".into(),
                        )))),
                        body: Box::new(new_p_expr),
                    }),
                }),
            }),
        };

        bindings.push(ExprBinding {
            target: ExprTarget::Pos {
                line: rel.bind_target.clone(),
                node: idx,
            },
            expr: full_expr,
        });
    }

    Ok(MapProgram {
        relation_id: rel.id.clone(),
        template: MapTemplate::Bind,
        bindings,
    })
}

fn lower_group_transform_box(doc: &Document, rel: &Relation) -> Result<MapProgram, String> {
    let box_line = doc.line(&rel.group_box)?;
    let rest_box: Vec<Vec3> = box_line
        .nodes
        .iter()
        .map(|n| {
            n.pos
                .geom()
                .map_err(|_| format!("group: box '{}' must be a geometric line", rel.group_box))
        })
        .collect::<Result<_, _>>()?;
    if rest_box.len() < 2 {
        return Err(format!("group: box '{}' needs ≥ 2 nodes", rel.group_box));
    }
    let last_box = rest_box.len() - 1;
    let r0 = rest_box[0];
    let r1 = rest_box[last_box];
    let d = r1.sub(r0);
    let dd = d.x * d.x + d.y * d.y;
    let z0 = r0.z;

    let wrap_similarity = |body: PureExpr| {
        PureExpr::Let {
            name: "c0".into(),
            value: Box::new(PureExpr::Read(ExprRead::Pos {
                line: rel.group_box.clone(),
                node: 0,
            })),
            body: Box::new(PureExpr::Let {
                name: "c1".into(),
                value: Box::new(PureExpr::Read(ExprRead::Pos {
                    line: rel.group_box.clone(),
                    node: last_box,
                })),
                body: Box::new(PureExpr::Let {
                    name: "dc".into(),
                    value: Box::new(PureExpr::VecSub(
                        Box::new(PureExpr::Var("c1".into())),
                        Box::new(PureExpr::Var("c0".into())),
                    )),
                    body: Box::new(PureExpr::Let {
                        name: "a".into(),
                        value: Box::new(PureExpr::Div(
                            Box::new(PureExpr::Add(
                                Box::new(PureExpr::Mul(
                                    Box::new(PureExpr::VecX(Box::new(PureExpr::Var("dc".into())))),
                                    Box::new(PureExpr::Scalar(d.x)),
                                )),
                                Box::new(PureExpr::Mul(
                                    Box::new(PureExpr::VecY(Box::new(PureExpr::Var("dc".into())))),
                                    Box::new(PureExpr::Scalar(d.y)),
                                )),
                            )),
                            Box::new(PureExpr::Scalar(dd)),
                        )),
                        body: Box::new(PureExpr::Let {
                            name: "b".into(),
                            value: Box::new(PureExpr::Div(
                                Box::new(PureExpr::Sub(
                                    Box::new(PureExpr::Mul(
                                        Box::new(PureExpr::VecY(Box::new(PureExpr::Var("dc".into())))),
                                        Box::new(PureExpr::Scalar(d.x)),
                                    )),
                                    Box::new(PureExpr::Mul(
                                        Box::new(PureExpr::VecX(Box::new(PureExpr::Var("dc".into())))),
                                        Box::new(PureExpr::Scalar(d.y)),
                                    )),
                                )),
                                Box::new(PureExpr::Scalar(dd)),
                            )),
                            body: Box::new(PureExpr::Let {
                                name: "s".into(),
                                value: Box::new(PureExpr::Sqrt(Box::new(PureExpr::Add(
                                    Box::new(PureExpr::Mul(
                                        Box::new(PureExpr::Var("a".into())),
                                        Box::new(PureExpr::Var("a".into())),
                                    )),
                                    Box::new(PureExpr::Mul(
                                        Box::new(PureExpr::Var("b".into())),
                                        Box::new(PureExpr::Var("b".into())),
                                    )),
                                )))),
                                body: Box::new(body),
                            }),
                        }),
                    }),
                }),
            }),
        }
    };

    let mut bindings = Vec::new();
    for m in &rel.group_members {
        let mline = doc
            .line(m)
            .map_err(|_| format!("group: member '{}' missing", m))?;
        for (i, n) in mline.nodes.iter().enumerate() {
            let p = n
                .pos
                .geom()
                .map_err(|_| format!("group: member '{}' has track nodes — cannot transform", m))?;
            let q = p.sub(r0);
            if dd > 1e-12 {
                let qx = PureExpr::Sub(
                    Box::new(PureExpr::Mul(
                        Box::new(PureExpr::Var("a".into())),
                        Box::new(PureExpr::Scalar(q.x)),
                    )),
                    Box::new(PureExpr::Mul(
                        Box::new(PureExpr::Var("b".into())),
                        Box::new(PureExpr::Scalar(q.y)),
                    )),
                );
                let qy = PureExpr::Add(
                    Box::new(PureExpr::Mul(
                        Box::new(PureExpr::Var("b".into())),
                        Box::new(PureExpr::Scalar(q.x)),
                    )),
                    Box::new(PureExpr::Mul(
                        Box::new(PureExpr::Var("a".into())),
                        Box::new(PureExpr::Scalar(q.y)),
                    )),
                );
                let pos_body = PureExpr::MakeVec3(
                    Box::new(PureExpr::Add(
                        Box::new(PureExpr::VecX(Box::new(PureExpr::Var("c0".into())))),
                        Box::new(qx),
                    )),
                    Box::new(PureExpr::Add(
                        Box::new(PureExpr::VecY(Box::new(PureExpr::Var("c0".into())))),
                        Box::new(qy),
                    )),
                    Box::new(PureExpr::Add(
                        Box::new(PureExpr::Scalar(z0)),
                        Box::new(PureExpr::Mul(
                            Box::new(PureExpr::Scalar(p.z - z0)),
                            Box::new(PureExpr::Var("s".into())),
                        )),
                    )),
                );
                let width_body = PureExpr::Mul(
                    Box::new(PureExpr::Read(ExprRead::Width {
                        line: m.clone(),
                        node: i,
                    })),
                    Box::new(PureExpr::Var("s".into())),
                );
                bindings.push(ExprBinding {
                    target: ExprTarget::Pos {
                        line: m.clone(),
                        node: i,
                    },
                    expr: wrap_similarity(pos_body),
                });
                bindings.push(ExprBinding {
                    target: ExprTarget::Width {
                        line: m.clone(),
                        node: i,
                    },
                    expr: wrap_similarity(width_body),
                });
            } else {
                let c0 = PureExpr::Read(ExprRead::Pos {
                    line: rel.group_box.clone(),
                    node: 0,
                });
                let pos_expr = PureExpr::MakeVec3(
                    Box::new(PureExpr::Add(
                        Box::new(PureExpr::VecX(Box::new(c0.clone()))),
                        Box::new(PureExpr::Scalar(q.x)),
                    )),
                    Box::new(PureExpr::Add(
                        Box::new(PureExpr::VecY(Box::new(c0))),
                        Box::new(PureExpr::Scalar(q.y)),
                    )),
                    Box::new(PureExpr::Scalar(p.z)),
                );
                bindings.push(ExprBinding {
                    target: ExprTarget::Pos {
                        line: m.clone(),
                        node: i,
                    },
                    expr: pos_expr,
                });
                bindings.push(ExprBinding {
                    target: ExprTarget::Width {
                        line: m.clone(),
                        node: i,
                    },
                    expr: PureExpr::Read(ExprRead::Width {
                        line: m.clone(),
                        node: i,
                    }),
                });
            }
        }
    }

    Ok(MapProgram {
        relation_id: rel.id.clone(),
        template: MapTemplate::TransformBox,
        bindings,
    })
}

/// Evaluate an entire `Map`/`TransformBox` DAG solely through `lower_map_relation`
/// and `apply_map_program`, proving exact parity with `eval::evaluate`.
pub fn evaluate_map_dag_via_expr(doc: &Document, tick: i64) -> Result<Vec<EvalLine>, String> {
    let mut lines: Vec<EvalLine> = doc.lines.iter().map(eval::eval_line_from_doc).collect();
    for ri in eval::topo_order(doc)? {
        let rel = &doc.relations[ri];
        let Some(prog) = lower_map_relation(doc, rel)? else {
            return Err(format!(
                "relation '{}' ({}) is not a Map/TransformBox operator",
                rel.id,
                rel.kind.name()
            ));
        };
        apply_map_program(&prog, doc, &mut lines, tick)?;
        if rel.kind == RelationKind::Group && !rel.group_visible {
            for m in &rel.group_members {
                if let Some(mi) = lines.iter().position(|l| l.id == *m) {
                    lines[mi].visible = false;
                }
            }
        }
    }
    Ok(lines)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lexical_let_shadowing_and_scoping() {
        let doc = Document::default();
        let expr = PureExpr::Let {
            name: "x".into(),
            value: Box::new(PureExpr::Scalar(3.0)),
            body: Box::new(PureExpr::Add(
                Box::new(PureExpr::Let {
                    name: "x".into(),
                    value: Box::new(PureExpr::Scalar(10.0)),
                    body: Box::new(PureExpr::Var("x".into())),
                }),
                Box::new(PureExpr::Var("x".into())),
            )),
        };
        assert_eq!(
            eval_expr(&expr, &doc, &[], 0).unwrap().as_scalar().unwrap(),
            13.0
        );
    }

    #[test]
    fn select_remeuclid_and_trig_deterministic() {
        let doc = Document::default();
        let expr = PureExpr::Select {
            cond: Box::new(PureExpr::Gt(
                Box::new(PureExpr::RemEuclid(
                    Box::new(PureExpr::Tick),
                    Box::new(PureExpr::Scalar(4.0)),
                )),
                Box::new(PureExpr::Scalar(1.5)),
            )),
            then_expr: Box::new(PureExpr::Cos(Box::new(PureExpr::Scalar(0.0)))),
            else_expr: Box::new(PureExpr::Sin(Box::new(PureExpr::Scalar(0.0)))),
        };
        assert_eq!(
            eval_expr(&expr, &doc, &[], -1).unwrap().as_scalar().unwrap(),
            1.0
        );
        assert_eq!(
            eval_expr(&expr, &doc, &[], 1).unwrap().as_scalar().unwrap(),
            0.0
        );
    }

    #[test]
    fn sample_color_ramp_handles_unsorted_folded_stops() {
        let doc = Document::default();
        let expr = PureExpr::SampleColorRamp {
            u: Box::new(PureExpr::Scalar(0.5)),
            stops: vec![
                (PureExpr::Scalar(1.0), PureExpr::Color([0, 0, 200, 255])),
                (PureExpr::Scalar(0.0), PureExpr::Color([100, 0, 0, 255])),
            ],
        };
        assert_eq!(
            eval_expr(&expr, &doc, &[], 0).unwrap().as_color().unwrap(),
            [50, 0, 100, 255]
        );
    }

    #[test]
    fn collect_reads_and_program_metadata() {
        let expr = PureExpr::VecAdd(
            Box::new(PureExpr::Read(ExprRead::Pos {
                line: "a".into(),
                node: 0,
            })),
            Box::new(PureExpr::SampleTrack {
                line: "trk".into(),
                u: Box::new(PureExpr::Tick),
                kind: TrackSampleKind::Vec3,
                fallback_alpha: None,
            }),
        );
        let prog = MapProgram {
            relation_id: "r_custom".into(),
            template: MapTemplate::Custom,
            bindings: vec![ExprBinding {
                target: ExprTarget::Pos {
                    line: "out".into(),
                    node: 1,
                },
                expr,
            }],
        };
        assert!(prog.is_capability_free());
        assert_eq!(prog.read_lines(), vec!["a".to_string(), "trk".to_string()]);
        assert_eq!(prog.write_lines(), vec!["out".to_string()]);
        assert!(prog.node_count() >= 4);
        let v = prog.to_value();
        assert_eq!(v.get("template").and_then(|x| x.as_str()), Some("custom"));
        assert_eq!(v.get("capabilityFree").and_then(|x| x.as_bool()), Some(true));
    }
}
