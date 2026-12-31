var xl = Object.defineProperty;
var Xs = (e) => {
  throw TypeError(e);
};
var _l = (e, t, n) => t in e ? xl(e, t, { enumerable: !0, configurable: !0, writable: !0, value: n }) : e[t] = n;
var Fe = (e, t, n) => _l(e, typeof t != "symbol" ? t + "" : t, n), Oi = (e, t, n) => t.has(e) || Xs("Cannot " + n);
var w = (e, t, n) => (Oi(e, t, "read from private field"), n ? n.call(e) : t.get(e)), le = (e, t, n) => t.has(e) ? Xs("Cannot add the same private member more than once") : t instanceof WeakSet ? t.add(e) : t.set(e, n), oe = (e, t, n, r) => (Oi(e, t, "write to private field"), r ? r.call(e, n) : t.set(e, n), n), be = (e, t, n) => (Oi(e, t, "access private method"), n);
const kl = "5";
var Bo;
typeof window < "u" && ((Bo = window.__svelte ?? (window.__svelte = {})).v ?? (Bo.v = /* @__PURE__ */ new Set())).add(kl);
const Ml = 1, Sl = 2, Cl = 16, Tl = 1, Al = 4, El = 8, Rl = 16, Il = 2, Ho = "[", ws = "[!", qs = "[?", xs = "]", er = {}, We = Symbol("uninitialized"), Pl = "http://www.w3.org/1999/xhtml", Wo = !1;
var Vo = Array.isArray, $l = Array.prototype.indexOf, oi = Array.prototype.includes, wi = Array.from, ai = Object.keys, li = Object.defineProperty, Tn = Object.getOwnPropertyDescriptor, Ol = Object.getOwnPropertyDescriptors, Fl = Object.prototype, zl = Array.prototype, jo = Object.getPrototypeOf, Ys = Object.isExtensible;
const Nl = () => {
};
function Ll(e) {
  for (var t = 0; t < e.length; t++)
    e[t]();
}
function Go() {
  var e, t, n = new Promise((r, i) => {
    e = r, t = i;
  });
  return { promise: n, resolve: e, reject: t };
}
const Xe = 2, tr = 4, xi = 8, Xo = 1 << 24, Et = 16, kt = 32, Nt = 64, Yi = 128, _t = 512, Ve = 1024, Ue = 2048, Pt = 4096, et = 8192, pt = 16384, Fn = 32768, Ki = 1 << 25, nr = 65536, ci = 1 << 17, Bl = 1 << 18, zn = 1 << 19, Dl = 1 << 20, Kt = 1 << 25, Pn = 65536, fi = 1 << 21, jn = 1 << 22, fn = 1 << 23, xr = Symbol("$state"), qo = Symbol("legacy props"), Ul = Symbol(""), Zr = Symbol("attributes"), Zi = Symbol("class"), Ji = Symbol("style"), mr = Symbol("text"), Br = new class extends Error {
  constructor() {
    super(...arguments);
    Fe(this, "name", "StaleReactionError");
    Fe(this, "message", "The reaction that called `getAbortSignal()` was re-run or destroyed");
  }
}();
var Do;
const Hl = (
  // We gotta write it like this because after downleveling the pure comment may end up in the wrong location
  !!((Do = globalThis.document) != null && Do.contentType) && /* @__PURE__ */ globalThis.document.contentType.includes("xml")
), Dr = 3, lr = 8;
function Wl(e) {
  throw new Error("https://svelte.dev/e/lifecycle_outside_component");
}
function Vl() {
  throw new Error("https://svelte.dev/e/async_derived_orphan");
}
function jl(e, t, n) {
  throw new Error("https://svelte.dev/e/each_key_duplicate");
}
function Gl(e) {
  throw new Error("https://svelte.dev/e/effect_in_teardown");
}
function Xl() {
  throw new Error("https://svelte.dev/e/effect_in_unowned_derived");
}
function ql(e) {
  throw new Error("https://svelte.dev/e/effect_orphan");
}
function Yl() {
  throw new Error("https://svelte.dev/e/effect_update_depth_exceeded");
}
function Kl() {
  throw new Error("https://svelte.dev/e/hydration_failed");
}
function Zl(e) {
  throw new Error("https://svelte.dev/e/props_invalid_value");
}
function Jl() {
  throw new Error("https://svelte.dev/e/state_descriptors_fixed");
}
function Ql() {
  throw new Error("https://svelte.dev/e/state_prototype_fixed");
}
function ec() {
  throw new Error("https://svelte.dev/e/state_unsafe_mutation");
}
function tc() {
  throw new Error("https://svelte.dev/e/svelte_boundary_reset_onerror");
}
function nc() {
  console.warn("https://svelte.dev/e/derived_inert");
}
function _i(e) {
  console.warn("https://svelte.dev/e/hydration_mismatch");
}
function rc() {
  console.warn("https://svelte.dev/e/svelte_boundary_reset_noop");
}
let we = !1;
function Zt(e) {
  we = e;
}
let ue;
function tt(e) {
  if (e === null)
    throw _i(), er;
  return ue = e;
}
function cr() {
  return tt(/* @__PURE__ */ Bt(ue));
}
function Ie(e) {
  if (we) {
    if (/* @__PURE__ */ Bt(ue) !== null)
      throw _i(), er;
    ue = e;
  }
}
function ic(e = 1) {
  if (we) {
    for (var t = e, n = ue; t--; )
      n = /** @type {TemplateNode} */
      /* @__PURE__ */ Bt(n);
    ue = n;
  }
}
function ui(e = !0) {
  for (var t = 0, n = ue; ; ) {
    if (n.nodeType === lr) {
      var r = (
        /** @type {Comment} */
        n.data
      );
      if (r === xs) {
        if (t === 0) return n;
        t -= 1;
      } else (r === Ho || r === ws || // "[1", "[2", etc. for if blocks
      r[0] === "[" && !isNaN(Number(r.slice(1)))) && (t += 1);
    }
    var i = (
      /** @type {TemplateNode} */
      /* @__PURE__ */ Bt(n)
    );
    e && n.remove(), n = i;
  }
}
function Yo(e) {
  if (!e || e.nodeType !== lr)
    throw _i(), er;
  return (
    /** @type {Comment} */
    e.data
  );
}
function Ko(e) {
  return e === this.v;
}
function sc(e, t) {
  return e != e ? t == t : e !== t || e !== null && typeof e == "object" || typeof e == "function";
}
function Zo(e) {
  return !sc(e, this.v);
}
let oc = !1, Ke = null;
function rr(e) {
  Ke = e;
}
function Ur(e, t = !1, n) {
  Ke = {
    p: Ke,
    i: !1,
    c: null,
    e: null,
    s: e,
    x: null,
    r: (
      /** @type {Effect} */
      pe
    ),
    l: null
  };
}
function Hr(e) {
  var t = (
    /** @type {ComponentContext} */
    Ke
  ), n = t.e;
  if (n !== null) {
    t.e = null;
    for (var r of n)
      Ma(r);
  }
  return e !== void 0 && (t.x = e), t.i = !0, Ke = t.p, e ?? /** @type {T} */
  {};
}
function Jo() {
  return !0;
}
let yn = [];
function Qo() {
  var e = yn;
  yn = [], Ll(e);
}
function An(e) {
  if (yn.length === 0 && !kr) {
    var t = yn;
    queueMicrotask(() => {
      t === yn && Qo();
    });
  }
  yn.push(e);
}
function ac() {
  for (; yn.length > 0; )
    Qo();
}
function ea(e) {
  var t = pe;
  if (t === null)
    return me.f |= fn, e;
  if (!(t.f & Fn) && !(t.f & tr))
    throw e;
  cn(e, t);
}
function cn(e, t) {
  if (!(t !== null && t.f & pt)) {
    for (; t !== null; ) {
      if (t.f & Yi) {
        if (!(t.f & Fn))
          throw e;
        try {
          t.b.error(e);
          return;
        } catch (n) {
          e = n;
        }
      }
      t = t.parent;
    }
    throw e;
  }
}
const lc = -7169;
function De(e, t) {
  e.f = e.f & lc | t;
}
function _s(e) {
  e.f & _t || e.deps === null ? De(e, Ve) : De(e, Pt);
}
function ta(e) {
  if (e !== null)
    for (const t of e)
      !(t.f & Xe) || !(t.f & Pn) || (t.f ^= Pn, ta(
        /** @type {Derived} */
        t.deps
      ));
}
function na(e, t, n) {
  e.f & Ue ? t.add(e) : e.f & Pt && n.add(e), ta(e.deps), De(e, Ve);
}
let qr = !1;
function cc(e) {
  var t = qr;
  try {
    return qr = !1, [e(), qr];
  } finally {
    qr = t;
  }
}
function Wr(e) {
  var t = me, n = pe;
  Mt(null), Lt(null);
  try {
    return e();
  } finally {
    Mt(t), Lt(n);
  }
}
function fc(e) {
  let t = 0, n = $n(0), r;
  return () => {
    Ts() && (v(n), Es(() => (t === 0 && (r = jr(() => e(() => Mr(n)))), t += 1, () => {
      An(() => {
        t -= 1, t === 0 && (r == null || r(), r = void 0, Mr(n));
      });
    })));
  };
}
var uc = nr | zn;
function dc(e, t, n, r) {
  new hc(e, t, n, r);
}
var ut, $r, vt, _n, rt, bt, Ze, dt, jt, kn, an, Xn, Or, Fr, Gt, vi, $e, ra, ia, sa, Qi, Jr, Qr, es, ts;
class hc {
  /**
   * @param {TemplateNode} node
   * @param {BoundaryProps} props
   * @param {((anchor: Node) => void)} children
   * @param {((error: unknown) => unknown) | undefined} [transform_error]
   */
  constructor(t, n, r, i) {
    le(this, $e);
    /** @type {Boundary | null} */
    Fe(this, "parent");
    Fe(this, "is_pending", !1);
    /**
     * API-level transformError transform function. Transforms errors before they reach the `failed` snippet.
     * Inherited from parent boundary, or defaults to identity.
     * @type {(error: unknown) => unknown}
     */
    Fe(this, "transform_error");
    /** @type {TemplateNode} */
    le(this, ut);
    /** @type {TemplateNode | null} */
    le(this, $r, we ? ue : null);
    /** @type {BoundaryProps} */
    le(this, vt);
    /** @type {((anchor: Node) => void)} */
    le(this, _n);
    /** @type {Effect} */
    le(this, rt);
    /** @type {Effect | null} */
    le(this, bt, null);
    /** @type {Effect | null} */
    le(this, Ze, null);
    /** @type {Effect | null} */
    le(this, dt, null);
    /** @type {DocumentFragment | null} */
    le(this, jt, null);
    le(this, kn, 0);
    le(this, an, 0);
    le(this, Xn, !1);
    /** @type {Set<Effect>} */
    le(this, Or, /* @__PURE__ */ new Set());
    /** @type {Set<Effect>} */
    le(this, Fr, /* @__PURE__ */ new Set());
    /**
     * A source containing the number of pending async deriveds/expressions.
     * Only created if `$effect.pending()` is used inside the boundary,
     * otherwise updating the source results in needless `Batch.ensure()`
     * calls followed by no-op flushes
     * @type {Source<number> | null}
     */
    le(this, Gt, null);
    le(this, vi, fc(() => (oe(this, Gt, $n(w(this, kn))), () => {
      oe(this, Gt, null);
    })));
    var s;
    oe(this, ut, t), oe(this, vt, n), oe(this, _n, (o) => {
      var a = (
        /** @type {Effect} */
        pe
      );
      a.b = this, a.f |= Yi, r(o);
    }), this.parent = /** @type {Effect} */
    pe.b, this.transform_error = i ?? ((s = this.parent) == null ? void 0 : s.transform_error) ?? ((o) => o), oe(this, rt, Mi(() => {
      if (we) {
        const o = (
          /** @type {Comment} */
          w(this, $r)
        );
        cr();
        const a = o.data === ws;
        if (o.data.startsWith(qs)) {
          const u = JSON.parse(o.data.slice(qs.length));
          be(this, $e, ia).call(this, u);
        } else a ? be(this, $e, sa).call(this) : be(this, $e, ra).call(this);
      } else
        be(this, $e, Qi).call(this);
    }, uc)), we && oe(this, ut, ue);
  }
  /**
   * Defer an effect inside a pending boundary until the boundary resolves
   * @param {Effect} effect
   */
  defer_effect(t) {
    na(t, w(this, Or), w(this, Fr));
  }
  /**
   * Returns `false` if the effect exists inside a boundary whose pending snippet is shown
   * @returns {boolean}
   */
  is_rendered() {
    return !this.is_pending && (!this.parent || this.parent.is_rendered());
  }
  has_pending_snippet() {
    return !!w(this, vt).pending;
  }
  /**
   * Update the source that powers `$effect.pending()` inside this boundary,
   * and controls when the current `pending` snippet (if any) is removed.
   * Do not call from inside the class
   * @param {1 | -1} d
   * @param {Batch} batch
   */
  update_pending_count(t, n) {
    be(this, $e, es).call(this, t, n), oe(this, kn, w(this, kn) + t), !(!w(this, Gt) || w(this, Xn)) && (oe(this, Xn, !0), An(() => {
      oe(this, Xn, !1), w(this, Gt) && ir(w(this, Gt), w(this, kn));
    }));
  }
  get_effect_pending() {
    return w(this, vi).call(this), v(
      /** @type {Source<number>} */
      w(this, Gt)
    );
  }
  /** @param {unknown} error */
  error(t) {
    if (!w(this, vt).onerror && !w(this, vt).failed)
      throw t;
    ae != null && ae.is_fork ? (w(this, bt) && ae.skip_effect(w(this, bt)), w(this, Ze) && ae.skip_effect(w(this, Ze)), w(this, dt) && ae.skip_effect(w(this, dt)), ae.oncommit(() => {
      be(this, $e, ts).call(this, t);
    })) : be(this, $e, ts).call(this, t);
  }
}
ut = new WeakMap(), $r = new WeakMap(), vt = new WeakMap(), _n = new WeakMap(), rt = new WeakMap(), bt = new WeakMap(), Ze = new WeakMap(), dt = new WeakMap(), jt = new WeakMap(), kn = new WeakMap(), an = new WeakMap(), Xn = new WeakMap(), Or = new WeakMap(), Fr = new WeakMap(), Gt = new WeakMap(), vi = new WeakMap(), $e = new WeakSet(), ra = function() {
  try {
    oe(this, bt, wt(() => w(this, _n).call(this, w(this, ut))));
  } catch (t) {
    this.error(t);
  }
}, /**
 * @param {unknown} error The deserialized error from the server's hydration comment
 */
ia = function(t) {
  const n = w(this, vt).failed;
  n && oe(this, dt, wt(() => {
    n(
      w(this, ut),
      () => t,
      () => () => {
      }
    );
  }));
}, sa = function() {
  const t = w(this, vt).pending;
  t && (this.is_pending = !0, oe(this, Ze, wt(() => t(w(this, ut)))), An(() => {
    var n = oe(this, jt, document.createDocumentFragment()), r = at();
    n.append(r), oe(this, bt, be(this, $e, Qr).call(this, () => wt(() => w(this, _n).call(this, r)))), w(this, an) === 0 && (w(this, ut).before(n), oe(this, jt, null), Rn(
      /** @type {Effect} */
      w(this, Ze),
      () => {
        oe(this, Ze, null);
      }
    ), be(this, $e, Jr).call(
      this,
      /** @type {Batch} */
      ae
    ));
  }));
}, Qi = function() {
  try {
    if (this.is_pending = this.has_pending_snippet(), oe(this, an, 0), oe(this, kn, 0), oe(this, bt, wt(() => {
      w(this, _n).call(this, w(this, ut));
    })), w(this, an) > 0) {
      var t = oe(this, jt, document.createDocumentFragment());
      Is(w(this, bt), t);
      const n = (
        /** @type {(anchor: Node) => void} */
        w(this, vt).pending
      );
      oe(this, Ze, wt(() => n(w(this, ut))));
    } else
      be(this, $e, Jr).call(
        this,
        /** @type {Batch} */
        ae
      );
  } catch (n) {
    this.error(n);
  }
}, /**
 * @param {Batch} batch
 */
Jr = function(t) {
  this.is_pending = !1, t.transfer_effects(w(this, Or), w(this, Fr));
}, /**
 * @template T
 * @param {() => T} fn
 */
Qr = function(t) {
  var n = pe, r = me, i = Ke;
  Lt(w(this, rt)), Mt(w(this, rt)), rr(w(this, rt).ctx);
  try {
    return un.ensure(), t();
  } catch (s) {
    return ea(s), null;
  } finally {
    Lt(n), Mt(r), rr(i);
  }
}, /**
 * Updates the pending count associated with the currently visible pending snippet,
 * if any, such that we can replace the snippet with content once work is done
 * @param {1 | -1} d
 * @param {Batch} batch
 */
es = function(t, n) {
  var r;
  if (!this.has_pending_snippet()) {
    this.parent && be(r = this.parent, $e, es).call(r, t, n);
    return;
  }
  oe(this, an, w(this, an) + t), w(this, an) === 0 && (be(this, $e, Jr).call(this, n), w(this, Ze) && Rn(w(this, Ze), () => {
    oe(this, Ze, null);
  }), w(this, jt) && (w(this, ut).before(w(this, jt)), oe(this, jt, null)));
}, /**
 * @param {unknown} error
 */
ts = function(t) {
  w(this, bt) && (nt(w(this, bt)), oe(this, bt, null)), w(this, Ze) && (nt(w(this, Ze)), oe(this, Ze, null)), w(this, dt) && (nt(w(this, dt)), oe(this, dt, null)), we && (tt(
    /** @type {TemplateNode} */
    w(this, $r)
  ), ic(), tt(ui()));
  var n = w(this, vt).onerror;
  let r = w(this, vt).failed;
  var i = !1, s = !1;
  const o = () => {
    if (i) {
      rc();
      return;
    }
    i = !0, s && tc(), w(this, dt) !== null && Rn(w(this, dt), () => {
      oe(this, dt, null);
    }), be(this, $e, Qr).call(this, () => {
      be(this, $e, Qi).call(this);
    });
  }, a = (c) => {
    try {
      s = !0, n == null || n(c, o), s = !1;
    } catch (u) {
      cn(u, w(this, rt) && w(this, rt).parent);
    }
    r && oe(this, dt, be(this, $e, Qr).call(this, () => {
      try {
        return wt(() => {
          var u = (
            /** @type {Effect} */
            pe
          );
          u.b = this, u.f |= Yi, r(
            w(this, ut),
            () => c,
            () => o
          );
        });
      } catch (u) {
        return cn(
          u,
          /** @type {Effect} */
          w(this, rt).parent
        ), null;
      }
    }));
  };
  An(() => {
    var c;
    try {
      c = this.transform_error(t);
    } catch (u) {
      cn(u, w(this, rt) && w(this, rt).parent);
      return;
    }
    c !== null && typeof c == "object" && typeof /** @type {any} */
    c.then == "function" ? c.then(
      a,
      /** @param {unknown} e */
      (u) => cn(u, w(this, rt) && w(this, rt).parent)
    ) : a(c);
  });
};
function gc(e, t, n, r) {
  const i = Er;
  var s = e.filter((m) => !m.settled), o = t.map(i);
  if (n.length === 0 && s.length === 0) {
    r(o);
    return;
  }
  var a = (
    /** @type {Effect} */
    pe
  ), c = pc(), u = s.length === 1 ? s[0].promise : s.length > 1 ? Promise.all(s.map((m) => m.promise)) : null;
  function d(m) {
    if (!(a.f & pt)) {
      c();
      try {
        r([...o, ...m]);
      } catch (g) {
        cn(g, a);
      }
      di();
    }
  }
  var f = oa();
  if (n.length === 0) {
    u.then(() => d([])).finally(f);
    return;
  }
  function h() {
    Promise.all(n.map((m) => /* @__PURE__ */ mc(m))).then(d).catch((m) => cn(m, a)).finally(f);
  }
  u ? u.then(() => {
    c(), h(), di();
  }) : h();
}
function pc() {
  var e = (
    /** @type {Effect} */
    pe
  ), t = me, n = Ke, r = (
    /** @type {Batch} */
    ae
  );
  return function(s = !0) {
    Lt(e), Mt(t), rr(n), s && !(e.f & pt) && (r == null || r.activate(), r == null || r.apply());
  };
}
function di(e = !0) {
  Lt(null), Mt(null), rr(null), e && (ae == null || ae.deactivate());
}
function oa() {
  var e = (
    /** @type {Effect} */
    pe
  ), t = e.b, n = (
    /** @type {Batch} */
    ae
  ), r = !!(t != null && t.is_rendered());
  return t == null || t.update_pending_count(1, n), n.increment(r, e), () => {
    t == null || t.update_pending_count(-1, n), n.decrement(r, e);
  };
}
// @__NO_SIDE_EFFECTS__
function Er(e) {
  var t = Xe | Ue;
  return pe !== null && (pe.f |= zn), {
    ctx: Ke,
    deps: null,
    effects: null,
    equals: Ko,
    f: t,
    fn: e,
    reactions: null,
    rv: 0,
    v: (
      /** @type {V} */
      We
    ),
    wv: 0,
    parent: pe,
    ac: null
  };
}
const vr = Symbol("obsolete");
// @__NO_SIDE_EFFECTS__
function mc(e, t, n) {
  let r = (
    /** @type {Effect | null} */
    pe
  );
  r === null && Vl();
  var i = (
    /** @type {Promise<V>} */
    /** @type {unknown} */
    void 0
  ), s = $n(
    /** @type {V} */
    We
  ), o = !me, a = /* @__PURE__ */ new Set();
  return Ac(() => {
    var m, g;
    var c = (
      /** @type {Effect} */
      pe
    ), u = Go();
    i = u.promise;
    try {
      Promise.resolve(e()).then(u.resolve, (x) => {
        x !== Br && u.reject(x);
      }).finally(di);
    } catch (x) {
      u.reject(x), di();
    }
    var d = (
      /** @type {Batch} */
      ae
    );
    if (o) {
      if (c.f & Fn)
        var f = oa();
      if (
        // boundary can be null if the async derived is inside an $effect.root not connected to the component render tree
        (m = r.b) != null && m.is_rendered()
      )
        (g = d.async_deriveds.get(c)) == null || g.reject(vr);
      else
        for (const x of a.values())
          x.reject(vr);
      a.add(u), d.async_deriveds.set(c, u);
    }
    const h = (x, R = void 0) => {
      f == null || f(), a.delete(u), R !== vr && (d.activate(), R ? (s.f |= fn, ir(s, R)) : (s.f & fn && (s.f ^= fn), ir(s, x)), d.deactivate());
    };
    u.promise.then(h, (x) => h(null, x || "unknown"));
  }), ka(() => {
    for (const c of a)
      c.reject(vr);
  }), new Promise((c) => {
    function u(d) {
      function f() {
        d === i ? c(s) : u(i);
      }
      d.then(f, f);
    }
    u(i);
  });
}
// @__NO_SIDE_EFFECTS__
function Ae(e) {
  const t = /* @__PURE__ */ Er(e);
  return Ea(t), t;
}
// @__NO_SIDE_EFFECTS__
function aa(e) {
  const t = /* @__PURE__ */ Er(e);
  return t.equals = Zo, t;
}
function vc(e) {
  var t = e.effects;
  if (t !== null) {
    e.effects = null;
    for (var n = 0; n < t.length; n += 1)
      nt(
        /** @type {Effect} */
        t[n]
      );
  }
}
function ks(e) {
  var t, n = pe, r = e.parent;
  if (!Jt && r !== null && e.v !== We && // if it was never evaluated before, it's guaranteed to fail downstream, so we try to execute instead
  r.f & (pt | et))
    return nc(), e.v;
  Lt(r);
  try {
    e.f &= ~Pn, vc(e), t = $a(e);
  } finally {
    Lt(n);
  }
  return t;
}
function la(e) {
  var t = ks(e);
  if (!e.equals(t) && (e.wv = Ia(), (!(ae != null && ae.is_fork) || e.deps === null) && (ae !== null ? (ae.capture(e, t, !0), _r == null || _r.capture(e, t, !0)) : e.v = t, e.deps === null))) {
    De(e, Ve);
    return;
  }
  Jt || (Ye !== null ? (Ts() || ae != null && ae.is_fork) && Ye.set(e, t) : _s(e));
}
function bc(e) {
  var t;
  if (e.effects !== null)
    for (const n of e.effects)
      (n.teardown || n.ac) && ((t = n.teardown) == null || t.call(n), n.ac !== null && Wr(() => {
        n.ac.abort(Br), n.ac = null;
      }), n.fn !== null && (n.teardown = Nl), Rr(n, 0), Rs(n));
}
function ca(e) {
  if (e.effects !== null)
    for (const t of e.effects)
      t.teardown && t.fn !== null && or(t);
}
let Fi = null, Dn = null, ae = null, _r = null, Ye = null, ns = null, kr = !1, zi = !1, Wn = null, ei = null;
var Ks = 0;
let yc = 1;
var qn, ln, Mn, Yn, Kn, Zn, Xt, Jn, it, zr, qt, Ct, $t, Qn, Sn, Me, rs, br, is, fa, ua, Hn, wc, yr;
const bi = class bi {
  constructor() {
    le(this, Me);
    Fe(this, "id", yc++);
    /** True as soon as `#process` was called */
    le(this, qn, !1);
    Fe(this, "linked", !0);
    /** @type {Batch | null} */
    le(this, ln, null);
    /** @type {Batch | null} */
    le(this, Mn, null);
    /** @type {Map<Effect, ReturnType<typeof deferred<any>>>} */
    Fe(this, "async_deriveds", /* @__PURE__ */ new Map());
    /**
     * The current values of any signals that are updated in this batch.
     * Tuple format: [value, is_derived] (note: is_derived is false for deriveds, too, if they were overridden via assignment)
     * They keys of this map are identical to `this.#previous`
     * @type {Map<Value, [any, boolean]>}
     */
    Fe(this, "current", /* @__PURE__ */ new Map());
    /**
     * The values of any signals (sources and deriveds) that are updated in this batch _before_ those updates took place.
     * They keys of this map are identical to `this.#current`
     * @type {Map<Value, any>}
     */
    Fe(this, "previous", /* @__PURE__ */ new Map());
    /**
     * When the batch is committed (and the DOM is updated), we need to remove old branches
     * and append new ones by calling the functions added inside (if/each/key/etc) blocks
     * @type {Set<(batch: Batch) => void>}
     */
    le(this, Yn, /* @__PURE__ */ new Set());
    /**
     * If a fork is discarded, we need to destroy any effects that are no longer needed
     * @type {Set<(batch: Batch) => void>}
     */
    le(this, Kn, /* @__PURE__ */ new Set());
    /**
     * The number of async effects that are currently in flight
     */
    le(this, Zn, 0);
    /**
     * Async effects that are currently in flight, _not_ inside a pending boundary
     * @type {Map<Effect, number>}
     */
    le(this, Xt, /* @__PURE__ */ new Map());
    /**
     * A deferred that resolves when the batch is committed, used with `settled()`
     * TODO replace with Promise.withResolvers once supported widely enough
     * @type {{ promise: Promise<void>, resolve: (value?: any) => void, reject: (reason: unknown) => void } | null}
     */
    le(this, Jn, null);
    /**
     * The root effects that need to be flushed
     * @type {Effect[]}
     */
    le(this, it, []);
    /**
     * Effects created while this batch was active.
     * @type {Effect[]}
     */
    le(this, zr, []);
    /**
     * Deferred effects (which run after async work has completed) that are DIRTY
     * @type {Set<Effect>}
     */
    le(this, qt, /* @__PURE__ */ new Set());
    /**
     * Deferred effects that are MAYBE_DIRTY
     * @type {Set<Effect>}
     */
    le(this, Ct, /* @__PURE__ */ new Set());
    /**
     * A map of branches that still exist, but will be destroyed when this batch
     * is committed — we skip over these during `process`.
     * The value contains child effects that were dirty/maybe_dirty before being reset,
     * so they can be rescheduled if the branch survives.
     * @type {Map<Effect, { d: Effect[], m: Effect[] }>}
     */
    le(this, $t, /* @__PURE__ */ new Map());
    /**
     * Inverse of #skipped_branches which we need to tell prior batches to unskip them when committing
     * @type {Set<Effect>}
     */
    le(this, Qn, /* @__PURE__ */ new Set());
    Fe(this, "is_fork", !1);
    le(this, Sn, !1);
    Dn === null ? Fi = Dn = this : (oe(Dn, Mn, this), oe(this, ln, Dn)), Dn = this;
  }
  /**
   * Add an effect to the #skipped_branches map and reset its children
   * @param {Effect} effect
   */
  skip_effect(t) {
    w(this, $t).has(t) || w(this, $t).set(t, { d: [], m: [] }), w(this, Qn).delete(t);
  }
  /**
   * Remove an effect from the #skipped_branches map and reschedule
   * any tracked dirty/maybe_dirty child effects
   * @param {Effect} effect
   * @param {(e: Effect) => void} callback
   */
  unskip_effect(t, n = (r) => this.schedule(r)) {
    var r = w(this, $t).get(t);
    if (r) {
      w(this, $t).delete(t);
      for (var i of r.d)
        De(i, Ue), n(i);
      for (i of r.m)
        De(i, Pt), n(i);
    }
    w(this, Qn).add(t);
  }
  /**
   * Associate a change to a given source with the current
   * batch, noting its previous and current values
   * @param {Value} source
   * @param {any} value
   * @param {boolean} [is_derived]
   */
  capture(t, n, r = !1) {
    t.v !== We && !this.previous.has(t) && this.previous.set(t, t.v), t.f & fn || (this.current.set(t, [n, r]), Ye == null || Ye.set(t, n)), this.is_fork || (t.v = n);
  }
  activate() {
    ae = this;
  }
  deactivate() {
    ae = null, Ye = null;
  }
  flush() {
    try {
      zi = !0, ae = this, be(this, Me, br).call(this);
    } finally {
      Ks = 0, ns = null, Wn = null, ei = null, zi = !1, ae = null, Ye = null, En.clear();
    }
  }
  discard() {
    var t;
    for (const n of w(this, Kn)) n(this);
    w(this, Kn).clear();
    for (const n of this.async_deriveds.values())
      n.reject(vr);
    be(this, Me, yr).call(this), (t = w(this, Jn)) == null || t.resolve();
  }
  /**
   * @param {Effect} effect
   */
  register_created_effect(t) {
    w(this, zr).push(t);
  }
  /**
   * @param {boolean} blocking
   * @param {Effect} effect
   */
  increment(t, n) {
    if (oe(this, Zn, w(this, Zn) + 1), t) {
      let r = w(this, Xt).get(n) ?? 0;
      w(this, Xt).set(n, r + 1);
    }
  }
  /**
   * @param {boolean} blocking
   * @param {Effect} effect
   */
  decrement(t, n) {
    if (oe(this, Zn, w(this, Zn) - 1), t) {
      let r = w(this, Xt).get(n) ?? 0;
      r === 1 ? w(this, Xt).delete(n) : w(this, Xt).set(n, r - 1);
    }
    w(this, Sn) || (oe(this, Sn, !0), An(() => {
      oe(this, Sn, !1), this.linked && this.flush();
    }));
  }
  /**
   * @param {Set<Effect>} dirty_effects
   * @param {Set<Effect>} maybe_dirty_effects
   */
  transfer_effects(t, n) {
    for (const r of t)
      w(this, qt).add(r);
    for (const r of n)
      w(this, Ct).add(r);
    t.clear(), n.clear();
  }
  /** @param {(batch: Batch) => void} fn */
  oncommit(t) {
    w(this, Yn).add(t);
  }
  /** @param {(batch: Batch) => void} fn */
  ondiscard(t) {
    w(this, Kn).add(t);
  }
  settled() {
    return (w(this, Jn) ?? oe(this, Jn, Go())).promise;
  }
  static ensure() {
    if (ae === null) {
      const t = ae = new bi();
      !zi && !kr && An(() => {
        w(t, qn) || t.flush();
      });
    }
    return ae;
  }
  apply() {
    {
      Ye = null;
      return;
    }
  }
  /**
   *
   * @param {Effect} effect
   */
  schedule(t) {
    var i;
    if (ns = t, (i = t.b) != null && i.is_pending && t.f & (tr | xi | Xo) && !(t.f & Fn)) {
      t.b.defer_effect(t);
      return;
    }
    for (var n = t; n.parent !== null; ) {
      n = n.parent;
      var r = n.f;
      if (Wn !== null && n === pe && (me === null || !(me.f & Xe)))
        return;
      if (r & (Nt | kt)) {
        if (!(r & Ve))
          return;
        n.f ^= Ve;
      }
    }
    w(this, it).push(n);
  }
};
qn = new WeakMap(), ln = new WeakMap(), Mn = new WeakMap(), Yn = new WeakMap(), Kn = new WeakMap(), Zn = new WeakMap(), Xt = new WeakMap(), Jn = new WeakMap(), it = new WeakMap(), zr = new WeakMap(), qt = new WeakMap(), Ct = new WeakMap(), $t = new WeakMap(), Qn = new WeakMap(), Sn = new WeakMap(), Me = new WeakSet(), rs = function() {
  if (this.is_fork) return !0;
  for (const r of w(this, Xt).keys()) {
    for (var t = r, n = !1; t.parent !== null; ) {
      if (w(this, $t).has(t)) {
        n = !0;
        break;
      }
      t = t.parent;
    }
    if (!n)
      return !0;
  }
  return !1;
}, br = function() {
  var c, u, d, f;
  oe(this, qn, !0), Ks++ > 1e3 && (be(this, Me, yr).call(this), xc());
  for (const h of w(this, qt))
    w(this, Ct).delete(h), De(h, Ue), this.schedule(h);
  for (const h of w(this, Ct))
    De(h, Pt), this.schedule(h);
  const t = w(this, it);
  oe(this, it, []), this.apply();
  var n = Wn = [], r = [], i = ei = [];
  for (const h of t)
    try {
      be(this, Me, is).call(this, h, n, r);
    } catch (m) {
      throw ga(h), be(this, Me, rs).call(this) || this.discard(), m;
    }
  if (ae = null, i.length > 0) {
    var s = bi.ensure();
    for (const h of i)
      s.schedule(h);
  }
  if (Wn = null, ei = null, be(this, Me, rs).call(this)) {
    be(this, Me, Hn).call(this, r), be(this, Me, Hn).call(this, n);
    for (const [h, m] of w(this, $t))
      ha(h, m);
    i.length > 0 && /** @type {unknown} */
    be(c = ae, Me, br).call(c);
    return;
  }
  const o = be(this, Me, fa).call(this);
  if (o) {
    be(this, Me, Hn).call(this, r), be(this, Me, Hn).call(this, n), be(u = o, Me, ua).call(u, this);
    return;
  }
  w(this, qt).clear(), w(this, Ct).clear();
  for (const h of w(this, Yn)) h(this);
  w(this, Yn).clear(), _r = this, Zs(r), Zs(n), _r = null, (d = w(this, Jn)) == null || d.resolve();
  var a = (
    /** @type {Batch | null} */
    /** @type {unknown} */
    ae
  );
  if (w(this, Zn) === 0 && (w(this, it).length === 0 || a !== null) && be(this, Me, yr).call(this), w(this, it).length > 0)
    if (a !== null) {
      const h = a;
      w(h, it).push(...w(this, it).filter((m) => !w(h, it).includes(m)));
    } else
      a = this;
  a !== null && be(f = a, Me, br).call(f);
}, /**
 * Traverse the effect tree, executing effects or stashing
 * them for later execution as appropriate
 * @param {Effect} root
 * @param {Effect[]} effects
 * @param {Effect[]} render_effects
 */
is = function(t, n, r) {
  t.f ^= Ve;
  for (var i = t.first; i !== null; ) {
    var s = i.f, o = (s & (kt | Nt)) !== 0, a = o && (s & Ve) !== 0, c = a || (s & et) !== 0 || w(this, $t).has(i);
    if (!c && i.fn !== null) {
      o ? i.f ^= Ve : s & tr ? n.push(i) : Vr(i) && (s & Et && w(this, Ct).add(i), or(i));
      var u = i.first;
      if (u !== null) {
        i = u;
        continue;
      }
    }
    for (; i !== null; ) {
      var d = i.next;
      if (d !== null) {
        i = d;
        break;
      }
      i = i.parent;
    }
  }
}, fa = function() {
  for (var t = w(this, ln); t !== null; ) {
    if (!t.is_fork) {
      for (const [n, [, r]] of this.current)
        if (t.current.has(n) && !r)
          return t;
    }
    t = w(t, ln);
  }
  return null;
}, /**
 * @param {Batch} batch
 */
ua = function(t) {
  var r;
  for (const [i, s] of t.current)
    !this.previous.has(i) && t.previous.has(i) && this.previous.set(i, t.previous.get(i)), this.current.set(i, s);
  for (const [i, s] of t.async_deriveds) {
    const o = this.async_deriveds.get(i);
    o && s.promise.then(o.resolve).catch(o.reject);
  }
  t.async_deriveds.clear(), this.transfer_effects(w(t, qt), w(t, Ct));
  const n = (i) => {
    var s = i.reactions;
    if (s !== null && !(i.f & Xe && !(i.f & (Ue | Pt))))
      for (const c of s) {
        var o = c.f;
        if (o & Xe)
          n(
            /** @type {Derived} */
            c
          );
        else {
          var a = (
            /** @type {Effect} */
            c
          );
          o & (jn | Et) && !this.async_deriveds.has(a) && (w(this, Ct).delete(a), De(a, Ue), this.schedule(a));
        }
      }
  };
  for (const i of this.current.keys())
    n(i);
  this.oncommit(() => t.discard()), be(r = t, Me, yr).call(r), ae = this, be(this, Me, br).call(this);
}, /**
 * @param {Effect[]} effects
 */
