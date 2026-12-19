import * as THREE from 'three';
import {Bloom, BITS, PageTable, flagged, type Rule} from '../logic';
import type {PartId} from '../content';
import {C, Mover, Sequence, box, cyl, label, mat, metal, type Demo} from './kit';

const own = (color: string) => new THREE.MeshStandardMaterial({color, roughness: 0.5});

function pins(group: THREE.Group, w: number, d: number, n: number) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.12, 0.34), metal(C.gold), n * 4);
  const o = new THREE.Object3D();
  let i = 0;
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5) / n - 0.5;
    for (const s of [-1, 1]) {
      o.rotation.y = 0;
      o.position.set(a * w * 0.92, 0.07, (s * d) / 2);
      o.updateMatrix();
      mesh.setMatrixAt(i++, o.matrix);
      o.rotation.y = Math.PI / 2;
      o.position.set((s * w) / 2, 0.07, a * d * 0.92);
      o.updateMatrix();
      mesh.setMatrixAt(i++, o.matrix);
    }
  }
  mesh.castShadow = true;
  group.add(mesh);
}

function bloom(): Demo {
  const group = new THREE.Group();
  const move = new Mover();
  const filter = new Bloom();
  const seq = new Sequence();
  pins(group, 5.9, 5.9, 14);
  const base = box(5.8, 0.4, 5.8, mat(C.chip), 0.12);
  base.position.y = 0.28;
  group.add(base);
  const keys = Array.from({length: BITS}, (_, i) => {
    const k = box(0.54, 0.4, 0.54, own('#45524e'), 0.09);
    k.position.set(((i % 8) - 3.5) * 0.65, 0.6, (Math.floor(i / 8) - 3.5) * 0.65);
    group.add(k);
    return k;
  });
  const paint = (probe: number[] = [], hit = true) =>
    keys.forEach((k, i) => {
      const on = filter.bits.has(i);
      const p = probe.includes(i);
      (k.material as THREE.MeshStandardMaterial).color.set(p ? (hit ? C.lime : C.coral) : on ? C.gold : '#45524e');
      move.to(k, {y: p ? 1.15 : on ? 0.8 : 0.6}, 1, 11);
    });
  ['kernel', 'iitgn', 'xv6', 'cache'].forEach((w) => filter.add(w));
  paint();
  return {
    group,
    run(action, arg, say) {
      const word = (arg ?? '').trim().toLowerCase();
      if (!word) return say('Type a word first.');
      if (action === 'add') {
        const bits = filter.add(word);
        paint(bits);
        say(`Added “${word}”. Its three bits are now set. The word itself is not stored.`);
      } else {
        const r = filter.check(word);
        paint(r.bits, r.maybe);
        say(
          !r.maybe
            ? `“${word}” is definitely not in the set. At least one of its bits is off.`
            : r.falsePositive
              ? `The filter says “${word}” might be here, but it was never added. That is a false positive.`
              : `“${word}” is probably in the set. All of its bits are on.`,
        );
      }
      seq.start([1900, () => paint()]);
    },
    update: (dt) => move.update(dt),
  };
}

function ksm(): Demo {
  const group = new THREE.Group();
  const move = new Mover();
  const palette = [C.coral, C.sky, C.gold, C.pink, C.lime, C.cream, '#8f7be0', '#f08a3c', '#38b6a3'];
  const initial = [0, 1, 2, 3, 4, 0, 5, 2, 6, 1];
  let table = new PageTable(initial);
  const X = (p: number) => ((p % 5) - 2) * 1.45;
  const Z = (p: number) => (p < 5 ? -1.45 : 1.45);
  for (const [i, z] of [-1.45, 1.45].entries()) {
    const stick = box(8, 0.5, 1.7, mat(C.chip), 0.08);
    stick.position.set(0, 0.3, z);
    const l = label(i ? 'Process B' : 'Process A', 0.46);
    l.position.set(-2.85, 0.04, z + 1.17);
    group.add(stick, l);
    for (const s of [-1, 1]) {
      const clip = box(0.35, 0.95, 1.2, mat(C.cream), 0.08);
      clip.position.set(s * 4.15, 0.45, z);
      group.add(clip);
    }
  }
  const slots = initial.map((_, p) => {
    const ring = box(1.12, 0.06, 1.12, mat('#3c4844'), 0.03);
    ring.position.set(X(p), 0.57, Z(p));
    group.add(ring);
    return ring;
  });
  const pages = initial.map((c, p) => {
    const m = box(1, 0.7, 1, own(palette[c]), 0.1);
    m.position.set(X(p), 0.95, Z(p));
    m.userData.page = p;
    group.add(m);
    return m;
  });
  // A thin bridge shows which slot borrows which frame
  const links = initial.map(() => {
    const l = box(1, 0.07, 0.12, own(C.cream), 0.03);
    l.visible = false;
    group.add(l);
    return l;
  });
  const layout = () =>
    pages.forEach((m, p) => {
      const f = table.frameOf[p];
      const home = table.frameOf.indexOf(f);
      (m.material as THREE.MeshStandardMaterial).color.set(palette[table.content[f] % palette.length]);
      const guest = home !== p;
      move.to(m, {x: X(home), y: guest ? 0.95 : 0.95, z: Z(home)}, guest ? 0.9 : 1, 6);
      const l = links[p];
      l.visible = guest;
      if (guest) {
        const dx = X(home) - X(p);
        const dz = Z(home) - Z(p);
        l.scale.x = Math.hypot(dx, dz);
        l.position.set(X(p) + dx / 2, 0.66, Z(p) + dz / 2);
        l.rotation.y = -Math.atan2(dz, dx);
        (l.material as THREE.MeshStandardMaterial).color.copy((m.material as THREE.MeshStandardMaterial).color);
      }
    });
  let next = 7;
  return {
    group,
    run(action, _arg, say) {
      if (action === 'scan') {
        const n = table.scan();
        layout();
        say(
          n
            ? `Merged ${n} duplicates. ${initial.length} pages now live in ${table.framesUsed} frames.`
            : `No duplicates left. ${initial.length} pages in ${table.framesUsed} frames.`,
        );
      } else if (action === 'write') {
        let p = table.frameOf.findIndex((f, i) => table.frameOf.indexOf(f) !== i);
        if (p < 0) p = 5 + (next % 5);
        const value = next++ % palette.length;
        const split = table.write(p, value);
        layout();
        move.to(pages[p], {}, 1, 6);
        pages[p].position.y = 2.6;
        say(
          split
            ? `Process B wrote to a shared page, so the kernel gave it a private copy. ${table.framesUsed} frames in use.`
            : 'Process B wrote to its own page. Nothing was shared, so nothing was copied.',
        );
      } else {
        table = new PageTable(initial);
        layout();
        say(`Back to ${initial.length} pages in ${initial.length} frames.`);
      }
      slots.forEach((s) => (s.visible = true));
    },
    update: (dt) => move.update(dt),
  };
}