Hn = function(t) {
  for (var n = 0; n < t.length; n += 1)
    na(t[n], w(this, qt), w(this, Ct));
}, wc = function() {
  var f;
  for (let h = Fi; h !== null; h = w(h, Mn)) {
    var t = h.id < this.id, n = [];
    for (const [m, [g, x]] of this.current) {
      if (h.current.has(m)) {
        var r = (
          /** @type {[any, boolean]} */
          h.current.get(m)[0]
        );
        if (t && g !== r)
          h.current.set(m, [g, x]);
        else
          continue;
      }
      n.push(m);
    }
    if (t)
      for (const [m, g] of this.async_deriveds) {
        const x = h.async_deriveds.get(m);
        x && g.promise.then(x.resolve).catch(x.reject);
      }
    var i = [...h.current.keys()].filter(
      (m) => !/** @type {[any, boolean]} */
      h.current.get(m)[1]
    );
    if (!(!w(h, qn) || i.length === 0)) {
      var s = i.filter((m) => !this.current.has(m));
      if (s.length === 0)
        t && h.discard();
      else if (n.length > 0) {
        if (t)
          for (const m of w(this, Qn))
            h.unskip_effect(m, (g) => {
              var x;
              g.f & (Et | jn) ? h.schedule(g) : be(x = h, Me, Hn).call(x, [g]);
            });
        h.activate();
        var o = /* @__PURE__ */ new Set(), a = /* @__PURE__ */ new Map();
        for (var c of n)
          da(c, s, o, a);
        a = /* @__PURE__ */ new Map();
        var u = [...h.current].filter(([m, g]) => {
          const x = this.current.get(m);
          return x ? x[0] !== g[0] || x[1] !== g[1] : !0;
        }).map(([m]) => m);
        if (u.length > 0)
          for (const m of w(this, zr))
            !(m.f & (pt | et | ci)) && Ms(m, u, a) && (m.f & (jn | Et) ? (De(m, Ue), h.schedule(m)) : w(h, qt).add(m));
        if (w(h, it).length > 0 && !w(h, Sn)) {
          h.apply();
          for (var d of w(h, it))
            be(f = h, Me, is).call(f, d, [], []);
          oe(h, it, []);
        }
        h.deactivate();
      }
    }
  }
}, yr = function() {
  if (this.linked) {
    var t = w(this, ln), n = w(this, Mn);
    t === null ? Fi = n : oe(t, Mn, n), n === null ? Dn = t : oe(n, ln, t), this.linked = !1;
  }
};
let un = bi;
function q(e) {
  var t = kr;
  kr = !0;
  try {
    for (var n; ; ) {
      if (ac(), ae === null)
        return (
          /** @type {T} */
          n
        );
      ae.flush();
    }
  } finally {
    kr = t;
  }
}
function xc() {
  try {
    Yl();
  } catch (e) {
    cn(e, ns);
  }
}
let St = null;
function Zs(e) {
  var t = e.length;
  if (t !== 0) {
    for (var n = 0; n < t; ) {
      var r = e[n++];
      if (!(r.f & (pt | et)) && Vr(r) && (St = /* @__PURE__ */ new Set(), or(r), r.deps === null && r.first === null && r.nodes === null && r.teardown === null && r.ac === null && Ca(r), (St == null ? void 0 : St.size) > 0)) {
        En.clear();
        for (const i of St) {
          if (i.f & (pt | et)) continue;
          const s = [i];
          let o = i.parent;
          for (; o !== null; )
            St.has(o) && (St.delete(o), s.push(o)), o = o.parent;
          for (let a = s.length - 1; a >= 0; a--) {
            const c = s[a];
            c.f & (pt | et) || or(c);
          }
        }
        St.clear();
      }
    }
    St = null;
  }
}
function da(e, t, n, r) {
  if (!n.has(e) && (n.add(e), e.reactions !== null))
    for (const i of e.reactions) {
      const s = i.f;
      s & Xe ? da(
        /** @type {Derived} */
        i,
        t,
        n,
        r
      ) : s & (jn | Et) && !(s & Ue) && Ms(i, t, r) && (De(i, Ue), Ss(
        /** @type {Effect} */
        i
      ));
    }
}
function Ms(e, t, n) {
  const r = n.get(e);
  if (r !== void 0) return r;
  if (e.deps !== null)
    for (const i of e.deps) {
      if (oi.call(t, i))
        return !0;
      if (i.f & Xe && Ms(
        /** @type {Derived} */
        i,
        t,
        n
      ))
        return n.set(
          /** @type {Derived} */
          i,
          !0
        ), !0;
    }
  return n.set(e, !1), !1;
}
function Ss(e) {
  ae.schedule(e);
}
function ha(e, t) {
  if (!(e.f & kt && e.f & Ve)) {
    e.f & Ue ? t.d.push(e) : e.f & Pt && t.m.push(e), De(e, Ve);
    for (var n = e.first; n !== null; )
      ha(n, t), n = n.next;
  }
}
function ga(e) {
  De(e, Ve);
  for (var t = e.first; t !== null; )
    ga(t), t = t.next;
}
let hi = /* @__PURE__ */ new Set();
const En = /* @__PURE__ */ new Map();
let pa = !1;
function $n(e, t) {
  var n = {
    f: 0,
    // TODO ideally we could skip this altogether, but it causes type errors
    v: e,
    reactions: null,
    equals: Ko,
    rv: 0,
    wv: 0
  };
  return n;
}
// @__NO_SIDE_EFFECTS__
function Ee(e, t) {
  const n = $n(e);
  return Ea(n), n;
}
// @__NO_SIDE_EFFECTS__
function ma(e, t = !1, n = !0) {
  const r = $n(e);
  return t || (r.equals = Zo), r;
}
function ge(e, t, n = !1) {
  me !== null && // since we are untracking the function inside `$inspect.with` we need to add this check
  // to ensure we error if state is set inside an inspect effect
  (!It || me.f & ci) && Jo() && me.f & (Xe | Et | jn | ci) && (zt === null || !zt.has(e)) && ec();
  let r = n ? Rt(t) : t;
  return ir(e, r, ei);
}
function ir(e, t, n = null) {
  if (!e.equals(t)) {
    En.set(e, Jt ? t : e.v);
    var r = un.ensure();
    if (r.capture(e, t), e.f & Xe) {
      const i = (
        /** @type {Derived} */
        e
      );
      e.f & Ue && ks(i), Ye === null && _s(i);
    }
    e.wv = Ia(), va(e, Ue, n), pe !== null && pe.f & Ve && !(pe.f & (kt | Nt)) && (mt === null ? Ic([e]) : mt.push(e)), !r.is_fork && hi.size > 0 && !pa && _c();
  }
  return t;
}
function _c() {
  pa = !1;
  for (const e of hi) {
    e.f & Ve && De(e, Pt);
    let t;
    try {
      t = Vr(e);
    } catch {
      t = !0;
    }
    t && or(e);
  }
  hi.clear();
}
function Mr(e) {
  ge(e, e.v + 1);
}
function va(e, t, n) {
  var r = e.reactions;
  if (r !== null)
    for (var i = r.length, s = 0; s < i; s++) {
      var o = r[s], a = o.f, c = (a & Ue) === 0;
      if (c && De(o, t), a & ci)
        hi.add(
          /** @type {Effect} */
          o
        );
      else if (a & Xe) {
        var u = (
          /** @type {Derived} */
          o
        );
        Ye == null || Ye.delete(u), a & Pn || (a & _t && (pe === null || !(pe.f & fi)) && (o.f |= Pn), va(u, Pt, n));
      } else if (c) {
        var d = (
          /** @type {Effect} */
          o
        );
        a & Et && St !== null && St.add(d), n !== null ? n.push(d) : Ss(d);
      }
    }
}
function Rt(e) {
  if (typeof e != "object" || e === null || xr in e)
    return e;
  const t = jo(e);
  if (t !== Fl && t !== zl)
    return e;
  var n = /* @__PURE__ */ new Map(), r = Vo(e), i = /* @__PURE__ */ Ee(0), s = In, o = (a) => {
    if (In === s)
      return a();
    var c = me, u = In;
    Mt(null), Qs(s);
    var d = a();
    return Mt(c), Qs(u), d;
  };
  return r && n.set("length", /* @__PURE__ */ Ee(
    /** @type {any[]} */
    e.length
  )), new Proxy(
    /** @type {any} */
    e,
    {
      defineProperty(a, c, u) {
        (!("value" in u) || u.configurable === !1 || u.enumerable === !1 || u.writable === !1) && Jl();
        var d = n.get(c);
        return d === void 0 ? o(() => {
          var f = /* @__PURE__ */ Ee(u.value);
          return n.set(c, f), f;
        }) : ge(d, u.value, !0), !0;
      },
      deleteProperty(a, c) {
        var u = n.get(c);
        if (u === void 0) {
          if (c in a) {
            const d = o(() => /* @__PURE__ */ Ee(We));
            n.set(c, d), Mr(i);
          }
        } else
          ge(u, We), Mr(i);
        return !0;
      },
      get(a, c, u) {
        var m;
        if (c === xr)
          return e;
        var d = n.get(c), f = c in a;
        if (d === void 0 && (!f || (m = Tn(a, c)) != null && m.writable) && (d = o(() => {
          var g = Rt(f ? a[c] : We), x = /* @__PURE__ */ Ee(g);
          return x;
        }), n.set(c, d)), d !== void 0) {
          var h = v(d);
          return h === We ? void 0 : h;
        }
        return Reflect.get(a, c, u);
      },
      getOwnPropertyDescriptor(a, c) {
        var u = Reflect.getOwnPropertyDescriptor(a, c);
        if (u && "value" in u) {
          var d = n.get(c);
          d && (u.value = v(d));
        } else if (u === void 0) {
          var f = n.get(c), h = f == null ? void 0 : f.v;
          if (f !== void 0 && h !== We)
            return {
              enumerable: !0,
              configurable: !0,
              value: h,
              writable: !0
            };
        }
        return u;
      },
      has(a, c) {
        var h;
        if (c === xr)
          return !0;
        var u = n.get(c), d = u !== void 0 && u.v !== We || Reflect.has(a, c);
        if (u !== void 0 || pe !== null && (!d || (h = Tn(a, c)) != null && h.writable)) {
          u === void 0 && (u = o(() => {
            var m = d ? Rt(a[c]) : We, g = /* @__PURE__ */ Ee(m);
            return g;
          }), n.set(c, u));
          var f = v(u);
          if (f === We)
            return !1;
        }
        return d;
      },
      set(a, c, u, d) {
        var U;
        var f = n.get(c), h = c in a;
        if (r && c === "length")
          for (var m = u; m < /** @type {Source<number>} */
          f.v; m += 1) {
            var g = n.get(m + "");
            g !== void 0 ? ge(g, We) : m in a && (g = o(() => /* @__PURE__ */ Ee(We)), n.set(m + "", g));
          }
        if (f === void 0)
          (!h || (U = Tn(a, c)) != null && U.writable) && (f = o(() => /* @__PURE__ */ Ee(void 0)), ge(f, Rt(u)), n.set(c, f));
        else {
          h = f.v !== We;
          var x = o(() => Rt(u));
          ge(f, x);
        }
        var R = Reflect.getOwnPropertyDescriptor(a, c);
        if (R != null && R.set && R.set.call(d, u), !h) {
          if (r && typeof c == "string") {
            var S = (
              /** @type {Source<number>} */
              n.get("length")
            ), T = Number(c);
            Number.isInteger(T) && T >= S.v && ge(S, T + 1);
          }
          Mr(i);
        }
        return !0;
      },
      ownKeys(a) {
        v(i);
        var c = Reflect.ownKeys(a).filter((f) => {
          var h = n.get(f);
          return h === void 0 || h.v !== We;
        });
        for (var [u, d] of n)
          d.v !== We && !(u in a) && c.push(u);
        return c;
      },
      setPrototypeOf() {
        Ql();
      }
    }
  );
}
var ss, ba, ya, wa;
function os() {
  if (ss === void 0) {
    ss = window, ba = /Firefox/.test(navigator.userAgent);
    var e = Element.prototype, t = Node.prototype, n = Text.prototype;
    ya = Tn(t, "firstChild").get, wa = Tn(t, "nextSibling").get, Ys(e) && (e[Zi] = void 0, e[Zr] = null, e[Ji] = void 0, e.__e = void 0), Ys(n) && (n[mr] = void 0);
  }
}
function at(e = "") {
  return document.createTextNode(e);
}
// @__NO_SIDE_EFFECTS__
function sr(e) {
  return (
    /** @type {TemplateNode | null} */
    ya.call(e)
  );
}
// @__NO_SIDE_EFFECTS__
function Bt(e) {
  return (
    /** @type {TemplateNode | null} */
    wa.call(e)
  );
}
function Be(e, t) {
  if (!we)
    return /* @__PURE__ */ sr(e);
  var n = /* @__PURE__ */ sr(ue);
  if (n === null)
    n = ue.appendChild(at());
  else if (t && n.nodeType !== Dr) {
    var r = at();
    return n == null || n.before(r), tt(r), r;
  }
  return t && ki(
    /** @type {Text} */
    n
  ), tt(n), n;
}
function kc(e, t = !1) {
  if (!we) {
    var n = /* @__PURE__ */ sr(e);
    return n instanceof Comment && n.data === "" ? /* @__PURE__ */ Bt(n) : n;
  }
  if (t) {
    if ((ue == null ? void 0 : ue.nodeType) !== Dr) {
      var r = at();
      return ue == null || ue.before(r), tt(r), r;
    }
    ki(
      /** @type {Text} */
      ue
    );
  }
  return ue;
}
function Je(e, t = 1, n = !1) {
  let r = we ? ue : e;
  for (var i; t--; )
    i = r, r = /** @type {TemplateNode} */
    /* @__PURE__ */ Bt(r);
  if (!we)
    return r;
  if (n) {
    if ((r == null ? void 0 : r.nodeType) !== Dr) {
      var s = at();
      return r === null ? i == null || i.after(s) : r.before(s), tt(s), s;
    }
    ki(
      /** @type {Text} */
      r
    );
  }
  return tt(r), r;
}
function xa(e) {
  e.textContent = "";
}
function _a() {
  return !1;
}
function Cs(e, t, n) {
  return (
    /** @type {T extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[T] : Element} */
    n ? document.createElement(e, { is: n }) : document.createElement(e)
  );
}
function ki(e) {
  if (
    /** @type {string} */
    e.nodeValue.length < 65536
  )
    return;
  let t = e.nextSibling;
  for (; t !== null && t.nodeType === Dr; )
    t.remove(), e.nodeValue += /** @type {string} */
    t.nodeValue, t = e.nextSibling;
}
function Mc(e) {
  pe === null && (me === null && ql(), Xl()), Jt && Gl();
}
function Sc(e, t) {
  var n = t.last;
  n === null ? t.last = t.first = e : (n.next = e, e.prev = n, t.last = e);
}
function Dt(e, t) {
  var n = pe;
  n !== null && n.f & et && (e |= et);
  var r = {
    ctx: Ke,
    deps: null,
    nodes: null,
    f: e | Ue | _t,
    first: null,
    fn: t,
    last: null,
    next: null,
    parent: n,
    b: n && n.b,
    prev: null,
    teardown: null,
    wv: 0,
    ac: null
  };
  ae == null || ae.register_created_effect(r);
  var i = r;
  if (e & tr)
    Wn !== null ? Wn.push(r) : un.ensure().schedule(r);
  else if (t !== null) {
    try {
      or(r);
    } catch (o) {
      throw nt(r), o;
    }
    i.deps === null && i.teardown === null && i.nodes === null && i.first === i.last && // either `null`, or a singular child
    !(i.f & zn) && (i = i.first, e & Et && e & nr && i !== null && (i.f |= nr));
  }
  if (i !== null && (i.parent = n, n !== null && Sc(i, n), me !== null && me.f & Xe && !(e & Nt))) {
    var s = (
      /** @type {Derived} */
      me
    );
    (s.effects ?? (s.effects = [])).push(i);
  }
  return r;
}
function Ts() {
  return me !== null && !It;
}
function ka(e) {
  const t = Dt(xi, null);
  return De(t, Ve), t.teardown = e, t;
}
function on(e) {
  Mc();
  var t = (
    /** @type {Effect} */
    pe.f
  ), n = !me && (t & kt) !== 0 && Ke !== null && !Ke.i;
  if (n) {
    var r = (
      /** @type {ComponentContext} */
      Ke
    );
    (r.e ?? (r.e = [])).push(e);
  } else
    return Ma(e);
}
function Ma(e) {
  return Dt(tr | Dl, e);
}
function Cc(e) {
  un.ensure();
  const t = Dt(Nt | zn, e);
  return () => {
    nt(t);
  };
}
function Tc(e) {
  un.ensure();
  const t = Dt(Nt | zn, e);
  return (n = {}) => new Promise((r) => {
    n.outro ? Rn(t, () => {
      nt(t), r(void 0);
    }) : (nt(t), r(void 0));
  });
}
function As(e) {
  return Dt(tr, e);
}
function Ac(e) {
  return Dt(jn | zn, e);
}
function Es(e, t = 0) {
  return Dt(xi | t, e);
}
function Qe(e, t = [], n = [], r = []) {
  gc(r, t, n, (i) => {
    Dt(xi, () => {
      e(...i.map(v));
    });
  });
}
function Mi(e, t = 0) {
  var n = Dt(Et | t, e);
  return n;
}
function wt(e) {
  return Dt(kt | zn, e);
}
function Sa(e) {
  var t = e.teardown;
  if (t !== null) {
    const n = Jt, r = me;
    Js(!0), Mt(null);
    try {
      t.call(null);
    } finally {
      Js(n), Mt(r);
    }
  }
}
function Rs(e, t = !1) {
  var n = e.first;
  for (e.first = e.last = null; n !== null; ) {
    const i = n.ac;
    i !== null && Wr(() => {
      i.abort(Br);
    });
    var r = n.next;
    n.f & Nt ? n.parent = null : nt(n, t), n = r;
  }
}
function Ec(e) {
  for (var t = e.first; t !== null; ) {
    var n = t.next;
    t.f & kt || nt(t), t = n;
  }
}
function nt(e, t = !0) {
  var n = !1;
  (t || e.f & Bl) && e.nodes !== null && e.nodes.end !== null && (Rc(
    e.nodes.start,
    /** @type {TemplateNode} */
    e.nodes.end
  ), n = !0), e.f |= Ki, Rs(e, t && !n), Rr(e, 0);
  var r = e.nodes && e.nodes.t;
  if (r !== null)
    for (const s of r)
      s.stop();
  Sa(e), e.f ^= Ki, e.f |= pt;
  var i = e.parent;
  i !== null && i.first !== null && Ca(e), e.next = e.prev = e.teardown = e.ctx = e.deps = e.fn = e.nodes = e.ac = e.b = null;
}
function Rc(e, t) {
  for (; e !== null; ) {
    var n = e === t ? null : /* @__PURE__ */ Bt(e);
    e.remove(), e = n;
  }
}
function Ca(e) {
  var t = e.parent, n = e.prev, r = e.next;
  n !== null && (n.next = r), r !== null && (r.prev = n), t !== null && (t.first === e && (t.first = r), t.last === e && (t.last = n));
}
function Rn(e, t, n = !0) {
  var r = [];
  Ta(e, r, !0);
  var i = () => {
    n && nt(e), t && t();
  }, s = r.length;
  if (s > 0) {
    var o = () => --s || i();
    for (var a of r)
      a.out(o);
  } else
    i();
}
function Ta(e, t, n) {
  if (!(e.f & et)) {
    e.f ^= et;
    var r = e.nodes && e.nodes.t;
    if (r !== null)
      for (const a of r)
        (a.is_global || n) && t.push(a);
    for (var i = e.first; i !== null; ) {
      var s = i.next;
      if (!(i.f & Nt)) {
        var o = (i.f & nr) !== 0 || // If this is a branch effect without a block effect parent,
        // it means the parent block effect was pruned. In that case,
        // transparency information was transferred to the branch effect.
        (i.f & kt) !== 0 && (e.f & Et) !== 0;
        Ta(i, t, o ? n : !1);
      }
      i = s;
    }
  }
}
function gi(e) {
  Aa(e, !0);
}
function Aa(e, t) {
  if (e.f & et) {
    e.f ^= et, e.f & Ve || (De(e, Ue), un.ensure().schedule(e));
    for (var n = e.first; n !== null; ) {
      var r = n.next, i = (n.f & nr) !== 0 || (n.f & kt) !== 0;
      Aa(n, i ? t : !1), n = r;
    }
    var s = e.nodes && e.nodes.t;
    if (s !== null)
      for (const o of s)
        (o.is_global || t) && o.in();
  }
}
function Is(e, t) {
  if (e.nodes)
    for (var n = e.nodes.start, r = e.nodes.end; n !== null; ) {
      var i = n === r ? null : /* @__PURE__ */ Bt(n);
      t.append(n), n = i;
    }
}
let ti = !1, Jt = !1;
function Js(e) {
  Jt = e;
}
let me = null, It = !1;
function Mt(e) {
  me = e;
}
let pe = null;
function Lt(e) {
  pe = e;
}
let zt = null;
function Ea(e) {
  me !== null && (zt ?? (zt = /* @__PURE__ */ new Set())).add(e);
}
let st = null, ft = 0, mt = null;
function Ic(e) {
  mt = e;
}
let Ra = 1, wn = 0, In = wn;
function Qs(e) {
  In = e;
}
function Ia() {
  return ++Ra;
}
function Vr(e) {
  var t = e.f;
  if (t & Ue)
    return !0;
  if (t & Xe && (e.f &= ~Pn), t & Pt) {
    for (var n = (
      /** @type {Value[]} */
      e.deps
    ), r = n.length, i = 0; i < r; i++) {
      var s = n[i];
      if (Vr(
        /** @type {Derived} */
        s
      ) && la(
        /** @type {Derived} */
        s
      ), s.wv > e.wv)
        return !0;
    }
    t & _t && // During time traveling we don't want to reset the status so that
    // traversal of the graph in the other batches still happens
    Ye === null && De(e, Ve);
  }
  return !1;
}
function Pa(e, t, n = !0) {
  var r = e.reactions;
  if (r !== null && !(zt !== null && zt.has(e)))
    for (var i = 0; i < r.length; i++) {
      var s = r[i];
      s.f & Xe ? Pa(
        /** @type {Derived} */
        s,
        t,
        !1
      ) : t === s && (n ? De(s, Ue) : s.f & Ve && De(s, Pt), Ss(
        /** @type {Effect} */
        s
      ));
    }
}
function $a(e) {
  var x;
  var t = st, n = ft, r = mt, i = me, s = zt, o = Ke, a = It, c = In, u = e.f;
  st = /** @type {null | Value[]} */
  null, ft = 0, mt = null, me = u & (kt | Nt) ? null : e, zt = null, rr(e.ctx), It = !1, In = ++wn, e.ac !== null && (Wr(() => {
    e.ac.abort(Br);
  }), e.ac = null);
  try {
    e.f |= fi;
    var d = (
      /** @type {Function} */
      e.fn
    ), f = d();
    e.f |= Fn;
    var h = e.deps, m = ae == null ? void 0 : ae.is_fork;
    if (st !== null) {
      var g;
      if (m || Rr(e, ft), h !== null && ft > 0)
        for (h.length = ft + st.length, g = 0; g < st.length; g++)
          h[ft + g] = st[g];
      else
        e.deps = h = st;
      if (Ts() && e.f & _t)
        for (g = ft; g < h.length; g++)
          ((x = h[g]).reactions ?? (x.reactions = [])).push(e);
    } else !m && h !== null && ft < h.length && (Rr(e, ft), h.length = ft);
    if (Jo() && mt !== null && !It && h !== null && !(e.f & (Xe | Pt | Ue)))
      for (g = 0; g < /** @type {Source[]} */
      mt.length; g++)
        Pa(
          mt[g],
          /** @type {Effect} */
          e
        );
    if (i !== null && i !== e) {
      if (wn++, i.deps !== null)
        for (let R = 0; R < n; R += 1)
          i.deps[R].rv = wn;
      if (t !== null)
        for (const R of t)
          R.rv = wn;
      mt !== null && (r === null ? r = mt : r.push(.../** @type {Source[]} */
      mt));
    }
    return e.f & fn && (e.f ^= fn), f;
  } catch (R) {
    return ea(R);
  } finally {
    e.f ^= fi, st = t, ft = n, mt = r, me = i, zt = s, rr(o), It = a, In = c;
  }
}
function Pc(e, t) {
  let n = t.reactions;
  if (n !== null) {
    var r = $l.call(n, e);
    if (r !== -1) {
      var i = n.length - 1;
      i === 0 ? n = t.reactions = null : (n[r] = n[i], n.pop());
    }
  }
  if (n === null && t.f & Xe && // Destroying a child effect while updating a parent effect can cause a dependency to appear
  // to be unused, when in fact it is used by the currently-updating parent. Checking `new_deps`
  // allows us to skip the expensive work of disconnecting and immediately reconnecting it
  (st === null || !oi.call(st, t))) {
    var s = (
      /** @type {Derived} */
      t
    );
    s.f & _t && (s.f ^= _t, s.f &= ~Pn), s.v !== We && _s(s), s.ac !== null && Wr(() => {
      s.ac.abort(Br), s.ac = null, De(s, Ue);
    }), bc(s), Rr(s, 0);
  }
}
function Rr(e, t) {
  var n = e.deps;
  if (n !== null)
    for (var r = t; r < n.length; r++)
      Pc(e, n[r]);
}
function or(e) {
  var t = e.f;
  if (!(t & pt)) {
    De(e, Ve);
    var n = pe, r = ti;
    pe = e, ti = (t & (kt | Nt)) === 0;
    try {
      t & (Et | Xo) ? Ec(e) : Rs(e), Sa(e);
      var i = $a(e);
      e.teardown = typeof i == "function" ? i : null, e.wv = Ra;
      var s;
      Wo && oc && e.f & Ue && e.deps;
    } finally {
      ti = r, pe = n;
    }
  }
}
async function $c() {
  await Promise.resolve(), q();
}
function v(e) {
  var t = e.f, n = (t & Xe) !== 0;
  if (me !== null && !It) {
    var r = pe !== null && (pe.f & pt) !== 0;
    if (!r && (zt === null || !zt.has(e))) {
      var i = me.deps;
      if (me.f & fi)
        e.rv < wn && (e.rv = wn, st === null && i !== null && i[ft] === e ? ft++ : st === null ? st = [e] : st.push(e));
      else {
        me.deps ?? (me.deps = []), oi.call(me.deps, e) || me.deps.push(e);
        var s = e.reactions;
        s === null ? e.reactions = [me] : oi.call(s, me) || s.push(me);
      }
    }
  }
  if (Jt && En.has(e))
    return En.get(e);
  if (n) {
    var o = (
      /** @type {Derived} */
      e
    );
    if (Jt) {
      var a = o.v;
      return (!(o.f & Ve) && o.reactions !== null || Fa(o)) && (a = ks(o)), En.set(o, a), a;
    }
    var c = (o.f & _t) === 0 && !It && me !== null && (ti || (me.f & _t) !== 0), u = (o.f & Fn) === 0;
    Vr(o) && (c && (o.f |= _t), la(o)), c && !u && (ca(o), Oa(o));
  }
  if (Ye != null && Ye.has(e))
    return Ye.get(e);
  if (e.f & fn)
    throw e.v;
  return e.v;
}
function Oa(e) {
  if (e.f |= _t, e.deps !== null)
    for (const t of e.deps)
      (t.reactions ?? (t.reactions = [])).push(e), t.f & Xe && !(t.f & _t) && (ca(
        /** @type {Derived} */
        t
      ), Oa(
        /** @type {Derived} */
        t
      ));
}
function Fa(e) {
  if (e.v === We) return !0;
  if (e.deps === null) return !1;
  for (const t of e.deps)
    if (En.has(t) || t.f & Xe && Fa(
      /** @type {Derived} */
      t
    ))
      return !0;
  return !1;
}
function jr(e) {
  var t = It;
  try {
    return It = !0, e();
  } finally {
    It = t;
  }
}
const xn = Symbol("events"), za = /* @__PURE__ */ new Set(), as = /* @__PURE__ */ new Set();
function Oc(e, t, n, r = {}) {
  function i(s) {
    if (r.capture || ls.call(t, s), !s.cancelBubble)
      return Wr(() => n == null ? void 0 : n.call(this, s));
  }
  return e.startsWith("pointer") || e.startsWith("touch") || e === "wheel" ? An(() => {
    t.addEventListener(e, i, r);
  }) : t.addEventListener(e, i, r), i;
}
function Na(e, t, n, r, i) {
  var s = { capture: r, passive: i }, o = Oc(e, t, n, s);
  (t === document.body || // @ts-ignore
  t === window || // @ts-ignore
  t === document || // Firefox has quirky behavior, it can happen that we still get "canplay" events when the element is already removed
  t instanceof HTMLMediaElement) && ka(() => {
    t.removeEventListener(e, o, s);
  });
}
function xt(e, t, n) {
  (t[xn] ?? (t[xn] = {}))[e] = n;
}
function Ps(e) {
  for (var t = 0; t < e.length; t++)
    za.add(e[t]);
  for (var n of as)
    n(e);
}
let eo = null;
function ls(e) {
  var x, R;
  var t = this, n = (
    /** @type {Node} */
    t.ownerDocument
  ), r = e.type, i = ((x = e.composedPath) == null ? void 0 : x.call(e)) || [], s = (
    /** @type {null | Element} */
    i[0] || e.target
  );
  eo = e;
  var o = 0, a = eo === e && e[xn];
  if (a) {
    var c = i.indexOf(a);
    if (c !== -1 && (t === document || t === /** @type {any} */
    window)) {
      e[xn] = t;
      return;
    }
    var u = i.indexOf(t);
    if (u === -1)
      return;
    c <= u && (o = c);
  }
  if (s = /** @type {Element} */
  i[o] || e.target, s !== t) {
    li(e, "currentTarget", {
      configurable: !0,
      get() {
        return s || n;
      }
    });
    var d = me, f = pe;
    Mt(null), Lt(null);
    try {
      for (var h, m = []; s !== null && s !== t; ) {
        try {
          var g = (R = s[xn]) == null ? void 0 : R[r];
          g != null && (!/** @type {any} */
          s.disabled || // DOM could've been updated already by the time this is reached, so we check this as well
          // -> the target could not have been disabled because it emits the event in the first place
          e.target === s) && g.call(s, e);
        } catch (S) {
          h ? m.push(S) : h = S;
        }
        if (e.cancelBubble) break;
        o++, s = o < i.length ? (
          /** @type {Element} */
          i[o]
        ) : null;
      }
      if (h) {
        for (let S of m)
          queueMicrotask(() => {
            throw S;
          });
        throw h;
      }
    } finally {
      e[xn] = t, delete e.currentTarget, Mt(d), Lt(f);
    }
  }
}
var Uo;
const Ni = (
  // We gotta write it like this because after downleveling the pure comment may end up in the wrong location
  ((Uo = globalThis == null ? void 0 : globalThis.window) == null ? void 0 : Uo.trustedTypes) && /* @__PURE__ */ globalThis.window.trustedTypes.createPolicy("svelte-trusted-html", {
    /** @param {string} html */
    createHTML: (e) => e
  })
);
function Fc(e) {
  return (
    /** @type {string} */
    (Ni == null ? void 0 : Ni.createHTML(e)) ?? e
  );
}
function zc(e) {
  var t = Cs("template");
  return t.innerHTML = Fc(e.replaceAll("<!>", "<!---->")), t.content;
}
function On(e, t) {
  var n = (
    /** @type {Effect} */
    pe
  );
  n.nodes === null && (n.nodes = { start: e, end: t, a: null, t: null });
}
// @__NO_SIDE_EFFECTS__
function He(e, t) {
  var n = (t & Il) !== 0, r, i = !e.startsWith("<!>");
  return () => {
    if (we)
      return On(ue, null), ue;
    r === void 0 && (r = zc(i ? e : "<!>" + e), r = /** @type {TemplateNode} */
    /* @__PURE__ */ sr(r));
    var s = (
      /** @type {TemplateNode} */
      n || ba ? document.importNode(r, !0) : r.cloneNode(!0)
    );
    return On(s, s), s;
  };
}
function to(e = "") {
  if (!we) {
    var t = at(e + "");
    return On(t, t), t;
  }
  var n = ue;
  return n.nodeType !== Dr ? (n.before(n = at()), tt(n)) : ki(
    /** @type {Text} */
    n
  ), On(n, n), n;
}
function Nc() {
  if (we)
    return On(ue, null), ue;
  var e = document.createDocumentFragment(), t = document.createComment(""), n = at();
  return e.append(t, n), On(t, n), e;
}
function Pe(e, t) {
  if (we) {
    var n = (
      /** @type {Effect & { nodes: EffectNodes }} */
      pe
    );
    (!(n.f & Fn) || n.nodes.end === null) && (n.nodes.end = ue), cr();
    return;
  }
  e !== null && e.before(
    /** @type {Node} */
    t
  );
}
function Lc() {
  var e, t;
  if (we && ue && ue.nodeType === lr && ((e = ue.textContent) != null && e.startsWith("$"))) {
    const n = ue.textContent.substring(1);
    return cr(), n;
  }
  return (t = window.__svelte ?? (window.__svelte = {})).uid ?? (t.uid = 1), `c${window.__svelte.uid++}`;
}
const Bc = ["touchstart", "touchmove"];
function Dc(e) {
  return Bc.includes(e);
}
function At(e, t) {
  var n = t == null ? "" : typeof t == "object" ? `${t}` : t;
  n !== /** @type {any} */
  (e[mr] ?? (e[mr] = e.nodeValue)) && (e[mr] = n, e.nodeValue = `${n}`);
}
function Sr(e, t) {
  return La(e, t);
}
function Uc(e, t) {
  os(), t.intro = t.intro ?? !1;
  const n = t.target, r = we, i = ue;
  try {
    for (var s = /* @__PURE__ */ sr(n); s && (s.nodeType !== lr || /** @type {Comment} */
    s.data !== Ho); )
      s = /* @__PURE__ */ Bt(s);
    if (!s)
      throw er;
    Zt(!0), tt(
      /** @type {Comment} */
      s
    );
    const o = La(e, { ...t, anchor: s });
    return Zt(!1), /**  @type {Exports} */
    o;
  } catch (o) {
    if (o instanceof Error && o.message.split(`
`).some((a) => a.startsWith("https://svelte.dev/e/")))
      throw o;
    return o !== er && console.warn("Failed to hydrate: ", o), t.recover === !1 && Kl(), os(), xa(n), Zt(!1), Sr(e, t);
  } finally {
    Zt(r), tt(i);
  }
}
const Yr = /* @__PURE__ */ new Map();
function La(e, { target: t, anchor: n, props: r = {}, events: i, context: s, intro: o = !0, transformError: a }) {
  os();
  var c = void 0, u = Tc(() => {
    var d = n ?? t.appendChild(at());
    dc(
      /** @type {TemplateNode} */
      d,
      {
        pending: () => {
        }
      },
      (m) => {
        Ur({});
        var g = (
          /** @type {ComponentContext} */
          Ke
        );
        if (s && (g.c = s), i && (r.$$events = i), we && On(
          /** @type {TemplateNode} */
          m,
          null
        ), c = e(m, r) || {}, we && (pe.nodes.end = ue, ue === null || ue.nodeType !== lr || /** @type {Comment} */
        ue.data !== xs))
          throw _i(), er;
        Hr();
      },
      a
    );
    var f = /* @__PURE__ */ new Set(), h = (m) => {
      for (var g = 0; g < m.length; g++) {
        var x = m[g];
        if (!f.has(x)) {
          f.add(x);
          var R = Dc(x);
          for (const U of [t, document]) {
            var S = Yr.get(U);
            S === void 0 && (S = /* @__PURE__ */ new Map(), Yr.set(U, S));
            var T = S.get(x);
            T === void 0 ? (U.addEventListener(x, ls, { passive: R }), S.set(x, 1)) : S.set(x, T + 1);
          }
        }
      }
    };
    return h(wi(za)), as.add(h), () => {
      var R;
      for (var m of f)
        for (const S of [t, document]) {
          var g = (
            /** @type {Map<string, number>} */
            Yr.get(S)
          ), x = (
            /** @type {number} */
            g.get(m)
          );
          --x == 0 ? (S.removeEventListener(m, ls), g.delete(m), g.size === 0 && Yr.delete(S)) : g.set(m, x);
        }
      as.delete(h), d !== n && ((R = d.parentNode) == null || R.removeChild(d));
    };
  });
  return cs.set(c, u), c;
}
let cs = /* @__PURE__ */ new WeakMap();
function fs(e, t) {
  const n = cs.get(e);
  return n ? (cs.delete(e), n(t)) : Promise.resolve();
}
var Tt, Ot, ht, Cn, Nr, Lr, yi;
class Ba {
  /**
   * @param {TemplateNode} anchor
   * @param {boolean} transition
   */
  constructor(t, n = !0) {
    /** @type {TemplateNode} */
    Fe(this, "anchor");
    /** @type {Map<Batch, Key>} */
    le(this, Tt, /* @__PURE__ */ new Map());
    /**
     * Map of keys to effects that are currently rendered in the DOM.
     * These effects are visible and actively part of the document tree.
     * Example:
     * ```
     * {#if condition}
     * 	foo
     * {:else}
     * 	bar
     * {/if}
     * ```
     * Can result in the entries `true->Effect` and `false->Effect`
     * @type {Map<Key, Effect>}
     */
    le(this, Ot, /* @__PURE__ */ new Map());
    /**
     * Similar to #onscreen with respect to the keys, but contains branches that are not yet
     * in the DOM, because their insertion is deferred.
     * @type {Map<Key, Branch>}
     */
    le(this, ht, /* @__PURE__ */ new Map());
    /**
     * Keys of effects that are currently outroing
     * @type {Set<Key>}
     */
    le(this, Cn, /* @__PURE__ */ new Set());
    /**
     * Whether to pause (i.e. outro) on change, or destroy immediately.
     * This is necessary for `<svelte:element>`
     */
    le(this, Nr, !0);
    /**
     * @param {Batch} batch
     */
    le(this, Lr, (t) => {
      if (w(this, Tt).has(t)) {
        var n = (
          /** @type {Key} */
          w(this, Tt).get(t)
        ), r = w(this, Ot).get(n);
        if (r)
          gi(r), w(this, Cn).delete(n);
        else {
          var i = w(this, ht).get(n);
          i && (gi(i.effect), w(this, Ot).set(n, i.effect), w(this, ht).delete(n), i.fragment.lastChild.remove(), this.anchor.before(i.fragment), r = i.effect);
        }
        for (const [s, o] of w(this, Tt)) {
          if (w(this, Tt).delete(s), s === t)
            break;
          const a = w(this, ht).get(o);
          a && (nt(a.effect), w(this, ht).delete(o));
        }
        for (const [s, o] of w(this, Ot)) {
          if (s === n || w(this, Cn).has(s)) continue;
          const a = () => {
            if (Array.from(w(this, Tt).values()).includes(s)) {
              var u = document.createDocumentFragment();
              Is(o, u), u.append(at()), w(this, ht).set(s, { effect: o, fragment: u });
            } else
              nt(o);
            w(this, Cn).delete(s), w(this, Ot).delete(s);
          };
          w(this, Nr) || !r ? (w(this, Cn).add(s), Rn(o, a, !1)) : a();
        }
      }
    });
    /**
     * @param {Batch} batch
     */
    le(this, yi, (t) => {
      w(this, Tt).delete(t);
      const n = Array.from(w(this, Tt).values());
      for (const [r, i] of w(this, ht))
        n.includes(r) || (nt(i.effect), w(this, ht).delete(r));
    });
    this.anchor = t, oe(this, Nr, n);
  }
  /**
   *
   * @param {any} key
   * @param {null | ((target: TemplateNode) => void)} fn
   */
  ensure(t, n) {
    var r = (
      /** @type {Batch} */
      ae
    ), i = _a();
    if (n && !w(this, Ot).has(t) && !w(this, ht).has(t))
      if (i) {
        var s = document.createDocumentFragment(), o = at();
        s.append(o), w(this, ht).set(t, {
          effect: wt(() => n(o)),
          fragment: s
        });
      } else
        w(this, Ot).set(
          t,
          wt(() => n(this.anchor))
        );
    if (w(this, Tt).set(r, t), i) {
      for (const [a, c] of w(this, Ot))
        a === t ? r.unskip_effect(c) : r.skip_effect(c);
      for (const [a, c] of w(this, ht))
        a === t ? r.unskip_effect(c.effect) : r.skip_effect(c.effect);
      r.oncommit(w(this, Lr)), r.ondiscard(w(this, yi));
    } else
      we && (this.anchor = ue), w(this, Lr).call(this, r);
  }
}
Tt = new WeakMap(), Ot = new WeakMap(), ht = new WeakMap(), Cn = new WeakMap(), Nr = new WeakMap(), Lr = new WeakMap(), yi = new WeakMap();
function Da(e) {
  Ke === null && Wl(), on(() => {
    const t = jr(e);
    if (typeof t == "function") return (
      /** @type {() => void} */
      t
    );
  });
}
function ot(e, t, n = !1) {
  var r;
  we && (r = ue, cr());
  var i = new Ba(e), s = n ? nr : 0;
  function o(a, c) {
    if (we) {
      var u = Yo(
        /** @type {TemplateNode} */
        r
      );
      if (a !== parseInt(u.substring(1))) {
        var d = ui();
        tt(d), i.anchor = d, Zt(!1), i.ensure(a, c), Zt(!0);
        return;
      }
    }
    i.ensure(a, c);
  }
  Mi(() => {
    var a = !1;
    t((c, u = 0) => {
      a = !0, o(u, c);
    }), a || o(-1, null);
  }, s);
}
const Hc = Symbol("NaN");
function Wc(e, t, n) {
  we && cr();
  var r = new Ba(e);
  Mi(() => {
    var i = t();
    i !== i && (i = /** @type {any} */
    Hc), r.ensure(i, n);
  });
}
function no(e, t) {
  return t;
}
function Vc(e, t, n) {
  for (var r = [], i = t.length, s, o = t.length, a = 0; a < i; a++) {
    let f = t[a];
    Rn(
      f,
      () => {
        if (s) {
          if (s.pending.delete(f), s.done.add(f), s.pending.size === 0) {
            var h = (
              /** @type {Set<EachOutroGroup>} */
              e.outrogroups
            );
            us(e, wi(s.done)), h.delete(s), h.size === 0 && (e.outrogroups = null);
          }
        } else
          o -= 1;
      },
      !1
    );
  }
  if (o === 0) {
    var c = r.length === 0 && n !== null;
    if (c) {
      var u = (
        /** @type {Element} */
        n
      ), d = (
        /** @type {Element} */
        u.parentNode
      );
      xa(d), d.append(u), e.items.clear();
    }
    us(e, t, !c);
  } else
    s = {
      pending: new Set(t),
      done: /* @__PURE__ */ new Set()
    }, (e.outrogroups ?? (e.outrogroups = /* @__PURE__ */ new Set())).add(s);
}
function us(e, t, n = !0) {
  var r;
  if (e.pending.size > 0) {
    r = /* @__PURE__ */ new Set();
    for (const o of e.pending.values())
      for (const a of o)
        r.add(
          /** @type {EachItem} */
          e.items.get(a).e
        );
  }
  for (var i = 0; i < t.length; i++) {
    var s = t[i];
    if (r != null && r.has(s)) {
      s.f |= Kt;
      const o = document.createDocumentFragment();
      Is(s, o);
    } else
      nt(t[i], n);
  }
}
var ro;
function io(e, t, n, r, i, s = null) {
  var o = e, a = /* @__PURE__ */ new Map();
  {
    var c = (
      /** @type {Element} */
      e
    );
    o = we ? tt(/* @__PURE__ */ sr(c)) : c.appendChild(at());
  }
  we && cr();
  var u = null, d = /* @__PURE__ */ aa(() => {
    var T = n();
    return (
      /** @type {V[]} */
      Vo(T) ? T : T == null ? [] : wi(T)
    );
  }), f, h = /* @__PURE__ */ new Map(), m = !0;
  function g(T) {
    S.effect.f & pt || (S.pending.delete(T), S.fallback = u, jc(S, f, o, t, r), u !== null && (f.length === 0 ? u.f & Kt ? (u.f ^= Kt, wr(u, null, o)) : gi(u) : Rn(u, () => {
      u = null;
    })));
  }
  function x(T) {
    S.pending.delete(T);
  }
  var R = Mi(() => {
    f = /** @type {V[]} */
    v(d);
    var T = f.length;
    let U = !1;
    if (we) {
      var Q = Yo(o) === ws;
      Q !== (T === 0) && (o = ui(), tt(o), Zt(!1), U = !0);
    }
    for (var V = /* @__PURE__ */ new Set(), b = (
      /** @type {Batch} */
      ae
    ), $ = _a(), _ = 0; _ < T; _ += 1) {
      we && ue.nodeType === lr && /** @type {Comment} */
      ue.data === xs && (o = /** @type {Comment} */
      ue, U = !0, Zt(!1));
      var I = f[_], L = r(I, _), B = m ? null : a.get(L);
      B ? (B.v && ir(B.v, I), B.i && ir(B.i, _), $ && b.unskip_effect(B.e)) : (B = Gc(
        a,
        m ? o : ro ?? (ro = at()),
        I,
        L,
        _,
        i,
        t,
        n
      ), m || (B.e.f |= Kt), a.set(L, B)), V.add(L);
    }
    if (T === 0 && s && !u && (m ? u = wt(() => s(o)) : (u = wt(() => s(ro ?? (ro = at()))), u.f |= Kt)), T > V.size && jl(), we && T > 0 && tt(ui()), !m)
      if (h.set(b, V), $) {
        for (const [W, J] of a)
          V.has(W) || b.skip_effect(J.e);
        b.oncommit(g), b.ondiscard(x);
      } else
        g(b);
    U && Zt(!0), v(d);
  }), S = { effect: R, items: a, pending: h, outrogroups: null, fallback: u };
  m = !1, we && (o = ue);
}
function hr(e) {
  for (; e !== null && !(e.f & kt); )
    e = e.next;
  return e;
}
function jc(e, t, n, r, i) {
  var _;
  var s = t.length, o = e.items, a = hr(e.effect.first), c, u = null, d = [], f = [], h, m, g, x;
  for (x = 0; x < s; x += 1) {
    if (h = t[x], m = i(h, x), g = /** @type {EachItem} */
    o.get(m).e, e.outrogroups !== null)
      for (const I of e.outrogroups)
        I.pending.delete(g), I.done.delete(g);
    if (g.f & et && gi(g), g.f & Kt)
      if (g.f ^= Kt, g === a)
        wr(g, null, n);
      else {
        var R = u ? u.next : a;
        g === e.effect.last && (e.effect.last = g.prev), g.prev && (g.prev.next = g.next), g.next && (g.next.prev = g.prev), nn(e, u, g), nn(e, g, R), wr(g, R, n), u = g, d = [], f = [], a = hr(u.next);
        continue;
      }
    if (g !== a) {
      if (c !== void 0 && c.has(g)) {
        if (d.length < f.length) {
          var S = f[0], T;
          u = S.prev;
          var U = d[0], Q = d[d.length - 1];
          for (T = 0; T < d.length; T += 1)
            wr(d[T], S, n);
          for (T = 0; T < f.length; T += 1)
            c.delete(f[T]);
          nn(e, U.prev, Q.next), nn(e, u, U), nn(e, Q, S), a = S, u = Q, x -= 1, d = [], f = [];
        } else
          c.delete(g), wr(g, a, n), nn(e, g.prev, g.next), nn(e, g, u === null ? e.effect.first : u.next), nn(e, u, g), u = g;
        continue;
      }
      for (d = [], f = []; a !== null && a !== g; )
        (c ?? (c = /* @__PURE__ */ new Set())).add(a), f.push(a), a = hr(a.next);
      if (a === null)
        continue;
    }
    g.f & Kt || d.push(g), u = g, a = hr(g.next);
  }
  if (e.outrogroups !== null) {
    for (const I of e.outrogroups)
      I.pending.size === 0 && (us(e, wi(I.done)), (_ = e.outrogroups) == null || _.delete(I));
    e.outrogroups.size === 0 && (e.outrogroups = null);
  }
  if (a !== null || c !== void 0) {
    var V = [];
    if (c !== void 0)
      for (g of c)
        g.f & et || V.push(g);
    for (; a !== null; )
      !(a.f & et) && a !== e.fallback && V.push(a), a = hr(a.next);
    var b = V.length;
    if (b > 0) {
      var $ = s === 0 ? n : null;
      Vc(e, V, $);
    }
  }
}
function Gc(e, t, n, r, i, s, o, a) {
  var c = o & Ml ? o & Cl ? $n(n) : /* @__PURE__ */ ma(n, !1, !1) : null, u = o & Sl ? $n(i) : null;
  return {
    v: c,
    i: u,
    e: wt(() => (s(t, c ?? n, u ?? i, a), () => {
      e.delete(r);
    }))
  };
}
function wr(e, t, n) {
  if (e.nodes)
    for (var r = e.nodes.start, i = e.nodes.end, s = t && !(t.f & Kt) ? (
      /** @type {EffectNodes} */
      t.nodes.start
    ) : n; r !== null; ) {
      var o = (
        /** @type {TemplateNode} */
        /* @__PURE__ */ Bt(r)
      );
      if (s.before(r), r === i)
        return;
      r = o;
    }
}
function nn(e, t, n) {
  t === null ? e.effect.first = n : t.next = n, n === null ? e.effect.last = t : n.prev = t;
}
function Si(e, t) {
  As(() => {
    var n = e.getRootNode(), r = (
      /** @type {ShadowRoot} */
      n.host ? (
        /** @type {ShadowRoot} */
        n
      ) : (
        /** @type {Document} */
        n.head ?? /** @type {Document} */
        n.ownerDocument.head
      )
    );
    if (!r.querySelector("#" + t.hash)) {
      const i = Cs("style");
      i.id = t.hash, i.textContent = t.code, r.appendChild(i);
    }
  });
}
function Xc(e, t, n) {
  As(() => {
    var r = jr(() => t(e, n == null ? void 0 : n()) || {});
    if (r != null && r.destroy)
      return () => (
        /** @type {Function} */
        r.destroy()
      );
  });
}
const so = [...` 	
\r\f \v\uFEFF`];
function qc(e, t, n) {
  var r = e == null ? "" : "" + e;
  if (n) {
    for (var i of Object.keys(n))
      if (n[i])
        r = r ? r + " " + i : i;
      else if (r.length)
        for (var s = i.length, o = 0; (o = r.indexOf(i, o)) >= 0; ) {
          var a = o + s;
          (o === 0 || so.includes(r[o - 1])) && (a === r.length || so.includes(r[a])) ? r = (o === 0 ? "" : r.substring(0, o)) + r.substring(a + 1) : o = a;
        }
  }
  return r === "" ? null : r;
}
function oo(e, t = !1) {
  var n = t ? " !important;" : ";", r = "";
  for (var i of Object.keys(e)) {
    var s = e[i];
    s != null && s !== "" && (r += " " + i + ": " + s + n);
  }
  return r;
}
function Yc(e, t) {
  if (t) {
    var n = "", r, i;
    return Array.isArray(t) ? (r = t[0], i = t[1]) : r = t, r && (n += oo(r)), i && (n += oo(i, !0)), n = n.trim(), n === "" ? null : n;
  }
  return String(e);
}
function Cr(e, t, n, r, i, s) {
  var o = (
    /** @type {any} */
    e[Zi]
  );
  if (we || o !== n || o === void 0) {
    var a = qc(n, r, s);
    (!we || a !== e.getAttribute("class")) && (a == null ? e.removeAttribute("class") : e.className = a), e[Zi] = n;
  } else if (s && i !== s)
    for (var c in s) {
      var u = !!s[c];
      (i == null || u !== !!i[c]) && e.classList.toggle(c, u);
    }
  return s;
}
function Li(e, t = {}, n, r) {
  for (var i in n) {
    var s = n[i];
    t[i] !== s && (n[i] == null ? e.style.removeProperty(i) : e.style.setProperty(i, s, r));
  }
}
function ds(e, t, n, r) {
  var i = (
    /** @type {any} */
    e[Ji]
  );
  if (we || i !== t) {
    var s = Yc(t, r);
    (!we || s !== e.getAttribute("style")) && (s == null ? e.removeAttribute("style") : e.style.cssText = s), e[Ji] = t;
  } else r && (Array.isArray(r) ? (Li(e, n == null ? void 0 : n[0], r[0]), Li(e, n == null ? void 0 : n[1], r[1], "important")) : Li(e, n, r));
  return r;
}
const Kc = Symbol("is custom element"), Zc = Symbol("is html"), Jc = Hl ? "link" : "LINK";
function rn(e, t, n, r) {
  var i = Qc(e);
  we && (i[t] = e.getAttribute(t), t === "src" || t === "srcset" || t === "href" && e.nodeName === Jc) || i[t] !== (i[t] = n) && (t === "loading" && (e[Ul] = n), n == null ? e.removeAttribute(t) : typeof n != "string" && ef(e).includes(t) ? e[t] = n : e.setAttribute(t, n));
}
function Qc(e) {
  return (
    /** @type {Record<string | symbol, unknown>} **/
    /** @type {any} */
    e[Zr] ?? (e[Zr] = {
      [Kc]: e.nodeName.includes("-"),
      [Zc]: e.namespaceURI === Pl
    })
  );
}
var ao = /* @__PURE__ */ new Map();
function ef(e) {
  var t = e.getAttribute("is") || e.nodeName, n = ao.get(t);
  if (n) return n;
  ao.set(t, n = []);
  for (var r, i = e, s = Element.prototype; s !== i; ) {
    r = Ol(i);
    for (var o in r)
      r[o].set && // better safe than sorry, we don't want spread attributes to mess with HTML content
      o !== "innerHTML" && o !== "textContent" && o !== "innerText" && n.push(o);
    i = jo(i);
  }
  return n;
}
function Bi(e, t) {
  return e === t || (e == null ? void 0 : e[xr]) === t;
}
function hs(e = {}, t, n, r) {
  var i = (
    /** @type {ComponentContext} */
    Ke.r
  ), s = (
    /** @type {Effect} */
    pe
  );
  return As(() => {
    var o, a;
    return Es(() => {
      o = a, a = [], jr(() => {
        Bi(n(...a), e) || (t(e, ...a), o && Bi(n(...o), e) && t(null, ...o));
      });
    }), () => {
      let c = s;
      for (; c !== i && c.parent !== null && c.parent.f & Ki; )
        c = c.parent;
      const u = () => {
        a && Bi(n(...a), e) && t(null, ...a);
      }, d = c.teardown;
      c.teardown = () => {
        u(), d == null || d();
      };
    };
  }), e;
}
function Z(e, t, n, r) {
  var Q;
  var i = !0, s = (n & El) !== 0, o = (n & Rl) !== 0, a = (
    /** @type {V} */
    r
  ), c = !0, u = (
    /** @type {Derived<V> | undefined} */
    void 0
  ), d = () => o && i ? (u ?? (u = /* @__PURE__ */ Er(
    /** @type {() => V} */
    r
  )), v(u)) : (c && (c = !1, a = o ? jr(
    /** @type {() => V} */
    r
  ) : (
    /** @type {V} */
    r
  )), a);
  let f;
  if (s) {
    var h = xr in e || qo in e;
    f = ((Q = Tn(e, t)) == null ? void 0 : Q.set) ?? (h && t in e ? (V) => e[t] = V : void 0);
  }
  var m, g = !1;
  s ? [m, g] = cc(() => (
    /** @type {V} */
    e[t]
  )) : m = /** @type {V} */
  e[t], m === void 0 && r !== void 0 && (m = d(), f && (Zl(), f(m)));
  var x;
  if (x = () => {
    var V = (
      /** @type {V} */
      e[t]
    );
    return V === void 0 ? d() : (c = !0, V);
  }, !(n & Al))
    return x;
  if (f) {
    var R = e.$$legacy;
    return (
      /** @type {() => V} */
      function(V, b) {
        return arguments.length > 0 ? ((!b || R || g) && f(b ? x() : V), V) : x();
      }
    );
  }
  var S = !1, T = (n & Tl ? Er : aa)(() => (S = !1, x()));
  s && v(T);
  var U = (
    /** @type {Effect} */
    pe
  );
  return (
    /** @type {() => V} */
    function(V, b) {
      if (arguments.length > 0) {
        const $ = b ? v(T) : s ? Rt(V) : V;
        return ge(T, $), S = !0, a !== void 0 && (a = $), V;
      }
      return Jt && S || U.f & pt ? T.v : v(T);
    }
  );
}
function tf(e) {
  return new nf(e);
}
var Yt, yt;
class nf {
  /**
   * @param {ComponentConstructorOptions & {
   *  component: any;
   * }} options
   */
  constructor(t) {
    /** @type {any} */
    le(this, Yt);
    /** @type {Record<string, any>} */
    le(this, yt);
    var s;
    var n = /* @__PURE__ */ new Map(), r = (o, a) => {
      var c = /* @__PURE__ */ ma(a, !1, !1);
      return n.set(o, c), c;
    };
    const i = new Proxy(
      { ...t.props || {}, $$events: {} },
      {
        get(o, a) {
          return v(n.get(a) ?? r(a, Reflect.get(o, a)));
        },
        has(o, a) {
          return a === qo ? !0 : (v(n.get(a) ?? r(a, Reflect.get(o, a))), Reflect.has(o, a));
        },
        set(o, a, c) {
          return ge(n.get(a) ?? r(a, c), c), Reflect.set(o, a, c);
        }
      }
    );
    oe(this, yt, (t.hydrate ? Uc : Sr)(t.component, {
      target: t.target,
      anchor: t.anchor,
      props: i,
      context: t.context,
      intro: t.intro ?? !1,
      recover: t.recover,
      transformError: t.transformError
    })), (!((s = t == null ? void 0 : t.props) != null && s.$$host) || t.sync === !1) && q(), oe(this, Yt, i.$$events);
    for (const o of Object.keys(w(this, yt)))
      o === "$set" || o === "$destroy" || o === "$on" || li(this, o, {
        get() {
          return w(this, yt)[o];
        },
        /** @param {any} value */
        set(a) {
          w(this, yt)[o] = a;
        },
        enumerable: !0
      });
    w(this, yt).$set = /** @param {Record<string, any>} next */
    (o) => {
      Object.assign(i, o);
    }, w(this, yt).$destroy = () => {
      fs(w(this, yt));
    };
  }
  /** @param {Record<string, any>} props */
  $set(t) {
    w(this, yt).$set(t);
  }
  /**
   * @param {string} event
   * @param {(...args: any[]) => any} callback
   * @returns {any}
   */
  $on(t, n) {
    w(this, Yt)[t] = w(this, Yt)[t] || [];
    const r = (...i) => n.call(this, ...i);
    return w(this, Yt)[t].push(r), () => {
      w(this, Yt)[t] = w(this, Yt)[t].filter(
        /** @param {any} fn */
        (i) => i !== r
      );
    };
  }
  $destroy() {
    w(this, yt).$destroy();
  }
}
Yt = new WeakMap(), yt = new WeakMap();
let Ua;
typeof HTMLElement == "function" && (Ua = class extends HTMLElement {
  /**
   * @param {*} $$componentCtor
   * @param {*} $$slots
   * @param {ShadowRootInit | undefined} shadow_root_init
   */
  constructor(t, n, r) {
    super();
    /** The Svelte component constructor */
    Fe(this, "$$ctor");
    /** Slots */
    Fe(this, "$$s");
    /** @type {any} The Svelte component instance */
    Fe(this, "$$c");
    /** Whether or not the custom element is connected */
    Fe(this, "$$cn", !1);
    /** @type {Record<string, any>} Component props data */
    Fe(this, "$$d", {});
    /** `true` if currently in the process of reflecting component props back to attributes */
    Fe(this, "$$r", !1);
    /** @type {Record<string, CustomElementPropDefinition>} Props definition (name, reflected, type etc) */
    Fe(this, "$$p_d", {});
    /** @type {Record<string, EventListenerOrEventListenerObject[]>} Event listeners */
    Fe(this, "$$l", {});
    /** @type {Map<EventListenerOrEventListenerObject, Function>} Event listener unsubscribe functions */
    Fe(this, "$$l_u", /* @__PURE__ */ new Map());
    /** @type {any} The managed render effect for reflecting attributes */
    Fe(this, "$$me");
    /** @type {ShadowRoot | null} The ShadowRoot of the custom element */
    Fe(this, "$$shadowRoot", null);
    this.$$ctor = t, this.$$s = n, r && (this.$$shadowRoot = this.attachShadow(r));
  }
  /**
   * @param {string} type
   * @param {EventListenerOrEventListenerObject} listener
   * @param {boolean | AddEventListenerOptions} [options]
   */
  addEventListener(t, n, r) {
    if (this.$$l[t] = this.$$l[t] || [], this.$$l[t].push(n), this.$$c) {
      const i = this.$$c.$on(t, n);
      this.$$l_u.set(n, i);
    }
    super.addEventListener(t, n, r);
  }
  /**
   * @param {string} type
   * @param {EventListenerOrEventListenerObject} listener
   * @param {boolean | AddEventListenerOptions} [options]
   */
  removeEventListener(t, n, r) {
    if (super.removeEventListener(t, n, r), this.$$c) {
      const i = this.$$l_u.get(n);
      i && (i(), this.$$l_u.delete(n));
    }
  }
  async connectedCallback() {
    if (this.$$cn = !0, !this.$$c) {
      let t = function(i) {
        return (s) => {
          const o = Cs("slot");
          i !== "default" && (o.name = i), Pe(s, o);
        };
      };
      if (await Promise.resolve(), !this.$$cn || this.$$c)
        return;
      const n = {}, r = rf(this);
      for (const i of this.$$s)
        i in r && (i === "default" && !this.$$d.children ? (this.$$d.children = t(i), n.default = !0) : n[i] = t(i));
      for (const i of this.attributes) {
        const s = this.$$g_p(i.name);
        s in this.$$d || (this.$$d[s] = ni(s, i.value, this.$$p_d, "toProp"));
      }
      for (const i in this.$$p_d)
        !(i in this.$$d) && this[i] !== void 0 && (this.$$d[i] = this[i], delete this[i]);
      this.$$c = tf({
        component: this.$$ctor,
        target: this.$$shadowRoot || this,
        props: {
          ...this.$$d,
          $$slots: n,
          $$host: this
        }
      }), this.$$me = Cc(() => {
        Es(() => {
          var i;
          this.$$r = !0;
          for (const s of ai(this.$$c)) {
            if (!((i = this.$$p_d[s]) != null && i.reflect)) continue;
            this.$$d[s] = this.$$c[s];
            const o = ni(
              s,
              this.$$d[s],
              this.$$p_d,
              "toAttribute"
            );
            o == null ? this.removeAttribute(this.$$p_d[s].attribute || s) : this.setAttribute(this.$$p_d[s].attribute || s, o);
          }
          this.$$r = !1;
        });
      });
      for (const i in this.$$l)
        for (const s of this.$$l[i]) {
          const o = this.$$c.$on(i, s);
          this.$$l_u.set(s, o);
        }
      this.$$l = {};
    }
  }
  // We don't need this when working within Svelte code, but for compatibility of people using this outside of Svelte
  // and setting attributes through setAttribute etc, this is helpful
  /**
   * @param {string} attr
   * @param {string} _oldValue
   * @param {string} newValue
   */
  attributeChangedCallback(t, n, r) {
    var i;
    this.$$r || (t = this.$$g_p(t), this.$$d[t] = ni(t, r, this.$$p_d, "toProp"), (i = this.$$c) == null || i.$set({ [t]: this.$$d[t] }));
  }
  disconnectedCallback() {
    this.$$cn = !1, Promise.resolve().then(() => {
      !this.$$cn && this.$$c && (this.$$c.$destroy(), this.$$me(), this.$$c = void 0);
    });
  }
  /**
   * @param {string} attribute_name
   */
  $$g_p(t) {
    return ai(this.$$p_d).find(
      (n) => this.$$p_d[n].attribute === t || !this.$$p_d[n].attribute && n.toLowerCase() === t
    ) || t;
  }
});
function ni(e, t, n, r) {
  var s;
  const i = (s = n[e]) == null ? void 0 : s.type;
  if (t = i === "Boolean" && typeof t != "boolean" ? t != null : t, !r || !n[e])
    return t;
  if (r === "toAttribute")
    switch (i) {
      case "Object":
      case "Array":
        return t == null ? null : JSON.stringify(t);
      case "Boolean":
        return t ? "" : null;
      case "Number":
        return t ?? null;
      default:
        return t;
    }
  else
    switch (i) {
      case "Object":
      case "Array":
        return t && JSON.parse(t);
      case "Boolean":
        return t;
      case "Number":
        return t != null ? +t : t;
      default:
        return t;
    }
}
function rf(e) {
  const t = {};
  return e.childNodes.forEach((n) => {
    t[
      /** @type {Element} node */
      n.slot || "default"
    ] = !0;
  }), t;
}
function Ci(e, t, n, r, i, s) {
  let o = class extends Ua {
    constructor() {
      super(e, n, i), this.$$p_d = t;
    }
    static get observedAttributes() {
      return ai(t).map(
        (a) => (t[a].attribute || a).toLowerCase()
      );
    }
  };
  return ai(t).forEach((a) => {
    li(o.prototype, a, {
      get() {
        return this.$$c && a in this.$$c ? this.$$c[a] : this.$$d[a];
      },
      set(c) {
        var f;
        c = ni(a, c, t), this.$$d[a] = c;
        var u = this.$$c;
        if (u) {
          var d = (f = Tn(u, a)) == null ? void 0 : f.get;
          d ? u[a] = c : u.$set({ [a]: c });
        }
      }
    });
  }), r.forEach((a) => {
    li(o.prototype, a, {
      get() {
        var c;
        return (c = this.$$c) == null ? void 0 : c[a];
      }
    });
  }), e.element = /** @type {any} */
  o, o;
}
var Ge = /* @__PURE__ */ ((e) => (e[e.Image = 1] = "Image", e[e.Text = 2] = "Text", e[e.Particle = 4] = "Particle", e))(Ge || {}), se = /* @__PURE__ */ ((e) => (e[e.TopLeft = 1] = "TopLeft", e[e.TopCenter = 2] = "TopCenter", e[e.TopRight = 3] = "TopRight", e[e.CenterLeft = 4] = "CenterLeft", e[e.Center = 5] = "Center", e[e.CenterRight = 6] = "CenterRight", e[e.BottomLeft = 7] = "BottomLeft", e[e.BottomCenter = 8] = "BottomCenter", e[e.BottomRight = 9] = "BottomRight", e))(se || {}), gt = /* @__PURE__ */ ((e) => (e[e.ChooseOne = 1] = "ChooseOne", e[e.AutoAwarded = 2] = "AutoAwarded", e[e.DisplayOnly = 3] = "DisplayOnly", e[e.AutoContinue = 4] = "AutoContinue", e))(gt || {}), dn = /* @__PURE__ */ ((e) => (e[e.Award = 0] = "Award", e[e.NextStory = 1] = "NextStory", e[e.Travel = 2] = "Travel", e))(dn || {});
function Ha(e) {
  return (e == null ? void 0 : e.v) === 1;
}
function gs(e) {
  return (e == null ? void 0 : e.type) === Ge.Particle && e.particle != null;
}
function pi(e) {
  return (e == null ? void 0 : e.type) === Ge.Image && e.background === !0;
}
function Ir(e) {
  return (e == null ? void 0 : e.kind) ?? dn.Award;
}
function sf(e) {
  return Ir(e) === dn.NextStory && (e == null ? void 0 : e.resourceLvlId) != null;
}
function mi(e, t) {
  var n, r;
  return t ? ((r = (n = e.assets) == null ? void 0 : n[t]) == null ? void 0 : r.url) ?? null : null;
}
var Ft = /* @__PURE__ */ ((e) => (e[e.Off = 0] = "Off", e[e.Infinite = 1] = "Infinite", e[e.Count = 2] = "Count", e))(Ft || {});
function ps(e, t, n = !1) {
  if (n) return { mode: 0, count: 0 };
  if (e === 1) return { mode: 1, count: 0 };
  if (e === 2) {
    const r = typeof t == "number" && Number.isFinite(t) ? Math.trunc(t) : 0;
    return r >= 2 ? { mode: 2, count: r } : { mode: 0, count: 0 };
  }
  return { mode: 0, count: 0 };
}
function Di(e) {
  if (e == null || e === "") return null;
  const t = Number(e);
  return Number.isFinite(t) && t > 0 ? t : null;
}
const of = 1;
function af(e) {
  return e === of || e === "1";
}
function lf(e) {
  if (!e) return;
  const t = e.layer === null || e.layer === void 0 ? NaN : Number(e.layer);
  return !!e.sceneAnchored || Number.isFinite(t) && Math.trunc(t) < 0 ? void 0 : e.stageFit;
}
function lo(e, t, n, r) {
  const i = Di(e);
  if (i !== null) return i;
  if (af(r)) return null;
  const s = Di(t), o = Di(n);
  return s !== null && o !== null ? s / o : null;
}
function cf(e, t, n) {
  return e === null ? null : !(t > 0) || !(n > 0) ? e : Math.min(e, t / n);
}
function ff(e, t = !1, n) {
  const r = e ?? {}, i = ps(r.loopMode, r.loopCount, t), s = i.mode !== Ft.Off, o = r.exclusive === !0 && i.mode !== Ft.Infinite;
  return {
    loopMode: i.mode,
    loopCount: i.count,
    declaredCutScene: o,
    showSkip: n ?? (r.hSkip !== 1 && (!s || o)),
    showTime: r.hTime !== 1 && !s,
    blockTaps: !s && r.blockTaps === !0,
    pausesEnabled: !t && i.mode !== Ft.Infinite
  };
}
const $s = 50, Wa = 300, uf = 100, co = 400;
function fo(e) {
  return typeof e == "number" && Number.isFinite(e) && e > 0;
}
function df(e, t) {
  var r;
  const n = (r = e.text) == null ? void 0 : r.speed;
  return fo(n) ? n : fo(t) ? t : $s;
}
function uo(e, t) {
  return Math.ceil(e * 1e3 / t - 1e-9);
}
function Va(e, t) {
  var f, h;
  const n = ((h = (f = e.text) == null ? void 0 : f.content) == null ? void 0 : h.length) ?? 0, r = df(e, t), i = Math.max(0, (e.endMs ?? 0) - (e.startMs ?? 0)), s = Math.max(0, i - 1), o = i - Wa, a = (m) => (e.startMs ?? 0) + Math.min(m + uf, s);
  if (n === 0 || o <= 0)
    return { instant: !0, effectiveCps: 0, typingMs: 0, pauseAtMs: a(0) };
  const c = n * 1e3;
  if (c <= o * r) {
    const m = uo(n, r);
    return { instant: !1, effectiveCps: r, typingMs: m, pauseAtMs: a(m) };
  }
  if (c <= o * co)
    return { instant: !1, effectiveCps: c / o, typingMs: o, pauseAtMs: a(o) };
  const u = Math.max(r, co), d = uo(n, u);
  return { instant: !1, effectiveCps: u, typingMs: d, pauseAtMs: a(d) };
}
function hf(e) {
  if (e.durationMs && e.durationMs > 0) return e.durationMs;
  let t = 0;
  for (const n of e.layers ?? [])
    n != null && n.endMs && (t = Math.max(t, n.endMs));
  for (const n of e.audioTracks ?? [])
    n != null && n.endMs && (t = Math.max(t, n.endMs));
  return t;
}
function ho(e, t) {
  const n = /* @__PURE__ */ new Set();
  for (const r of e.layers ?? [])
    !r || !r.endMs || r.layerId == null || t >= (r.startMs ?? 0) && t < r.endMs && n.add(r.layerId);
  return n;
}
function gf(e, t) {
  const n = /* @__PURE__ */ new Set();
  for (const r of e.audioTracks ?? []) {
    if (!r || r.trackId == null) continue;
    const i = r.endMs ?? 1 / 0;
    t >= r.startMs && t <= i && n.add(r.trackId);
  }
  return n;
}
function pf(e, t) {
  const n = [];
  for (const r of e.audioTracks ?? [])
    !r || r.trackId == null || t.has(r.trackId) && r.endMs != null && n.push(r.trackId);
  return n;
}
function Ti(e) {
  var t;
  return (e == null ? void 0 : e.type) !== Ge.Text ? !1 : (t = e.text) != null && t.pause ? !0 : ms(e);
}
function ms(e) {
  var n, r;
  return (e == null ? void 0 : e.type) !== Ge.Text ? !1 : (((n = e.text) == null ? void 0 : n.actionsType) ?? gt.ChooseOne) === gt.ChooseOne && (((r = e.actions) == null ? void 0 : r.length) ?? 0) > 0;
}
function mf(e) {
  for (const t of e.layers ?? [])
    if (Ti(t))
      return !0;
  return !1;
}
function go(e, t) {
  const n = [], r = [];
  for (const i of t) e.has(i) || n.push(i);
  for (const i of e) t.has(i) || r.push(i);
  return { added: n, removed: r };
}
function vf(e, t) {
  const n = /* @__PURE__ */ new Map();
  for (const i of e.layers ?? [])
    Ti(i) && n.set(i.layerId, { layer: i, atMs: Va(i, t).pauseAtMs });
  const r = /* @__PURE__ */ new Set();
  return {
    check(i) {
      for (const [s, { layer: o, atMs: a }] of n)
        if (!r.has(s) && !(i < o.startMs) && i >= a)
          return r.add(s), o;
      return null;
    },
    consume(i) {
      return !n.has(i) || r.has(i) ? !1 : (r.add(i), !0);
    },
    isPending(i) {
      return n.has(i) && !r.has(i);
    },
    nextPauseFrom(i) {
      let s = null;
      for (const [o, { atMs: a }] of n)
        r.has(o) || a < i || (s === null || a < s) && (s = a);
      return s;
    },
    resetFrom(i) {
      for (const [s, { atMs: o }] of n)
        o >= i ? r.delete(s) : r.add(s);
    },
    resetAll() {
      r.clear();
    }
  };
}
function bf(e, t) {
  var r;
  let n = null;
  for (const i of e.layers ?? [])
    (i == null ? void 0 : i.type) === Ge.Text && i.actions && i.actions.length > 0 && ((r = i.text) == null ? void 0 : r.actionsType) !== gt.AutoContinue && (i.startMs ?? 0) > t && (n === null || i.startMs < n) && (n = i.startMs);
  return n;
}
function yf(e) {
  var n, r;
  const t = e.layers ?? [];
  for (let i = 0; i < t.length; i++) {
    const s = t[i];
    if ((s == null ? void 0 : s.type) !== Ge.Text || ((n = s.text) == null ? void 0 : n.actionsType) !== gt.AutoContinue) continue;
    const o = (r = s.actions) == null ? void 0 : r[0];
    return sf(o) ? { layer: s, layerIndex: i, action: o, actionIndex: 0 } : null;
  }
  return null;
}
function wf(e) {
  var t, n, r, i;
  return e ? e.type === Ge.Image ? !0 : e.type !== Ge.Text ? !1 : (n = (t = e.text) == null ? void 0 : t.content) != null && n.trim() ? !0 : !!((r = e.actions) != null && r.length) && ((i = e.text) == null ? void 0 : i.actionsType) !== gt.AutoContinue : !1;
}
function xf(e) {
  let t = 0;
  for (const n of e.layers ?? [])
    wf(n) && n.endMs > t && (t = n.endMs);
  return t;
}
function _f(e) {
  const t = e.kf;
  return t ? [t.x, t.y, t.scale, t.opacity, t.rotation].some((n) => !!n && n.length > 0) : !1;
}
function po(e, t, n, r) {
  const i = _f(e) ? e.endMs - Wa : e.endMs;
  let s = Math.min(Math.max(t, i), Math.max(t, n));
  return r !== null && r >= t && r < s && (s = r), s;
}
function kf(e, t, n) {
  let r = 1 / 0;
  for (const s of e.layers ?? []) {
    if ((s == null ? void 0 : s.type) !== Ge.Text) continue;
    const o = s.startMs ?? 0;
    o > t && o < r && (r = o);
  }
  const i = [];
  for (const s of e.audioTracks ?? [])
    !s || s.trackId == null || s.startMs > t && s.startMs < n && s.startMs < r && i.push(s);
  return i.sort((s, o) => s.startMs - o.startMs);
}
const Mf = {
  raf: (e) => requestAnimationFrame(e),
  caf: (e) => cancelAnimationFrame(e)
}, Sf = 1e3 / 60, Cf = 100;
function Ui(e, t = Mf) {
  let n = 0, r = !1, i = null, s = null;
  function o(a) {
    if (!r) return;
    if (s === null) {
      s = a, i = t.raf(o);
      return;
    }
    const c = a - s;
    if (c < Sf) {
      i = t.raf(o);
      return;
    }
    s = a, n += Math.min(c, Cf), e(n), r && (i = t.raf(o));
  }
  return {
    get currentTimeMs() {
      return n;
    },
    get isRunning() {
      return r;
    },
    start(a) {
      r || (n = a, r = !0, s = null, i = t.raf(o));
    },
    stop() {
      r = !1, i !== null && (t.caf(i), i = null), s = null;
    },
    seek(a) {
      n = a;
    }
  };
}
const Tf = 800, Af = 25;
function ja(e, t) {
  const n = [];
  if (e.maxW && e.maxW > 0 && n.push(e.maxW), e.type === Ge.Text) {
    n.push(Tf);
    const r = t == null ? void 0 : t.textMaxWidth;
    r !== void 0 && Number.isFinite(r) && r > 0 && n.push(r);
  }
  return n.length ? Math.min(...n) : 0;
}
function ri(e, t, n, r) {
  let i = (e.width ?? 0) > 0 ? t * e.width / 100 : 0, s = (e.height ?? 0) > 0 ? n * e.height / 100 : 0;
  const o = e.aspectRatio ?? 0;
  s === 0 && i > 0 && o > 0 ? s = i / o : i === 0 && s > 0 && o > 0 && (i = s * o);
  const a = ja(e, r);
  return i > 0 && a > 0 && i > a && (i = a), { width: i, height: s };
}
function mo(e, t, n, r) {
  var a, c, u;
  const i = {
    position: "absolute",
    "will-change": "transform, opacity",
    opacity: String(((a = e.state) == null ? void 0 : a.opacity) ?? 1),
    transform: `scale(${((c = e.state) == null ? void 0 : c.scale) ?? 1}) rotate(${((u = e.state) == null ? void 0 : u.rotation) ?? 0}deg)`
  };
  if (t === 0 || n === 0)
    return i;
  const { width: s, height: o } = ri(e, t, n, r);
  return s > 0 && (i.width = `${s}px`, e.type !== Ge.Text && (i.height = `${o}px`)), Object.assign(i, Ef(e.anchor, e.state, s, o)), i;
}
function Ef(e, t, n, r) {
  const i = (t == null ? void 0 : t.x) ?? 0, s = (t == null ? void 0 : t.y) ?? 0, o = (t == null ? void 0 : t.xUnit) || "px", a = (t == null ? void 0 : t.yUnit) || "px", c = {};
  switch (e) {
    case se.TopLeft:
      c.top = `${s}${a}`, c.left = `${i}${o}`, c["transform-origin"] = "top left";
      break;
    case se.TopCenter:
      c.top = `${s}${a}`, c.left = `calc(50% - ${n / 2}px + ${i}${o})`, c["transform-origin"] = "top center";
      break;
    case se.TopRight:
      c.top = `${s}${a}`, c.right = `${i}${o}`, c["transform-origin"] = "top right";
      break;
    case se.CenterLeft:
      c.top = `calc(50% - ${r / 2}px + ${s}${a})`, c.left = `${i}${o}`, c["transform-origin"] = "center left";
      break;
    case se.Center:
      c.top = `calc(50% - ${r / 2}px + ${s}${a})`, c.left = `calc(50% - ${n / 2}px + ${i}${o})`, c["transform-origin"] = "center center";
      break;
    case se.CenterRight:
      c.top = `calc(50% - ${r / 2}px + ${s}${a})`, c.right = `${i}${o}`, c["transform-origin"] = "center right";
      break;
    case se.BottomLeft:
      c.bottom = `${s}${a}`, c.left = `${i}${o}`, c["transform-origin"] = "bottom left";
      break;
    case se.BottomCenter:
      c.bottom = `${s}${a}`, c.left = `calc(50% - ${n / 2}px + ${i}${o})`, c["transform-origin"] = "bottom center";
      break;
    case se.BottomRight:
      c.bottom = `${s}${a}`, c.right = `${i}${o}`, c["transform-origin"] = "bottom right";
      break;
    default:
      c.top = `${s}${a}`, c.left = `${i}${o}`, c["transform-origin"] = "top left";
      break;
  }
  return c;
}
function Rf(e, t, n) {
  if (!n) return "0px";
  switch (e) {
    case se.TopLeft:
    case se.CenterLeft:
    case se.BottomLeft:
      return "0px";
    case se.TopCenter:
    case se.Center:
    case se.BottomCenter:
      return `calc(50% - ${t / 2}px)`;
    case se.TopRight:
    case se.CenterRight:
    case se.BottomRight:
      return `calc(100% - ${t}px)`;
    default:
      return "0px";
  }
}
function If(e, t, n) {
  if (!n) return "0px";
  switch (e) {
    case se.TopLeft:
    case se.TopCenter:
    case se.TopRight:
      return "0px";
    case se.CenterLeft:
    case se.Center:
    case se.CenterRight:
      return `calc(50% - ${t / 2}px)`;
    case se.BottomLeft:
    case se.BottomCenter:
    case se.BottomRight:
      return `calc(100% - ${t}px)`;
    default:
      return "0px";
  }
}
function Pf(e, t, n, r) {
  const i = (t == null ? void 0 : t.xUnit) || "px", s = (t == null ? void 0 : t.yUnit) || "px", o = i === "%" ? ((t == null ? void 0 : t.x) ?? 0) / 100 * n : (t == null ? void 0 : t.x) ?? 0, a = s === "%" ? ((t == null ? void 0 : t.y) ?? 0) / 100 * r : (t == null ? void 0 : t.y) ?? 0;
  let c;
  switch (e) {
    case se.TopCenter:
    case se.Center:
    case se.BottomCenter:
      c = n / 2 + o;
      break;
    case se.TopRight:
    case se.CenterRight:
    case se.BottomRight:
      c = n - o;
      break;
    default:
      c = o;
  }
  let u;
  switch (e) {
    case se.CenterLeft:
    case se.Center:
    case se.CenterRight:
      u = r / 2 + a;
      break;
    case se.BottomLeft:
    case se.BottomCenter:
    case se.BottomRight:
      u = r - a;
      break;
    default:
      u = a;
  }
  return { x: c, y: u };
}
function vn(e) {
  return { width: e.offsetWidth || 0, height: e.offsetHeight || 0 };
}
function ii(e, t) {
  if (!e.state)
    return t === "scale" || t === "opacity" ? 1 : 0;
  switch (t) {
    case "x":
      return typeof e.state.x == "number" ? e.state.x : 0;
    case "y":
      return typeof e.state.y == "number" ? e.state.y : 0;
    case "scale":
      return e.state.scale ?? 1;
    case "opacity":
      return e.state.opacity ?? 1;
    case "rotation":
      return e.state.rotation ?? 0;
  }
}
function $f(e, t) {
  const n = e.filter((o) => o.t >= 0 && o.t <= t), r = e.find((o) => o.t > t), i = n[n.length - 1];
  if (!r || !i || i.t === t) return n;
  const s = (t - i.t) / (r.t - i.t);
  return n.push({
    t,
    v: i.v + (r.v - i.v) * s,
    e: r.e
  }), n;
}
function si(e, t) {
  var o;
  const n = e.endMs - e.startMs, r = (o = e.kf) == null ? void 0 : o[t];
  if (!r || r.length === 0 || n <= 0) return [];
  let i = [...r];
  i[0].t !== 0 && !i.some((a) => a.t === 0) && i.unshift({ t: 0, v: ii(e, t) }), i.sort((a, c) => a.t - c.t), i = $f(i, n);
  const s = i[i.length - 1];
  return s && s.t < n && i.push({ t: n, v: s.v }), i;
}
const Of = {
  ease: [0.25, 0.1, 0.25, 1],
  "ease-in": [0.42, 0, 1, 1],
  "ease-out": [0, 0, 0.58, 1],
  "ease-in-out": [0.42, 0, 0.58, 1]
}, Ff = /^cubic-bezier\(\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*\)$/, zf = /^steps\(\s*([0-9]+)\s*(?:,\s*(jump-start|jump-end|jump-none|jump-both|start|end)\s*)?\)$/;
function Ga(e) {
  return e < 0 ? 0 : e > 1 ? 1 : e;
}
function vo(e, t, n, r, i) {
  if (i <= 0) return 0;
  if (i >= 1) return 1;
  const s = 3 * e, o = 3 * (n - e) - s, a = 1 - s - o, c = 3 * t, u = 3 * (r - t) - c, d = 1 - c - u, f = (S) => ((a * S + o) * S + s) * S, h = (S) => (3 * a * S + 2 * o) * S + s, m = (S) => ((d * S + u) * S + c) * S;
  let g = i;
  for (let S = 0; S < 8; S++) {
    const T = f(g) - i;
    if (Math.abs(T) < 1e-12) return m(g);
    const U = h(g);
    if (Math.abs(U) < 1e-9) break;
    g -= T / U;
  }
  let x = 0, R = 1;
  g = i;
  for (let S = 0; S < 80; S++) {
    const T = f(g);
    if (Math.abs(T - i) < 1e-14) break;
    T < i ? x = g : R = g, g = (x + R) / 2;
  }
  return m(g);
}
function Hi(e, t, n) {
  let r = Math.floor(n * e);
  Math.abs(n * e - Math.round(n * e)) < 1e-9 && (r = Math.round(n * e));
  let i = e;
  switch (t) {
    case "jump-start":
      r += 1;
      break;
    case "jump-end":
      break;
    case "jump-none":
      i = e - 1;
      break;
    case "jump-both":
      r += 1, i = e + 1;
      break;
  }
  return Ga(r / i);
}
function Nf(e, t) {
  const n = Ga(Number.isFinite(t) ? t : 0);
  if (!e) return n;
  const r = e.trim();
  if (r === "linear") return n;
  if (r === "step-start") return Hi(1, "jump-start", n);
  if (r === "step-end") return Hi(1, "jump-end", n);
  const i = Of[r];
  if (i) return vo(i[0], i[1], i[2], i[3], n);
  const s = Ff.exec(r);
  if (s) {
    const [a, c, u, d] = [Number(s[1]), Number(s[2]), Number(s[3]), Number(s[4])];
    return [a, c, u, d].every(Number.isFinite) && a >= 0 && a <= 1 && u >= 0 && u <= 1 ? vo(a, c, u, d, n) : n;
  }
  const o = zf.exec(r);
  if (o) {
    const a = Number(o[1]), c = o[2] ?? "jump-end", u = c === "start" ? "jump-start" : c === "end" ? "jump-end" : c;
    return a < 1 || u === "jump-none" && a < 2 ? n : Hi(a, u, n);
  }
  return n;
}
function Wi(e, t, n) {
  if (e.length === 0) return t;
  if (n <= e[0].t) return e[0].v;
  const r = e[e.length - 1];
  if (n >= r.t) return r.v;
  for (let i = 1; i < e.length; i++) {
    const s = e[i];
    if (n <= s.t) {
      const o = e[i - 1], a = s.t - o.t;
      return a <= 0 ? s.v : o.v + (s.v - o.v) * Nf(s.e, (n - o.t) / a);
    }
  }
  return r.v;
}
const Lf = 2, bo = 64;
function yo(e, t, n, r) {
  var s, o;
  return ((t === "x" ? (s = e.state) == null ? void 0 : s.xUnit : (o = e.state) == null ? void 0 : o.yUnit) || "%") === "%" ? n / 100 * r : n;
}
function Xa(e) {
  return {
    x: si(e, "x"),
    y: si(e, "y"),
    scale: si(e, "scale"),
    x0: ii(e, "x"),
    y0: ii(e, "y"),
    s0: ii(e, "scale"),
    duration: e.endMs - e.startMs
  };
}
function Bf(e) {
  if (e.duration <= 0) return [0];
  const t = /* @__PURE__ */ new Set([0, e.duration]);
  for (const i of [e.x, e.y, e.scale]) for (const s of i) t.add(s.t);
  const n = [...t].sort((i, s) => i - s), r = [];
  for (let i = 0; i < n.length; i++)
    if (r.push(n[i]), i + 1 < n.length) {
      const s = n[i + 1] - n[i];
      for (let o = 1; o < bo; o++)
        r.push(n[i] + s * o / bo);
    }
  return r;
}
function qa(e, t, n, r) {
  return {
    dx: yo(e, "x", Wi(t.x, t.x0, r), n.stageWidth),
    dy: yo(e, "y", Wi(t.y, t.y0, r), n.stageHeight),
    s: Wi(t.scale, t.s0, r)
  };
}
function Df(e, t) {
  const { stageWidth: n, stageHeight: r, coverWidth: i, coverHeight: s } = t;
  if (!(n > 0) || !(r > 0) || !(i > 0) || !(s > 0))
    return null;
  const o = t.screenScale && t.screenScale > 0 ? t.screenScale : 1, a = Math.max(4, Math.ceil(2 / o)), c = i + 2 * a, u = s + 2 * a, d = t.aspect && t.aspect > 0 && Number.isFinite(t.aspect) ? t.aspect : c / u, f = Math.max(c, d * u), h = f / d;
  let m = 1;
  const g = Xa(e);
  for (const R of Bf(g)) {
    const { dx: S, dy: T, s: U } = qa(e, g, t, R), Q = U > 0 ? Math.max(
      (c + 2 * Math.abs(S)) / (U * f),
      (u + 2 * Math.abs(T)) / (U * h)
    ) : 1 / 0;
    Q > m && (m = Q);
  }
  const x = Math.min(Lf, Math.max(1, m));
  return {
    edge: a,
    viewWidth: c,
    viewHeight: u,
    baseWidth: f,
    baseHeight: h,
    factor: x,
    elementWidth: x * f,
    elementHeight: x * h,
    stageWidth: n,
    stageHeight: r
  };
}
function Uf(e, t, n) {
  const { dx: r, dy: i, s } = qa(e, Xa(e), t, n), o = Math.max(1, t.factor * (s > 0 ? s : 0)), a = Math.max(0, (o * t.baseWidth - t.viewWidth) / 2), c = Math.max(0, (o * t.baseHeight - t.viewHeight) / 2), u = Math.min(a, Math.max(-a, r)), d = Math.min(c, Math.max(-c, i)), f = (h) => Math.round(h * 1e4) / 1e4;
  return {
    x: u,
    y: d,
    zoom: o,
    transform: `translate(${f(u)}px, ${f(d)}px) scale(${f(o / t.factor)})`
  };
}
const Hf = [se.TopRight, se.CenterRight, se.BottomRight], Wf = [se.BottomLeft, se.BottomCenter, se.BottomRight];
function Vf(e, t) {
  const n = e.endMs - e.startMs, r = {
    stylePatch: {},
    tracks: [],
    timing: { duration: n, fill: "forwards", easing: "linear" }
  };
  if (!e.kf || n <= 0) return r;
  const i = !!e.kf.x && e.kf.x.length > 0, s = !!e.kf.y && e.kf.y.length > 0, o = Hf.includes(e.anchor), a = Wf.includes(e.anchor);
  i && o && (r.stylePatch.left = ""), s && a && (r.stylePatch.top = "");
  const c = Rf(e.anchor, t.width, i), u = If(e.anchor, t.height, s), d = ["x", "y", "scale", "opacity", "rotation"];
  for (const f of d) {
    const h = si(e, f);
    if (h.length === 0) continue;
    const m = h.map((g, x) => {
      var S, T, U, Q, V, b, $;
      const R = {
        offset: g.t / n,
        easing: ((S = h[x + 1]) == null ? void 0 : S.e) || "linear"
      };
      if (f === "x") {
        const I = (((T = e.state) == null ? void 0 : T.xUnit) || "%") === "%" ? "%" : "px";
        o ? R.right = `${-g.v}${I}` : R.left = `calc(${wo(c)} + ${g.v}${I})`;
      } else if (f === "y") {
        const I = (((U = e.state) == null ? void 0 : U.yUnit) || "%") === "%" ? "%" : "px";
        a ? R.bottom = `${-g.v}${I}` : R.top = `calc(${wo(u)} + ${g.v}${I})`;
      } else if (f === "scale") {
        const _ = xo((Q = e.kf) == null ? void 0 : Q.rotation, g.t, ((V = e.state) == null ? void 0 : V.rotation) ?? 0);
        R.transform = `scale(${g.v}) rotate(${_}deg)`;
      } else if (f === "opacity")
        R.opacity = g.v;
      else if (f === "rotation") {
        const _ = xo((b = e.kf) == null ? void 0 : b.scale, g.t, (($ = e.state) == null ? void 0 : $.scale) ?? 1);
        R.transform = `scale(${_}) rotate(${g.v}deg)`;
      }
      return R;
    });
    r.tracks.push({ property: f, keyframes: m });
  }
  return r;
}
function wo(e) {
  return e.startsWith("calc(") ? e.slice(5, -1) : e;
}
function xo(e, t, n) {
  if (!e || e.length === 0) return n;
  const r = [...e].sort((i, s) => i.t - s.t);
  for (let i = r.length - 1; i >= 0; i--)
    if (r[i].t <= t) return r[i].v;
  return n;
}
function bn(e) {
  return "effect" in e;
}
function jf(e) {
  return "preset" in e;
}
function Gf(e) {
  if (!e || typeof e != "object") return null;
  const t = e;
  return typeof t.effect == "string" ? "atmosphere" : typeof t.preset == "string" ? "burst" : null;
}
const Vt = {
  snow: '<path d="M12 2v20M4 6l16 12M20 6L4 18" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  rain: '<path d="M7 13l-1.5 5M12 13l-1.5 5M17 13l-1.5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M6 11a5 5 0 1 1 9-3 4 4 0 0 1 2 7H7" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  dust: '<circle cx="7" cy="8" r="1.4" fill="currentColor"/><circle cx="15" cy="6" r="1" fill="currentColor"/><circle cx="17" cy="14" r="1.6" fill="currentColor"/><circle cx="10" cy="15" r="1.1" fill="currentColor"/><circle cx="12" cy="11" r="0.9" fill="currentColor"/>',
  fog: '<path d="M4 9h16M3 13h18M5 17h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  embers: '<path d="M12 3c2 3-1 4 0 6 1 1.5 3 1 3 4a3.5 3.5 0 0 1-7 0c0-2 1.5-2.5 1.5-4 0-1.5-1-2-0.5-3.5" fill="currentColor"/>',
  fireflies: '<circle cx="8" cy="9" r="2.2" fill="currentColor"/><circle cx="16" cy="14" r="1.6" fill="currentColor" opacity=".7"/><circle cx="14" cy="6" r="1.1" fill="currentColor" opacity=".5"/>',
  sandstorm: '<path d="M3 7h12M3 11h16M3 15h10M14 15h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  leaves: '<path d="M5 19C5 11 11 5 19 5c0 8-6 14-14 14Z" fill="currentColor"/><path d="M5 19C9 15 13 11 17 8" stroke="var(--night-1)" stroke-width="1.4" fill="none"/>',
  beams: '<path d="M6 3v18M12 3v18M18 3v18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>'
}, ar = {
  snow: {
    label: "Snow",
    icon: Vt.snow,
    max: 1500,
    render: "flake",
    rotate: !0,
    color: "#eaf4ff",
    defaults: {
      count: 380,
      speed: 55,
      direction: 8,
      speedRand: 55,
      drift: 60,
      flicker: 0,
      life: 0,
      lifeRand: 30,
      origin: "auto",
      sizeMode: "steady",
      size: 60
    }
  },
  rain: {
    label: "Rain",
    icon: Vt.rain,
    max: 2e3,
    render: "streak",
    color: "#bcd9f2",
    defaults: {
      count: 600,
      speed: 430,
      direction: 12,
      speedRand: 25,
      drift: 0,
      flicker: 0,
      life: 0,
      lifeRand: 30,
      origin: "auto",
      sizeMode: "steady",
      size: 42
    }
  },
  dust: {
    label: "Dust",
    icon: Vt.dust,
    max: 800,
    render: "dot",
    color: "#ffe9c4",
    defaults: {
      count: 220,
      speed: 9,
      direction: 285,
      speedRand: 80,
      drift: 85,
      flicker: 55,
      life: 0,
      lifeRand: 30,
      origin: "auto",
      sizeMode: "steady",
      size: 30
    }
  },
  fog: {
    label: "Fog",
    icon: Vt.fog,
    max: 60,
    render: "blob",
    color: "#b6c8e6",
    defaults: {
      count: 18,
      speed: 14,
      direction: 90,
      speedRand: 40,
      drift: 25,
      flicker: 0,
      life: 0,
      lifeRand: 30,
      origin: "auto",
      sizeMode: "steady",
      size: 100
    }
  },
  embers: {
    label: "Embers",
    icon: Vt.embers,
    max: 700,
    render: "dot",
    glow: !0,
    color: "#ff7a32",
    defaults: {
      count: 180,
      speed: 70,
      direction: 188,
      speedRand: 70,
      drift: 50,
      flicker: 65,
      life: 3,
      lifeRand: 55,
      origin: "bottom",
      sizeMode: "shrink",
      size: 26
    }
  },
  fireflies: {
    label: "Fireflies",
    icon: Vt.fireflies,
    max: 400,
    render: "dot",
    glow: !0,
    color: "#c6ff5e",
    defaults: {
      count: 90,
      speed: 16,
      direction: 270,
      speedRand: 75,
      drift: 95,
      flicker: 90,
      life: 0,
      lifeRand: 30,
      origin: "field",
      sizeMode: "steady",
      size: 30
    }
  },
  sandstorm: {
    label: "Sandstorm",
    icon: Vt.sandstorm,
    max: 90,
    render: "blob",
    color: "#c9a36a",
    defaults: {
      count: 40,
      speed: 90,
      direction: 90,
      speedRand: 55,
      drift: 35,
      flicker: 0,
      life: 0,
      lifeRand: 30,
      origin: "auto",
      sizeMode: "steady",
      size: 110
    }
  },
  leaves: {
    label: "Leaves",
    icon: Vt.leaves,
    max: 600,
    render: "leaf",
    rotate: !0,
    color: "#c8772f",
    defaults: {
      count: 120,
      speed: 60,
      direction: 18,
      speedRand: 60,
      drift: 75,
      flicker: 0,
      life: 0,
      lifeRand: 30,
      origin: "auto",
      sizeMode: "steady",
      size: 44
    }
  },
  beams: {
    label: "Beams",
    icon: Vt.beams,
    max: 80,
    render: "beams",
    color: "#bfe3ff",
    defaults: {
      count: 14,
      speed: 6,
      direction: 4,
      speedRand: 50,
      drift: 70,
      flicker: 35,
      life: 0,
      lifeRand: 40,
      origin: "field",
      sizeMode: "steady",
      size: 46
    }
  }
}, sn = {
  fireworks: '<path d="M12 12 12 3M12 12 20 8M12 12 21 15M12 12 15 21M12 12 8 21M12 12 3 15M12 12 4 8M12 12 8 3M12 12 16 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  splash: '<path d="M4 16c3 0 4-9 8-9s5 9 8 9" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="7" cy="8" r="1.2" fill="currentColor"/><circle cx="17" cy="7" r="1.2" fill="currentColor"/>',
  fountain: '<path d="M12 21V9M12 9c0-4 5-4 5-7M12 9c0-4-5-4-5-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  coins: '<circle cx="9" cy="14" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="16" cy="9" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  bubbles: '<circle cx="8" cy="15" r="4" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="16" cy="9" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="17" cy="17" r="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  confetti: '<rect x="4" y="5" width="4" height="4" rx="1" transform="rotate(20 6 7)" fill="currentColor"/><rect x="14" y="4" width="4" height="4" rx="1" transform="rotate(-15 16 6)" fill="currentColor"/><rect x="9" y="14" width="4" height="4" rx="1" transform="rotate(35 11 16)" fill="currentColor"/>',
  leaves: '<path d="M5 19C5 11 11 5 19 5c0 8-6 14-14 14Z" fill="currentColor"/>',
  sparks: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'
}, Ya = {
  fireworks: {
    label: "Fireworks",
    icon: sn.fireworks,
    color: "#ffd85e",
    shape: "spark",
    glow: !0,
    d: {
      count: 170,
      bursts: 1,
      burstDelay: 120,
      spawnSpread: 0,
      baseAngle: 0,
      spreadArc: 360,
      speed: 520,
      speedSpread: 22,
      gravity: 240,
      gravityDir: 180,
      drag: 52,
      drift: 0,
      life: 1.6,
      lifeRand: 35,
      size: 16,
      sizeRand: 45,
      spin: 0,
      spinRand: 100,
      flip: 0,
      flicker: 70,
      fadeIn: 3
    }
  },
  splash: {
    label: "Splash",
    icon: sn.splash,
    color: "#8fd3ff",
    shape: "dot",
    glow: !1,
    d: {
      count: 90,
      bursts: 1,
      burstDelay: 100,
      spawnSpread: 40,
      baseAngle: 0,
      spreadArc: 150,
      speed: 470,
      speedSpread: 78,
      gravity: 1250,
      gravityDir: 180,
      drag: 16,
      drift: 0,
      life: 0.95,
      lifeRand: 40,
      size: 15,
      sizeRand: 55,
      spin: 0,
      spinRand: 100,
      flip: 0,
      flicker: 0,
      fadeIn: 5
    }
  },
  fountain: {
    label: "Fountain",
    icon: sn.fountain,
    color: "#9fe8ff",
    shape: "dot",
    glow: !0,
    d: {
      count: 34,
      bursts: 7,
      burstDelay: 80,
      spawnSpread: 60,
      baseAngle: 0,
      spreadArc: 30,
      speed: 640,
      speedSpread: 32,
      gravity: 900,
      gravityDir: 180,
      drag: 8,
      drift: 6,
      life: 1.5,
      lifeRand: 28,
      size: 11,
      sizeRand: 40,
      spin: 0,
      spinRand: 100,
      flip: 0,
      flicker: 0,
      fadeIn: 6
    }
  },
  coins: {
    label: "Coins",
    icon: sn.coins,
    color: "#ffcf3f",
    shape: "coin",
    glow: !1,
    d: {
      count: 22,
      bursts: 1,
      burstDelay: 100,
      spawnSpread: 30,
      baseAngle: 0,
      spreadArc: 72,
      speed: 580,
      speedSpread: 34,
      gravity: 1150,
      gravityDir: 180,
      drag: 7,
      drift: 0,
      life: 1.6,
      lifeRand: 28,
      size: 28,
      sizeRand: 18,
      spin: 150,
      spinRand: 80,
      flip: 85,
      flicker: 0,
      fadeIn: 4
    }
  },
  bubbles: {
    label: "Bubbles",
    icon: sn.bubbles,
    color: "#bfeaff",
    shape: "circle",
    glow: !1,
    d: {
      count: 36,
      bursts: 1,
      burstDelay: 100,
      spawnSpread: 220,
      baseAngle: 0,
      spreadArc: 70,
      speed: 130,
      speedSpread: 60,
      gravity: 130,
      gravityDir: 0,
      drag: 58,
      drift: 75,
      life: 3.4,
      lifeRand: 40,
      size: 24,
      sizeRand: 55,
      spin: 0,
      spinRand: 100,
      flip: 0,
      flicker: 0,
      fadeIn: 12
    }
  },
  confetti: {
    label: "Confetti",
    icon: sn.confetti,
    color: "#ff5ea8",
    colors: ["#ff5ea8", "#ffd85e", "#5ee0ff", "#8affc1", "#c98bff"],
    shape: "square",
    glow: !1,
    d: {
      count: 130,
      bursts: 1,
      burstDelay: 100,
      spawnSpread: 120,
      baseAngle: 0,
      spreadArc: 120,
      speed: 540,
      speedSpread: 70,
      gravity: 680,
      gravityDir: 180,
      drag: 34,
      drift: 45,
      life: 2.5,
      lifeRand: 35,
      size: 12,
      sizeRand: 40,
      spin: 380,
      spinRand: 100,
      flip: 70,
      flicker: 0,
      fadeIn: 4
    }
  },
  leaves: {
    label: "Leaves",
    icon: sn.leaves,
    color: "#c8772f",
    shape: "leaf",
    glow: !1,
    d: {
      count: 28,
      bursts: 1,
      burstDelay: 100,
      spawnSpread: 160,
      baseAngle: 250,
      spreadArc: 70,
      speed: 230,
      speedSpread: 50,
      gravity: 230,
      gravityDir: 212,
      drag: 46,
      drift: 82,
      life: 3,
      lifeRand: 40,
      size: 28,
      sizeRand: 35,
      spin: 180,
      spinRand: 100,
      flip: 42,
      flicker: 0,
      fadeIn: 8
    }
  },
  sparks: {
    label: "Sparks",
    icon: sn.sparks,
    color: "#ff8a3c",
    shape: "spark",
    glow: !0,
    d: {
      count: 64,
      bursts: 1,
      burstDelay: 100,
      spawnSpread: 0,
      baseAngle: 0,
      spreadArc: 360,
      speed: 360,
      speedSpread: 62,
      gravity: 140,
      gravityDir: 180,
      drag: 72,
      drift: 0,
      life: 0.6,
      lifeRand: 40,
      size: 18,
      sizeRand: 40,
      spin: 0,
      spinRand: 100,
      flip: 0,
      flicker: 82,
      fadeIn: 2
    }
  }
}, Xf = {
  // `count` is capped per-effect by ATMOSPHERE_EFFECTS[k].max, which the
  // prototype applies via `inputs.count.max = e.max`.
  count: { min: 0 },
  speed: { min: 0, max: 500 },
  direction: { min: 0, max: 360 },
  speedRand: { min: 0, max: 100 },
  drift: { min: 0, max: 100 },
  flicker: { min: 0, max: 100 },
  life: { min: 0, max: 12 },
  lifeRand: { min: 0, max: 100 },
  size: { min: 6, max: 180 },
  edgeSoft: { min: 0, max: 100 },
  onDur: { min: 0.5, max: 30 },
  offDur: { min: 0, max: 30 },
  timeRand: { min: 0, max: 100 }
}, qf = {
  count: { min: 1, max: 600 },
  bursts: { min: 1, max: 12 },
  burstDelay: { min: 0, max: 800 },
  spawnSpread: { min: 0, max: 800 },
  baseAngle: { min: 0, max: 360 },
  spreadArc: { min: 0, max: 360 },
  speed: { min: 0, max: 1e3 },
  speedSpread: { min: 0, max: 100 },
  gravity: { min: 0, max: 2200 },
  gravityDir: { min: 0, max: 360 },
  drag: { min: 0, max: 100 },
  drift: { min: 0, max: 100 },
  life: { min: 0.1, max: 6 },
  lifeRand: { min: 0, max: 100 },
  size: { min: 2, max: 120 },
  sizeRand: { min: 0, max: 100 },
  spin: { min: 0, max: 720 },
  spinRand: { min: 0, max: 100 },
  flip: { min: 0, max: 100 },
  flicker: { min: 0, max: 100 },
  fadeIn: { min: 0, max: 60 },
  originJitter: { min: 0, max: 220 },
  interval: { min: 0.3, max: 5 }
}, _o = 0.05, Yf = ["auto", "field", "top", "bottom", "left", "right"], Kf = ["steady", "grow", "shrink"], Zf = ["dot", "circle", "square", "star", "coin", "leaf", "spark"], ko = 8;
function vs(e, t, n) {
  return e < t ? t : e > n ? n : e;
}
function Mo(e) {
  return e < 0 ? 0 : e > 1 ? 1 : e;
}
function Os(e) {
  return e && typeof e == "object" ? e : {};
}
function de(e, t, n) {
  return typeof e != "number" || !Number.isFinite(e) ? t : vs(e, n.min, n.max);
}
function Tr(e, t, n) {
  return typeof e == "string" && t.includes(e) ? e : n;
}
function Ka(e) {
  return typeof e == "string" && e.length > 0 ? e : null;
}
function Jf(e, t) {
  return typeof e == "string" && e.length > 0 ? e : t;
}
const gr = {
  bounds: { x: 0, y: 0, w: 1, h: 1 },
  edgeSoft: 40,
  onDur: 5,
  offDur: 0,
  timeRand: 0
};
function Qf(e) {
  const t = ar[e], n = t.defaults;
  return {
    effect: e,
    count: n.count,
    speed: n.speed,
    direction: n.direction,
    speedRand: n.speedRand,
    drift: n.drift,
    flicker: n.flicker,
    life: n.life,
    lifeRand: n.lifeRand,
    origin: n.origin,
    sizeMode: n.sizeMode,
    size: n.size,
    color: t.color,
    bounds: { ...gr.bounds },
    edgeSoft: gr.edgeSoft,
    onDur: gr.onDur,
    offDur: gr.offDur,
    timeRand: gr.timeRand,
    sprite: null
  };
}
function eu(e, t) {
  const n = Os(e);
  if (typeof n.x != "number") return { ...t };
  const r = Mo(de(n.x, t.x, { min: 0, max: 1 })), i = Mo(de(n.y, t.y, { min: 0, max: 1 })), s = vs(de(n.w, t.w, { min: 0, max: 1 }), _o, 1), o = vs(de(n.h, t.h, { min: 0, max: 1 }), _o, 1);
  return { x: Math.min(r, 1 - s), y: Math.min(i, 1 - o), w: s, h: o };
}
function tu(e) {
  const t = Os(e), n = Tr(
    t.effect,
    Object.keys(ar),
    "snow"
  ), r = Qf(n), i = Xf;
  return {
    effect: n,
    count: de(t.count, r.count, {
      min: i.count.min,
      max: ar[n].max
    }),
    speed: de(t.speed, r.speed, i.speed),
    direction: de(t.direction, r.direction, i.direction),
    speedRand: de(t.speedRand, r.speedRand, i.speedRand),
    drift: de(t.drift, r.drift, i.drift),
    flicker: de(t.flicker, r.flicker, i.flicker),
    life: de(t.life, r.life, i.life),
    lifeRand: de(t.lifeRand, r.lifeRand, i.lifeRand),
    origin: Tr(t.origin, Yf, r.origin),
    sizeMode: Tr(t.sizeMode, Kf, r.sizeMode),
    size: de(t.size, r.size, i.size),
    color: Jf(t.color, r.color),
    bounds: eu(t.bounds, r.bounds),
    edgeSoft: de(t.edgeSoft, r.edgeSoft, i.edgeSoft),
    onDur: de(t.onDur, r.onDur, i.onDur),
    offDur: de(t.offDur, r.offDur, i.offDur),
    timeRand: de(t.timeRand, r.timeRand, i.timeRand),
    sprite: Ka(t.sprite)
  };
}
const So = {
  originJitter: 0,
  interval: 1.5
};
function nu(e) {
  const t = Ya[e], n = t.d;
  return {
    preset: e,
    shape: t.shape,
    glow: t.glow,
    count: n.count,
    bursts: n.bursts,
    burstDelay: n.burstDelay,
    spawnSpread: n.spawnSpread,
    baseAngle: n.baseAngle,
    spreadArc: n.spreadArc,
    speed: n.speed,
    speedSpread: n.speedSpread,
    gravity: n.gravity,
    gravityDir: n.gravityDir,
    drag: n.drag,
    drift: n.drift,
    life: n.life,
    lifeRand: n.lifeRand,
    size: n.size,
    sizeRand: n.sizeRand,
    spin: n.spin,
    spinRand: n.spinRand,
    flip: n.flip,
    flicker: n.flicker,
    fadeIn: n.fadeIn,
    originJitter: So.originJitter,
    interval: So.interval,
    colors: t.colors ? t.colors.slice() : [t.color],
    sprite: null
  };
}
function ru(e, t) {
  if (Array.isArray(e)) {
    const n = e.filter((r) => typeof r == "string" && r.length > 0);
    if (n.length) return n.slice(0, ko);
  }
  return t.slice(0, ko);
}
function iu(e) {
  const t = Os(e), n = Tr(
    t.preset,
    Object.keys(Ya),
    "fireworks"
  ), r = nu(n), i = qf, s = Array.isArray(t.colors) && t.colors.length ? ru(t.colors, r.colors) : typeof t.color == "string" && t.color.length ? [t.color] : r.colors;
  return {
    preset: n,
    shape: Tr(t.shape, Zf, r.shape),
    glow: typeof t.glow == "boolean" ? t.glow : r.glow,
    count: de(t.count, r.count, i.count),
    bursts: de(t.bursts, r.bursts, i.bursts),
    burstDelay: de(t.burstDelay, r.burstDelay, i.burstDelay),
    spawnSpread: de(t.spawnSpread, r.spawnSpread, i.spawnSpread),
    baseAngle: de(t.baseAngle, r.baseAngle, i.baseAngle),
    spreadArc: de(t.spreadArc, r.spreadArc, i.spreadArc),
    speed: de(t.speed, r.speed, i.speed),
    speedSpread: de(t.speedSpread, r.speedSpread, i.speedSpread),
    gravity: de(t.gravity, r.gravity, i.gravity),
    gravityDir: de(t.gravityDir, r.gravityDir, i.gravityDir),
    drag: de(t.drag, r.drag, i.drag),
    drift: de(t.drift, r.drift, i.drift),
    life: de(t.life, r.life, i.life),
    lifeRand: de(t.lifeRand, r.lifeRand, i.lifeRand),
    size: de(t.size, r.size, i.size),
    sizeRand: de(t.sizeRand, r.sizeRand, i.sizeRand),
    spin: de(t.spin, r.spin, i.spin),
    spinRand: de(t.spinRand, r.spinRand, i.spinRand),
    flip: de(t.flip, r.flip, i.flip),
    flicker: de(t.flicker, r.flicker, i.flicker),
    fadeIn: de(t.fadeIn, r.fadeIn, i.fadeIn),
    originJitter: de(t.originJitter, r.originJitter, i.originJitter),
    interval: de(t.interval, r.interval, i.interval),
    colors: s,
    sprite: Ka(t.sprite)
  };
}
function su(e) {
  const t = Gf(e);
  return t === "atmosphere" ? tu(e) : t === "burst" ? iu(e) : null;
}
function Co(e) {
  return bn(e) ? { ...e, bounds: { ...e.bounds } } : { ...e, colors: e.colors.slice() };
}
function ou(e) {
  return bn(e) ? { ...e, count: Math.min(e.count, 120), speed: e.speed * 0.6 } : e;
}
function To(e) {
  let t = e >>> 0 || 2654435769;
  return () => (t ^= t << 13, t >>>= 0, t ^= t >>> 17, t ^= t << 5, t >>>= 0, t / 4294967296);
}
function Pr(e) {
  return e ?? Math.random;
}
function Ar(e, t, n) {
  return t + e() * (n - t);
}
const Kr = (e) => e < 0 ? 0 : e > 1 ? 1 : e;
function au(e, t) {
  const n = t.sprites, r = Pr(t.random), i = (l, y) => Ar(r, l, y);
  let s = e, o = 0, a = 0, c = 0, u = [], d = null, f = !0;
  const h = { phase: "on", t: 0, dur: 0, alpha: 1, emitting: !0 }, m = () => ar[s.effect];
  function g(l) {
    const y = Math.min(s.count, m().max);
    return l >= 1 ? y : Math.min(y, Math.ceil(y * l));
  }
  function x() {
    const l = s.bounds;
    return { x0: l.x * o, y0: l.y * a, x1: (l.x + l.w) * o, y1: (l.y + l.h) * a };
  }
  function R() {
    const l = x(), y = s.direction * Math.PI / 180, E = { x: Math.sin(y), y: Math.cos(y) }, P = { x: Math.cos(y), y: -Math.sin(y) }, H = l.x1 - l.x0, F = l.y1 - l.y0, ee = Math.abs(P.x) * H + Math.abs(P.y) * F, fe = Math.abs(E.x) * H + Math.abs(E.y) * F;
    return { R: l, dir: y, La: E, Sw: P, cx: (l.x0 + l.x1) / 2, cy: (l.y0 + l.y1) / 2, ext: ee, len: fe };
  }
  function S(l) {
    if (d) return l.s * s.size * 0.5;
    switch (m().render) {
      case "blob":
        return l.s * s.size * 2.1;
      case "flake":
        return l.s * s.size * 0.22;
      case "dot":
        return l.s * s.size * 0.25;
      case "leaf":
        return l.s * s.size * 0.3;
      case "streak":
        return l.s * 5;
      case "beams":
        return l.s * s.size * 0.5;
      default:
        return l.s * s.size * 0.5;
    }
  }
  const T = (l) => Math.max(0.15, l * (1 + i(-1, 1) * (s.timeRand / 100)));
  function U(l) {
    h.phase = l, h.t = 0, h.dur = T(l === "on" ? Math.max(0.5, s.onDur) : s.offDur), h.emitting = l === "on";
  }
  function Q(l) {
    if (s.offDur <= 0) {
      h.phase = "on", h.t = 0, h.alpha = 1, h.emitting = !0;
      return;
    }
    h.dur <= 0 && U("on"), h.t += l, h.t >= h.dur && U(h.phase === "on" ? "off" : "on");
    const y = Math.min(2.2, Math.max(0.5, h.dur * 0.5));
    h.phase === "on" ? (h.alpha = Math.min(Math.min(1, h.t / y), Math.min(1, (h.dur - h.t) / y)), h.emitting = !0) : (h.alpha = 0, h.emitting = !1);
  }
  function V(l, y) {
    let P = (l - y * 0.72) / 0.28;
    return P = P < 0 ? 0 : P > 1 ? 1 : P, P * P * (3 - 2 * P);
  }
  const b = () => h.emitting && f;
  function $(l, y) {
    switch (y.render) {
      case "flake":
        l.s = i(0.4, 1.4), l.alpha = i(0.55, 1), l.flake = r() < 0.5, l.fi = r() * 5 | 0, l.rotV = i(-0.5, 0.5), l.swayAmp = i(12, 38), l.swayFreq = i(0.4, 1.1);
        break;
      case "streak":
        l.s = i(0.6, 1.3), l.alpha = i(0.25, 0.55);
        break;
      case "dot":
        l.s = i(0.3, 1.1), l.alpha = i(0.3, 0.85), l.twV = i(0.8, 2.4), l.swayAmp = i(8, 28), l.swayFreq = i(0.25, 0.8);
        break;
      case "blob":
        l.s = i(1.3, 3.2), l.alpha = i(0.1, 0.3), l.swayAmp = i(6, 20), l.swayFreq = i(0.1, 0.35);
        break;
      case "leaf":
        l.s = i(0.5, 1.4), l.alpha = i(0.7, 1), l.rotV = i(-1.6, 1.6), l.swayAmp = i(14, 40), l.swayFreq = i(0.4, 1);
        break;
      case "beams":
        l.s = i(0.4, 1.4), l.alpha = i(0.14, 0.4), l.swayAmp = i(20, 70), l.swayFreq = i(0.1, 0.5), l.twV = i(0.4, 1.2);
        break;
    }
    d && (l.rotV = l.rotV || i(-1.2, 1.2));
  }
  function _(l) {
    l.speedSeed = i(-1, 1), l.angleSeed = i(-1, 1), l.swayPhase = i(0, Math.PI * 2), l.rot = i(0, Math.PI * 2), l.tw = i(0, Math.PI * 2), l.fadeSeed = r(), l.rotV = 0, l.twV = i(0.6, 2), l.s = 1, l.alpha = 1, l.swayAmp = 0, l.swayFreq = 0, l.flake = !1, $(l, m());
  }
  function I() {
    return Math.max(0.12, Math.min(2, 1 + i(-1, 1) * (s.lifeRand / 100)));
  }
  function L() {
    const l = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      age: 0,
      lifeSeed: I(),
      speedSeed: 0,
      angleSeed: 0,
      swayPhase: 0,
      rot: 0,
      tw: 0,
      fadeSeed: 0,
      rotV: 0,
      twV: 0,
      s: 1,
      alpha: 1,
      swayAmp: 0,
      swayFreq: 0,
      flake: !1,
      fi: 0,
      off: 0,
      len: 0
    };
    return _(l), l;
  }
  function B(l) {
    l.age = 0, l.lifeSeed = I(), _(l), j(l);
  }
  function W(l) {
    if (s.life <= 0) return 1;
    const y = l.age / (s.life * l.lifeSeed), E = 0.22;
    return y < E ? y / E : y > 1 - E ? (1 - y) / E : 1;
  }
  function J(l) {
    if (s.life <= 0 || s.sizeMode === "steady") return 1;
    const y = l.age / (s.life * l.lifeSeed);
    return s.sizeMode === "grow" ? 0.15 + 0.85 * y : 1 - 0.85 * y;
  }
  function N(l) {
    const y = x(), E = s.direction * Math.PI / 180, P = Math.sin(E), H = Math.cos(E), F = S(l) + 2;
    Math.abs(P) >= Math.abs(H) ? (l.y = i(y.y0, y.y1), l.x = P >= 0 ? y.x0 - F : y.x1 + F) : (l.x = i(y.x0, y.x1), l.y = H >= 0 ? y.y0 - F : y.y1 + F);
  }
  function j(l) {
    if (m().render === "beams") {
      const H = R();
      return l.off = i(-H.ext / 2, H.ext / 2), !1;
    }
    const y = x(), E = S(l) + 2, P = s.origin;
    if (P === "auto")
      return s.life > 0 ? (l.x = i(y.x0, y.x1), l.y = i(y.y0, y.y1), !1) : (N(l), !0);
    switch (P) {
      case "top":
        return l.x = i(y.x0, y.x1), l.y = y.y0 - E, !0;
      case "bottom":
        return l.x = i(y.x0, y.x1), l.y = y.y1 + E, !0;
      case "left":
        return l.x = y.x0 - E, l.y = i(y.y0, y.y1), !0;
      case "right":
        return l.x = y.x1 + E, l.y = i(y.y0, y.y1), !0;
      default:
        return l.x = i(y.x0, y.x1), l.y = i(y.y0, y.y1), !1;
    }
  }
  function X(l, y, E) {
    if (E <= 0) return 1;
    let P = 1;
    return y.x0 > 0.5 && (P = Math.min(P, Kr((l.x - y.x0) / E))), y.x1 < o - 0.5 && (P = Math.min(P, Kr((y.x1 - l.x) / E))), y.y0 > 0.5 && (P = Math.min(P, Kr((l.y - y.y0) / E))), y.y1 < a - 0.5 && (P = Math.min(P, Kr((y.y1 - l.y) / E))), P * P * (3 - 2 * P);
  }
  function D(l, y) {
    const E = s.direction * Math.PI / 180, P = s.speed * (1 + l.speedSeed * (s.speedRand / 100)) * l.s;
    l.x += Math.sin(E) * P * y, l.y += Math.cos(E) * P * y;
  }
  function ie() {
    const l = L();
    return j(l), l;
  }
  function re() {
    u = [];
    const l = Math.min(s.count, m().max);
    for (let y = 0; y < l; y++) {
      const E = L();
      s.life > 0 && (E.age = i(0, s.life * E.lifeSeed)), j(E) && D(E, s.life > 0 ? E.age : i(0, Math.max(o, a) / Math.max(s.speed, 1))), u.push(E);
    }
  }
  function ve(l, y) {
    const P = m().render === "beams";
    if (b())
      for (; u.length < y; ) u.push(ie());
    const H = s.direction * Math.PI / 180, F = Math.sin(H), ee = Math.cos(H), fe = s.drift / 100, he = s.speedRand / 100, Ne = x(), xe = P ? R() : null;
    for (let Re = u.length - 1; Re >= 0; Re--) {
      const G = u[Re];
      if (P && xe) {
        const Nn = s.speed * (1 + G.speedSeed * he) * 0.6;
        G.off += Nn * l;
        const Ht = xe.ext / 2 + G.s * s.size;
        G.off > Ht ? G.off = -Ht : G.off < -Ht && (G.off = Ht);
        const fr = Math.sin(c * G.swayFreq + G.swayPhase) * G.swayAmp * fe, Wt = G.off + fr;
        G.x = xe.cx + xe.Sw.x * Wt, G.y = xe.cy + xe.Sw.y * Wt, G.rot = xe.dir, G.tw += G.twV * l, G.len = xe.len, s.life > 0 && (G.age += l, G.age >= s.life * G.lifeSeed && te(Re, G, y));
        continue;
      }
      const je = s.speed * (1 + G.speedSeed * he) * G.s, Te = G.angleSeed * fe * 0.9, Qt = Math.sin(c * G.swayFreq + G.swayPhase) * G.swayAmp * fe;
      G.vx = (F + Te) * je + Qt, G.vy = ee * je, G.x += G.vx * l, G.y += G.vy * l, G.rot += G.rotV * l, G.tw += G.twV * l;
      const lt = S(G) + 2, Ut = Ne.x0 - lt, en = Ne.x1 + lt, hn = Ne.y0 - lt, tn = Ne.y1 + lt;
      if (G.x < Ut || G.x > en || G.y < hn || G.y > tn) {
        if (u.length > y) {
          u.splice(Re, 1);
          continue;
        }
        G.x < Ut ? G.x = en : G.x > en && (G.x = Ut), G.y < hn ? G.y = tn : G.y > tn && (G.y = hn);
      }
      s.life > 0 && (G.age += l, G.age >= s.life * G.lifeSeed && te(Re, G, y));
    }
    Se(y, l);
  }
  function te(l, y, E) {
    if (!b() || u.length > E) {
      u.splice(l, 1);
      return;
    }
    B(y);
  }
  function Se(l, y) {
    const E = u.length - l;
    if (E <= 0) return;
    const P = Math.min(E, Math.max(1, Math.ceil(E * y / 2)));
    u.splice(u.length - P, P);
  }
  function ke(l, y, E, P) {
    l.save(), l.translate(E.x, E.y), l.rotate(E.rot), l.drawImage(y, -P / 2, -P / 2, P, P), l.restore();
  }
  function ze(l, y, E, P) {
    l.drawImage(y, E.x - P / 2, E.y - P / 2, P, P);
  }
  function p(l) {
    return n.tint(l, s.color);
  }
  function C(l, y, E) {
    const P = Math.max(1, E), H = Math.max(2, (y.len || Math.max(o, a)) + P), F = Math.ceil(P), ee = Math.ceil(H), fe = n.scratch();
    fe.width = F, fe.height = ee;
    const he = fe.getContext("2d"), Ne = s.edgeSoft / 100, xe = Math.min(0.49, 0.12 + Ne * 0.36), Re = Math.min(0.49, 0.08 + Ne * 0.4), G = he.createLinearGradient(0, 0, F, 0);
    G.addColorStop(0, "rgba(0,0,0,0)"), G.addColorStop(xe, s.color), G.addColorStop(1 - xe, s.color), G.addColorStop(1, "rgba(0,0,0,0)"), he.globalCompositeOperation = "source-over", he.fillStyle = G, he.fillRect(0, 0, F, ee);
    const je = he.createLinearGradient(0, 0, 0, ee);
    je.addColorStop(0, "rgba(0,0,0,1)"), je.addColorStop(Re, "rgba(0,0,0,0)"), je.addColorStop(1 - Re, "rgba(0,0,0,0)"), je.addColorStop(1, "rgba(0,0,0,1)"), he.globalCompositeOperation = "destination-out", he.fillStyle = je, he.fillRect(0, 0, F, ee), l.save(), l.translate(y.x, y.y), l.rotate(y.rot), l.drawImage(fe, -F / 2, -ee / 2), l.restore();
  }
  function M(l) {
    if (o <= 0 || a <= 0) return;
    const y = m(), E = s.flicker / 100, P = x(), H = s.edgeSoft / 100 * Math.min(P.x1 - P.x0, P.y1 - P.y0) * 0.5;
    y.glow && (l.globalCompositeOperation = "lighter");
    for (const F of u) {
      const ee = 0.5 + 0.5 * Math.sin(F.tw), fe = s.life > 0 ? 1 : V(h.alpha, F.fadeSeed);
      if (l.globalAlpha = F.alpha * (1 - E * (1 - ee)) * W(F) * X(F, P, H) * fe, l.globalAlpha <= 2e-3) continue;
      const he = F.s * s.size * J(F);
      if (d) {
        ke(l, d, F, he);
        continue;
      }
      switch (y.render) {
        case "flake":
          F.flake ? ke(l, p(`a:flake${F.fi}`), F, he * 0.42) : ze(l, p("a:dot"), F, he * 0.3);
          break;
        case "dot":
          ze(l, p("a:dot"), F, he * 0.5);
          break;
        case "leaf":
          ke(l, p("a:leaf"), F, he * 0.55);
          break;
        case "blob":
          ze(l, p("a:blob"), F, he * 4.2);
          break;
        case "beams":
          C(l, F, he);
          break;
        case "streak": {
          const Ne = (1.2 + s.speed * 0.02) * F.s;
          l.strokeStyle = s.color, l.lineWidth = Math.max(0.6, F.s * 1.1), l.beginPath(), l.moveTo(F.x, F.y), l.lineTo(F.x - F.vx * 0.05 * Ne, F.y - F.vy * 0.05 * Ne), l.stroke();
          break;
        }
      }
    }
    l.globalCompositeOperation = "source-over", l.globalAlpha = 1;
  }
  return {
    get particles() {
      return u;
    },
    get env() {
      return h;
    },
    get clock() {
      return c;
    },
    get config() {
      return s;
    },
    setConfig(l) {
      const y = s;
      if (s = l, (y.offDur !== l.offDur || y.onDur !== l.onDur) && (U("on"), l.offDur <= 0 && (h.alpha = 1, h.emitting = !0)), y.life === 0 && l.life > 0)
        for (const E of u) E.age = i(0, l.life * E.lifeSeed);
    },
    setSprite(l) {
      d = l, re();
    },
    resize(l, y) {
      o = l, a = y;
    },
    populate: re,
    restartEnvelope() {
      U("on"), s.offDur <= 0 && (h.alpha = 1, h.emitting = !0);
    },
    setEmitting(l) {
      f = l;
    },
    step(l, y) {
      c += l, Q(l), ve(l, g(y));
    },
    render: M,
    destroy() {
      u = [], d = null;
    }
  };
}
const lu = Object.freeze(
  Object.fromEntries(
    Object.keys(ar).map((e) => [
      e,
      ar[e].max
    ])
  )
), Za = 1200, cu = 4e3, Ja = 2, fu = 0.05, Qa = {
  desktop: 3e3,
  mobile: 1200
}, el = {
  desktop: 6,
  mobile: 3
}, Vi = 0.25;
function tl() {
  if (typeof window > "u") return "desktop";
  const e = typeof window.matchMedia == "function" && window.matchMedia("(pointer: coarse)").matches, t = Math.min(window.innerWidth, window.innerHeight) < 768;
  return e || t ? "mobile" : "desktop";
}
function nl(e = tl()) {
  const t = Qa[e], n = el[e], r = [], i = /* @__PURE__ */ new Set();
  let s = 1;
  function o() {
    const a = r.map((f, h) => ({ c: f, i: h })).sort((f, h) => h.c.priority - f.c.priority || f.i - h.i), c = new Set(a.slice(0, n).map((f) => f.c));
    let u = 0;
    for (const f of r) c.has(f) && (u += Math.max(0, f.requestedCost()));
    let d = u > 0 ? Math.min(1, t / u) : 1;
    if (d < Vi) {
      const f = a.filter((m) => c.has(m.c));
      let h = u;
      for (let m = f.length - 1; m > 0 && h * Vi > t; m--)
        c.delete(f[m].c), h -= Math.max(0, f[m].c.requestedCost());
      u = h, d = u > 0 ? Math.min(1, t / u) : 1;
    }
    s = Math.max(Vi, Math.min(1, d));
    for (const f of r) {
      const h = !c.has(f), m = i.has(f);
      h !== m && (h ? i.add(f) : i.delete(f), f.onSuspended(h)), h || f.onQuality(s);
    }
  }
  return {
    tier: e,
    get quality() {
      return s;
    },
    get clientCount() {
      return r.length;
    },
    register(a) {
      r.includes(a) || (r.push(a), o());
    },
    unregister(a) {
      const c = r.indexOf(a);
      c < 0 || (r.splice(c, 1), i.delete(a), o());
    },
    revise: o
  };
}
const ji = Math.PI / 180, Gi = (e) => e < 0 ? 0 : e > 1 ? 1 : e, uu = 0.05;
function du(e, t) {
  const n = t.sprites, r = Pr(t.random), i = (b, $) => Ar(r, b, $);
  let s = e, o = 0, a = 0, c = 0, u = 0, d = 0, f = [], h = [], m = null, g = t.originX ?? 0.5, x = t.originY ?? 0.5;
  function R(b, $) {
    const _ = i(0, Math.PI * 2), I = Math.sqrt(r()) * s.originJitter, L = (s.baseAngle + i(-s.spreadArc / 2, s.spreadArc / 2)) * ji, B = s.speed * (1 - s.speedSpread / 100 * r()), W = Math.sin(L), J = -Math.cos(L), N = s.spin * ji, j = r() < 0.5 ? -1 : 1, X = s.colors.length ? s.colors[r() * s.colors.length | 0] : "#ffffff", D = {
      x: b + Math.cos(_) * I,
      y: $ + Math.sin(_) * I,
      vx: W * B,
      vy: J * B,
      color: X,
      age: 0,
      life: Math.max(0.05, s.life * (1 + i(-1, 1) * (s.lifeRand / 100))),
      size: Math.max(1, s.size * (1 + i(-1, 1) * (s.sizeRand / 100))),
      rot: i(0, Math.PI * 2),
      rotV: N * j * (1 + i(-1, 1) * (s.spinRand / 100)),
      flipPhase: i(0, Math.PI * 2),
      flipV: s.flip / 100 * i(6, 14) * (r() < 0.5 ? -1 : 1),
      driftPhase: i(0, Math.PI * 2),
      driftFreq: i(1.2, 3.2),
      driftAmp: i(20, 80),
      flickPhase: i(0, Math.PI * 2),
      flickV: i(7, 16),
      born: d++
    };
    if (f.length >= Za) {
      let ie = 0;
      for (let re = 1; re < f.length; re++)
        f[re].born < f[ie].born && (ie = re);
      f[ie] = D;
      return;
    }
    f.push(D);
  }
  function S(b, $, _ = 1) {
    const I = _ >= 1 ? s.count : Math.max(1, Math.ceil(s.count * _));
    for (let L = 0; L < s.bursts; L++) {
      const B = c + L * (s.burstDelay / 1e3);
      for (let W = 0; W < I; W++) {
        if (h.length >= cu) return;
        h.push({ t: B + r() * (s.spawnSpread / 1e3), x: b, y: $ });
      }
    }
  }
  function T(b) {
    const $ = s.gravityDir * ji, _ = Math.sin($) * s.gravity, I = -Math.cos($) * s.gravity, L = Math.exp(-(s.drag / 100) * 6 * b), B = s.drift / 100;
    for (let W = f.length - 1; W >= 0; W--) {
      const J = f[W];
      J.vx += _ * b, J.vy += I * b, J.vx *= L, J.vy *= L, J.x += J.vx * b, J.y += J.vy * b, B > 0 && (J.x += Math.sin(c * J.driftFreq + J.driftPhase) * J.driftAmp * B * b), J.rot += J.rotV * b, J.flipPhase += J.flipV * b, J.age += b, J.age >= J.life && (f[W] = f[f.length - 1], f.pop());
    }
  }
  function U(b, $, _, I) {
    b.save(), b.translate(_.x, _.y), b.rotate(_.rot);
    const L = s.flip > 0 ? Math.cos(_.flipPhase) : 1;
    b.scale(L || 1e-4, 1), b.drawImage($, -I / 2, -I / 2, I, I), b.restore();
  }
  function Q(b, $, _) {
    const I = Math.hypot($.vx, $.vy) || 1, L = $.vx / I, B = $.vy / I, W = _ * 1.5, J = b.createLinearGradient($.x - L * W, $.y - B * W, $.x, $.y);
    J.addColorStop(0, "rgba(0,0,0,0)"), J.addColorStop(1, $.color), b.strokeStyle = J, b.lineWidth = Math.max(1, _ * 0.12), b.lineCap = "round", b.beginPath(), b.moveTo($.x - L * W, $.y - B * W), b.lineTo($.x, $.y), b.stroke();
  }
  function V(b) {
    if (o <= 0 || a <= 0) return;
    const $ = s.flicker / 100, _ = Math.max(1e-3, s.fadeIn / 100), I = s.shape;
    s.glow && (b.globalCompositeOperation = "lighter");
    for (const L of f) {
      const B = L.age / L.life;
      let W = B < _ ? B / _ : 1 - (B - _) / (1 - _);
      W = Gi(W);
      const J = 0.5 + 0.5 * Math.sin(L.flickPhase + L.flickV * L.age);
      b.globalAlpha = W * (1 - $ * (1 - J)), !(b.globalAlpha <= 2e-3) && (m ? U(b, m, L, L.size) : I === "spark" ? Q(b, L, L.size) : U(
        b,
        n.tint(`b:${I}`, L.color),
        L,
        L.size
      ));
    }
    b.globalCompositeOperation = "source-over", b.globalAlpha = 1;
  }
  return {
    get particles() {
      return f;
    },
    get pending() {
      return h;
    },
    get clock() {
      return c;
    },
    get config() {
      return s;
    },
    setConfig(b) {
      s = b;
    },
    setSprite(b) {
      m = b;
    },
    resize(b, $) {
      o = b, a = $;
    },
    fire(b, $, _ = 1) {
      S(b, $, _);
    },
    setOrigin(b, $) {
      g = Gi(b), x = Gi($);
    },
    get originX() {
      return g;
    },
    get originY() {
      return x;
    },
    reset() {
      f = [], h = [], u = 0;
    },
    clearPending() {
      h = [], u = 0;
    },
    step(b, $, _) {
      if (c += b, _) {
        const I = Math.max(uu, s.interval);
        u += b, u >= I && (u -= I, S(g * o, x * a, $));
      }
      for (let I = h.length - 1; I >= 0; I--)
        h[I].t <= c && (R(h[I].x, h[I].y), h[I] = h[h.length - 1], h.pop());
      T(b);
    },
    render: V,
    destroy() {
      f = [], h = [], m = null;
    }
  };
}
const hu = 5, gu = 64, pu = 48, mu = 256, vu = 64, Un = 96, bu = 64, yu = (e) => {
  const t = document.createElement("canvas");
  return t.width = e, t.height = e, t;
};
function wu(e, t, n) {
  const r = e(n), i = r.getContext("2d"), s = n / 2;
  i.translate(s, s), i.strokeStyle = "#fff", i.lineCap = "round";
  const o = s * 0.74, a = Math.max(1, n * 0.045), c = Ar(t, 0.32, 0.5), u = Ar(t, 0.6, 0.78), d = Ar(t, 0.18, 0.3);
  for (let f = 0; f < 6; f++) {
    i.save(), i.rotate(f * Math.PI / 3), i.lineWidth = a, i.beginPath(), i.moveTo(0, 0), i.lineTo(0, -o), i.stroke();
    for (const h of [c, u])
      i.beginPath(), i.moveTo(0, -o * h), i.lineTo(o * d * 0.8, -o * (h + d * 0.7)), i.stroke(), i.beginPath(), i.moveTo(0, -o * h), i.lineTo(-o * d * 0.8, -o * (h + d * 0.7)), i.stroke();
    i.restore();
  }
  return i.fillStyle = "#fff", i.beginPath(), i.arc(0, 0, n * 0.05, 0, 7), i.fill(), r;
}
function xu(e, t) {
  const n = e(t), r = n.getContext("2d"), i = t / 2, s = r.createRadialGradient(i, i, 0, i, i, i);
  return s.addColorStop(0, "rgba(255,255,255,1)"), s.addColorStop(0.4, "rgba(255,255,255,.9)"), s.addColorStop(1, "rgba(255,255,255,0)"), r.fillStyle = s, r.beginPath(), r.arc(i, i, i, 0, 7), r.fill(), n;
}
function _u(e, t) {
  const n = e(t), r = n.getContext("2d"), i = t / 2, s = r.createRadialGradient(i, i, 0, i, i, i);
  return s.addColorStop(0, "rgba(255,255,255,.6)"), s.addColorStop(0.5, "rgba(255,255,255,.22)"), s.addColorStop(1, "rgba(255,255,255,0)"), r.fillStyle = s, r.beginPath(), r.arc(i, i, i, 0, 7), r.fill(), n;
}
function ku(e, t) {
  const n = e(t), r = n.getContext("2d"), i = t / 2;
  r.translate(i, i), r.fillStyle = "#fff", r.beginPath(), r.moveTo(0, -i * 0.85), r.quadraticCurveTo(i * 0.72, -i * 0.15, 0, i * 0.85), r.quadraticCurveTo(-i * 0.72, -i * 0.15, 0, -i * 0.85), r.fill(), r.globalCompositeOperation = "destination-out", r.lineCap = "round", r.strokeStyle = "rgba(0,0,0,.6)", r.lineWidth = t * 0.035, r.beginPath(), r.moveTo(0, -i * 0.72), r.lineTo(0, i * 0.72), r.stroke();
  for (const s of [-1, 1])
    for (const o of [0.35, 0.05, -0.3])
      r.beginPath(), r.moveTo(0, -i * o), r.lineTo(s * i * 0.42, -i * (o + 0.28)), r.stroke();
  return n;
}
function Mu(e, t, n, r, i, s) {
  e.beginPath(), e.moveTo(t + s, n), e.arcTo(t + r, n, t + r, n + i, s), e.arcTo(t + r, n + i, t, n + i, s), e.arcTo(t, n + i, t, n, s), e.arcTo(t, n, t + r, n, s), e.closePath();
}
function Su(e, t) {
  const n = e(t), r = n.getContext("2d"), i = t / 2, s = r.createRadialGradient(i, i, 0, i, i, i);
  return s.addColorStop(0, "#fff"), s.addColorStop(0.5, "rgba(255,255,255,.92)"), s.addColorStop(1, "rgba(255,255,255,0)"), r.fillStyle = s, r.beginPath(), r.arc(i, i, i, 0, 7), r.fill(), n;
}
function Cu(e, t) {
  const n = e(t), r = n.getContext("2d"), i = t / 2;
  return r.strokeStyle = "#fff", r.lineWidth = t * 0.06, r.beginPath(), r.arc(i, i, i * 0.8, 0, 7), r.stroke(), r.globalAlpha = 0.4, r.lineWidth = t * 0.035, r.beginPath(), r.arc(i * 0.72, i * 0.6, i * 0.13, 0, 7), r.stroke(), n;
}
function Tu(e, t) {
  const n = e(t), r = n.getContext("2d"), i = t * 0.18, s = t - 2 * i;
  return r.fillStyle = "#fff", Mu(r, i, i, s, s, t * 0.12), r.fill(), n;
}
function Au(e, t) {
  const n = e(t), r = n.getContext("2d"), i = t / 2;
  r.translate(i, i), r.fillStyle = "#fff", r.beginPath();
  for (let s = 0; s < 10; s++) {
    const o = s % 2 ? i * 0.4 : i * 0.95, a = s * Math.PI / 5 - Math.PI / 2;
    r.lineTo(Math.cos(a) * o, Math.sin(a) * o);
  }
  return r.closePath(), r.fill(), n;
}
function Eu(e, t) {
  const n = e(t), r = n.getContext("2d"), i = t / 2;
  return r.fillStyle = "#fff", r.beginPath(), r.arc(i, i, i * 0.92, 0, 7), r.fill(), r.globalCompositeOperation = "destination-out", r.globalAlpha = 0.28, r.lineWidth = t * 0.05, r.beginPath(), r.arc(i, i, i * 0.64, 0, 7), r.stroke(), n;
}
function Ru(e, t) {
  const n = e(t), r = n.getContext("2d"), i = t / 2;
  return r.translate(i, i), r.fillStyle = "#fff", r.beginPath(), r.moveTo(0, -i * 0.85), r.quadraticCurveTo(i * 0.72, -i * 0.15, 0, i * 0.85), r.quadraticCurveTo(-i * 0.72, -i * 0.15, 0, -i * 0.85), r.fill(), r.globalCompositeOperation = "destination-out", r.lineCap = "round", r.strokeStyle = "rgba(0,0,0,.6)", r.lineWidth = t * 0.035, r.beginPath(), r.moveTo(0, -i * 0.72), r.lineTo(0, i * 0.72), r.stroke(), n;
}
function Fs(e = {}) {
  const t = e.createCanvas ?? yu, n = Pr(e.random), r = {
    flakes: Array.from(
      { length: hu },
      () => wu(t, n, gu)
    ),
    dot: xu(t, pu),
    blob: _u(t, mu),
    leaf: ku(t, vu)
  }, i = {
    dot: Su(t, Un),
    circle: Cu(t, Un),
    square: Tu(t, Un),
    star: Au(t, Un),
    coin: Eu(t, Un),
    leaf: Ru(t, Un)
  };
  function s(d) {
    if (d.startsWith("a:flake")) {
      const f = Number(d.slice(7));
      return r.flakes[f] ?? r.flakes[0];
    }
    return d === "a:dot" ? r.dot : d === "a:blob" ? r.blob : d === "a:leaf" ? r.leaf : i[d.slice(2)];
  }
  const o = /* @__PURE__ */ new Map();
  let a = !1;
  function c(d, f) {
    const h = `${d}|${f}`, m = o.get(h);
    if (m)
      return o.delete(h), o.set(h, m), m;
    const g = s(d), x = t(g.width);
    x.width = g.width, x.height = g.height;
    const R = x.getContext("2d");
    if (R.drawImage(g, 0, 0), R.globalCompositeOperation = "source-in", R.fillStyle = f, R.fillRect(0, 0, x.width, x.height), o.set(h, x), o.size > bu) {
      const S = o.keys().next().value;
      S !== void 0 && o.delete(S);
    }
    return x;
  }
  const u = t(1);
  return {
    atmosphere: r,
    burst: i,
    tint: c,
    scratch: () => u,
    get tintCacheSize() {
      return o.size;
    },
    destroy() {
      a || (a = !0, o.clear(), r.flakes.length = 0);
    }
  };
}
function Ao(e, t, n, r = typeof window < "u" && window.devicePixelRatio || 1) {
  const i = Math.max(1, Math.min(Ja, r));
  return e.width = Math.floor(t * i), e.height = Math.floor(n * i), e.style.width = `${t}px`, e.style.height = `${n}px`, i;
}
function Iu(e, t = {}) {
  const n = bn(e) ? "atmosphere" : "burst", r = Pr(t.random), i = !t.sprites, s = t.sprites ?? Fs({
    createCanvas: t.createCanvas,
    random: t.random ? Pr(() => r()) : void 0
  });
  let o = Co(e), a = 0, c = 0, u = 1, d = !1, f = !1, h = !1, m = !1, g = 1, x = t.autoFire ?? !1, R = !1;
  const S = n === "atmosphere" ? au(o, { sprites: s, random: r }) : null, T = n === "burst" ? du(o, {
    sprites: s,
    random: r,
    originX: t.originX,
    originY: t.originY
  }) : null;
  function U() {
    if (!d) return 0;
    if (S) {
      const I = o;
      return Math.min(I.count, lu[I.effect]);
    }
    const _ = o;
    return Math.min(_.count * _.bursts, Za);
  }
  const Q = {
    requestedCost: U,
    priority: t.priority ?? 0,
    onQuality(_) {
      g = _;
    },
    onSuspended(_) {
      h = _, _ || (m = !1);
    }
  };
  t.budget && t.budget.register(Q);
  const V = () => {
    var _;
    (_ = t.budget) == null || _.revise();
  };
  function b() {
    f || (S ? (S.populate(), S.restartEnvelope()) : T && (T.reset(), T.fire(T.originX * a, T.originY * c, g)), R = a > 0 && c > 0);
  }
  const $ = (_) => bn(_) ? `a:${_.effect}` : `b:${_.preset}`;
  return {
    kind: n,
    get config() {
      return o;
    },
    get particleCount() {
      return S ? S.particles.length : (T == null ? void 0 : T.particles.length) ?? 0;
    },
    get isRunning() {
      return d;
    },
    get isSuspended() {
      return h;
    },
    get quality() {
      return g;
    },
    start() {
      f || (d = !0, S == null || S.setEmitting(!0), V(), b());
    },
    stop() {
      f || !d || (d = !1, S == null || S.setEmitting(!1), T == null || T.clearPending(), V());
    },
    setConfig(_) {
      if (f) return;
      const I = bn(_) ? "atmosphere" : "burst";
      if (I !== n)
        throw new Error(
          `ParticleSystem.setConfig: cannot change a system's kind. This system is "${n}" but the config is "${I}". Kind is fixed at construction — destroy() this system and createParticleSystem() with the new config.`
        );
      const L = $(o) !== $(_);
      o = Co(_), S && bn(o) ? S.setConfig(o) : T && !bn(o) && T.setConfig(o), V(), L && d && b();
    },
    reseed: b,
    setSprite(_) {
      f || (S == null || S.setSprite(_), T == null || T.setSprite(_));
    },
    resize(_, I, L = u) {
      const B = Math.max(0, _), W = Math.max(0, I), J = (a <= 0 || c <= 0) && B > 0 && W > 0;
      return a = B, c = W, u = Math.max(1, Math.min(Ja, L || 1)), S == null || S.resize(a, c), T == null || T.resize(a, c), d && J && !R && b(), u;
    },
    step(_) {
      if (f || h || !Number.isFinite(_) || _ <= 0) return;
      const I = Math.min(_, fu);
      if (S) {
        if (!d && S.particles.length === 0) return;
        S.step(I, g);
        return;
      }
      if (T) {
        if (!d && T.particles.length === 0 && T.pending.length === 0) return;
        T.step(I, g, d && x);
      }
    },
    render(_) {
      if (!(f || a <= 0 || c <= 0)) {
        if (h) {
          m || (_.setTransform(u, 0, 0, u, 0, 0), _.clearRect(0, 0, a, c), m = !0);
          return;
        }
        m = !1, _.setTransform(u, 0, 0, u, 0, 0), _.clearRect(0, 0, a, c), S == null || S.render(_), T == null || T.render(_);
      }
    },
    fire(_, I) {
      if (f || h || !T) return;
      const L = (_ ?? T.originX) * a, B = (I ?? T.originY) * c;
      T.fire(L, B, g);
    },
    setOrigin(_, I) {
      T == null || T.setOrigin(_, I);
    },
    destroy() {
      var _;
      f || (f = !0, d = !1, x = !1, S == null || S.destroy(), T == null || T.destroy(), (_ = t.budget) == null || _.unregister(Q), i && s.destroy());
    }
  };
}
const Pu = "mb-particle-canvas";
let pr = null, Xi = null, Eo = !1;
function rl(e) {
  if (pr)
    e && e !== pr.tier && !Eo && (Eo = !0, console.warn(
      `[particles] device tier "${e}" ignored: the budget was already created as "${pr.tier}". Set the tier before the first particle layer mounts.`
    ));
  else {
    const t = e ?? tl();
    pr = nl(t), console.info(
      `[particles] budget: ${t} (${Qa[t]} live particles / ${el[t]} concurrent systems)`
    );
  }
  return pr;
}
function $u(e) {
  e && rl(e);
}
function Ou() {
  return Xi || (Xi = Fs()), Xi;
}
function Fu(e) {
  try {
    return e.getContext("2d");
  } catch {
    return null;
  }
}
function zu(e = {}) {
  const t = /* @__PURE__ */ new Map(), n = e.getContext ?? Fu, r = e.createSystem ?? Iu, i = /* @__PURE__ */ new Set();
  let s = /* @__PURE__ */ new Map(), o = !1, a = e.random;
  function c(d, f) {
    i.has(d) || (i.add(d), console.warn(`[particles] ${f}`));
  }
  function u(d) {
    const f = d.spriteUrl ? s.get(d.spriteUrl) ?? null : null;
    d.spriteUrl && !f && c(
      `sprite:${d.spriteUrl}`,
      `layer ${d.layerId}: sprite "${d.spriteUrl}" is not registered in the story's assets dictionary, so it was never preloaded. Rendering the built-in shape instead.`
    ), f !== d.appliedSprite && (d.appliedSprite = f, d.system.setSprite(f));
  }
  return {
    attach(d, f) {
      if (o || t.has(d.layerId)) return;
      const h = d.particle, m = su(h), g = m && e.reducedMotion ? ou(m) : m;
      if (!g) {
        c(
          `config:${d.layerId}`,
          `layer ${d.layerId} is a particle layer but its config is neither an atmosphere (has "effect") nor a burst (has "preset") config. Nothing rendered.`
        );
        return;
      }
      const x = Math.max(0, f.width), R = Math.max(0, f.height);
      if (x <= 0 || R <= 0) {
        c(
          `box:${d.layerId}`,
          `layer ${d.layerId} has a zero-sized box, so there is nothing to draw into.`
        );
        return;
      }
      const S = document.createElement("canvas");
      S.className = Pu, S.style.pointerEvents = "none", S.style.display = "block", f.element.appendChild(S);
      const T = n(S);
      if (!T) {
        c("ctx", "no 2D canvas context is available; particle layers will not render."), S.remove();
        return;
      }
      const U = Ao(S, x, R, e.devicePixelRatio), Q = r(g, {
        sprites: e.sprites ?? Ou(),
        budget: e.budget ?? rl(),
        priority: e.priority ?? 0,
        random: a,
        // The layer window IS the firing schedule, and `interval` keeps meaning what the
        // prototype's Auto button means while the layer is mounted (ADR-49).
        autoFire: jf(g),
        // A burst fires from where its LAYER was placed (Phase 7 follow-up Item 1). Absent — every
        // atmosphere layer, and a burst on a host that supplies none — the engine's own 0.5/0.5
        // centre still applies, so this is additive.
        ...f.origin ? { originX: f.origin.nx, originY: f.origin.ny } : {}
      }), V = {
        layerId: d.layerId,
        system: Q,
        canvas: S,
        ctx: T,
        width: x,
        height: R,
        spriteUrl: g.sprite,
        appliedSprite: null
      };
      Q.resize(x, R, U), u(V), Q.start(), Q.render(T), t.set(d.layerId, V);
    },
    detach(d) {
      const f = t.get(d);
      f && (t.delete(d), f.system.destroy(), f.canvas.remove());
    },
    resize(d, f, h, m) {
      const g = t.get(d);
      if (!g || f <= 0 || h <= 0) return;
      g.width = f, g.height = h;
      const x = Ao(g.canvas, f, h, e.devicePixelRatio);
      g.system.resize(f, h, x), m && g.system.setOrigin(m.nx, m.ny), g.system.render(g.ctx);
    },
    setRandom(d) {
      a = d ?? e.random;
    },
    paintAll() {
      if (!o)
        for (const d of t.values()) d.system.render(d.ctx);
    },
    advance(d, f = !0) {
      if (o || t.size === 0 || !(d > 0)) return;
      const h = d / 1e3;
      for (const m of t.values()) {
        if (m.system.isSuspended) {
          f && m.system.render(m.ctx);
          continue;
        }
        m.system.step(h), f && m.system.render(m.ctx);
      }
    },
    reseedAll() {
      for (const d of t.values())
        d.system.reseed(), d.system.isSuspended || d.system.render(d.ctx);
    },
    setImages(d) {
      s = d;
      for (const f of t.values()) u(f);
    },
    attachedIds() {
      return [...t.keys()];
    },
    destroy() {
      if (!o) {
        o = !0;
        for (const d of t.values())
          d.system.destroy(), d.canvas.remove();
        t.clear();
      }
    }
  };
}
const Nu = 4, Lu = 50;
function Bu() {
  const e = globalThis, t = e.__zone_symbol__setInterval ?? setInterval, n = e.__zone_symbol__clearInterval ?? clearInterval, r = e.__zone_symbol__setTimeout ?? setTimeout, i = e.__zone_symbol__clearTimeout ?? clearTimeout;
  return {
    set: t.bind(e),
    clear: n.bind(e),
    setOnce: r.bind(e),
    clearOnce: i.bind(e)
  };
}
function Du() {
  return typeof performance < "u" ? performance.now() : Date.now();
}
function Uu(e = $s, t = {}) {
  const n = /* @__PURE__ */ new Map(), r = Bu(), i = t.now ?? Du, s = t.manual === !0;
  function o(c) {
    const u = n.get(c);
    u && (u.intervalId !== null && r.clear(u.intervalId), u.finishId !== null && r.clearOnce(u.finishId), n.delete(c));
  }
  function a(c) {
    const u = n.get(c);
    return u ? (o(c), u.element.textContent = u.fullText, !0) : !1;
  }
  return {
    start(c, u, d, f, h = 0) {
      if (o(c), f.instant || d.length === 0) {
        u.textContent = d;
        return;
      }
      const m = f.effectiveCps > 0 ? f.effectiveCps : e, g = Math.min(Lu, Math.max(Nu, Math.round(1e3 / m))), x = i();
      if (u.textContent = "", s) {
        n.set(c, {
          intervalId: null,
          finishId: null,
          startedAtMs: h,
          cps: m,
          typingMs: Math.max(0, f.typingMs),
          element: u,
          fullText: d
        });
        return;
      }
      const R = r.set(() => {
        const T = Math.min(d.length, Math.ceil((i() - x) * m / 1e3));
        T >= d.length ? a(c) : u.textContent = d.slice(0, T);
      }, g), S = r.setOnce(() => a(c), Math.max(0, f.typingMs));
      n.set(c, {
        intervalId: R,
        finishId: S,
        startedAtMs: 0,
        cps: m,
        typingMs: 0,
        element: u,
        fullText: d
      });
    },
    complete: a,
    sync(c) {
      if (s)
        for (const [u, d] of [...n]) {
          const f = c - d.startedAtMs;
          if (f >= d.typingMs) {
            a(u);
            continue;
          }
          const h = Math.min(d.fullText.length, Math.ceil(Math.max(0, f) * d.cps / 1e3));
          h >= d.fullText.length ? a(u) : d.element.textContent = d.fullText.slice(0, h);
        }
    },
    cancel: o,
    cancelAll() {
      for (const c of [...n.keys()]) o(c);
    },
    isTyping(c) {
      return n.has(c);
    },
    typingKeys() {
      return [...n.keys()];
    }
  };
}
const Hu = 123;
function Wu(e) {
  var t, n;
  return !((t = e.actions) != null && t.length) || ((n = e.text) == null ? void 0 : n.actionsType) === gt.AutoContinue ? !1 : Ti(e);
}
function Vu(e, t, n = {}) {
  const r = /* @__PURE__ */ new Map(), i = Uu(n.charsPerSec ?? $s, {
    now: n.now,
    manual: n.manualTyping
  }), s = n.resolveAssetUrl ?? ((p) => p), o = e.layers.some(pi), a = () => {
    var p;
    return ((p = n.coverElement) == null ? void 0 : p.call(n)) ?? t;
  }, c = n.viewportWidth ?? (() => {
    var p;
    return typeof window > "u" ? 0 : ((p = window.visualViewport) == null ? void 0 : p.width) ?? window.innerWidth ?? 0;
  });
  function u() {
    const p = c();
    if (!(p > 0)) return {};
    const C = t.offsetWidth, M = t.getBoundingClientRect().width, l = C > 0 && M > 0 ? M / C : 1, y = (p - 2 * Af) / l;
    return y > 0 ? { textMaxWidth: y } : {};
  }
  function d(p, C, M) {
    const l = ja(p, M);
    l > 0 ? C.style.maxWidth = `${l}px` : C.style.removeProperty("max-width");
  }
  let f = n.particles ?? null, h, m = /* @__PURE__ */ new Map();
  function g() {
    return f || (f = zu({
      priority: n.particlePriority,
      reducedMotion: n.reducedMotion,
      sprites: n.particleSprites,
      budget: n.particleBudget
    }), h && f.setRandom(h), f.setImages(m)), f;
  }
  function x(p) {
    var C;
    return p.type === Ge.Particle && ((C = p.particle) == null ? void 0 : C.preset) !== void 0;
  }
  function R(p) {
    if (p.type !== Ge.Particle) return p;
    if (x(p))
      return {
        ...p,
        width: 100,
        height: 100,
        anchor: se.TopLeft,
        state: { ...p.state ?? {}, x: 0, y: 0, xUnit: "%", yUnit: "%" }
      };
    const C = (p.width ?? 0) > 0 ? p.width : 100, M = (p.height ?? 0) > 0 ? p.height : 100;
    return { ...p, width: C, height: M };
  }
  function S(p, C, M) {
    const l = Pf(p.anchor, p.state, C, M);
    return {
      nx: C > 0 ? l.x / C : 0.5,
      ny: M > 0 ? l.y / M : 0.5
    };
  }
  let T = 0;
  const U = { top: "", right: "", bottom: "", left: "" };
  function Q(p, C, M) {
    if (p.type !== Ge.Text) return M;
    const l = C.offsetWidth, y = C.offsetHeight;
    return l <= 0 && y <= 0 ? M : {
      width: l > 0 ? l : M.width,
      height: y > 0 ? y : M.height
    };
  }
  function V(p) {
    for (const C of p)
      try {
        C.cancel();
      } catch {
      }
  }
  function b(p, C, M, l) {
    const y = Vf(p, M);
    $(C, y.stylePatch);
    const E = [], P = Math.max(0, l - p.startMs);
    for (const H of y.tracks) {
      const F = C.animate(H.keyframes, y.timing);
      F.pause(), F.currentTime = P, E.push(F);
    }
    return E;
  }
  function $(p, C) {
    for (const [M, l] of Object.entries(C))
      l === "" ? p.style.removeProperty(M) : p.style.setProperty(M, l);
  }
  function _(p) {
    const C = document.createElement("img"), M = mi(e, p.assetId);
    return M && (C.src = s(M)), C.style.width = p.width ? "100%" : "auto", C.style.height = p.height ? "100%" : "auto", C.addEventListener("error", () => {
      C.style.display = "none";
    }), C.draggable = !1, C;
  }
  function I(p, C) {
    var ee, fe;
    const M = p.text, l = !!((ee = M == null ? void 0 : M.content) != null && ee.trim()), y = !!((fe = p.actions) != null && fe.length) && (M == null ? void 0 : M.actionsType) !== gt.AutoContinue, E = document.createElement("div");
    E.className = "mb-text-layer", l || y ? (E.style.backgroundColor = (M == null ? void 0 : M.bgCol) || "#333", E.style.border = `${(M == null ? void 0 : M.borThick) || 0}px solid ${(M == null ? void 0 : M.borCol) || "#666"}`) : (E.style.backgroundColor = "transparent", E.style.border = "none", E.style.width = "100%", E.style.height = "100%");
    const P = document.createElement("div");
    P.className = "mb-text-measurer", P.textContent = (M == null ? void 0 : M.content) ?? "", E.appendChild(P);
    const H = document.createElement("div");
    H.className = "mb-text", H.style.color = (M == null ? void 0 : M.fontCol) || "#fff", H.style.textAlign = M != null && M.c ? "center" : "left", E.appendChild(H);
    const F = document.createElement("div");
    return F.className = "mb-layer-actions", Wu(p) && (F.classList.add("mb-actions-reserved"), F.style.minHeight = `var(--mb-actions-reserve, ${Hu}px)`), E.appendChild(F), l && i.start(
      p.layerId,
      H,
      M.content,
      Va(p, n.charsPerSec),
      C
    ), { content: E, actionsHost: F };
  }
  function L(p) {
    var C;
    return { ...p, kf: { opacity: (C = p.kf) == null ? void 0 : C.opacity } };
  }
  function B(p) {
    const C = document.createElement("div");
    return C.className = "mb-layer-clip", C.style.position = "absolute", C.style.top = "0", C.style.right = "0", C.style.bottom = "0", C.style.left = "0", C.style.overflow = "hidden", C.style.pointerEvents = "none", C.style.zIndex = String(p.zIndex || 0), C;
  }
  function W(p, C) {
    const M = document.createElement("img");
    M.decoding = "sync";
    const l = mi(e, p.assetId);
    return l && (M.src = s(l)), M.style.width = "100%", M.style.height = "100%", M.style.objectFit = "cover", M.addEventListener("load", C), M.addEventListener("error", () => {
      M.style.display = "none";
    }), M.draggable = !1, M;
  }
  function J(p) {
    const C = a(), M = C.offsetWidth || 0, l = C.offsetHeight || 0, y = vn(t), E = t.getBoundingClientRect().width, P = y.width > 0 && E > 0 ? E / y.width : 1, H = p.img, F = H && H.naturalWidth > 0 && H.naturalHeight > 0 ? H.naturalWidth / H.naturalHeight : null, ee = Df(p.layer, {
      stageWidth: y.width,
      stageHeight: y.height,
      coverWidth: M,
      coverHeight: l,
      aspect: F,
      screenScale: P
    });
    if (p.cover = ee, !ee) return;
    const fe = C === t ? y.width / 2 : M / 2 - t.offsetLeft, he = C === t ? y.height / 2 : l / 2 - t.offsetTop, Ne = p.el.style;
    Ne.width = `${ee.elementWidth}px`, Ne.height = `${ee.elementHeight}px`, Ne.left = `${fe - ee.elementWidth / 2}px`, Ne.top = `${he - ee.elementHeight / 2}px`;
  }
  function N(p, C) {
    if (!p.cover) return;
    const M = p.layer.endMs - p.layer.startMs, l = M > 0 ? Math.max(0, Math.min(M, C - p.layer.startMs)) : 0;
    p.el.style.transform = Uf(p.layer, p.cover, l).transform;
  }
  let j = null, X = null;
  function D() {
    for (const C of r.values())
      C.background && (J(C), N(C, T));
    const p = a();
    j && p !== X && (X && X !== t && j.unobserve(X), p !== t && j.observe(p), X = p);
  }
  function ie() {
    j || typeof ResizeObserver > "u" || (j = new ResizeObserver(() => D()), j.observe(t), X = a(), X !== t && j.observe(X));
  }
  function re() {
    j == null || j.disconnect(), j = null, X = null;
  }
  function ve(p, C) {
    var H;
    const M = vn(t), l = document.createElement("div");
    l.className = "mb-layer mb-background", l.dataset.layerId = String(p.layerId), l.style.zIndex = String(p.zIndex || 0), l.style.position = "absolute", l.style.willChange = "transform, opacity", l.style.opacity = String(((H = p.state) == null ? void 0 : H.opacity) ?? 1), l.style.transformOrigin = "center center", l.style.width = "0px", l.style.height = "0px";
    const y = W(p, () => {
      const F = r.get(p.layerId);
      F && (J(F), N(F, T));
    });
    l.appendChild(y), t.appendChild(l);
    const E = b(L(p), l, { width: M.width, height: M.height }, C), P = {
      layer: p,
      el: l,
      anims: E,
      actionsHost: null,
      dims: { width: M.width, height: M.height },
      contentObserver: null,
      clip: null,
      background: !0,
      img: y,
      cover: null
    };
    r.set(p.layerId, P), J(P), N(P, C), ie();
  }
  function te(p, C, M) {
    const l = R(p.layer), y = u();
    d(l, p.el, y), $(p.el, {
      ...U,
      ...mo(l, C.width, C.height, y)
    });
    const E = Q(
      p.layer,
      p.el,
      ri(l, C.width, C.height, y)
    );
    V(p.anims), p.anims = b(l, p.el, E, M), p.dims = E;
  }
  function Se(p) {
    const C = r.get(p);
    if (!C) return;
    const M = vn(t);
    if (M.width <= 0 || M.height <= 0) return;
    const l = Q(
      C.layer,
      C.el,
      ri(R(C.layer), M.width, M.height, u())
    );
    Math.abs(l.width - C.dims.width) < 0.5 && Math.abs(l.height - C.dims.height) < 0.5 || te(C, M, T);
  }
  function ke(p) {
    p.layer.type === Ge.Text && (typeof ResizeObserver > "u" || (p.contentObserver = new ResizeObserver(() => Se(p.layer.layerId)), p.contentObserver.observe(p.el)));
  }
  function ze(p) {
    var M;
    const C = r.get(p);
    C && ((M = C.contentObserver) == null || M.disconnect(), V(C.anims), i.cancel(p), f == null || f.detach(p), (C.clip ?? C.el).remove(), r.delete(p), C.background && ![...r.values()].some((l) => l.background) && re());
  }
  return {
    mount(p, C) {
      if (r.has(p.layerId)) return;
      if (T = C, pi(p)) {
        ve(p, C);
        return;
      }
      const M = vn(t), l = R(p), y = u();
      let E = ri(l, M.width, M.height, y);
      const P = document.createElement("div");
      P.className = "mb-layer", P.dataset.layerId = String(p.layerId), P.style.zIndex = String(p.zIndex || 0), d(l, P, y), $(P, mo(l, M.width, M.height, y));
      let H = null;
      if (p.type === Ge.Image)
        P.appendChild(_(p));
      else if (p.type === Ge.Text) {
        const he = I(p, C);
        P.appendChild(he.content), H = he.actionsHost;
      }
      let F = null;
      o ? (F = B(p), F.appendChild(P), t.appendChild(F)) : t.appendChild(P), E = Q(p, P, E), gs(p) && g().attach(p, {
        element: P,
        width: E.width,
        height: E.height,
        // Atmosphere has no origin: its emission is governed by `bounds` within its own box.
        origin: x(p) ? S(p, M.width, M.height) : void 0
      });
      const ee = b(l, P, E, C), fe = {
        layer: p,
        el: P,
        anims: ee,
        actionsHost: H,
        dims: E,
        contentObserver: null,
        clip: F,
        background: !1,
        img: null,
        cover: null
      };
      r.set(p.layerId, fe), ke(fe);
    },
    unmount: ze,
    unmountAll() {
      for (const p of [...r.keys()]) ze(p);
    },
    seek(p) {
      var C;
      T = p;
      for (const M of r.values())
        M.background && N(M, p);
      for (const { layer: M, anims: l } of r.values()) {
        const y = M.endMs - M.startMs;
        if (y <= 0) continue;
        if (p >= M.endMs) {
          for (const H of l)
            H.playState !== "finished" && H.playState !== "idle" && H.cancel();
          continue;
        }
        const E = p - M.startMs, P = Math.max(0, Math.min(1, E / y));
        for (const H of l) {
          if (H.playState === "finished" || H.playState === "idle") continue;
          const F = (C = H.effect) == null ? void 0 : C.getTiming(), ee = typeof (F == null ? void 0 : F.duration) == "number" ? F.duration : y, fe = P * ee, he = typeof H.currentTime == "number" ? H.currentTime : H.currentTime ? Number(H.currentTime) : 0;
          Math.abs(he - fe) < 1 || (H.currentTime = fe);
        }
      }
    },
    advance(p, C = !0) {
      f == null || f.advance(p, C);
    },
    paintParticles() {
      f == null || f.paintAll();
    },
    hasParticles() {
      return ((f == null ? void 0 : f.attachedIds().length) ?? 0) > 0;
    },
    setParticleRandom(p) {
      h = p, f == null || f.setRandom(p);
    },
    syncTyping(p) {
      i.sync(p);
    },
    reseedParticles() {
      f == null || f.reseedAll();
    },
    setPreloadedImages(p) {
      m = p, f == null || f.setImages(p);
    },
    resizeLayer(p, C) {
      const M = r.get(p);
      if (!M) return;
      if (M.background) {
        T = C, t.appendChild(M.el), J(M), N(M, C);
        return;
      }
      const l = vn(t);
      if (l.width <= 0 || l.height <= 0 || (T = C, te(M, l, C), !gs(M.layer)))
        return;
      const y = x(M.layer) ? S(M.layer, l.width, l.height) : void 0, E = M.dims.width, P = M.dims.height;
      if (f && !f.attachedIds().includes(p)) {
        f.attach(M.layer, {
          element: M.el,
          width: E,
          height: P,
          origin: y
        });
        return;
      }
      f == null || f.resize(p, E, P, y);
    },
    getActionsHost(p) {
      var C;
      return ((C = r.get(p)) == null ? void 0 : C.actionsHost) ?? null;
    },
    isTyping(p) {
      return i.isTyping(p);
    },
    typingLayerIds() {
      return i.typingKeys();
    },
    completeTyping(p) {
      return i.complete(p);
    },
    mountedIds() {
      return [...r.keys()];
    },
    destroy() {
      i.cancelAll();
      for (const p of [...r.keys()]) ze(p);
      f == null || f.destroy();
    }
  };
}
const ju = 250, Gu = () => new (window.AudioContext || window.webkitAudioContext)();
let qi = null;
function il() {
  return qi || (qi = Xu()), qi;
}
function Xu(e = Gu) {
  let t = null, n = !1;
  const r = /* @__PURE__ */ new Set();
  function i(o) {
    o === "running" && (n = !0);
    for (const a of r) a(o);
  }
  function s() {
    return t || (t = e(), t.state === "running" && (n = !0), t.addEventListener("statechange", () => {
      t && i(t.state);
    })), t;
  }
  return {
    getContext: s,
    getState() {
      return s().state;
    },
    async resumeContext() {
      const o = s();
      if (o.state === "suspended")
        try {
          await Promise.race([
            o.resume(),
            new Promise((c) => setTimeout(c, ju))
          ]);
        } catch {
          return !1;
        }
      const a = o.state === "running";
      return a && (n = !0), a;
    },
    async ensureRunning() {
      const o = s();
      return o.state === "running" ? (n = !0, !0) : o.state === "suspended" ? this.resumeContext() : !1;
    },
    wasEnabled() {
      return n;
    },
    markAsEnabled() {
      n = !0;
    },
    armGestureUnlock(o) {
      if (typeof document > "u") return () => {
      };
      let a = !1;
      const c = ["pointerdown", "touchend", "keydown"], u = () => {
        if (!a) {
          a = !0;
          for (const f of c) document.removeEventListener(f, d, !0);
        }
      }, d = () => {
        a || (this.unlockWithSilentBuffer(), this.resumeContext().then((f) => {
          !f || a || (u(), o());
        }));
      };
      for (const f of c)
        document.addEventListener(f, d, !0);
      return u;
    },
    unlockWithSilentBuffer() {
      try {
        const o = s(), a = o.createBuffer(1, 1, 22050), c = o.createBufferSource();
        c.buffer = a, c.connect(o.destination), c.start(0);
      } catch {
      }
    },
    onStateChange(o) {
      return r.add(o), () => r.delete(o);
    },
    dispose() {
      if (t) {
        try {
          t.close();
        } catch {
        }
        t = null;
      }
    }
  };
}
const qu = 50 * 1024 * 1024, Yu = 6, Ku = 5 * 60 * 1e3, Zu = 20 * 1024 * 1024, Ro = 5 * 1024 * 1024, Ju = 3e4, Io = 400, Po = 0.15, Vn = [];
function Qu(e) {
  return !!e.loop && !e.endMs;
}
function ed(e) {
  return !!e.loop;
}
function sl(e) {
  const t = Vn.indexOf(e);
  t >= 0 && Vn.splice(t, 1), clearTimeout(e.timer);
}
function td(e) {
  if (e.releasing) return;
  e.releasing = !0, clearTimeout(e.timer);
  const t = e.gain.gain;
  try {
    const n = e.ctx.currentTime, r = t.value;
    t.cancelScheduledValues(n), t.setValueAtTime(r, n), t.linearRampToValueAtTime(0, n + Io / 1e3);
  } catch {
    t.value = 0;
  }
  e.timer = setTimeout(() => ol(e), Io);
}
function ol(e) {
  sl(e);
  try {
    e.src.onended = null, e.src.stop(), e.src.disconnect();
  } catch {
  }
  try {
    e.gain.disconnect();
  } catch {
  }
}
function bs(e) {
  if (e == null || typeof e == "string" && e.trim() === "") return 1;
  const t = Number(e);
  return Number.isNaN(t) ? 1 : Math.max(0, Math.min(1, t));
}
function nd(e, t = {}) {
  const n = t.resolveAssetUrl ?? ((b) => b), r = t.maxCacheBytes ?? qu, i = t.maxConcurrent ?? Yu, s = t.minEvictionAgeMs ?? Ku, o = t.evictionHeadroomBytes ?? Ro, a = t.now ?? (() => Date.now()), c = /* @__PURE__ */ new Map(), u = /* @__PURE__ */ new Map(), d = /* @__PURE__ */ new Map();
  let f = bs(t.volume), h = null;
  function m(b) {
    if ((h == null ? void 0 : h.ctx) !== b) {
      const $ = b.createGain();
      $.gain.value = f, $.connect(b.destination), h = { ctx: b, node: $ };
    }
    return h.node;
  }
  function g(b) {
    return b.length * b.numberOfChannels * 4;
  }
  function x() {
    let b = 0;
    for (const $ of c.values()) b += $.size;
    return b;
  }
  function R() {
    const b = x();
    let $ = r;
    if (c.size === 1) {
      const W = [...c.values()][0];
      W.size > Zu && ($ = Math.max(r, W.size + Ro));
    }
    if (b <= $) return;
    const _ = b - $ + o, I = a(), L = [...c.entries()].map(([W, J]) => ({ url: W, ...J, ageMs: I - J.lastAccess })).filter((W) => W.ageMs >= s).sort((W, J) => W.lastAccess - J.lastAccess);
    let B = 0;
    for (const W of L) {
      if (B >= _) break;
      c.delete(W.url), B += W.size;
    }
  }
  async function S(b) {
    const $ = c.get(b);
    if ($) {
      $.lastAccess = a();
      return;
    }
    const _ = Vn.find((B) => B.url === b && B.ctx === e.getContext());
    if (_ != null && _.src.buffer) {
      c.set(b, { buffer: _.src.buffer, size: g(_.src.buffer), lastAccess: a() }), R();
      return;
    }
    const I = d.get(b);
    if (I) return I;
    const L = (async () => {
      const B = await fetch(n(b));
      if (!B.ok)
        throw new Error(`Failed to fetch audio: ${B.status} ${B.statusText}`);
      const W = await B.arrayBuffer(), N = await e.getContext().decodeAudioData(W);
      c.set(b, {
        buffer: N,
        size: g(N),
        lastAccess: a()
      }), R();
    })().finally(() => d.delete(b));
    return d.set(b, L), L;
  }
  function T(b, $ = !1) {
    const _ = u.get(b);
    if (!_) return;
    if ($ || _.state === "stopping") {
      _.fadeTimeout && clearTimeout(_.fadeTimeout);
      try {
        _.src.onended = null, _.src.stop(), _.src.disconnect();
      } catch {
      }
      try {
        _.gain.disconnect();
      } catch {
      }
      u.delete(b);
      return;
    }
    const I = _.track.fadeOut;
    if (I && I > 0) {
      _.state = "stopping";
      try {
        const B = e.getContext().currentTime;
        _.gain.gain.setValueAtTime(_.gain.gain.value, B), _.gain.gain.linearRampToValueAtTime(0, B + I / 1e3), _.fadeTimeout = setTimeout(() => T(b, !0), I);
      } catch {
        T(b, !0);
      }
    } else
      T(b, !0);
  }
  function U(b, $, _, I, L) {
    if (!_.endMs) return;
    const B = I + (_.endMs - _.startMs) / 1e3;
    if (_.fadeOut && _.fadeOut > 0 && L < B)
      try {
        const W = Math.max(L, B - _.fadeOut / 1e3);
        $.gain.setValueAtTime(_.volume, W), $.gain.linearRampToValueAtTime(0, B);
      } catch {
      }
    try {
      b.onended = () => T(_.trackId, !0), b.stop(B);
    } catch {
    }
  }
  const Q = {};
  function V(b, $) {
    if (!ed(b)) return !1;
    const _ = e.getContext(), I = Vn.find((W) => W.url === $ && W.ctx === _ && W.owner !== Q);
    if (!I) return !1;
    sl(I);
    const L = _.currentTime, B = I.gain.gain;
    try {
      const W = B.value;
      B.cancelScheduledValues(L), B.setValueAtTime(W, L), B.linearRampToValueAtTime(b.volume, L + Po);
    } catch {
      B.value = b.volume;
    }
    return I.gain.disconnect(), I.gain.connect(m(_)), I.src.loop = !0, u.set(b.trackId, { src: I.src, gain: I.gain, track: b, url: $, state: "playing" }), U(I.src, I.gain, b, L, L + Po), !0;
  }
  return {
    decode: S,
    isDecoded(b) {
      return c.has(b);
    },
    play(b, $) {
      if (!b || !$ || u.has(b.trackId)) return;
      if (u.size >= i) {
        console.warn(`[track-player] concurrency cap (${i}) reached; dropping track ${b.trackId}`);
        return;
      }
      if (V(b, $)) return;
      const _ = c.get($);
      if (!_) {
        S($).then(() => this.play(b, $)).catch((re) => {
          console.error(`[track-player] failed to decode track ${b.trackId}:`, re);
        });
        return;
      }
      _.lastAccess = a();
      const I = e.getContext();
      e.resumeContext();
      const L = _.buffer, B = L.duration * 1e3, W = b.endMs ? b.endMs - b.startMs : B, J = !!b.loop || W > B, N = I.createBufferSource();
      N.buffer = L;
      const j = I.createGain();
      j.gain.value = b.fadeIn ? 0 : b.volume, N.connect(j).connect(m(I));
      const X = { src: N, gain: j, track: b, url: $, state: "playing" };
      u.set(b.trackId, X);
      const D = I.currentTime, ie = b.fadeIn && b.fadeIn > 0 ? b.fadeIn / 1e3 : 0;
      ie > 0 && (j.gain.setValueAtTime(0, D), j.gain.linearRampToValueAtTime(b.volume, D + ie)), N.start(D, 0), N.loop = J, b.endMs ? U(N, j, b, D, D + ie) : J || (N.onended = () => T(b.trackId, !0));
    },
    stop: T,
    stopAll() {
      for (const b of [...u.keys()]) T(b, !0);
    },
    setVolume(b) {
      f = bs(b), h && (h.node.gain.value = f);
    },
    handOver() {
      const b = e.getContext();
      for (const [$, _] of [...u.entries()]) {
        if (_.state === "playing" && Qu(_.track)) {
          u.delete($);
          const I = {
            url: _.url,
            ctx: b,
            src: _.src,
            gain: _.gain,
            owner: Q,
            timer: setTimeout(() => ol(I), Ju)
          };
          Vn.push(I);
          continue;
        }
        T($, !0);
      }
    },
    activeTrackIds() {
      return new Set(u.keys());
    },
    cacheSizeBytes: x,
    destroy() {
      for (const b of [...u.keys()]) T(b, !0);
      for (const b of Vn.filter(($) => $.owner === Q)) td(b);
      c.clear();
    }
  };
}
const rd = ["jpg", "jpeg", "png", "gif", "svg", "webp"], id = ["mp3", "wav", "ogg", "aac", "m4a"];
function al(e) {
  try {
    const t = e.split("?")[0].split("#")[0], n = t.lastIndexOf(".");
    return n >= 0 ? t.slice(n + 1).toLowerCase() : "";
  } catch {
    return "";
  }
}
function sd(e) {
  return rd.includes(al(e));
}
function od(e) {
  return id.includes(al(e));
}
function ad(e) {
  return new Promise((t) => {
    const n = new Image();
    n.onload = () => t(n), n.onerror = () => t(null), n.src = e;
  });
}
async function ld(e, t) {
  var m;
  const n = t.resolveAssetUrl ?? ((g) => g), r = t.loadImage ?? ad, i = Object.entries(e.assets ?? {}), s = [], o = /* @__PURE__ */ new Map();
  for (const [g, x] of i)
    x != null && x.url && (sd(x.url) ? s.push(x.url) : od(x.url) && o.set(g, x.url));
  const a = [...o.entries()].map(([g, x]) => {
    let R = 1 / 0;
    for (const S of e.audioTracks ?? [])
      S.assetId === g && S.startMs < R && (R = S.startMs);
    return { url: x, earliest: R };
  }).sort((g, x) => g.earliest - x.earliest).map((g) => g.url), c = {
    loaded: 0,
    total: s.length + a.length,
    failed: []
  };
  function u(g, x) {
    var R;
    c.loaded++, x || c.failed.push(g), (R = t.onProgress) == null || R.call(t, { ...c, failed: [...c.failed] });
  }
  (m = t.onProgress) == null || m.call(t, { ...c, failed: [] });
  const d = /* @__PURE__ */ new Map(), f = s.map(async (g) => {
    const x = await r(n(g));
    x && d.set(g, x), u(g, !!x);
  }), h = (async () => {
    for (const g of a)
      try {
        await t.decodeAudio(g), u(g, !0);
      } catch {
        u(g, !1);
      }
  })();
  return await Promise.all([...f, h]), { ...c, images: d };
}
const $o = 1e3 / 60, cd = 3e5, fd = 15e3, ud = 2654435769;
function dd(e, t, n = {}) {
  if (!Ha(e))
    throw new Error(
      "createStoryPlayer supports v1 sequences only (sequence.v === 1). v0/legacy sequences must be migrated."
    );
  const r = n.events ?? {}, i = n.resolveAssetUrl ?? ((A) => A), s = hf(e), o = n.frozen, a = o ? o.seed >>> 0 : 0, c = n.previewMode || !!o, u = n.audioContext ?? il(), d = n.trackPlayer ?? nd(u, { resolveAssetUrl: i, volume: n.volume }), f = n.renderer ?? Vu(e, t, {
    charsPerSec: n.charsPerSec,
    resolveAssetUrl: i,
    particlePriority: n.particlePriority,
    reducedMotion: n.reducedMotion,
    coverElement: n.coverElement,
    ...o ? {
      manualTyping: !0,
      particleSprites: Fs({
        random: To(a ^ ud)
      }),
      particleBudget: nl(o.deviceTier ?? "desktop")
    } : {}
  }), h = vf(e, n.charsPerSec);
  let m = "idle", g = /* @__PURE__ */ new Set(), x = /* @__PURE__ */ new Set(), R = null, S = !1, T = [], U = !1, Q = null, V = ps(n.loopMode, n.loopCount, c), b = 0, $ = !1, _ = !1, I = !1;
  const L = yf(e);
  let B = !1, W = null;
  const J = xf(e), N = Math.max(
    0,
    J > 0 ? Math.min(s - 1, J - 1) : s - 1
  );
  let j = !1, X = null;
  const D = Ui(Bn, n.clock), ie = Ui(je, n.clock), re = Ui(Ne, n.clock);
  let ve = 0, te = null, Se = null, ke = null, ze = 0, p = 0;
  function C() {
    if (U || g.size === 0) return;
    const A = D.currentTimeMs;
    for (const z of g) {
      const O = P(z);
      if (O && gs(O)) {
        f.resizeLayer(z, A);
        continue;
      }
      if (O && pi(O)) {
        f.resizeLayer(z, A);
        continue;
      }
      f.unmount(z), O && f.mount(O, A);
    }
    f.seek(A), m === "pausedByText" && R && g.has(R.layerId) && (f.completeTyping(R.layerId), en(R));
  }
  !o && typeof ResizeObserver < "u" && t instanceof HTMLElement && (ke = new ResizeObserver(() => {
    Se && clearTimeout(Se), Se = setTimeout(() => {
      if (U) return;
      const A = vn(t), z = A.width, O = A.height, ne = (ze === 0 || p === 0) && z > 0 && O > 0, ce = z !== ze || O !== p;
      ze = z, p = O, !(!ne && !ce) && (z <= 0 || O <= 0 || C());
    }, 150);
  }), ke.observe(t));
  function M() {
    return {
      status: m,
      currentTimeMs: D.currentTimeMs,
      durationMs: s,
      activeLayerIds: new Set(g),
      activeTrackIds: new Set(x),
      playsCompleted: b
    };
  }
  function l() {
    return !c && V.mode !== Ft.Infinite;
  }
  function y() {
    I || V.mode === Ft.Infinite && mf(e) && (I = !0, console.warn(
      "[story-player] This story repeats forever, so its text-layer pauses are skipped: a story that waits for a click on every pass would stop and stay stopped. Use a set number of repeats if the pauses matter."
    ));
  }
  function E(A) {
    var z;
    m = A, (z = r.onStateChange) == null || z.call(r, M());
  }
  function P(A) {
    return e.layers.find((z) => z.layerId === A);
  }
  function H(A, z) {
    F(A), ee(A, z);
  }
  function F(A, z) {
    const O = ho(e, A);
    if (z !== void 0)
      for (const ce of ho(e, z)) O.add(ce);
    const ne = go(g, O);
    for (const ce of ne.removed) f.unmount(ce);
    for (const ce of ne.added) {
      const _e = P(ce);
      _e && f.mount(_e, A);
    }
    g = O;
  }
  function ee(A, z) {
    const O = gf(e, A), ne = go(x, O);
    for (const ce of ne.removed) d.stop(ce, !0);
    if (z) {
      const ce = ne.added.map((_e) => e.audioTracks.find((Le) => Le.trackId === _e)).filter(Boolean).sort((_e, Le) => _e.volume !== Le.volume ? Le.volume - _e.volume : A - _e.startMs - (A - Le.startMs));
      for (const _e of ce) {
        const Le = mi(e, _e.assetId);
        Le && d.play(_e, Le);
      }
    }
    x = O;
  }
  function fe(A) {
    R = A, D.stop(), xe(A), f.completeTyping(A.layerId), E("pausedByText"), he(), Qt = lt(++Te), en(A);
  }
  function he() {
    re.isRunning || !f.hasParticles() || (ve = 0, re.start(0));
  }
  function Ne(A) {
    if (U || m !== "pausedByText") {
      re.stop();
      return;
    }
    const z = A - ve;
    ve = A, z > 0 && f.advance(z);
  }
  function xe(A) {
    Re();
    const z = D.currentTimeMs, O = Math.min(z, A.endMs - 1), ne = po(A, z, s, h.nextPauseFrom(z)), ce = kf(e, O, ne).filter(
      (_e) => !x.has(_e.trackId)
    );
    ce.length !== 0 && (te = { pending: ce, fromMs: O, timeMs: O }, Q || ie.start(O));
  }
  function Re() {
    ie.stop(), te = null;
  }
  function G() {
    te && (ie.isRunning && (te.timeMs = ie.currentTimeMs), ie.stop());
  }
  function je(A) {
    if (U || !te || m !== "pausedByText") {
      ie.stop();
      return;
    }
    te.timeMs = A;
    const z = te.pending.filter((O) => O.startMs <= A);
    if (z.length > 0) {
      te.pending = te.pending.filter((O) => O.startMs > A);
      for (const O of z) {
        x.add(O.trackId);
        const ne = mi(e, O.assetId);
        ne && d.play(O, ne);
      }
    }
    te.pending.length === 0 && Re();
  }
  let Te = 0, Qt = null;
  function lt(A) {
    return (z) => {
      if (A !== Te || !R) return;
      const O = Ir(z);
      if (O === dn.NextStory || O === dn.Travel) {
        Ut();
        return;
      }
      Ht();
    };
  }
  function Ut() {
    $ = !0, Ln();
  }
  function en(A) {
    var O, ne, ce, _e;
    const z = f.getActionsHost(A.layerId);
    if (z) {
      const Le = A.actions ?? [], mn = ((O = A.text) == null ? void 0 : O.actionsType) ?? gt.ChooseOne;
      Le.length > 0 && mn === gt.ChooseOne && Qt ? (ne = r.onChooseRequired) == null || ne.call(r, {
        layer: A,
        actions: Le,
        actionsHost: z,
        layerIndex: e.layers.indexOf(A),
        choose: Qt
      }) : (ce = r.onPauseForText) == null || ce.call(r, { layer: A, actionsHost: z });
    } else
      (_e = r.onPauseForText) == null || _e.call(r, { layer: A, actionsHost: t });
  }
  function hn(A) {
    m !== "playing" || !l() || !Ti(A) || !g.has(A.layerId) || h.consume(A.layerId) && fe(A);
  }
  function tn(A) {
    if (!l()) return null;
    let z = null;
    for (const O of e.layers ?? [])
      !ms(O) || O.startMs > A || !h.isPending(O.layerId) || (!z || O.startMs < z.startMs) && (z = O);
    return z;
  }
  function Nn(A, z) {
    h.consume(A.layerId);
    const O = Math.min(z, A.endMs - 1);
    X = null, H(O, !0), f.seek(O), fe(A);
  }
  function Ht() {
    var ne;
    if (!R) return;
    const A = R;
    R = null, Re();
    const z = D.currentTimeMs, O = po(A, z, s, h.nextPauseFrom(z));
    X = null, O > z && (D.seek(O), H(O, !0), f.seek(O)), E("playing"), (ne = r.onResume) == null || ne.call(r), D.start(O);
  }
  function fr() {
    Wt(), Q = u.armGestureUnlock(() => {
      var A;
      if (Q = null, !U) {
        if (u.markAsEnabled(), D.isRunning) {
          const z = D.currentTimeMs;
          d.stopAll(), x = /* @__PURE__ */ new Set(), H(z, !0);
        } else if (m === "pausedByText" && te) {
          const z = te.fromMs;
          d.stopAll(), x = /* @__PURE__ */ new Set(), H(z, !0);
          let O = z;
          for (const ne of x) {
            const ce = e.audioTracks.find((_e) => _e.trackId === ne);
            ce && ce.startMs < O && (O = ce.startMs);
          }
          te.timeMs = O, ie.start(O);
        }
        (A = r.onAudioUnlocked) == null || A.call(r);
      }
    });
  }
  function Wt() {
    Q && (Q(), Q = null);
  }
  function Ai() {
    return $ || s <= 0 ? !1 : V.mode === Ft.Infinite ? !0 : V.mode === Ft.Count ? b < V.count : !1;
  }
  function Ei(A) {
    var ne, ce;
    const z = Math.max(0, s - 1), O = Math.min(Math.max(0, A), z);
    for (const _e of pf(e, x))
      d.stop(_e, !0), x.delete(_e);
    h.resetFrom(O), R = null, Re(), D.seek(O), X = O, H(O, !0), f.seek(O), (ne = r.onLoop) == null || ne.call(r, b), (ce = r.onStateChange) == null || ce.call(r, M());
  }
  function gn() {
    W !== null && (clearTimeout(W), W = null);
  }
  function Gr() {
    return !!L && !B && !c && !!r.onAutoContinue;
  }
  function Ri(A) {
    return A <= N || !Gr() || !$ && (V.mode === Ft.Infinite || V.mode === Ft.Count && b + 1 < V.count) ? A : N;
  }
  function pn() {
    if (L && Gr()) {
      Ii(L);
      return;
    }
    H(s, !1), Ln();
  }
  function Ii(A) {
    var _e;
    B = !0, $ = !0, D.stop(), Re(), R = null;
    const z = Math.max(0, s - 1);
    F(z, N), ee(z, !1), f.seek(N), X = null, E("awaitingHost");
    let O = !1;
    const ne = (Le) => {
      O || (O = !0, gn(), !(U || m !== "awaitingHost") && Ln(Le === !0));
    };
    W = setTimeout(() => {
      W = null, !O && m === "awaitingHost" && console.warn("[story-player] The host never answered the auto-continue; ending the story."), ne();
    }, fd), ((_e = r.onAutoContinue) == null ? void 0 : _e.call(r, {
      layer: A.layer,
      action: A.action,
      layerIndex: A.layerIndex,
      actionIndex: A.actionIndex,
      done: (Le) => ne(Le)
    })) === !1 && ne();
  }
  function Ln(A = !1) {
    var z;
    gn(), Wt(), D.stop(), Re(), A && d.handOver ? d.handOver() : d.stopAll(), A || (f.unmountAll(), g = /* @__PURE__ */ new Set()), x = /* @__PURE__ */ new Set(), R = null, E("completed"), (z = r.onComplete) == null || z.call(r);
  }
  function Bn(A) {
    var ne;
    if (U) return;
    const z = X === null ? 0 : A - X;
    if (X = A, z > 0 && f.advance(z), l()) {
      const ce = h.check(A);
      if (ce) {
        const _e = Math.min(A, ce.endMs - 1);
        H(_e, !0), f.seek(_e), fe(ce);
        return;
      }
    }
    if (A >= s) {
      if (b++, Ai()) {
        Ei(A - s);
        return;
      }
      pn();
      return;
    }
    const O = Ri(A);
    F(A, O === A ? void 0 : O), ee(A, !0), f.seek(O), (ne = r.onStateChange) == null || ne.call(r, M());
  }
  return {
    async load() {
      var z;
      if (U || S && T.length === 0) return;
      E("loading");
      const A = await ld(e, {
        decodeAudio: o ? () => Promise.resolve() : (O) => d.decode(O),
        resolveAssetUrl: i,
        onProgress: (O) => {
          var ne;
          return (ne = r.onPreloadProgress) == null ? void 0 : ne.call(r, O);
        }
      });
      T = A.failed, f.setPreloadedImages(A.images), A.failed.length > 0 && ((z = r.onError) == null || z.call(r, { kind: "asset", detail: A.failed })), S = !0, E("ready");
    },
    async play(A) {
      var ne;
      if (U || o || D.isRunning || m === "awaitingHost") return;
      if (s <= 0) {
        E("playing"), Ln();
        return;
      }
      e.audioTracks.length > 0 && (await u.ensureRunning() ? u.markAsEnabled() : ((ne = r.onNeedsUserGesture) == null || ne.call(r), fr())), S || await this.load();
      const O = A ?? D.currentTimeMs;
      if (h.resetFrom(O), R = null, Re(), b = 0, $ = !1, _ = !1, X = null, y(), E("playing"), H(O, !0), typeof requestAnimationFrame < "u" && requestAnimationFrame(() => {
        if (U) return;
        const ce = vn(t);
        ce.width > 0 && ce.height > 0 && (ze = ce.width, p = ce.height, C());
      }), j) {
        j = !1, _ = !1, d.stopAll(), x = /* @__PURE__ */ new Set(), E("suspended");
        return;
      }
      D.start(O);
    },
    stop() {
      gn(), Wt(), D.stop(), Re(), d.stopAll(), f.unmountAll(), g = /* @__PURE__ */ new Set(), x = /* @__PURE__ */ new Set(), R = null, _ = !1, j = !1, X = null, E("paused");
    },
    pause() {
      if (!U) {
        if (m !== "playing" && m !== "pausedByText") {
          (m === "idle" || m === "loading" || m === "ready") && (j = !0);
          return;
        }
        _ = m === "pausedByText", X = null, D.stop(), G(), d.stopAll(), x = /* @__PURE__ */ new Set(), E("suspended");
      }
    },
    resume() {
      if (U || o || (j = !1, m !== "suspended")) return;
      if (_) {
        _ = !1, E("pausedByText"), he(), te && !Q && ie.start(te.timeMs);
        return;
      }
      const A = D.currentTimeMs;
      X = null, E("playing"), H(A, !0), D.start(A);
    },
    setLoop(A, z) {
      V = ps(A, z, c), y();
    },
    setVolume(A) {
      var z;
      (z = d.setVolume) == null || z.call(d, A);
    },
    continueFromText() {
      var O;
      if (o || !R) return;
      const A = R.actions ?? [], z = ((O = R.text) == null ? void 0 : O.actionsType) ?? gt.ChooseOne;
      A.length > 0 && z === gt.ChooseOne || Ht();
    },
    advanceText() {
      if (U || o) return;
      const A = f.typingLayerIds().filter((z) => f.completeTyping(z));
      if (A.length > 0) {
        for (const z of A) {
          const O = P(z);
          O && hn(O);
        }
        return;
      }
      m === "pausedByText" && this.continueFromText();
    },
    skip() {
      if (U || o || m === "awaitingHost" || R && ms(R)) return;
      $ = !0;
      const A = D.currentTimeMs, z = tn(A);
      if (z) {
        Nn(z, A);
        return;
      }
      const O = bf(e, A);
      if (O !== null) {
        R = null, this.seek(O);
        const ne = tn(O);
        if (ne) {
          Nn(ne, O);
          return;
        }
        D.isRunning || (E("playing"), D.start(O));
        return;
      }
      pn();
    },
    seek(A) {
      var O;
      if (U || o || m === "awaitingHost") return;
      const z = D.currentTimeMs;
      Re(), D.seek(A), X = null, h.resetFrom(A), H(A, D.isRunning), f.seek(A), A < z && f.reseedParticles(), (O = r.onStateChange) == null || O.call(r, M());
    },
    freezeAt(A) {
      if (!o) throw new Error("freezeAt needs a player built with options.frozen");
      if (!S) throw new Error("freezeAt must be called after load()");
      if (U) throw new Error("freezeAt called on a destroyed player");
      const z = Number.isFinite(A) ? A : 0, O = Math.max(0, Math.min(s - 1, cd)), ne = s <= 0 ? 0 : Math.min(Math.max(z, 0), O);
      f.unmountAll(), g = /* @__PURE__ */ new Set(), x = /* @__PURE__ */ new Set(), f.setParticleRandom(To(a)), H(0, !1);
      const ce = Math.ceil(ne / $o);
      let _e = 0;
      for (let Le = 1; Le <= ce; Le++) {
        const mn = Le === ce ? ne : Le * $o;
        f.advance(mn - _e, !1), H(mn, !1), _e = mn;
      }
      return D.seek(ne), f.seek(ne), f.syncTyping(ne), f.paintParticles(), E("frozen"), {
        requestedMs: A,
        atMs: ne,
        clamped: ne !== z,
        steps: ce,
        durationMs: s,
        seed: a
      };
    },
    getState: M,
    destroy() {
      U || (U = !0, gn(), Wt(), Se && clearTimeout(Se), ke == null || ke.disconnect(), D.stop(), Re(), d.destroy(), f.destroy(), g = /* @__PURE__ */ new Set(), x = /* @__PURE__ */ new Set());
    }
  };
}
var hd = /* @__PURE__ */ He("<button>Continue</button>");
const gd = {
  hash: "svelte-z3y8ck",
  code: ".mb-continue.svelte-z3y8ck {position:absolute;bottom:-10px;right:-10px;padding:4px 12px;pointer-events:all;cursor:pointer;background:#4a7dbd;color:#fff;border:none;border-radius:6px;font-size:14px;box-shadow:0 2px 6px rgba(0, 0, 0, 0.4);}.mb-continue.svelte-z3y8ck:hover {filter:brightness(1.15);}.mb-continue.centered.svelte-z3y8ck {bottom:auto;right:auto;top:50%;left:50%;transform:translate(-50%, -50%);}"
};
function ll(e, t) {
  Ur(t, !0), Si(e, gd);
  let n = Z(t, "centered", 7, !1), r = Z(t, "onContinue", 7);
  const i = 10;
  let s = /* @__PURE__ */ Ee(void 0);
  function o() {
    if (n() || !v(s)) return;
    const d = v(s).closest(".mb-stage");
    if (!d) return;
    const f = d.getBoundingClientRect();
    if (f.width <= 0 || f.height <= 0) return;
    const h = d.offsetWidth > 0 ? f.width / d.offsetWidth : 1;
    if (!(h > 0)) return;
    v(s).style.bottom = `${-i}px`, v(s).style.right = `${-i}px`;
    const m = v(s).getBoundingClientRect(), g = Math.max(0, (m.bottom - f.bottom) / h), x = Math.max(0, (m.right - f.right) / h);
    g > 0 && (v(s).style.bottom = `${g - i}px`), x > 0 && (v(s).style.right = `${x - i}px`);
  }
  Da(() => {
    if (o(), n() || !v(s) || typeof ResizeObserver > "u") return;
    const d = v(s).closest(".mb-layer");
    if (!d) return;
    const f = new ResizeObserver(() => o());
    return f.observe(d), () => f.disconnect();
  });
  var a = {
    get centered() {
      return n();
    },
    set centered(d = !1) {
      n(d), q();
    },
    get onContinue() {
      return r();
    },
    set onContinue(d) {
      r(d), q();
    }
  }, c = hd();
  let u;
  return hs(c, (d) => ge(s, d), () => v(s)), Qe(() => u = Cr(c, 1, "mb-continue svelte-z3y8ck", null, u, { centered: n() })), xt("click", c, (d) => {
    d.stopPropagation(), r()();
  }), Pe(e, c), Hr(a);
}
Ps(["click"]);
Ci(ll, { centered: {}, onContinue: {} }, [], [], { mode: "open" });
const pd = { CharacterClass: 18 };
var md = /* @__PURE__ */ He('<img alt="" class="svelte-1t2ggfw"/>'), vd = /* @__PURE__ */ He('<button type="button"><!> <span class="class-name svelte-1t2ggfw"> </span></button>'), bd = /* @__PURE__ */ He('<dialog class="class-picker svelte-1t2ggfw"><h2 class="svelte-1t2ggfw"> </h2> <div class="classes svelte-1t2ggfw"></div> <p class="class-description svelte-1t2ggfw" aria-live="polite"><!></p> <button type="button" class="class-choose svelte-1t2ggfw"> </button></dialog>'), yd = /* @__PURE__ */ He('<img class="svelte-1t2ggfw"/>'), wd = /* @__PURE__ */ He('<div class="quantity svelte-1t2ggfw"> </div>'), xd = /* @__PURE__ */ He('<div><div class="square-img-container svelte-1t2ggfw"><div class="img-wrapper svelte-1t2ggfw"><!> <!></div></div> <div class="name svelte-1t2ggfw"> </div></div>'), _d = /* @__PURE__ */ He("<div></div>"), kd = /* @__PURE__ */ He('<div class="choice-root svelte-1t2ggfw"><!></div>');
const Md = {
  hash: "svelte-1t2ggfw",
  code: `.choice-root.svelte-1t2ggfw {display:contents;}

  /* Cards are half as big again as the inline ones (150px card, 70px picture). */.class-picker.svelte-1t2ggfw {box-sizing:border-box;width:min(94vw, 780px);max-height:94vh;overflow-y:auto;padding:24px;text-align:center;color:var(--panel-fg, #fff);background:var(--panel-bg, #172d31);border:var(--menu-border, solid 1px #f5f591);border-radius:var(--rad, 20px);box-shadow:0 8px 40px rgba(0, 0, 0, 0.6);}.class-picker.svelte-1t2ggfw::backdrop {background:rgba(0, 0, 0, 0.75);}.class-picker.svelte-1t2ggfw h2:where(.svelte-1t2ggfw) {margin:0 0 18px;font-size:1.5rem;}.classes.svelte-1t2ggfw {display:flex;justify-content:center;gap:12px;}.class-card.svelte-1t2ggfw {flex:1 1 0;min-width:0;max-width:225px;display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px 8px;font:inherit;color:inherit;background:transparent;border:solid 2px transparent;border-radius:var(--rad, 20px);cursor:pointer;}.class-card.svelte-1t2ggfw img:where(.svelte-1t2ggfw) {width:100%;height:clamp(90px, 28vh, 190px);object-fit:contain;}.class-name.svelte-1t2ggfw {font-size:1.2rem;font-weight:bold;}

  @media (hover: hover) {.class-card.svelte-1t2ggfw:not(:disabled):hover {background:rgba(255, 255, 255, 0.08);}
  }.class-card.selected.svelte-1t2ggfw {border:var(--btn-border, solid 2px #c75000);background:rgba(255, 255, 255, 0.12);}.class-card.svelte-1t2ggfw:focus-visible,
  .class-choose.svelte-1t2ggfw:focus-visible {outline:2px solid currentColor;outline-offset:2px;}

  /* Room for two lines, so the button does not jump when a description appears. */.class-description.svelte-1t2ggfw {min-height:3em;margin:16px auto;max-width:56ch;line-height:1.5;}.class-choose.svelte-1t2ggfw {min-width:200px;padding:12px 28px;font:inherit;font-size:1.1rem;color:var(--btn-fg, #fff);background:var(--btn-bg, #084e5a);border:var(--btn-border, solid 2px #c75000);border-radius:var(--rad, 20px);cursor:pointer;}.class-choose.svelte-1t2ggfw:disabled {opacity:0.45;cursor:default;}.choices.svelte-1t2ggfw {display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:10px;pointer-events:all;}.choice.svelte-1t2ggfw {max-width:150px;flex:0 1 auto;display:flex;flex-direction:column;align-items:center;pointer-events:all;background:transparent;border:none;color:inherit;}

  /*
   * Clickable cards look like the game's buttons at rest (touch has no hover, so the look alone must say
   * "button"), using the theme's --btn-border / --rad with fallbacks for a host that sets neither. The
   * background stays clear so two cards do not block out the portrait behind the dialog.
   */.choice.clickable.svelte-1t2ggfw {cursor:pointer;border:var(--btn-border, solid 2px #c75000);border-radius:var(--rad, 8px);padding:5px;transition:transform 120ms ease-out, background-color 120ms ease-out, opacity 120ms ease-out;}

  /* Mouse only: a touch screen would leave the last-tapped card stuck in its hover state. */
  @media (hover: hover) {.choices.svelte-1t2ggfw:not(.busy) .choice.clickable:where(.svelte-1t2ggfw):hover {background-color:var(--btn-hover-bg, rgba(255, 255, 255, 0.08));}
  }

  /* The press itself: the response a tap gets on touch. */.choices.svelte-1t2ggfw:not(.busy) .choice.clickable:where(.svelte-1t2ggfw):active {background-color:var(--btn-hover-bg, rgba(255, 255, 255, 0.08));}

  /* Size changes only for players who have not asked for reduced motion; the colour change is for everyone. */
  @media (prefers-reduced-motion: no-preference) {
    @media (hover: hover) {.choices.svelte-1t2ggfw:not(.busy) .choice.clickable:where(.svelte-1t2ggfw):hover {transform:scale(1.04);}
    }.choices.svelte-1t2ggfw:not(.busy) .choice.clickable:where(.svelte-1t2ggfw):active {transform:scale(0.97);}
  }.choice.clickable.svelte-1t2ggfw:focus-visible {outline:2px solid var(--btn-fg, #fff);outline-offset:2px;}

  /* While a pick saves, the chosen card stays lit and the rest step back. */.choices.busy.svelte-1t2ggfw .choice.clickable:where(.svelte-1t2ggfw) {cursor:default;}.choices.busy.svelte-1t2ggfw .choice.clickable:where(.svelte-1t2ggfw):not(.picked) {opacity:0.5;}.choices.busy.svelte-1t2ggfw .choice.picked:where(.svelte-1t2ggfw) {background-color:var(--btn-hover-bg, rgba(255, 255, 255, 0.08));}.choice.non-clickable.svelte-1t2ggfw {cursor:default;opacity:0.8;}

  /*
   * The picture fits inside the card (max 150px, less border and padding): a wide image such as a ticket
   * shrinks with object-fit: contain instead of spilling past the button's border. The container spans the
   * card so the wrapper and image percentages have a width to resolve against; the wrapper still hugs the
   * image so the quantity badge sits on the picture's corner.
   */.square-img-container.svelte-1t2ggfw {max-height:70px;width:100%;height:auto;display:flex;justify-content:center;}.img-wrapper.svelte-1t2ggfw {max-height:70px;height:70px;width:auto;max-width:100%;position:relative;}.img-wrapper.svelte-1t2ggfw img:where(.svelte-1t2ggfw) {height:70px;width:auto;max-width:100%;object-fit:contain;position:relative;top:0;left:0;}.quantity.svelte-1t2ggfw {position:absolute;top:0;right:0;background-color:rgba(0, 0, 0, 0.7);color:white;padding:2px 4px;font-size:0.75rem;font-weight:bold;border-radius:0 0 0 4px;line-height:1.2;z-index:1;}.name.svelte-1t2ggfw {text-align:center;width:100%;margin:5px;}`
};
function ys(e, t) {
  const n = Lc();
  Ur(t, !0), Si(e, Md);
  let r = Z(t, "actions", 7), i = Z(t, "catalog", 7), s = Z(t, "nodeCatalog", 7), o = Z(t, "fontColor", 7, "#fff"), a = Z(t, "clickable", 7, !0), c = Z(t, "allowClassPicker", 7, !1), u = Z(t, "heading", 7), d = Z(t, "onPick", 7), f = /* @__PURE__ */ Ee(!1), h = /* @__PURE__ */ Ee(null), m = /* @__PURE__ */ Ee(!1), g = /* @__PURE__ */ Ee(null);
  const x = /* @__PURE__ */ Ae(() => c() && !v(m) && r().length > 1 && r().every((N) => {
    var j, X;
    return Ir(N) === dn.Award && N.resourceLvlId != null && ((X = (j = i()) == null ? void 0 : j[N.resourceLvlId]) == null ? void 0 : X.rscType) === pd.CharacterClass;
  }));
  function R(N) {
    return N.showModal(), { destroy: () => N.close() };
  }
  function S(N) {
    var X, D, ie;
    const j = N == null ? void 0 : N.resourceLvlId;
    return ((ie = j != null ? (D = (X = i()) == null ? void 0 : X[j]) == null ? void 0 : D.description : void 0) == null ? void 0 : ie.trim()) ?? "";
  }
  function T(N) {
    v(g) == null || !r()[v(g)] || b(r()[v(g)], v(g), N);
  }
  function U(N) {
    var ie, re, ve, te, Se;
    const j = (ie = N.label) == null ? void 0 : ie.trim();
    if (j) return j;
    if (Q(N))
      return `Travel to ${((ve = (re = s()) == null ? void 0 : re[N.locationNodeId ?? -1]) == null ? void 0 : ve.name) ?? `Location ${N.locationNodeId}`}`;
    const X = N.resourceLvlId;
    return (X != null ? (Se = (te = i()) == null ? void 0 : te[X]) == null ? void 0 : Se.name : void 0) || `Item ${X}`;
  }
  function Q(N) {
    return Ir(N) === dn.Travel;
  }
  function V(N) {
    var X, D, ie, re;
    if (Q(N)) return (D = (X = s()) == null ? void 0 : X[N.locationNodeId ?? -1]) == null ? void 0 : D.imgPath;
    const j = N.resourceLvlId;
    return j != null ? (re = (ie = i()) == null ? void 0 : ie[j]) == null ? void 0 : re.imgPath : void 0;
  }
  async function b(N, j, X) {
    if (X.stopPropagation(), !(!a() || v(f))) {
      ge(f, !0), ge(h, j, !0);
      try {
        await d()(N, j) === !1 && $();
      } catch {
        $();
      }
    }
  }
  function $() {
    ge(f, !1), ge(h, null), v(x) && ge(m, !0);
  }
  function _(N, j, X) {
    X.key !== "Enter" && X.key !== " " || (X.preventDefault(), b(N, j, X));
  }
  var I = {
    get actions() {
      return r();
    },
    set actions(N) {
      r(N), q();
    },
    get catalog() {
      return i();
    },
    set catalog(N) {
      i(N), q();
    },
    get nodeCatalog() {
      return s();
    },
    set nodeCatalog(N) {
      s(N), q();
    },
    get fontColor() {
      return o();
    },
    set fontColor(N = "#fff") {
      o(N), q();
    },
    get clickable() {
      return a();
    },
    set clickable(N = !0) {
      a(N), q();
    },
    get allowClassPicker() {
      return c();
    },
    set allowClassPicker(N = !1) {
      c(N), q();
    },
    get heading() {
      return u();
    },
    set heading(N) {
      u(N), q();
    },
    get onPick() {
      return d();
    },
    set onPick(N) {
      d(N), q();
    }
  }, L = kd(), B = Be(L);
  {
    var W = (N) => {
      var j = bd(), X = Be(j), D = Be(X, !0);
      Ie(X);
      var ie = Je(X, 2);
      io(ie, 21, r, no, (p, C, M) => {
        var l = vd();
        let y;
        var E = Be(l);
        {
          var P = (fe) => {
            var he = md();
            Qe((Ne) => rn(he, "src", Ne), [() => V(v(C))]), Pe(fe, he);
          }, H = /* @__PURE__ */ Ae(() => V(v(C)));
          ot(E, (fe) => {
            v(H) && fe(P);
          });
        }
        var F = Je(E, 2), ee = Be(F, !0);
        Ie(F), Ie(l), Qe(
          (fe) => {
            y = Cr(l, 1, "class-card svelte-1t2ggfw", null, y, { selected: v(g) === M }), rn(l, "aria-pressed", v(g) === M), l.disabled = v(f), At(ee, fe);
          },
          [() => U(v(C))]
        ), xt("click", l, () => ge(g, M, !0)), Pe(p, l);
      }), Ie(ie);
      var re = Je(ie, 2), ve = Be(re);
      {
        var te = (p) => {
          var C = to("Select one to learn more about it.");
          Pe(p, C);
        }, Se = (p) => {
          var C = to();
          Qe((M) => At(C, M), [() => S(r()[v(g)])]), Pe(p, C);
        };
        ot(ve, (p) => {
          v(g) == null ? p(te) : p(Se, -1);
        });
      }
      Ie(re);
      var ke = Je(re, 2), ze = Be(ke);
      Ie(ke), Ie(j), Xc(j, (p) => R == null ? void 0 : R(p)), Qe(
        (p, C) => {
          rn(j, "aria-labelledby", n), rn(X, "id", n), At(D, p), ke.disabled = v(g) == null || v(f) || !a(), At(ze, `Choose${C ?? ""}`);
        },
        [
          () => {
            var p;
            return ((p = u()) == null ? void 0 : p.trim()) || "Choose your class";
          },
          () => v(g) == null ? "" : ` ${U(r()[v(g)])}`
        ]
      ), Na("cancel", j, (p) => p.preventDefault()), xt("click", j, (p) => p.stopPropagation()), xt("keydown", j, (p) => {
        p.key === "Escape" && p.preventDefault(), p.stopPropagation();
      }), xt("click", ke, T), Pe(N, j);
    }, J = (N) => {
      var j = _d();
      let X;
      io(j, 21, r, no, (D, ie, re) => {
        var ve = xd();
        let te;
        var Se = Be(ve), ke = Be(Se), ze = Be(ke);
        {
          var p = (F) => {
            var ee = yd();
            Qe(
              (fe, he) => {
                rn(ee, "src", fe), rn(ee, "alt", he);
              },
              [() => V(v(ie)), () => U(v(ie))]
            ), Pe(F, ee);
          }, C = /* @__PURE__ */ Ae(() => V(v(ie)));
          ot(ze, (F) => {
            v(C) && F(p);
          });
        }
        var M = Je(ze, 2);
        {
          var l = (F) => {
            var ee = wd(), fe = Be(ee);
            Ie(ee), Qe(() => At(fe, `x ${v(ie).amount ?? ""}`)), Pe(F, ee);
          }, y = /* @__PURE__ */ Ae(() => v(ie).amount > 1 && !Q(v(ie)));
          ot(M, (F) => {
            v(y) && F(l);
          });
        }
        Ie(ke), Ie(Se);
        var E = Je(Se, 2);
        let P;
        var H = Be(E, !0);
        Ie(E), Ie(ve), Qe(
          (F) => {
            te = Cr(ve, 1, "choice svelte-1t2ggfw", null, te, {
              clickable: a(),
              "non-clickable": !a(),
              picked: v(h) === re
            }), rn(ve, "role", a() ? "button" : "group"), rn(ve, "tabindex", a() ? 0 : void 0), P = ds(E, "", P, { color: o() }), At(H, F);
          },
          [() => U(v(ie))]
        ), xt("click", ve, (F) => void b(v(ie), re, F)), xt("keydown", ve, (F) => _(v(ie), re, F)), Pe(D, ve);
      }), Ie(j), Qe(() => X = Cr(j, 1, "choices svelte-1t2ggfw", null, X, { busy: v(f) })), Pe(N, j);
    };
    ot(B, (N) => {
      v(x) ? N(W) : N(J, -1);
    });
  }
  return Ie(L), Pe(e, L), Hr(I);
}
Ps(["click", "keydown"]);
Ci(
  ys,
  {
    actions: {},
    catalog: {},
    nodeCatalog: {},
    fontColor: {},
    clickable: {},
    allowClassPicker: {},
    heading: {},
    onPick: {}
  },
  [],
  [],
  { mode: "open" }
);
var Sd = /* @__PURE__ */ He('<div class="mb-progress-text svelte-1xprtbd"> </div>'), Cd = /* @__PURE__ */ He('<div class="mb-preloader svelte-1xprtbd"><div class="mb-spinner svelte-1xprtbd"></div> <!></div>'), Td = /* @__PURE__ */ He('<div class="mb-audio-hint svelte-1xprtbd">🔇 Tap for sound</div>'), Ad = /* @__PURE__ */ He('<div class="mb-gate svelte-1xprtbd"><button class="mb-btn mb-gate-btn svelte-1xprtbd" aria-label="Play story">&#9654; Play</button></div>'), Ed = /* @__PURE__ */ He('<div class="mb-gate svelte-1xprtbd"><button class="mb-btn mb-gate-btn svelte-1xprtbd" aria-label="Replay story">&#8635; Replay</button></div>'), Rd = /* @__PURE__ */ He('<div class="mb-error-banner svelte-1xprtbd"><span> </span> <button class="mb-btn small svelte-1xprtbd">Retry</button></div>'), Id = /* @__PURE__ */ He('<div class="mb-curr-time svelte-1xprtbd"> </div>'), Pd = /* @__PURE__ */ He('<button class="mb-skip mb-btn svelte-1xprtbd">skip</button>'), $d = /* @__PURE__ */ He('<div class="mb-timeline-player svelte-1xprtbd"><!> <!> <!> <!> <!> <div role="presentation"></div> <!> <!></div>');
const Od = {
  hash: "svelte-1xprtbd",
  code: `.mb-timeline-player.svelte-1xprtbd {position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%;overflow:hidden;}.mb-stage.svelte-1xprtbd {position:relative;
    /* Fill the host. Absolute-positioned layers do not give the stage intrinsic
       width — \`width: auto\` collapsed to 0 in-game, so anchors were skipped and
       layers sat at their static (flex-centered) position. */width:100%;height:100%;}.mb-stage.constrained.svelte-1xprtbd {width:auto;overflow:hidden;margin:auto;max-width:100%;max-height:100%;}

  /* A story with a \`background\` image layer: the stage stops clipping, so the background can reach
     the edge of the player container, and every other layer is cut at the stage edge by its own
     .mb-layer-clip box (the engine builds it). The clip box must not block layers below it, so the
     layer takes the click behaviour the stage would have given it from --mb-taps. */.mb-stage.constrained.open.svelte-1xprtbd {overflow:visible;min-width:0;min-height:0;}.mb-stage.svelte-1xprtbd .mb-layer-clip > .mb-layer {pointer-events:var(--mb-taps, none);}

  /* Engine-created layer DOM lives inside .mb-stage; style it from here.
     :global keeps these rules working in the custom-element (shadow DOM)
     build, where a page-level stylesheet could not reach. */.mb-stage.svelte-1xprtbd .mb-layer {position:absolute;}.mb-stage.svelte-1xprtbd .mb-layer img {object-fit:contain;display:block;}
  /* One canvas per particle layer, filling its layer box. \`pointer-events: none\` is also set
     inline by the driver; it is repeated here so a stage in blockTaps mode (where the stage itself
     is \`all\`) still cannot make the canvas the click target. */.mb-stage.svelte-1xprtbd .mb-particle-canvas {display:block;width:100%;height:100%;pointer-events:none;}.mb-stage.svelte-1xprtbd .mb-text-layer {position:relative;padding:16px;border-radius:8px;white-space:pre-line;word-wrap:break-word;pointer-events:all;}.mb-stage.svelte-1xprtbd .mb-text-measurer {visibility:hidden;white-space:pre-line;}.mb-stage.svelte-1xprtbd .mb-text {position:absolute;top:16px;left:16px;width:calc(100% - 32px);}.mb-stage.svelte-1xprtbd .mb-layer-actions {pointer-events:all;}.mb-skip.svelte-1xprtbd {position:absolute;top:calc(7px + env(safe-area-inset-top, 0px));left:7px;padding:5px 10px;font-size:12px;z-index:10000;}.mb-curr-time.svelte-1xprtbd {position:absolute;top:calc(7px + env(safe-area-inset-top, 0px));right:7px;color:white;font-size:12px;z-index:10000;background-color:rgba(0, 0, 0, 0.6);padding:4px;border-radius:6px;pointer-events:none;}.mb-btn.svelte-1xprtbd {pointer-events:all;cursor:pointer;background:#4a7dbd;color:#fff;border:none;border-radius:6px;padding:8px 20px;font-size:16px;}.mb-btn.svelte-1xprtbd:hover {filter:brightness(1.15);}.mb-btn.small.svelte-1xprtbd {padding:3px 10px;font-size:12px;}.mb-preloader.svelte-1xprtbd {position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background-color:rgba(0, 0, 0, 0.6);z-index:999;gap:16px;}.mb-audio-hint.svelte-1xprtbd {position:absolute;top:calc(7px + env(safe-area-inset-top, 0px));left:50%;transform:translateX(-50%);z-index:10000;padding:4px 10px;font-size:12px;color:#fff;background-color:rgba(0, 0, 0, 0.6);border-radius:6px;
    /* Never swallow the very gesture that fixes it. */pointer-events:none;}

  /* Centered gate/replay button (play-gate embeds). The container is transparent to clicks so it
     never blocks the stage behind it — only the button is a target. */.mb-gate.svelte-1xprtbd {position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:1000;pointer-events:none;}.mb-gate-btn.svelte-1xprtbd {padding:14px 36px;font-size:20px;border-radius:999px;box-shadow:0 4px 18px rgba(0, 0, 0, 0.45);}.mb-progress-text.svelte-1xprtbd {color:white;}.mb-spinner.svelte-1xprtbd {width:36px;height:36px;border:4px solid rgba(255, 255, 255, 0.25);border-top-color:#fff;border-radius:50%;
    animation: svelte-1xprtbd-mb-spin 0.9s linear infinite;}
  @keyframes svelte-1xprtbd-mb-spin {
    to {
      transform: rotate(360deg);
    }
  }.mb-error-banner.svelte-1xprtbd {position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:998;background-color:rgba(0, 0, 0, 0.7);color:white;padding:8px 16px;border-radius:4px;display:flex;align-items:center;gap:16px;pointer-events:all;}`
};
function cl(e, t) {
  Ur(t, !0), Si(e, Od);
  const n = 5e3, r = 250, i = 150;
  let s = Z(t, "sequence", 7), o = Z(t, "meta", 23, () => ({})), a = Z(t, "autoPlay", 7, !0), c = Z(t, "previewMode", 7, !1), u = Z(t, "charsPerSec", 7), d = Z(t, "resolveAssetUrl", 7), f = Z(t, "paused", 7, !1), h = Z(t, "volume", 7, 1), m = Z(t, "deviceTier", 7), g = Z(t, "showSkip", 7), x = Z(t, "playGate", 7), R = Z(t, "onComplete", 7), S = Z(t, "onStart", 7), T = Z(t, "onSkip", 7), U = Z(t, "onChoose", 7), Q = Z(t, "onAutoContinue", 7), V = Z(t, "actionCatalog", 7), b = Z(t, "nodeCatalog", 7), $ = Z(t, "scheduleFrame", 7), _ = Z(t, "cancelFrame", 7), I = Z(t, "reducedMotion", 7), L = Z(t, "screenWidth", 7), B = Z(t, "screenHeight", 7), W = Z(t, "freezeAtMs", 7), J = Z(t, "seed", 7), N = Z(t, "onFrameRendering", 7), j = Z(t, "onFrameReady", 7), X = Z(t, "onFrameError", 7);
  const D = /* @__PURE__ */ Ae(() => W() !== void 0);
  function ie() {
    return I() !== void 0 ? I() : v(D) ? !1 : typeof matchMedia == "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  let re, ve, te = /* @__PURE__ */ Ee(void 0), Se = /* @__PURE__ */ Ee(Rt({
    status: "idle",
    currentTimeMs: 0,
    durationMs: 0,
    activeLayerIds: /* @__PURE__ */ new Set(),
    activeTrackIds: /* @__PURE__ */ new Set(),
    playsCompleted: 0
  })), ke = /* @__PURE__ */ Ee(Rt({ loaded: 0, total: 0, failed: [] })), ze = /* @__PURE__ */ Ee(!1), p = /* @__PURE__ */ Ee(!1), C = /* @__PURE__ */ Ee(!1), M = /* @__PURE__ */ Ee(Rt([])), l = /* @__PURE__ */ Ee(null), y = !1;
  const E = il(), P = /* @__PURE__ */ Ae(() => v(Se).status === "loading"), H = /* @__PURE__ */ Ae(() => v(Se).status === "pausedByText"), F = /* @__PURE__ */ Ae(() => Math.max(0, v(Se).durationMs - v(Se).currentTimeMs) / 1e3), ee = /* @__PURE__ */ Ae(() => ff(o(), c(), g())), fe = /* @__PURE__ */ Ae(() => !v(H) && v(Se).status !== "awaitingHost" && v(ee).showSkip), he = /* @__PURE__ */ Ae(() => v(ee).showTime), Ne = /* @__PURE__ */ Ae(() => v(ke).total === 0 ? 0 : Math.round(v(ke).loaded / v(ke).total * 100));
  let xe = null, Re = null, G = /* @__PURE__ */ Ee(!1), je = !1, Te = /* @__PURE__ */ Ee(Rt({
    actions: [],
    catalog: void 0,
    nodeCatalog: void 0,
    fontColor: void 0,
    clickable: !1,
    allowClassPicker: !1,
    heading: void 0,
    onPick: (k, Y) => {
    }
  }));
  function Qt(k) {
    return V() == null ? k : k.filter((Y) => Ir(Y) === dn.Travel || Y.resourceLvlId != null && V()[Y.resourceLvlId] != null);
  }
  on(() => {
    v(Te).catalog = V(), v(Te).nodeCatalog = b();
  });
  function lt() {
    xe && (fs(xe), xe = null), Re && (fs(Re), Re = null), ge(G, !1);
  }
  function Ut(k, Y, K) {
    var Ce, Oe;
    const ye = !!((Oe = (Ce = k.text) == null ? void 0 : Ce.content) != null && Oe.trim());
    Re = Sr(ll, {
      target: Y,
      props: {
        centered: K ?? !ye,
        onContinue: () => {
          var qe;
          return (qe = v(te)) == null ? void 0 : qe.continueFromText();
        }
      }
    });
  }
  function en(k, Y, K) {
    var Ce, Oe, qe;
    lt();
    const ye = Qt(Y);
    ye.length > 0 && (v(Te).actions = ye, v(Te).catalog = V(), v(Te).nodeCatalog = b(), v(Te).fontColor = (Ce = k.text) == null ? void 0 : Ce.fontCol, v(Te).clickable = !1, v(Te).allowClassPicker = !1, v(Te).onPick = () => {
    }, xe = Sr(ys, { target: K, props: v(Te) })), Ut(k, K, !((qe = (Oe = k.text) == null ? void 0 : Oe.content) != null && qe.trim()) && ye.length === 0);
  }
  function hn(k, Y, K, ye, Ce) {
    var qe, ct;
    lt();
    const Oe = Qt(Y);
    if (Oe.length === 0) {
      Ut(k, K);
      return;
    }
    ge(G, !0), v(Te).actions = Oe, v(Te).catalog = V(), v(Te).nodeCatalog = b(), v(Te).fontColor = (qe = k.text) == null ? void 0 : qe.fontCol, v(Te).clickable = !je, v(Te).allowClassPicker = !c() && W() == null, v(Te).heading = (ct = k.text) == null ? void 0 : ct.content, v(Te).onPick = async (Xr, wl) => {
      var Gs;
      if (je) return !1;
      const Pi = Oe[wl] ?? Xr;
      je = !0, v(Te).clickable = !1;
      let $i = !1;
      try {
        $i = await ((Gs = U()) == null ? void 0 : Gs(Pi, { layerIndex: Ce, actionIndex: Y.indexOf(Pi) })) ?? !0;
      } finally {
        $i || (je = !1, v(Te).clickable = !0);
      }
      return $i ? (ye(Pi), !0) : !1;
    }, xe = Sr(ys, { target: K, props: v(Te) });
  }
  function tn(k) {
    var K, ye;
    if (v(H)) {
      if (v(G)) return;
      (K = v(te)) == null || K.continueFromText();
      return;
    }
    const Y = k.target;
    Y instanceof Element && Y.closest(".mb-text-layer") && ((ye = v(te)) == null || ye.advanceText());
  }
  function Nn(k) {
    var Y;
    !v(H) || v(G) || k.key !== "Enter" && k.key !== " " || (k.preventDefault(), (Y = v(te)) == null || Y.continueFromText());
  }
  function Ht() {
    var k, Y;
    (k = v(te)) == null || k.skip(), (Y = T()) == null || Y();
  }
  async function fr() {
    var k, Y;
    if (x() && s().audioTracks.length > 0 && !await E.ensureRunning()) {
      ge(p, !0);
      return;
    }
    await ((k = v(te)) == null ? void 0 : k.load()), await ((Y = v(te)) == null ? void 0 : Y.play(0));
  }
  async function Wt() {
    var k, Y;
    v(p) && (ge(p, !1), E.unlockWithSilentBuffer(), await E.resumeContext(), await ((k = v(te)) == null ? void 0 : k.load()), await ((Y = v(te)) == null ? void 0 : Y.play(0)));
  }
  function Ai() {
    var k;
    ge(C, !1), (k = v(te)) == null || k.play(0);
  }
  async function Ei() {
    var k;
    ge(M, [], !0), await ((k = v(te)) == null ? void 0 : k.load());
  }
  const gn = /* @__PURE__ */ Ae(() => lo(o().storyAspectRatio, null, null) !== null), Gr = /* @__PURE__ */ Ae(() => s().layers.some(pi)), Ri = /* @__PURE__ */ Ae(() => o().addBg && typeof o().overlayBg == "string" && o().overlayBg.trim() !== "" ? o().overlayBg : void 0);
  function pn() {
    const k = lo(o().storyAspectRatio, L(), B(), lf(o()));
    ge(l, cf(k, (re == null ? void 0 : re.clientWidth) ?? 0, (re == null ? void 0 : re.clientHeight) ?? 0), !0);
  }
  on(() => {
    o().storyAspectRatio, o().stageFit, o().sceneAnchored, o().layer, L(), B(), pn();
  }), on(() => {
    var k;
    (k = v(te)) == null || k.setLoop(v(ee).loopMode, v(ee).loopCount);
  }), on(() => {
    var k;
    (k = v(te)) == null || k.setVolume(h());
  }), on(() => {
    v(te) && (f() ? v(te).pause() : v(te).resume());
  });
  async function Ii() {
    var qe;
    const k = [], Y = Array.from(ve.querySelectorAll("img")), K = Promise.allSettled([
      ...Y.map(async (ct) => {
        if (ct.complete || await new Promise((Xr) => {
          ct.addEventListener("load", () => Xr(), { once: !0 }), ct.addEventListener("error", () => Xr(), { once: !0 });
        }), !(ct.complete && ct.naturalWidth > 0)) {
          k.push(ct.currentSrc || ct.src);
          return;
        }
        await Ln(ct);
      }),
      Promise.resolve(typeof document < "u" ? (qe = document.fonts) == null ? void 0 : qe.ready : void 0)
    ]);
    let ye;
    const Ce = new Promise((ct) => {
      ye = setTimeout(() => ct("timeout"), n);
    }), Oe = await Promise.race([K.then(() => "done"), Ce]);
    return clearTimeout(ye), { failed: k, timedOut: Oe === "timeout" };
  }
  async function Ln(k) {
    if (typeof k.decode != "function") return;
    let Y;
    const K = new Promise((ye) => {
      Y = setTimeout(ye, r);
    });
    try {
      await Promise.race([k.decode().catch(() => {
      }), K]);
    } finally {
      clearTimeout(Y);
    }
  }
  let Bn = 0, A = !1, z = "", O, ne = !1;
  async function ce() {
    var Y, K, ye;
    if (!v(te) || W() === void 0) return;
    const k = ++Bn;
    z = `${re.clientWidth}x${re.clientHeight}`, (Y = N()) == null || Y();
    try {
      if (A || (await v(te).load(), A = !0), await $c(), ne || k !== Bn) return;
      const Ce = v(te).freezeAt(W()), { failed: Oe, timedOut: qe } = await Ii();
      if (ne || k !== Bn) return;
      (K = j()) == null || K({
        ...Ce,
        failedAssets: [.../* @__PURE__ */ new Set([...Le, ...Oe])],
        timedOut: qe
      });
    } catch (Ce) {
      if (ne || k !== Bn) return;
      (ye = X()) == null || ye(Ce instanceof Error ? Ce.message : String(Ce));
    }
  }
  function _e() {
    pn(), `${re.clientWidth}x${re.clientHeight}` !== z && (clearTimeout(O), O = setTimeout(() => void ce(), i));
  }
  let Le = [];
  Da(() => {
    pn();
    const k = typeof ResizeObserver < "u" ? new ResizeObserver(() => v(D) ? _e() : pn()) : null;
    k == null || k.observe(re), v(D) || $u(m());
    const Y = {
      raf: (K) => $() ? $()(K) : requestAnimationFrame(K),
      caf: (K) => _() ? _()(K) : cancelAnimationFrame(K)
    };
    return ge(
      te,
      dd(s(), ve, {
        // A background covers the visible scene (the container), or the stage when the story has a
        // frame of its own. Read at every layout: `meta` can arrive after mount.
        coverElement: () => v(gn) ? ve : re,
        charsPerSec: u(),
        previewMode: c(),
        resolveAssetUrl: d(),
        loopMode: v(ee).loopMode,
        loopCount: v(ee).loopCount,
        clock: Y,
        reducedMotion: ie(),
        volume: h(),
        frozen: v(D) ? { seed: J() ?? 1, deviceTier: m() ?? "desktop" } : void 0,
        // A declared cut-scene's effects outrank an ambient's when the budget cannot fit both.
        particlePriority: v(ee).declaredCutScene ? 1 : 0,
        events: {
          onStateChange: (K) => {
            var ye;
            ge(Se, K, !0), K.status === "playing" ? ge(C, !1) : x() && K.status === "completed" && ge(C, !0), !y && K.status === "playing" && (y = !0, (ye = S()) == null || ye());
          },
          onPreloadProgress: (K) => ge(ke, K, !0),
          // Playback is already running silently; the engine arms its own gesture listener, so the
          // hint clears itself on the same click that brings the sound in.
          onNeedsUserGesture: () => ge(ze, !0),
          onAudioUnlocked: () => ge(ze, !1),
          onPauseForText: ({ layer: K, actionsHost: ye }) => {
            var Oe;
            je = !1;
            const Ce = ((Oe = K.text) == null ? void 0 : Oe.actionsType) === gt.AutoContinue ? [] : K.actions ?? [];
            Ce.length > 0 ? en(K, Ce, ye) : (lt(), Ut(K, ye));
          },
          onChooseRequired: ({ layer: K, actions: ye, actionsHost: Ce, choose: Oe, layerIndex: qe }) => {
            hn(K, ye, Ce, Oe, qe);
          },
          onAutoContinue: ({ action: K, layerIndex: ye, actionIndex: Ce, done: Oe }) => Q() ? Q()({ action: K, layerIndex: ye, actionIndex: Ce, done: Oe }) : !1,
          onResume: () => {
            je = !1, lt();
          },
          onComplete: () => {
            var K;
            je = !1, lt(), (K = R()) == null || K();
          },
          onError: (K) => {
            K.kind === "asset" && (ge(M, K.detail, !0), Le = v(M));
          }
        }
      }),
      !0
    ), v(D) ? ce() : a() && fr(), () => {
      var K;
      ne = !0, clearTimeout(O), k == null || k.disconnect(), lt(), (K = v(te)) == null || K.destroy();
    };
  });
  var mn = {
    get sequence() {
      return s();
    },
    set sequence(k) {
      s(k), q();
    },
    get meta() {
      return o();
    },
    set meta(k = {}) {
      o(k), q();
    },
    get autoPlay() {
      return a();
    },
    set autoPlay(k = !0) {
      a(k), q();
    },
    get previewMode() {
      return c();
    },
    set previewMode(k = !1) {
      c(k), q();
    },
    get charsPerSec() {
      return u();
    },
    set charsPerSec(k) {
      u(k), q();
    },
    get resolveAssetUrl() {
      return d();
    },
    set resolveAssetUrl(k) {
      d(k), q();
    },
    get paused() {
      return f();
    },
    set paused(k = !1) {
      f(k), q();
    },
    get volume() {
      return h();
    },
    set volume(k = 1) {
      h(k), q();
    },
    get deviceTier() {
      return m();
    },
    set deviceTier(k) {
      m(k), q();
    },
    get showSkip() {
      return g();
    },
    set showSkip(k) {
      g(k), q();
    },
    get playGate() {
      return x();
    },
    set playGate(k) {
      x(k), q();
    },
    get onComplete() {
      return R();
    },
    set onComplete(k) {
      R(k), q();
    },
    get onStart() {
      return S();
    },
    set onStart(k) {
      S(k), q();
    },
    get onSkip() {
      return T();
    },
    set onSkip(k) {
      T(k), q();
    },
    get onChoose() {
      return U();
    },
    set onChoose(k) {
      U(k), q();
    },
    get onAutoContinue() {
      return Q();
    },
    set onAutoContinue(k) {
      Q(k), q();
    },
    get actionCatalog() {
      return V();
    },
    set actionCatalog(k) {
      V(k), q();
    },
    get nodeCatalog() {
      return b();
    },
    set nodeCatalog(k) {
      b(k), q();
    },
    get scheduleFrame() {
      return $();
    },
    set scheduleFrame(k) {
      $(k), q();
    },
    get cancelFrame() {
      return _();
    },
    set cancelFrame(k) {
      _(k), q();
    },
    get reducedMotion() {
      return I();
    },
    set reducedMotion(k) {
      I(k), q();
    },
    get screenWidth() {
      return L();
    },
    set screenWidth(k) {
      L(k), q();
    },
    get screenHeight() {
      return B();
    },
    set screenHeight(k) {
      B(k), q();
    },
    get freezeAtMs() {
      return W();
    },
    set freezeAtMs(k) {
      W(k), q();
    },
    get seed() {
      return J();
    },
    set seed(k) {
      J(k), q();
    },
    get onFrameRendering() {
      return N();
    },
    set onFrameRendering(k) {
      N(k), q();
    },
    get onFrameReady() {
      return j();
    },
    set onFrameReady(k) {
      j(k), q();
    },
    get onFrameError() {
      return X();
    },
    set onFrameError(k) {
      X(k), q();
    }
  }, ur = $d();
  Na("keydown", ss, Nn);
  let Ns;
  var Ls = Be(ur);
  {
    var dl = (k) => {
      var Y = Cd(), K = Je(Be(Y), 2);
      {
        var ye = (Ce) => {
          var Oe = Sd(), qe = Be(Oe);
          Ie(Oe), Qe(() => At(qe, `Loading assets: ${v(ke).loaded ?? ""}/${v(ke).total ?? ""} (${v(Ne) ?? ""}%)`)), Pe(Ce, Oe);
        };
        ot(K, (Ce) => {
          v(ke).total > 0 && Ce(ye);
        });
      }
      Ie(Y), Pe(k, Y);
    };
    ot(Ls, (k) => {
      v(P) && !v(D) && k(dl);
    });
  }
  var Bs = Je(Ls, 2);
  {
    var hl = (k) => {
      var Y = Td();
      Pe(k, Y);
    };
    ot(Bs, (k) => {
      v(ze) && !v(D) && k(hl);
    });
  }
  var Ds = Je(Bs, 2);
  {
    var gl = (k) => {
      var Y = Ad(), K = Be(Y);
      Ie(Y), xt("click", K, Wt), Pe(k, Y);
    };
    ot(Ds, (k) => {
      v(p) && !v(D) && k(gl);
    });
  }
  var Us = Je(Ds, 2);
  {
    var pl = (k) => {
      var Y = Ed(), K = Be(Y);
      Ie(Y), xt("click", K, Ai), Pe(k, Y);
    };
    ot(Us, (k) => {
      v(C) && !v(D) && k(pl);
    });
  }
  var Hs = Je(Us, 2);
  {
    var ml = (k) => {
      var Y = Rd(), K = Be(Y), ye = Be(K);
      Ie(K);
      var Ce = Je(K, 2);
      Ie(Y), Qe(() => At(ye, `⚠ Some assets failed to load (${v(M).length ?? ""}).`)), xt("click", Ce, Ei), Pe(k, Y);
    };
    ot(Hs, (k) => {
      v(M).length > 0 && !v(P) && !v(D) && k(ml);
    });
  }
  var dr = Je(Hs, 2);
  let Ws, Vs;
  hs(dr, (k) => ve = k, () => ve);
  var js = Je(dr, 2);
  {
    var vl = (k) => {
      var Y = Id(), K = Be(Y);
      Ie(Y), Qe((ye) => At(K, `${ye ?? ""}s left`), [() => v(F).toFixed(1)]), Pe(k, Y);
    };
    ot(js, (k) => {
      v(he) && !v(D) && v(Se).durationMs > 0 && k(vl);
    });
  }
  var bl = Je(js, 2);
  {
    var yl = (k) => {
      var Y = Pd();
      xt("click", Y, Ht), Pe(k, Y);
    };
    ot(bl, (k) => {
      v(fe) && !v(D) && k(yl);
    });
  }
  return Ie(ur), hs(ur, (k) => re = k, () => re), Qe(() => {
    Ns = ds(ur, "", Ns, {
      "background-color": v(Ri),
      "pointer-events": v(ee).blockTaps ? "all" : void 0
    }), Ws = Cr(dr, 1, "mb-stage svelte-1xprtbd", null, Ws, {
      constrained: v(l) != null && v(l) > 0,
      open: v(Gr) && !v(gn)
    }), Vs = ds(dr, "", Vs, {
      "aspect-ratio": v(l) != null && v(l) > 0 ? v(l) : void 0,
      "pointer-events": v(ee).blockTaps ? "all" : "none",
      "--mb-taps": v(ee).blockTaps ? "all" : "none"
    });
  }), xt("click", dr, tn), Pe(e, ur), Hr(mn);
}
Ps(["click"]);
Ci(
  cl,
  {
    sequence: {},
    meta: {},
    autoPlay: {},
    previewMode: {},
    charsPerSec: {},
    resolveAssetUrl: {},
    paused: {},
    volume: {},
    deviceTier: {},
    showSkip: {},
    playGate: {},
    onComplete: {},
    onStart: {},
    onSkip: {},
    onChoose: {},
    onAutoContinue: {},
    actionCatalog: {},
    nodeCatalog: {},
    scheduleFrame: {},
    cancelFrame: {},
    reducedMotion: {},
    screenWidth: {},
    screenHeight: {},
    freezeAtMs: {},
    seed: {},
    onFrameRendering: {},
    onFrameReady: {},
    onFrameError: {}
  },
  [],
  [],
  { mode: "open" }
);
const Gn = {}, Oo = "https://localhost:7182/api";
function Fd(e = typeof location < "u" ? location.hostname : "", t = Gn == null ? void 0 : Gn.VITE_API_BASE, n = !0) {
  return t !== void 0 ? t : e === "localhost" || e === "127.0.0.1" ? Oo : n ? "https://api.multibit.games/api" : Oo;
}
const fl = Fd(), zd = "https://localhost:7152", Fo = (Gn == null ? void 0 : Gn.VITE_AGENT_PREVIEW_ORIGIN) ?? "https://agent.multibit.games", Nd = Fo ? Fo.replace(/\/+$/, "") : void 0;
function Ld(e = typeof location < "u" ? location.hostname : "") {
  return e === "localhost" || e === "127.0.0.1" ? zd : Nd;
}
function ul(e) {
  const n = (e == null ? void 0 : e.trim().replace(/\/+$/, "")) || fl;
  return (r) => r.includes("digitaloceanspaces.com") || r.includes("workshopfoundry.com") ? `${n}/proxy/proxy-asset?url=${encodeURIComponent(r)}` : r;
}
ul();
const Bd = "bizsim-token";
function Dd() {
  try {
    return localStorage.getItem(Bd);
  } catch {
    return null;
  }
}
class Ud extends Error {
  constructor(t) {
    super(
      (t == null ? void 0 : t.trim()) || "Unauthorized — token missing, invalid, expired, or for a different game"
    ), this.name = "UnauthorizedError";
  }
}
class Hd extends Error {
  constructor(t) {
    super(
      `Resource ${t} does not contain a v1 story sequence. This player supports v1 (Web Animation API) sequences only.`
    ), this.name = "NotV1SequenceError";
  }
}
function Wd(e, t, n) {
  const r = (n ?? "").trim();
  return t === 401 || t === 403 || /not authorized/i.test(r) ? new Ud(
    r || "Unauthorized — token missing, invalid, expired, or for a different game"
  ) : /no story found/i.test(r) ? new Error(
    `${r} Migrate it by opening and saving the resource in the admin editor.`
  ) : new Error(
    r || `No story found for resource ${e} (status ${t}). Migrate it by opening and saving the resource in the admin editor.`
  );
}
async function Vd(e, t, n, r = fetch) {
  const i = await r(`${e}/stories/forResource/${t}`, {
    headers: { Authorization: `Bearer ${n}` }
  });
  return zs(t, i);
}
async function jd(e, t, n, r = fetch) {
  const i = await r(
    `${e}/stories/publicForResource/${t}/${n}`
  );
  return zs(n, i);
}
const Gd = /^[A-Za-z0-9_-]{16,512}$/;
async function Xd(e, t, n, r = fetch) {
  if (!Gd.test(t)) throw new Error("Invalid preview token");
  let i;
  try {
    const s = await r(`${e}/api/storyPreview/${t}`);
    i = await zs(n, s);
  } catch (s) {
    throw s instanceof Error && s.message.includes(t) && (s.message = s.message.split(t).join("[token]")), s;
  }
  if (i.resourceId !== n) throw new Error("Preview is for a different story");
  return i;
}
async function zs(e, t) {
  const n = await Yd(t) ?? {};
  if (!t.ok)
    throw Wd(e, t.status, n.message);
  const r = n.data;
  if (!r)
    throw new Error(`Resource ${e}: response had no story data`);
  let i;
  try {
    i = JSON.parse(r.doc || "");
  } catch {
    throw new Error(`Resource ${e}: story doc is empty or not valid JSON`);
  }
  if (!Ha(i))
    throw new Hd(e);
  return i.layers ?? (i.layers = []), i.audioTracks ?? (i.audioTracks = []), i.assets ?? (i.assets = {}), {
    resourceId: r.resourceId,
    name: r.resourceName ?? `Resource ${e}`,
    sequence: i,
    meta: qd(r),
    storyMaxWidth: r.storyMaxWidth
  };
}
function qd(e) {
  const t = {};
  return e.storyAspectRatio != null && (t.storyAspectRatio = e.storyAspectRatio), e.blockTaps != null && (t.blockTaps = e.blockTaps), e.hSkip && (t.hSkip = 1), e.hTime && (t.hTime = 1), e.layer != null && (t.layer = e.layer), e.sceneAnchored != null && (t.sceneAnchored = e.sceneAnchored), e.loopMode != null && (t.loopMode = e.loopMode), e.loopCount != null && (t.loopCount = e.loopCount), e.exclusive != null && (t.exclusive = e.exclusive), e.addBg != null && (t.addBg = e.addBg), e.overlayBg != null && (t.overlayBg = e.overlayBg), e.stageFit != null && (t.stageFit = e.stageFit), t;
}
async function Yd(e) {
  try {
    return await e.json();
  } catch {
    return null;
  }
}
const Kd = "Story previews are not configured in this build.";
function Zd(e) {
  return e.sequence ? "sequence" : e.previewToken ? "preview" : Number(e.gameConfigId) ? "public" : "token";
}
function Jd(e) {
  return {
    previewOrigin: () => Ld(),
    getStoredToken: e,
    getPreviewStoryResource: Xd,
    getPublicStoryResource: jd,
    getStoryResource: Vd
  };
}
async function Qd(e, t) {
  switch (Zd(e)) {
    case "preview": {
      const n = t.previewOrigin();
      if (!n) throw new Error(Kd);
      return t.getPreviewStoryResource(n, e.previewToken, e.resourceId);
    }
    case "public":
      return t.getPublicStoryResource(e.apiBase, Number(e.gameConfigId), e.resourceId);
    default: {
      const n = e.token ?? t.getStoredToken();
      if (!n)
        throw new Error('No auth token: set the token attribute or localStorage["bizsim-token"]');
      return t.getStoryResource(e.apiBase, e.resourceId, n);
    }
  }
}
const eh = 1, zo = 4294967295, th = /^\d+$/;
function No(e) {
  if (typeof e == "number") return Number.isInteger(e) && e >= 0 ? e : null;
  if (typeof e != "string" || !th.test(e)) return null;
  const t = Number(e);
  return Number.isSafeInteger(t) ? t : null;
}
function nh(e, t) {
  if (e == null) return { frozen: !1 };
  const n = No(e);
  if (n === null)
    return { error: `freeze-at-ms must be a non-negative integer number of milliseconds, got ${JSON.stringify(e)}` };
  if (t == null) return { frozen: !0, atMs: n, seed: eh };
  const r = No(t);
  return r === null || r < 1 || r > zo ? { error: `seed must be an integer from 1 to ${zo}, got ${JSON.stringify(t)}` } : { frozen: !0, atMs: n, seed: r };
}
function rh(e, t) {
  let n = !1;
  const r = (s) => {
    n || (n = !0, t.done(s));
  }, i = new CustomEvent("mb-auto-continue", {
    detail: { action: t.action, layerIndex: t.layerIndex, actionIndex: t.actionIndex, complete: r },
    cancelable: !0,
    bubbles: !0,
    composed: !0
  });
  return e.dispatchEvent(i), i.defaultPrevented;
}
var Lo = /* @__PURE__ */ He('<div class="ce-error svelte-d92i07"> </div>'), ih = /* @__PURE__ */ He('<div class="ce-host svelte-d92i07"><!></div>');
const sh = {
  hash: "svelte-d92i07",
  code: `
  /* Transparent by default so in-game narrator pop-ups show the live scene
     behind (Edit Mode ADR-32 — a different log from Story FX's). Standalone App.svelte still paints
     a page-level black backdrop. A story's authored backdrop (addBg + overlayBg, e.g. an opaque cut
     scene) is painted by TimelinePlayer on its own container (story types ADR-78), not here. */:host {display:block;width:100%;height:100%;background:transparent;}.ce-host.svelte-d92i07 {width:100%;height:100%;}.ce-error.svelte-d92i07 {color:#ff8a80;font-family:system-ui, sans-serif;padding:16px;}`
};
function oh(e, t) {
  Ur(t, !0), Si(e, sh);
  let n = Z(t, "resourceId", 7), r = Z(t, "apiBase", 7), i = Z(t, "token", 7), s = Z(t, "gameConfigId", 7), o = Z(t, "previewToken", 7), a = Z(t, "showSkip", 7), c = Z(t, "playGate", 7), u = Z(t, "autoplay", 7, !0), d = Z(t, "previewMode", 7, !1), f = Z(t, "paused", 7, !1), h = Z(t, "volume", 7), m = Z(t, "deviceTier", 7), g = Z(t, "screenWidth", 7), x = Z(t, "screenHeight", 7), R = Z(t, "sequence", 7), S = Z(t, "meta", 23, () => ({})), T = Z(t, "actionCatalog", 7), U = Z(t, "nodeCatalog", 7), Q = Z(t, "scheduleFrame", 7), V = Z(t, "cancelFrame", 7), b = Z(t, "reducedMotion", 7), $ = Z(t, "freezeAtMs", 7), _ = Z(t, "seed", 7), I = /* @__PURE__ */ Ee(null), L = /* @__PURE__ */ Ee(Rt({})), B = /* @__PURE__ */ Ee(null);
  const W = t.$$host, J = (l) => ul(r())(l), N = /* @__PURE__ */ Ae(() => a() === void 0 ? void 0 : a() === !0 || a() === "" || a() === "true" || a() === "1"), j = /* @__PURE__ */ Ae(() => c() === !0 || c() === "" || c() === "true" || c() === "1"), X = /* @__PURE__ */ Ae(() => nh($(), _())), D = /* @__PURE__ */ Ae(() => "frozen" in v(X) && v(X).frozen ? v(X) : null), ie = /* @__PURE__ */ Ae(() => "error" in v(X) ? v(X).error : null);
  function re(l) {
    l === null ? W.removeAttribute("data-mb-frame") : W.setAttribute("data-mb-frame", l);
  }
  on(() => {
    v(ie) ? (re("error"), ve("mb-error", { message: v(ie) })) : re(v(D) ? "rendering" : null);
  });
  function ve(l, y) {
    W.dispatchEvent(new CustomEvent(l, { detail: y, bubbles: !0, composed: !0 }));
  }
  function te(l, y) {
    return new Promise((E) => {
      let P = !1;
      const H = (ee) => {
        P || (P = !0, E(ee));
      }, F = new CustomEvent("mb-choose", {
        detail: {
          action: l,
          layerIndex: y.layerIndex,
          actionIndex: y.actionIndex,
          complete: H
        },
        cancelable: !0,
        bubbles: !0,
        composed: !0
      });
      W.dispatchEvent(F), F.defaultPrevented || H(!0);
    });
  }
  on(() => {
    if (R()) {
      ge(I, R(), !0), ge(L, S(), !0);
      return;
    }
    const l = Number(n());
    l && Qd(
      {
        resourceId: l,
        apiBase: r() ?? fl,
        previewToken: o(),
        gameConfigId: s(),
        token: i()
      },
      Jd(Dd)
    ).then((y) => {
      ge(I, y.sequence, !0), ge(L, y.meta, !0), ge(B, null), ve("mb-loaded", {
        resourceId: y.resourceId,
        name: y.name,
        meta: y.meta,
        storyMaxWidth: y.storyMaxWidth
      });
    }).catch((y) => {
      ge(B, y instanceof Error ? y.message : String(y), !0), v(D) && re("error"), ve("mb-error", { message: v(B) });
    });
  });
  var Se = {
    get resourceId() {
      return n();
    },
    set resourceId(l) {
      n(l), q();
    },
    get apiBase() {
      return r();
    },
    set apiBase(l) {
      r(l), q();
    },
    get token() {
      return i();
    },
    set token(l) {
      i(l), q();
    },
    get gameConfigId() {
      return s();
    },
    set gameConfigId(l) {
      s(l), q();
    },
    get previewToken() {
      return o();
    },
    set previewToken(l) {
      o(l), q();
    },
    get showSkip() {
      return a();
    },
    set showSkip(l) {
      a(l), q();
    },
    get playGate() {
      return c();
    },
    set playGate(l) {
      c(l), q();
    },
    get autoplay() {
      return u();
    },
    set autoplay(l = !0) {
      u(l), q();
    },
    get previewMode() {
      return d();
    },
    set previewMode(l = !1) {
      d(l), q();
    },
    get paused() {
      return f();
    },
    set paused(l = !1) {
      f(l), q();
    },
    get volume() {
      return h();
    },
    set volume(l) {
      h(l), q();
    },
    get deviceTier() {
      return m();
    },
    set deviceTier(l) {
      m(l), q();
    },
    get screenWidth() {
      return g();
    },
    set screenWidth(l) {
      g(l), q();
    },
    get screenHeight() {
      return x();
    },
    set screenHeight(l) {
      x(l), q();
    },
    get sequence() {
      return R();
    },
    set sequence(l) {
      R(l), q();
    },
    get meta() {
      return S();
    },
    set meta(l = {}) {
      S(l), q();
    },
    get actionCatalog() {
      return T();
    },
    set actionCatalog(l) {
      T(l), q();
    },
    get nodeCatalog() {
      return U();
    },
    set nodeCatalog(l) {
      U(l), q();
    },
    get scheduleFrame() {
      return Q();
    },
    set scheduleFrame(l) {
      Q(l), q();
    },
    get cancelFrame() {
      return V();
    },
    set cancelFrame(l) {
      V(l), q();
    },
    get reducedMotion() {
      return b();
    },
    set reducedMotion(l) {
      b(l), q();
    },
    get freezeAtMs() {
      return $();
    },
    set freezeAtMs(l) {
      $(l), q();
    },
    get seed() {
      return _();
    },
    set seed(l) {
      _(l), q();
    }
  }, ke = Nc(), ze = kc(ke);
  {
    var p = (l) => {
      var y = Lo(), E = Be(y, !0);
      Ie(y), Qe(() => At(E, v(ie))), Pe(l, y);
    }, C = (l) => {
      var y = ih(), E = Be(y);
      Wc(
        E,
        () => {
          var P;
          return `${n() ?? "seq"}-${((P = v(I).layers) == null ? void 0 : P.length) ?? 0}-${v(L).storyAspectRatio ?? 0}-${v(D) ? `${v(D).atMs}@${v(D).seed}` : "live"}`;
        },
        (P) => {
          {
            let H = /* @__PURE__ */ Ae(() => u() && !v(D)), F = /* @__PURE__ */ Ae(() => bs(h())), ee = /* @__PURE__ */ Ae(() => v(D) ? !1 : v(N)), fe = /* @__PURE__ */ Ae(() => v(j) && !v(D)), he = /* @__PURE__ */ Ae(() => {
              var xe;
              return (xe = v(D)) == null ? void 0 : xe.atMs;
            }), Ne = /* @__PURE__ */ Ae(() => {
              var xe;
              return (xe = v(D)) == null ? void 0 : xe.seed;
            });
            cl(P, {
              get sequence() {
                return v(I);
              },
              get meta() {
                return v(L);
              },
              get autoPlay() {
                return v(H);
              },
              get previewMode() {
                return d();
              },
              get paused() {
                return f();
              },
              get volume() {
                return v(F);
              },
              get deviceTier() {
                return m();
              },
              get screenWidth() {
                return g();
              },
              get screenHeight() {
                return x();
              },
              get showSkip() {
                return v(ee);
              },
              get playGate() {
                return v(fe);
              },
              get freezeAtMs() {
                return v(he);
              },
              get seed() {
                return v(Ne);
              },
              onFrameRendering: () => re("rendering"),
              onFrameReady: (xe) => {
                re("ready"), ve("mb-frame-ready", xe);
              },
              onFrameError: (xe) => {
                re("error"), ge(B, xe, !0), ve("mb-error", { message: xe });
              },
              get actionCatalog() {
                return T();
              },
              get nodeCatalog() {
                return U();
              },
              get scheduleFrame() {
                return Q();
              },
              get cancelFrame() {
                return V();
              },
              get reducedMotion() {
                return b();
              },
              resolveAssetUrl: J,
              onStart: () => ve("mb-start"),
              onComplete: () => ve("mb-complete"),
              onSkip: () => ve("mb-skip"),
              onChoose: te,
              onAutoContinue: (xe) => rh(W, xe)
            });
          }
        }
      ), Ie(y), Pe(l, y);
    }, M = (l) => {
      var y = Lo(), E = Be(y, !0);
      Ie(y), Qe(() => At(E, v(B))), Pe(l, y);
    };
    ot(ze, (l) => {
      v(ie) ? l(p) : v(I) ? l(C, 1) : v(B) && l(M, 2);
    });
  }
  return Pe(e, ke), Hr(Se);
}
customElements.define("mb-timeline-player", Ci(
  oh,
  {
    resourceId: { attribute: "resource-id" },
    apiBase: { attribute: "api-base" },
    token: { attribute: "token" },
    gameConfigId: { attribute: "game-config-id" },
    previewToken: { attribute: "preview-token" },
    showSkip: { attribute: "show-skip" },
    playGate: { attribute: "play-gate" },
    freezeAtMs: { attribute: "freeze-at-ms" },
    seed: { attribute: "seed" },
    autoplay: { attribute: "autoplay", type: "Boolean" },
    previewMode: { attribute: "preview-mode", type: "Boolean" },
    paused: { attribute: "paused", type: "Boolean" },
    volume: { attribute: "volume" },
    deviceTier: { attribute: "device-tier" },
    screenWidth: { attribute: "screen-width" },
    screenHeight: { attribute: "screen-height" },
    reducedMotion: { attribute: "reduced-motion", type: "Boolean" },
    sequence: { type: "Object" },
    meta: { type: "Object" },
    actionCatalog: { type: "Object" },
    nodeCatalog: { type: "Object" },
    scheduleFrame: { type: "Object" },
    cancelFrame: { type: "Object" }
  },
  [],
  [],
  { mode: "open" }
));
export {
  oh as default
};