function kube(): Demo {
  const group = new THREE.Group();
  const seq = new Sequence();
  const pos = [
    [-3.1, 1.2],
    [0, -1.4],
    [3.1, 1.2],
  ];
  const leds: THREE.MeshStandardMaterial[] = [];
  for (const [i, [x, z]] of pos.entries()) {
    const pi = new THREE.Group();
    const pcb = box(2.7, 0.14, 1.9, mat('#1f8f5a'), 0.05);
    pcb.position.y = 0.5;
    const soc = box(0.75, 0.18, 0.75, metal(C.steel), 0.04);
    soc.position.set(-0.35, 0.66, 0);
    const ram = box(0.5, 0.14, 0.6, mat(C.chip), 0.03);
    ram.position.set(0.4, 0.64, 0.1);
    pi.add(pcb, soc, ram);
    for (const zz of [-0.58, 0, 0.58]) {
      const usb = box(0.62, 0.5, 0.5, metal(C.steel), 0.04);
      usb.position.set(1.12, 0.82, zz);
      pi.add(usb);
    }
    for (const [a, b] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) {
      const leg = cyl(0.08, 0.45, metal(C.gold), 12);
      leg.position.set(a, 0.22, b);
      pi.add(leg);
    }
    const led = new THREE.MeshStandardMaterial({color: C.lime, emissive: C.lime, emissiveIntensity: 1});
    const lamp = cyl(0.11, 0.16, led, 14);
    lamp.position.set(-1.1, 0.64, 0.7);
    leds.push(led);
    const l = label(`node ${i + 1}`, 0.4);
    l.position.set(-0.75, 0.04, 1.25);
    pi.add(lamp, l);
    pi.position.set(x, 0, z);
    group.add(pi);
  }
  const arcs = [[0, 1], [1, 2], [2, 0]].map(([a, b]) => {
    const A = new THREE.Vector3(pos[a][0], 0.9, pos[a][1]);
    const B = new THREE.Vector3(pos[b][0], 0.9, pos[b][1]);
    const mid = A.clone().add(B).multiplyScalar(0.5).setY(2.7);
    const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
    const m = own(C.cream);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.055, 8), m);
    tube.castShadow = true;
    const dots = [0, 1, 2].map(() => {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), mat(C.coral));
      group.add(d);
      return d;
    });
    group.add(tube);
    return {curve, m, dots, flow: 1, target: 1, phase: 0};
  });
  const faults: Record<string, [string, string]> = {
    vxlan: ['a firewall rule is blocking VXLAN', 'Removed the rule.'],
    route: ['node 2 has lost its route', 'Put the route back.'],
    mtu: ['large packets vanish: MTU black hole', 'Lowered the MTU to fit.'],
  };
  const state = (color: string, flow: number) => {
    arcs[0].target = flow;
    arcs[0].m.color.set(color);
    leds.slice(0, 2).forEach((l) => {
      l.color.set(flow ? C.lime : C.coral);
      l.emissive.set(flow ? C.lime : C.coral);
    });
  };
  return {
    group,
    run(action, _arg, say) {
      const [cause, fix] = faults[action] ?? faults.vxlan;
      state(C.coral, 0);
      say('Node 1 cannot reach node 2. The app stopped answering.');
      seq.start(
        [1700, () => { arcs[0].m.color.set(C.gold); say(`Checking layer by layer… Found it: ${cause}.`); }],
        [2300, () => { state(C.cream, 1); say(`${fix} Checked the app: HTTP 200.`); }],
      );
    },
    update(dt) {
      for (const a of arcs) {
        a.flow += (a.target - a.flow) * (1 - Math.exp(-6 * dt));
        a.phase = (a.phase + dt * 0.28 * a.flow) % 1;
        a.dots.forEach((d, i) => {
          a.curve.getPoint((a.phase + i / 3) % 1, d.position);
          d.scale.setScalar(Math.max(0.001, a.flow));
        });
      }
    },
  };
}

function market(): Demo {
  const group = new THREE.Group();
  const move = new Mover();
  const seq = new Sequence();
  const base = box(7.6, 0.35, 4.2, mat(C.chip), 0.12);
  base.position.y = 0.22;
  group.add(base);
  const names = ['Attacker', 'Seller 1', 'Seller 2'];
  const colors = [C.coral, C.sky, C.sky];
  const H = (price: number) => Math.max(0.12, price * 2.6 + 0.12);
  const bars = names.map((n, i) => {
    const m = box(1.25, 1, 1.25, own(colors[i]), 0.06);
    m.position.set((i - 1) * 2.1 - 0.75, 0.4 + H(0.3) / 2, 0.1);
    m.scale.y = H(0.3);
    const l = label(n, 0.4);
    l.position.set((i - 1) * 2.1 - 0.75, 0.41, 1.45);
    group.add(m, l);
    return m;
  });
  // The watchdog: a lamp on a post
  const post = cyl(0.1, 2.2, metal(C.steel));
  post.position.set(3.05, 1.5, -0.4);
  const lampMat = new THREE.MeshStandardMaterial({color: C.cream, emissive: C.coral, emissiveIntensity: 0, roughness: 0.3});
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 20), lampMat);
  lamp.position.set(3.05, 2.8, -0.4);
  lamp.castShadow = true;
  const wl = label('Watchdog', 0.36);
  wl.position.set(3.0, 0.41, 1.45);
  group.add(post, lamp, wl);
  let alarm = 0;
  const price = (i: number, p: number) => {
    const h = H(p);
    move.to(bars[i], {y: 0.4 + h / 2}, [1, h, 1], 5);
  };
  const reset = () => {
    alarm = 0;
    bars.forEach((b, i) => {
      price(i, 0.3);
      (b.material as THREE.MeshStandardMaterial).color.set(colors[i]);
    });
  };
  return {
    group,
    run(action, _arg, say) {
      const rule = action as Rule;
      reset();
      say('Three sellers, all charging 0.30. The watchdog is happy.');
      const prices = [0, 0.3, 0.3];
      const hit = flagged(prices, rule);
      const steps: [number, () => void][] = [
        [1500, () => {
          price(0, 0);
          say(`The attacker drops its price to zero. The ${rule} price ${rule === 'mean' ? 'falls to 0.20' : 'stays at 0.30'}.`);
        }],
      ];
      if (hit.length)
        steps.push(
          [2300, () => {
            alarm = 1;
            hit.forEach((i) => (bars[i].material as THREE.MeshStandardMaterial).color.set(C.gold));
            say('The honest sellers now look overpriced. Both are flagged and suspended.');
          }],
          [2300, () => { hit.forEach((i) => price(i, 0)); alarm = 0; say('With no income, they go bankrupt.'); }],
          [1900, () => { price(0, 1.5); say('Alone in the market, the attacker charges 1.50, five times the old price.'); }],
        );
      else
        steps.push(
          [2300, () => say('Nobody is flagged, so the attacker is only losing money.')],
          [2000, () => { reset(); say('It goes back to 0.30. Under the median rule, honesty pays.'); }],
        );
      seq.start(...steps);
    },
    update(dt, t) {
      move.update(dt);
      const goal = alarm ? 0.6 + Math.sin(t * 9) * 0.5 : 0;
      lampMat.color.set(alarm ? C.coral : C.cream);
      lampMat.emissiveIntensity += (goal - lampMat.emissiveIntensity) * (1 - Math.exp(-12 * dt));
    },
  };
}

function portal(): Demo {
  const group = new THREE.Group();
  const seq = new Sequence();
  const xs = [-2.7, 0, 2.7];
  const tops = ['Student', 'Professor', 'TA'].map((n, i) => {
    const pad = box(2, 0.6, 1.8, mat([C.sky, C.cream, C.pink][i]), 0.14);
    pad.position.set(xs[i], 0.34, 0);
    const l = label(n, 0.46);
    l.position.set(xs[i], 0.04, 1.28);
    group.add(pad, l);
    return pad;
  });
  const bubble = new THREE.Group();
  const body = box(1.25, 0.8, 0.5, own(C.coral), 0.2);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 4), body.material);
  tail.position.set(-0.32, -0.5, 0);
  tail.rotation.z = Math.PI;
  bubble.add(body, tail);
  for (const x of [-0.32, 0, 0.32]) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), mat(C.cream));
    d.position.set(x, 0, 0.27);
    bubble.add(d);
  }
  bubble.position.set(xs[0], 1.5, 0);
  group.add(bubble);
  let from = 0, to = 0, p = 1;
  const hop = (n: number) => { from = bubble.position.x; to = xs[n]; p = 0; };
  const tint = (c: string) => (body.material as THREE.MeshStandardMaterial).color.set(c);
  to = xs[0];
  return {
    group,
    run(_a, _arg, say) {
      tint(C.coral);
      hop(0);
      say('A student posts a question.');
      seq.start(
        [1100, () => { hop(1); say('The professor sees it and assigns it to a TA.'); }],
        [1700, () => { hop(2); say('The TA answers in a private thread.'); }],
        [1700, () => { tint(C.lime); hop(0); say('Back to the student, resolved.'); }],
      );
    },
    update(dt, t) {
      p = Math.min(1, p + dt * 1.5);
      const e = p * p * (3 - 2 * p);
      bubble.position.x = from + (to - from) * e;
      if (p === 1) bubble.position.x = to;
      bubble.position.y = 1.5 + Math.sin(p * Math.PI) * 1.3 + Math.sin(t * 2) * 0.05;
      bubble.rotation.z = (from - to) * 0.06 * Math.sin(p * Math.PI);
      tops.forEach((m, i) => {
        const near = Math.max(0, 1 - Math.abs(bubble.position.x - xs[i]) / 1.2) * (p > 0.95 ? 1 : 0);
        m.scale.y += (1 - near * 0.15 - m.scale.y) * 0.2;
      });
    },
  };
}

export const DEMOS: Record<PartId, () => Demo> = {bloom, ksm, kube, market, portal};
