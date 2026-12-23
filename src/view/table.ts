// A mesa em 3D (Three.js): posições, animações, dado e efeitos.
// As posições são pensadas em fração da tela deitada, como no estudo do Arena, e convertidas
// para o mundo 3D por um raio da câmera até o plano da mesa.

import * as THREE from 'three';
import { cardArt } from '../engine/cards.ts';
import { def } from '../engine/engine.ts';
import type { Engine } from '../engine/engine.ts';
import type { State, Unit } from '../engine/types.ts';
import { loadImage, TILE_H, TILE_W, cardAlpha, cardBack, cardImg, cardTexture, drawTile, glowTexture, setRenderer, softShadow, tableTexture } from './assets.ts';

const CARD_RATIO = 1039 / 744;
const HAND_Z = 6;
const TILT = THREE.MathUtils.degToRad(17);
// tamanho das cartas na mesa (fração da altura da tela) e sobreposição das fileiras
const TH_MAX = 0.27; // tamanho máximo da carta na mesa (fração da altura da tela)
const RANK_GAP = 0.02; // espaço entre fileiras (em alturas de carta) quando cabe tudo sem sobrepor
const ITEM_SCALE = 1; // item do mesmo tamanho da carta (mesma borda)
const ITEM_STEP = 0.145 * ITEM_SCALE; // faixa de cima do item (nome e bônus), em alturas de carta

export type ObjKind = 'tile' | 'card' | 'back';

export interface Obj {
  kind: ObjKind;
  uid: number;
  id: string;
  group: THREE.Group;
  front: THREE.Mesh;
  back?: THREE.Mesh;
  glow: THREE.Mesh;
  shadow: THREE.Mesh;
  pos: THREE.Vector3;
  tpos: THREE.Vector3;
  rz: number;
  trz: number;
  rx: number;
  trx: number;
  fy: number;
  tfy: number;
  sc: number;
  tsc: number;
  op: number;
  top: number;
  locked: number;
  glowOn: number;
  glowCol: THREE.Color;
  canvas?: HTMLCanvasElement;
  tex?: THREE.CanvasTexture;
  sig?: string;
  owner: number;
  dying?: boolean;
  speed: number;
  /** Preso à tela (mão, baralhos, descarte, carta mostrada): não anda com a câmera livre. */
  hud: boolean;
}

interface Tween {
  t0: number;
  dur: number;
  fn: (k: number) => void;
  res: () => void;
}

const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);

export class Table {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  /** Câmera fixa de referência: todas as posições (em fração da tela) são calculadas por ela. */
  camera: THREE.PerspectiveCamera;
  /**
   * Câmera que desenha (só no site ela se mexe): zoom e deslocamento sobre a mesa. Tudo que é
   * "da tela" (mão, baralhos, descarte, dados) anda junto com ela e fica parado na tela.
   */
  view: THREE.PerspectiveCamera;
  camCtl = { on: false, zoom: 1, x: 0, y: 0, tz: 1, tx: 0, ty: 0 };
  /** Quanto a câmera livre está deslocada da fixa (aplicado ao que é preso à tela). */
  hudDelta = new THREE.Vector3();
  /** Grupo do que é preso à tela e não é carta (pilhas dos baralhos, dados). */
  hudGroup = new THREE.Group();
  e!: Engine;
  me = 0;
  w = 1;
  h = 1;
  units = new Map<number, Obj>();
  hand = new Map<number, Obj>();
  items = new Map<number, Obj>();
  oppHand: Obj[] = [];
  piles: { deck: THREE.Group[]; discard: Obj[] } = { deck: [], discard: [] };
  /** Cartas de ação na mesa: uma reação (Exhaustion, Quick Shielding...) entra por cima da ação ainda aberta. */
  private actions: Obj[] = [];
  slots: THREE.Mesh[] = [];
  tweens: Tween[] = [];
  handOpen = false;
  selected: number | null = null;
  /** Carta da mão que está sendo jogada: fica pequena de lado enquanto você escolhe vaga ou alvo. */
  aside: number | null = null;
  dragging: { uid: number; sx: number; sy: number } | null = null;
  discardMarks = new Set<number>();
  shake = 0;
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private glowTex = glowTexture();
  private shadowTex = softShadow();
  private cardGeo = new THREE.PlaneGeometry(1, CARD_RATIO);
  private dice: THREE.Mesh[] = [];
  private rankMarks: THREE.Mesh[] = [];
  /** Personagem arrastado para manobrar: fica como sombra onde o dedo está. */
  private ghost: { uid: number; sx: number; sy: number } | null = null;
  /** Personagem selecionado com um toque (brilho branco). */
  private markedUid: number | null = null;
  private rankSig = '';
  private sparks: THREE.Points;
  private sparkData: { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; col: THREE.Color }[] = [];
  private dust: THREE.Points;
  private time = 0;
  layoutCache = { th: 0.155 };
  onFrame: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    // duas camadas: a mesa (0) e, por cima, o que é preso à tela (1): mão, baralhos, dados
    this.renderer.autoClear = false;
    this.ray.layers.enableAll();
    setRenderer(this.renderer);
    this.camera = new THREE.PerspectiveCamera(30, 2, 1, 100);
    const D = 22;
    this.camera.position.set(0, -D * Math.sin(TILT), D * Math.cos(TILT));
    this.camera.lookAt(0, 0, 0);
    this.view = this.camera.clone();
    this.scene.add(this.hudGroup);
    // fundo pelo "limpar" do renderizador (com cor de fundo na cena, a 2ª camada apagaria a 1ª)
    this.renderer.setClearColor('#0d0806');

    const tableMat = new THREE.MeshBasicMaterial({ map: tableTexture() });
    const table = new THREE.Mesh(new THREE.PlaneGeometry(34, 17), tableMat);
    table.position.z = -0.01;
    table.renderOrder = -10;
    this.scene.add(table);

    const ambient = new THREE.AmbientLight(0xffffff, 1.2);
    const key = new THREE.DirectionalLight(0xfff0d0, 2.2);
    key.position.set(-4, -6, 14);
    // a camada 1 (HUD: dados e baralhos) é desenhada à parte e também precisa das luzes
    ambient.layers.enable(1);
    key.layers.enable(1);
    this.scene.add(ambient, key);

    // faíscas
    const N = 300;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 50;
    this.sparks.layers.set(1); // faíscas por cima da mesa e na profundidade certa junto da mão
    this.scene.add(this.sparks);
    // poeira no ar
    const M = 70;
    const dg = new THREE.BufferGeometry();
    const dp = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) {
      dp[i * 3] = (Math.random() - 0.5) * 24;
      dp[i * 3 + 1] = (Math.random() - 0.5) * 12;
      dp[i * 3 + 2] = Math.random() * 5;
    }
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.05, color: 0xffd9a0, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(this.dust);
  }

  // ------------------------------------------------------------------ conversões de tela

  resize(): void {
    const c = this.renderer.domElement;
    const w = Math.max(1, c.clientWidth);
    const h = Math.max(1, c.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.25);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.w = w;
    this.h = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // a matriz da câmera só é atualizada ao desenhar; sem isto a primeira disposição sai errada
    this.camera.updateMatrixWorld();
    this.view.aspect = w / h;
    this.view.updateProjectionMatrix();
    this.view.updateMatrixWorld();
  }

  toWorld(sx: number, sy: number, z = 0): THREE.Vector3 {
    const ndc = new THREE.Vector2(sx * 2 - 1, -(sy * 2 - 1));
    this.ray.setFromCamera(ndc, this.camera);
    this.plane.constant = -z;
    const out = new THREE.Vector3();
    this.ray.ray.intersectPlane(this.plane, out);
    return out;
  }

  /** Largura no mundo de um objeto que ocupa wf (fração da largura da tela). */
  worldW(sx: number, sy: number, z: number, wf: number): number {
    return this.toWorld(sx - wf / 2, sy, z).distanceTo(this.toWorld(sx + wf / 2, sy, z));
  }

  /** Ponto da mesa sob um ponto da tela, como a câmera livre vê agora. */
  toWorldView(sx: number, sy: number, z = 0): THREE.Vector3 {
    const ndc = new THREE.Vector2(sx * 2 - 1, -(sy * 2 - 1));
    this.ray.setFromCamera(ndc, this.view);
    this.plane.constant = -z;
    const out = new THREE.Vector3();
    this.ray.ray.intersectPlane(this.plane, out);
    return out;
  }

  /** Posição na tela; hud = ponto de algo preso à tela (mão etc.). */
  toScreen(v: THREE.Vector3, hud = false): { x: number; y: number } {
    const p = v.clone().project(hud ? this.camera : this.view);
    return { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h };
  }

  // ------------------------------------------------------------------ objetos

  private makeObj(kind: ObjKind, uid: number, id: string, owner: number): Obj {
    const group = new THREE.Group();
    let front: THREE.Mesh;
    let back: THREE.Mesh | undefined;
    let canvas: HTMLCanvasElement | undefined;
    let tex: THREE.CanvasTexture | undefined;
    const verso = cardBack(owner === this.me);
    if (kind === 'tile') {
      canvas = document.createElement('canvas');
      canvas.width = TILE_W;
      canvas.height = TILE_H;
      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      front = new THREE.Mesh(this.cardGeo, new THREE.MeshBasicMaterial({ map: tex, alphaMap: cardAlpha(), transparent: true }));
      back = new THREE.Mesh(this.cardGeo, new THREE.MeshBasicMaterial({ map: verso, alphaMap: cardAlpha(), transparent: true }));
      back.rotation.y = Math.PI;
      group.add(back);
    } else {
      const fm = new THREE.MeshBasicMaterial({ map: kind === 'card' ? cardTexture(id) : verso, alphaMap: cardAlpha(), transparent: true });
      front = new THREE.Mesh(this.cardGeo, fm);
      back = new THREE.Mesh(this.cardGeo, new THREE.MeshBasicMaterial({ map: verso, alphaMap: cardAlpha(), transparent: true }));
      back.rotation.y = Math.PI;
      group.add(back);
    }
    group.add(front);
    const glow = new THREE.Mesh(
      this.cardGeo,
      new THREE.MeshBasicMaterial({ map: this.glowTex, color: 0x5fe0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    glow.scale.set(1.22, 1.16, 1);
    glow.position.z = -0.002;
    group.add(glow);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3 * CARD_RATIO), new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0, depthWrite: false }));
    shadow.renderOrder = -5;
    this.scene.add(shadow);
    this.scene.add(group);
    const o: Obj = {
      kind, uid, id, group, front, back, glow, shadow, owner,
      pos: new THREE.Vector3(), tpos: new THREE.Vector3(),
      rz: 0, trz: 0, rx: 0, trx: 0, fy: 0, tfy: 0, sc: 1, tsc: 1, op: 1, top: 1,
      locked: 0, glowOn: 0, glowCol: new THREE.Color(0x5fe0ff), canvas, tex, speed: 9,
      hud: kind !== 'tile',
    };
    group.userData.obj = o;
    return o;
  }

  private dispose(o: Obj): void {
    this.scene.remove(o.group);
    this.scene.remove(o.shadow);
    (o.front.material as THREE.Material).dispose();
    o.back && (o.back.material as THREE.Material).dispose();
    (o.glow.material as THREE.Material).dispose();
    (o.shadow.material as THREE.Material).dispose();
    o.tex?.dispose();
  }

  private snap(o: Obj): void {
    o.pos.copy(o.tpos);
    o.rz = o.trz;
    o.rx = o.trx;
    o.fy = o.tfy;
    o.sc = o.tsc;
    o.op = o.top;
  }

  // ------------------------------------------------------------------ disposição

  get st(): State {
    return this.e.s;
  }

  /**
   * Posição de cada fileira, como na mesa de verdade: cartas retas, lado a lado, uma fileira
   * atrás da outra sem se sobrepor. As cartas ficam viradas para o dono (as do oponente, de
   * cabeça para baixo para mim). Os itens ficam atrás do personagem, saindo pelo topo dele
   * (o topo do dono) só o bastante para mostrar nome e bônus; a fileira reserva esse espaço.
   * Como as fileiras podem crescer sem limite (401.3), o tamanho da carta diminui para caber.
   */
  private sizing(p: number): { E: number[]; need: number } {
    const ranks = this.st.players[p].ranks;
    const E = ranks.map((r) => Math.max(0, ...r.map((u) => u.items.length)) * ITEM_STEP);
    const n = Math.max(1, ranks.length);
    // altura que este exército ocupa, em alturas de carta (fileiras + espaços + faixas de itens)
    return { E, need: n + (n - 1) * RANK_GAP + E.reduce((a, b) => a + b, 0) };
  }

  /**
   * Tamanho da carta e linha do meio: a altura útil da tela é dividida entre os dois exércitos
   * conforme o que cada um precisa (quem tem mais fileiras ganha mais espaço), sem sobra.
   */
  private board(): { th: number; yc: number } {
    const [y0, y1] = this.tall ? [0.1, 0.915] : [0.015, 0.985];
    const gap = 0.02;
    const nMe = this.sizing(this.me).need;
    const nOp = this.sizing(this.topSeat).need;
    const th = Math.min(TH_MAX, (y1 - y0 - gap) / (nMe + nOp));
    // sobra (quando bate no tamanho máximo) fica dividida igualmente em cima e embaixo
    const extra = y1 - y0 - gap - th * (nMe + nOp);
    return { th, yc: y0 + extra / 2 + nOp * th + gap / 2 };
  }

  // ------------------------------------------------------------------ 4 jogadores
  /** Lugar de cada assento na tela: você embaixo, o da frente em cima; no X4 os outros dois ficam nas laterais. */
  sideOf(p: number): 'me' | 'top' | 'left' | 'right' {
    if (p === this.me) return 'me';
    const n = this.st.players.length;
    if (n === 2) return 'top';
    const d = (p - this.me + n) % n;
    return d === 1 ? 'left' : d === 2 ? 'top' : 'right';
  }

  /** Quem fica de frente para você (o parceiro, no 2x2). */
  get topSeat(): number {
    const n = this.st.players.length;
    return n === 2 ? 1 - this.me : (this.me + 2) % n;
  }

  private get allSeats(): number[] {
    return this.st.players.map((_, i) => i);
  }

  /** Altura da carta das laterais (fração da tela): três fileiras têm de caber em 1/5 da largura. */
  private sideTh(): number {
    return Math.min(0.125, (0.205 * this.w) / this.h / 3.3);
  }

  /** Exército deitado na lateral: cada fileira é uma coluna, a 1ª mais perto do meio da mesa. */
  private sideLayout(p: number, left: boolean): { k: number; top: number; cy: number; th: number; xs: number[]; ys: number[]; rz: number[]; tw: number; z: number; units: Unit[]; step: number }[] {
    const th = this.sideTh();
    const colW = ((th * this.h) / this.w) * 1.06;
    const base = left ? -Math.PI / 2 : Math.PI / 2;
    return this.st.players[p].ranks.map((row, k) => {
      const tall = th / CARD_RATIO; // altura na tela de uma carta deitada
      const hs = row.map((u) => (u.orient === 'spent' ? th : tall));
      let gap = 0.012;
      let total = hs.reduce((a, b) => a + b, 0) + Math.max(0, row.length - 1) * gap;
      const s = total > 0.5 ? 0.5 / total : 1;
      gap *= s;
      total *= s;
      let y = 0.46 - total / 2;
      const ys = hs.map((v) => {
        const c = y + (v * s) / 2;
        y += v * s + gap;
        return c;
      });
      const inner = 0.218 - colW * (k + 0.5);
      const xs = row.map(() => (left ? inner : 1 - inner));
      const rz = row.map((u) => base + (u.orient === 'spent' ? -Math.PI / 2 : u.orient === 'stunned' ? -Math.PI : 0));
      return { k, top: 0.46 - total / 2, cy: 0.46, th: th * s, xs, ys, rz, tw: ((th * s * this.h) / CARD_RATIO) / this.w, z: 0.02 + k * 0.012, units: row, step: 1 + RANK_GAP };
    });
  }

  rowLayout(p: number): { k: number; top: number; cy: number; th: number; xs: number[]; ys: number[]; rz: number[]; tw: number; z: number; units: Unit[]; step: number }[] {
    const where = this.sideOf(p);
    if (where === 'left' || where === 'right') return this.sideLayout(p, where === 'left');
    const ranks = this.st.players[p].ranks;
    const mine = p === this.me;
    const n = ranks.length;
    // mesmo tamanho de carta nos dois lados: vale o menor dos dois
    const { th, yc } = this.board();
    const { E } = this.sizing(p);
    const step = 1 + RANK_GAP;
    // borda da carta do lado do dono "topo" (meu: em cima; oponente: embaixo, virado para ele)
    const edge: number[] = [];
    let y = mine ? yc + 0.01 : yc - 0.01;
    for (let k = 0; k < n; k++) {
      if (mine) {
        y += E[k] * th;
        edge[k] = y;
        y += th * step;
      } else {
        y -= E[k] * th;
        edge[k] = y;
        y -= th * step;
      }
    }
    const out = [];
    const base = mine ? 0 : Math.PI;
    for (let k = 0; k < n; k++) {
      const row = ranks[k];
      const m = row.length;
      const up = (th * this.h) / CARD_RATIO / this.w; // largura da carta em pé (fração da largura)
      const side = (th * this.h) / this.w; // largura da carta deitada
      // giro de cada carta (regra 107.4) e para onde aponta o "topo" dela na tela
      const rz = row.map((u) => base + (u.orient === 'spent' ? -Math.PI / 2 : u.orient === 'stunned' ? -Math.PI : 0));
      const ux = rz.map((r) => Math.round(-Math.sin(r)));
      const uy = rz.map((r) => Math.round(-Math.cos(r)));
      // itens saem pelo topo da carta; se a carta está deitada, saem de lado e ocupam largura
      const ext = row.map((u) => u.items.length * ITEM_STEP * th);
      const ws = row.map((u, i) => (u.orient === 'spent' ? side : up) + (ux[i] !== 0 ? (ext[i] * this.h) / this.w : 0));
      let gap = 0.01;
      let total = ws.reduce((a, b) => a + b, 0) + (m - 1) * gap;
      let s = 1;
      const maxT = this.st.players.length > 2 ? 0.52 : this.tall ? 0.74 : 0.64; // em pé: as laterais ficam para baralhos e descartes
      if (total > maxT) {
        s = maxT / total;
        gap *= s;
        total = maxT;
      }
      const thr = th * s;
      const order = row.map((_, i) => (mine ? i : m - 1 - i));
      const xs: number[] = new Array(m).fill(0);
      let x = 0.5 - total / 2;
      for (const i of [...order.keys()].sort((a, b) => order[a] - order[b])) {
        const cw = (row[i].orient === 'spent' ? side : up) * s;
        xs[i] = x + cw / 2 + (ux[i] < 0 ? ws[i] * s - cw : 0);
        x += ws[i] * s + gap;
      }
      // faixa da fileira: [y0, y1] com espaço para os itens do lado do centro da mesa
      const E = Math.max(0, ...ext) * s;
      const y0 = mine ? edge[k] - E : edge[k] - thr;
      const y1 = mine ? edge[k] + thr : edge[k] + E;
      const ys = row.map((u, i) => {
        const hh = (u.orient === 'spent' ? thr / CARD_RATIO : thr) / 2;
        if (uy[i] < 0) return y1 - (mine ? thr : thr + E) + hh + (mine ? 0 : E); // topo para cima: itens acima
        if (uy[i] > 0) return y0 + hh; // topo para baixo: itens abaixo
        return mine ? edge[k] + hh : edge[k] - hh; // deitada
      });
      const top = mine ? edge[k] : edge[k] - thr;
      const z = 0.02 + k * 0.012;
      out.push({ k, top, cy: top + thr / 2, th: thr, xs, ys, rz, tw: up * s, z, units: row, step });
    }
    return out;
  }

  /** Coloca cada objeto no lugar certo de acordo com o estado. */
  sync(): void {
    const seen = new Set<number>();
    for (const p of this.allSeats) {
      for (const row of this.rowLayout(p)) {
        row.units.forEach((u, i) => {
          seen.add(u.uid);
          let o = this.units.get(u.uid);
          // Avatar of Yscar troca de carta em jogo: refaz o desenho.
          if (o && o.id !== u.id) {
            this.units.delete(u.uid);
            this.dispose(o);
            o = undefined;
          }
          if (!o) {
            o = this.makeObj('tile', u.uid, u.id, u.owner);
            this.units.set(u.uid, o);
            const start = this.toWorld(row.xs[i], row.ys[i], row.z + 3);
            o.tpos.copy(start);
            o.tsc = this.worldW(row.xs[i], row.ys[i], row.z, row.tw);
            o.top = 0;
            this.snap(o);
          }
          o.tpos.copy(this.toWorld(row.xs[i], row.ys[i], row.z));
          o.tsc = this.worldW(row.xs[i], row.ys[i], row.z, row.tw);
          // regra 107.4: gasta = virada 90° de lado; atordoada = de cabeça para baixo (180°),
          // sempre a partir do dono (as do oponente já ficam viradas para ele)
          o.trz = row.rz[i];
          if (this.ghost && this.ghost.uid === u.uid) {
            o.tpos.copy(this.toWorldView(this.ghost.sx, this.ghost.sy, row.z + 1.2));
            o.trz = 0;
          }
          o.trx = 0;
          o.top = this.ghost && this.ghost.uid === u.uid ? 0.6 : 1;
          o.group.renderOrder = this.ghost && this.ghost.uid === u.uid ? 45 : row.z * 100;
          this.redrawTile(o, u);
        });
      }
    }
    for (const [uid, o] of this.units) {
      if (!seen.has(uid) && !o.dying) {
        this.dispose(o);
        this.units.delete(uid);
      }
    }
    this.layoutItems();
    this.layoutRankMarks();
    this.placeSplit();
    this.layoutHand();
    this.layoutOppHand();
    this.layoutPiles();
  }

  /**
   * Itens equipados: presos atrás do personagem, do mesmo tamanho e com a mesma borda, saindo só
   * pelo topo da carta o bastante para mostrar a faixa de cima (nome e bônus). Assim o bônus do
   * item fica logo acima do bônus do personagem (arma sobre o ATK à esquerda, armadura sobre a CA
   * à direita). O item acompanha o giro do personagem: nunca fica deitado sob uma carta em pé.
   * Item gasto fica escurecido.
   */
  layoutItems(): void {
    const seen = new Set<number>();
    for (const p of this.allSeats) {
      for (const row of this.rowLayout(p)) {
        row.units.forEach((u, i) => {
          const r = row.rz[i];
          const ux = Math.round(-Math.sin(r));
          const uy = Math.round(-Math.cos(r));
          u.items.forEach((it, k) => {
            seen.add(it.uid);
            let o = this.items.get(it.uid);
            const off = (k + 1) * ITEM_STEP * row.th; // em alturas de tela
            const sx = row.xs[i] + (ux * off * this.h) / this.w;
            const sy = row.ys[i] + uy * off;
            const z = row.z - 0.003 - k * 0.001;
            if (!o) {
              o = this.makeObj('card', it.uid, it.id, u.owner);
              o.hud = false;
              this.items.set(it.uid, o);
              o.tpos.copy(this.toWorld(sx, sy, z + 2));
              o.tsc = this.worldW(row.xs[i], row.ys[i], z, row.tw);
              this.snap(o);
            }
            o.tpos.copy(this.toWorld(sx, sy, z));
            o.tsc = this.worldW(row.xs[i], row.ys[i], z, row.tw);
            // Só equipamento (arma, escudo, armadura, elmo, arco) gira junto com o personagem; montaria, familiar, forma etc.
            // ficam em pé e só deitam quando o próprio item é gasto por uma ordem dele (decisão do usuário, 15/12/2026).
            const d = def(it.id);
            const gear = (d.traits.some((t) => ['Weapon', 'Shield', 'Armor', 'Helm', 'Bow'].includes(t)) || /Arma|Escudo|Armadura|Elmo|Arco|Manopla/.test(d.typeline ?? '')); // arma/escudo/armadura/elmo/arco acompanha o portador gasto, mesmo com ordem própria (Hod's Legacy, Hunting Staff...)
            const giro = (x: string) => (x === 'spent' ? -Math.PI / 2 : x === 'stunned' ? -Math.PI : 0);
            // Arma/escudo/etc. acompanha o personagem gasto; mas se o PERSONAGEM está pronto e o próprio item foi
            // gasto por uma ordem dele (Hunting Staff, Hod's Legacy, Fatestring Bow...), ele deita sozinho.
            o.trz = gear ? (u.orient === 'ready' ? r + giro(it.orient) : r) : r - giro(u.orient) + giro(it.orient);
            o.top = 1;
            o.group.renderOrder = z * 100;
            o.owner = u.owner;
            (o.front.material as THREE.MeshBasicMaterial).color.setScalar(it.orient === 'ready' ? 1 : 0.6);
          });
        });
      }
    }
    for (const [uid, o] of this.items) {
      if (!seen.has(uid)) {
        this.dispose(o);
        this.items.delete(uid);
      }
    }
  }

  /**
   * Marcas das fileiras gravadas na mesa: uma moldura sob cada fileira (com o espaço dos itens)
   * e o nome dela ao lado ("1ª fileira", "2ª fileira"...), como na mesa do vídeo da editora.
   */
  /** Nomes das fileiras na mesa: só para o tutorial (desligado na partida normal). */
  showRankMarks = false;

  layoutRankMarks(): void {
    if (!this.showRankMarks) {
      if (this.rankMarks.length) {
        for (const m of this.rankMarks) this.scene.remove(m);
        this.rankMarks = [];
        this.rankSig = '';
      }
      return;
    }
    const marks: { cx: number; y0: number; y1: number; x0: number; x1: number; label: string; mine: boolean }[] = [];
    for (const p of [this.me, this.topSeat]) {
      const mine = p === this.me;
      for (const row of this.rowLayout(p)) {
        if (!row.units.length) continue;
        let x0 = 1;
        let x1 = 0;
        row.units.forEach((u, i) => {
          const hw = (u.orient === 'spent' ? (row.th * this.h) / this.w : row.tw) / 2;
          x0 = Math.min(x0, row.xs[i] - hw);
          x1 = Math.max(x1, row.xs[i] + hw);
        });
        const extra = Math.max(0, ...row.units.map((u) => u.items.length)) * ITEM_STEP * row.th;
        const y0 = mine ? row.top - extra : row.top;
        const y1 = mine ? row.top + row.th : row.top + row.th + extra;
        const padX = row.tw * 0.12;
        const padY = row.th * 0.05;
        marks.push({ cx: (x0 + x1) / 2, x0: x0 - padX, x1: x1 + padX, y0: y0 - padY, y1: y1 + padY, label: `${row.k + 1}ª fileira`, mine });
      }
    }
    const sig = this.w + 'x' + this.h + JSON.stringify(marks.map((m) => [m.x0, m.x1, m.y0, m.y1, m.label].map((v) => (typeof v === 'number' ? v.toFixed(3) : v))));
    if (sig === this.rankSig) return;
    this.rankSig = sig;
    for (const m of this.rankMarks) {
      this.scene.remove(m);
      ((m.material as THREE.MeshBasicMaterial).map as THREE.Texture | null)?.dispose();
      (m.material as THREE.Material).dispose();
      m.geometry.dispose();
    }
    this.rankMarks = [];
    const z = 0.004;
    for (const mk of marks) {
      // moldura: quatro cantos no mundo (o plano da mesa), desenho em canvas
      const a = this.toWorld(mk.x0, mk.y0, z);
      const b = this.toWorld(mk.x1, mk.y0, z);
      const c = this.toWorld(mk.x1, mk.y1, z);
      const d = this.toWorld(mk.x0, mk.y1, z);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([d.x, d.y, z, c.x, c.y, z, b.x, b.y, z, a.x, a.y, z], 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      const pxW = Math.round((mk.x1 - mk.x0) * this.w * 2);
      const pxH = Math.round((mk.y1 - mk.y0) * this.h * 2);
      const cv = document.createElement('canvas');
      cv.width = Math.max(16, Math.min(2048, pxW));
      cv.height = Math.max(16, Math.min(2048, pxH));
      const g = cv.getContext('2d')!;
      g.fillStyle = 'rgba(10,4,2,0.28)';
      g.fillRect(0, 0, cv.width, cv.height);
      g.strokeStyle = mk.mine ? 'rgba(150,230,160,0.35)' : 'rgba(240,140,120,0.35)';
      g.lineWidth = 3;
      g.setLineDash([10, 7]);
      g.strokeRect(2, 2, cv.width - 4, cv.height - 4);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const band = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      band.renderOrder = -6;
      this.scene.add(band);
      this.rankMarks.push(band);
      // nome da fileira à esquerda
      const lc = document.createElement('canvas');
      lc.width = 320;
      lc.height = 80;
      const lg = lc.getContext('2d')!;
      lg.font = 'bold 44px Oxanium, sans-serif';
      lg.textAlign = 'right';
      lg.textBaseline = 'middle';
      lg.fillStyle = 'rgba(0,0,0,0.6)';
      lg.fillText(mk.label, 314, 43);
      lg.fillStyle = mk.mine ? 'rgba(200,240,200,0.75)' : 'rgba(250,200,185,0.75)';
      lg.fillText(mk.label, 312, 40);
      const lt = new THREE.CanvasTexture(lc);
      lt.colorSpace = THREE.SRGBColorSpace;
      const lw = Math.min(0.09, ((mk.y1 - mk.y0) * this.h * 3.2) / this.w);
      const lx = mk.x0 - 0.008 - lw / 2;
      const ly = (mk.y0 + mk.y1) / 2;
      const ww = this.worldW(lx, ly, z, lw);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.25), new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false }));
      label.position.copy(this.toWorld(lx, ly, z));
      label.scale.setScalar(ww);
      label.renderOrder = -6;
      this.scene.add(label);
      this.rankMarks.push(label);
    }
  }

  /** Sombra da manobra: o personagem segue o dedo, meio transparente. null = solta. */
  setGhost(uid: number | null, sx = 0, sy = 0): void {
    if (uid === null) {
      if (!this.ghost) return;
      this.ghost = null;
      this.sync();
      return;
    }
    this.ghost = { uid, sx, sy };
    const o = this.units.get(uid);
    if (!o) return;
    o.tpos.copy(this.toWorld(sx, sy, 1.3));
    o.trz = 0;
    o.top = 0.6;
    o.group.renderOrder = 45;
  }

  markUnit(uid: number | null): void {
    this.markedUid = uid;
  }

  itemAt(uid: number): Obj | undefined {
    return this.items.get(uid);
  }

  redrawTile(o: Obj, u: Unit): void {
    const e = this.e;
    const im = cardImg(u.id);
    const sig = JSON.stringify([u.orient, u.wounds, u.items, u.perm, e.atkBonus(u), e.ac(u), e.hp(u), u.warlord, !!(im && im.complete && im.naturalWidth)]);
    if (sig === o.sig) return;
    o.sig = sig;
    drawTile(o.canvas!, e, u, { mine: u.owner === this.me });
    o.tex!.needsUpdate = true;
  }

  /** Lugar da carta "à espera": pequena, na lateral direita, sem cobrir as fileiras. */
  asidePose(): { sx: number; sy: number; ch: number; rz: number; z: number } {
    return this.tall ? { sx: 0.885, sy: 0.55, ch: 0.12, rz: 0, z: HAND_Z + 0.6 } : { sx: 0.89, sy: 0.42, ch: 0.3, rz: 0, z: HAND_Z + 0.6 };
  }

  handPose(i: number, n: number, open: boolean, selected: boolean): { sx: number; sy: number; ch: number; rz: number; z: number } {
    const off = i - (n - 1) / 2;
    if (open && this.tall) {
      // em pé: mão aberta embaixo, larga
      const ch = 0.3;
      const cw = (ch * this.h) / CARD_RATIO / this.w;
      const spacing = Math.min(cw * 1.02, 0.86 / Math.max(1, n));
      const ang = THREE.MathUtils.degToRad(Math.min(2.5, 16 / n));
      let sy = 0.64 + off * off * 0.004;
      let s = ch;
      if (selected) {
        sy -= 0.08;
        s *= 1.12;
      }
      return { sx: 0.5 + off * spacing, sy, ch: s, rz: selected ? 0 : -off * ang, z: HAND_Z + 0.4 + i * 0.02 + (selected ? 0.5 : 0) };
    }
    if (this.tall) {
      // em pé: mão fechada embaixo no meio, só o topo aparecendo
      const ch = 0.15;
      const spacing = Math.min(0.11, 0.62 / Math.max(1, n));
      const ang = THREE.MathUtils.degToRad(Math.min(4.5, 30 / n));
      return { sx: 0.5 + off * spacing, sy: 0.945 + ch / 2 + off * off * 0.002, ch, rz: -off * ang, z: HAND_Z + i * 0.02 };
    }
    if (open) {
      // deitado: a mão aberta fica na faixa livre entre o baralho (esquerda) e o Passar/Ordens (direita)
      const [x0, x1] = [0.175, 0.755];
      const room = x1 - x0;
      const wOf = (c: number) => (c * this.h) / CARD_RATIO / this.w;
      // cartas lado a lado sem cobrir se couber; senão diminui até 0,36 e aí encavala
      let ch = 0.47;
      while (ch > 0.36 && n * wOf(ch) * 1.02 > room) ch -= 0.01;
      const cw = wOf(ch);
      const spacing = n > 1 ? Math.min(cw * 1.02, (room - cw) / (n - 1)) : 0;
      const ang = THREE.MathUtils.degToRad(Math.min(2.5, 16 / n));
      let sy = 0.5 + ch / 2 + off * off * 0.006;
      let s = ch;
      if (selected) {
        sy -= 0.12;
        s *= 1.12;
      }
      return { sx: (x0 + x1) / 2 + off * spacing, sy, ch: s, rz: selected ? 0 : -off * ang, z: HAND_Z + 0.4 + i * 0.02 + (selected ? 0.5 : 0) };
    }
    if (!this.camCtl.on) {
      // celular e tablet: a mão fechada cabe inteira entre a coluna do exército e o botão (antes a última carta ficava atrás dele)
      const ch = 0.24;
      const cw = (ch * this.h) / CARD_RATIO / this.w;
      const [x0, x1] = [0.55, 0.785];
      const spacing = n > 1 ? Math.min(0.055, (x1 - x0 - cw) / (n - 1)) : 0;
      const ang = THREE.MathUtils.degToRad(Math.min(3, 20 / n));
      return { sx: (x0 + x1) / 2 + off * spacing, sy: 0.9 + ch / 2 + off * off * 0.002, ch, rz: -off * ang, z: HAND_Z + i * 0.02 };
    }
    const ch = 0.3;
    const spacing = Math.min(0.04, 0.24 / Math.max(1, n));
    const ang = THREE.MathUtils.degToRad(Math.min(4.5, 30 / n));
    // mão fechada embaixo à direita, só a borda de cima aparecendo, longe da coluna das fileiras
    return { sx: 0.69 + off * spacing, sy: 0.915 + ch / 2 + off * off * 0.0035, ch, rz: -off * ang, z: HAND_Z + i * 0.02 };
  }

  layoutHand(): void {
    const hand = this.st.players[this.me].hand;
    document.body.classList.toggle('handopen', this.handOpen);
    const seen = new Set<number>();
    hand.forEach((c, i) => {
      seen.add(c.uid);
      let o = this.hand.get(c.uid);
      if (!o) {
        o = this.makeObj('card', c.uid, c.id, this.me);
        this.hand.set(c.uid, o);
        this.placeAtDeck(o, this.me);
      }
      if (this.dragging?.uid === c.uid) return;
      if (this.drawHold.has(c.uid)) {
        this.placeAtDeck(o, this.me);
        o.tfy = Math.PI;
        return;
      }
      const pz = this.aside === c.uid ? this.asidePose() : this.handPose(i, hand.length, this.handOpen, this.selected === c.uid);
      const cw = (pz.ch * this.h) / CARD_RATIO / this.w;
      o.tpos.copy(this.toWorld(pz.sx, pz.sy, pz.z));
      o.tsc = this.worldW(pz.sx, pz.sy, pz.z, cw);
      o.trz = pz.rz;
      o.trx = TILT;
      o.tfy = 0;
      o.top = this.discardMarks.has(c.uid) ? 0.45 : 1;
      o.group.renderOrder = 200 + i;
    });
    for (const [uid, o] of this.hand) {
      if (!seen.has(uid) && !o.locked) {
        this.dispose(o);
        this.hand.delete(uid);
      }
    }
  }

  layoutOppHand(): void {
    const op = this.st.players[this.topSeat];
    // com mais de 2 jogadores a mão dos outros aparece nas etiquetas dos cantos
    const n = this.st.players.length > 2 ? 0 : (op.handCount ?? op.hand.length);
    while (this.oppHand.length < n) {
      const o = this.makeObj('back', -1, '', this.topSeat);
      this.placeAtDeck(o, this.topSeat);
      this.oppHand.push(o);
    }
    while (this.oppHand.length > n) this.dispose(this.oppHand.pop()!);
    this.oppHand.forEach((o, i) => {
      const off = i - (n - 1) / 2;
      const ch = this.tall ? 0.075 : 0.17;
      const sx = this.tall ? 0.5 + off * 0.045 : 0.25 + off * 0.022;
      const sy = 0.0 + off * off * 0.003;
      const z = HAND_Z - 1 + i * 0.01;
      o.tpos.copy(this.toWorld(sx, sy, z));
      o.tsc = this.worldW(sx, sy, z, (ch * this.h) / CARD_RATIO / this.w);
      o.trz = Math.PI + off * 0.07;
      o.trx = TILT;
      o.tfy = Math.PI;
      o.group.renderOrder = 150 + i;
    });
  }

  /** Mesa em pé (celular na vertical). */
  get tall(): boolean {
    return this.h > this.w;
  }

  pileSpot(p: number, what: 'deck' | 'discard'): { sx: number; sy: number; ch: number } {
    const mine = p === this.me;
    const side = this.sideOf(p);
    if (side === 'left') return { sx: what === 'deck' ? 0.045 : 0.1, sy: 0.25, ch: 0.11 };
    if (side === 'right') return { sx: what === 'deck' ? 0.955 : 0.9, sy: 0.66, ch: 0.11 };
    if (side === 'top' && this.st.players.length > 2) return { sx: what === 'deck' ? 0.955 : 0.9, sy: 0.25, ch: 0.11 };
    // descarte com a face para cima, ao lado do baralho do mesmo jogador
    if (this.tall) {
      // seu baralho embaixo à esquerda, seu descarte embaixo à direita (acima do botão)
      if (what === 'deck') return mine ? { sx: 0.1, sy: 0.815, ch: 0.085 } : { sx: 0.9, sy: 0.17, ch: 0.08 };
      return mine ? { sx: 0.9, sy: 0.75, ch: 0.08 } : { sx: 0.9, sy: 0.3, ch: 0.08 };
    }
    // do tamanho das cartas da mesa (antes eram bem maiores, quase o dobro)
    if (what === 'deck') return mine ? { sx: 0.11, sy: 0.71, ch: 0.15 } : { sx: 0.71, sy: 0.13, ch: 0.13 };
    return mine ? { sx: 0.18, sy: 0.71, ch: 0.15 } : { sx: 0.77, sy: 0.13, ch: 0.13 };
  }

  placeAtDeck(o: Obj, p: number): void {
    const s = this.pileSpot(p, 'deck');
    o.tpos.copy(this.toWorld(s.sx, s.sy, 0.5));
    o.tsc = this.worldW(s.sx, s.sy, 0.5, (s.ch * this.h) / CARD_RATIO / this.w);
    o.trz = p === this.me ? 0 : Math.PI;
    o.tfy = Math.PI;
    o.trx = 0;
    this.snap(o);
  }

  layoutPiles(): void {
    for (const g of this.piles.deck) this.hudGroup.remove(g);
    this.piles.deck = [];
    for (const p of this.allSeats) {
      const pl = this.st.players[p];
      const n = pl.deckCount ?? pl.deck.length;
      const s = this.pileSpot(p, 'deck');
      // volume: uma camada a cada ~3 cartas (até 16), bem juntas, como um maço de verdade
      const layers = n > 0 ? Math.max(2, Math.min(16, Math.ceil(n / 3))) : 0;
      const g = new THREE.Group();
      const wsc = this.worldW(s.sx, s.sy, 0, (s.ch * this.h) / CARD_RATIO / this.w);
      for (let k = 0; k < layers; k++) {
        // as de baixo mostram só a borda clara (miolo do maço); a de cima, o verso
        const m = new THREE.Mesh(this.cardGeo, new THREE.MeshBasicMaterial({ map: cardBack(p === this.me), alphaMap: cardAlpha(), transparent: true, color: k === layers - 1 ? 0xffffff : k % 2 ? 0xb8ad98 : 0x8f8676 }));
        // pilha de verdade: cada carta um pouco fora do lugar, uma delas puxada para o lado
        const j = (a: number) => Math.sin((p + 1) * 91.7 + k * 37.3 + a) * 0.5;
        const pulled = k === layers - 3 ? 1 : 0;
        m.position.set(k * 0.004 + j(1) * 0.012 + pulled * 0.05, k * 0.006 + j(2) * 0.012 - pulled * 0.015, k * 0.012);
        m.rotation.z = j(3) * 0.05 + pulled * 0.06;
        g.add(m);
      }
      g.position.copy(this.toWorld(s.sx, s.sy, 0.02));
      g.scale.setScalar(wsc);
      g.rotation.z = p === this.me ? 0 : Math.PI;
      g.userData.pile = { p, what: 'deck' };
      this.hudGroup.add(g);
      this.piles.deck.push(g);
    }
    // lugar do descarte sempre marcado (mesmo vazio), para o jogador saber onde ele fica
    for (const p of this.allSeats) {
      const s = this.pileSpot(p, 'discard');
      const g = new THREE.Group();
      const m = new THREE.Mesh(this.cardGeo, new THREE.MeshBasicMaterial({ color: 0xd9b45a, alphaMap: cardAlpha(), transparent: true, opacity: 0.22, depthWrite: false }));
      g.add(m);
      g.position.copy(this.toWorld(s.sx, s.sy, 0.01));
      g.scale.setScalar(this.worldW(s.sx, s.sy, 0.01, (s.ch * this.h) / CARD_RATIO / this.w));
      g.rotation.z = p === this.me ? 0 : Math.PI;
      g.userData.pile = { p, what: 'discard' };
      this.hudGroup.add(g);
      this.piles.deck.push(g);
    }
    // descarte: carta do topo
    for (const o of this.piles.discard) this.dispose(o);
    this.piles.discard = [];
    for (const p of this.allSeats) {
      const pl = this.st.players[p];
      const top = pl.discard[pl.discard.length - 1];
      if (!top) continue;
      const s = this.pileSpot(p, 'discard');
      const o = this.makeObj('card', top.uid, top.id, p);
      o.tpos.copy(this.toWorld(s.sx, s.sy, 0.03));
      o.tsc = this.worldW(s.sx, s.sy, 0.03, (s.ch * this.h) / CARD_RATIO / this.w);
      o.trz = p === this.me ? 0 : Math.PI;
      this.snap(o);
      o.group.userData.pile = { p, what: 'discard' };
      this.piles.discard.push(o);
    }
  }

  // ------------------------------------------------------------------ animações

  /**
   * Abertura da partida (como no vídeo de guia rápido da editora): as cartas vêm voando e
   * empilham formando cada baralho; depois as cartas da formação saem do baralho, viram no
   * ar e pousam no lugar, da 1ª fileira até o Warlord; por fim a mão é distribuída.
   */
  async intro(): Promise<void> {
    const hold = (o: Obj) => {
      o.locked = 1;
      o.group.visible = false;
      o.shadow.visible = false;
    };
    const units = [...this.units.values()];
    const hand = [...this.hand.values(), ...this.oppHand];
    units.forEach(hold);
    hand.forEach(hold);
    // 1) baralhos
    const decks = this.piles.deck.map((g, gi) => {
      const kids = g.children.map((m) => ({ m, to: m.position.clone(), rz: m.rotation.z }));
      for (const { m } of kids) m.visible = false;
      return { g, gi, kids };
    });
    const drops: Promise<void>[] = [];
    for (const { gi, kids } of decks)
      kids.forEach(({ m, to, rz }, k) => {
        const side = gi === 0 ? -1 : 1;
        const from = new THREE.Vector3(to.x + side * (3 + k * 0.4), to.y + 2.5, to.z + 9);
        drops.push(
          this.wait(k * 80 + gi * 50).then(() => {
            m.visible = true;
            return this.tween(360, (t) => {
              const e = easeOut(t);
              m.position.lerpVectors(from, to, e);
              m.rotation.z = rz + (1 - e) * side * 1.4;
            });
          }),
        );
      });
    await Promise.all(drops);
    // 2) formação
    const fly = (o: Obj, p: number, dur: number) => {
      const s = this.pileSpot(p, 'deck');
      const from = this.toWorld(s.sx, s.sy, 0.3);
      if (!o.hud) from.add(this.hudDelta); // personagem: sai do baralho (tela) e pousa na mesa
      const sc0 = this.worldW(s.sx, s.sy, 0.3, (s.ch * this.h) / CARD_RATIO / this.w);
      const to = o.tpos.clone();
      const rz0 = p === this.me ? 0 : Math.PI;
      const fy1 = o.tfy;
      o.group.visible = true;
      o.shadow.visible = true;
      return this.tween(dur, (t) => {
        const e = ease(t);
        o.pos.lerpVectors(from, to, e);
        o.pos.z += Math.sin(Math.PI * e) * 2.2;
        o.sc = sc0 + (o.tsc - sc0) * e;
        o.rz = rz0 + (o.trz - rz0) * e;
        o.fy = Math.PI + (fy1 - Math.PI) * e;
      }).then(() => {
        o.locked = 0;
      });
    };
    const order: Obj[][] = [];
    for (const p of this.allSeats)
      this.st.players[p].ranks.forEach((row, k) => {
        (order[k] ??= []).push(...row.map((u) => this.units.get(u.uid)!).filter(Boolean));
      });
    const lands: Promise<void>[] = [];
    let d = 0;
    for (const rank of order)
      for (const o of rank) {
        lands.push(this.wait(d).then(() => fly(o, o.owner, 480)));
        d += 95;
      }
    await Promise.all(lands);
    // 3) mão
    const deals: Promise<void>[] = [];
    hand.forEach((o, i) => deals.push(this.wait(i * 70).then(() => fly(o, this.hand.has(o.uid) && o.owner === this.me ? this.me : this.topSeat, 380))));
    await Promise.all(deals);
  }

  tween(dur: number, fn: (k: number) => void): Promise<void> {
    return new Promise((res) => this.tweens.push({ t0: this.time, dur: dur / 1000, fn, res }));
  }

  wait(ms: number): Promise<void> {
    return this.tween(ms, () => {});
  }

  /** Carta da mão (ou do oponente) voa até o lugar do personagem. */
  async animPlay(player: number, uid: number): Promise<void> {
    const ho = this.hand.get(uid);
    let start: THREE.Vector3;
    let startSc: number;
    if (ho) {
      start = ho.pos.clone();
      startSc = ho.sc;
      this.dispose(ho);
      this.hand.delete(uid);
    } else {
      start = this.toWorld(0.25, 0.05, HAND_Z - 1);
      startSc = 1.2;
    }
    this.sync();
    const o = this.units.get(uid);
    if (!o) return;
    o.pos.copy(start);
    o.hud = true; // enquanto é mostrada grande, fica presa à tela
    o.sc = startSc * 1.25;
    o.op = 1;
    o.rx = TILT;
    o.locked = 1;
    // primeiro mostra a carta grande por um instante (as duas pessoas veem o que entrou)
    const [shx, shy, shh] = this.tall ? [0.8, 0.5, 0.2] : [0.78, 0.45, 0.5];
    const show = this.toWorld(shx, shy, HAND_Z);
    const showSc = this.worldW(shx, shy, HAND_Z, (shh * this.h) / CARD_RATIO / this.w);
    const p0 = o.pos.clone();
    const s0 = o.sc;
    const rz0 = o.rz;
    // contadores saem de cena enquanto a carta grande estiver na frente (do voo de ida ao de volta)
    document.body.classList.add('showcard');
    await this.tween(300, (k) => {
      const e = easeOut(k);
      o.pos.lerpVectors(p0, show, e);
      o.sc = THREE.MathUtils.lerp(s0, showSc, e);
      o.rz = THREE.MathUtils.lerp(rz0, 0, e);
      o.rx = TILT;
    });
    o.glowOn = 1;
    o.glowCol.set(player === this.me ? 0x5fe0ff : 0xff7a50);
    // fica à mostra 2,2 s (sua) ou 3 s (do oponente); um toque na tela pula
    let skipH: (() => void) | null = null;
    const skip = new Promise<void>((res) => {
      skipH = () => res();
      setTimeout(() => window.addEventListener('pointerdown', skipH!, { capture: true }), 250);
    });
    await Promise.race([this.wait(player === this.me ? 2200 : 3000), skip]);
    if (skipH) window.removeEventListener('pointerdown', skipH, { capture: true });
    o.glowOn = 0;
    o.pos.add(this.hudDelta);
    o.hud = false;
    const from = o.pos.clone();
    const to = o.tpos.clone();
    const sc0 = o.sc;
    await this.tween(420, (k) => {
      const e = ease(k);
      o.pos.lerpVectors(from, to, e);
      o.pos.z += Math.sin(k * Math.PI) * 1.2;
      o.sc = THREE.MathUtils.lerp(sc0, o.tsc, e);
      o.rx = TILT * (1 - e);
      o.rz = THREE.MathUtils.lerp(0, o.trz, e);
    });
    o.locked = 0;
    // uma ação ainda aberta continua grande na tela
    if (!this.actions.length) document.body.classList.remove('showcard');
    this.burst(o.tpos, 0xffe2a0, 16, 0.08);
    this.shake = Math.max(this.shake, 0.06);
  }

  async animEquip(uid: number, id: string, unitUid: number): Promise<void> {
    const target = this.units.get(unitUid);
    let o = this.hand.get(uid);
    if (o) this.hand.delete(uid);
    else {
      o = this.makeObj('card', uid, id, this.topSeat);
      const s = this.toWorld(0.25, 0.05, HAND_Z - 1);
      o.tpos.copy(s);
      o.tsc = 1.6;
      o.trx = TILT;
      this.snap(o);
    }
    if (!target) {
      this.dispose(o);
      return;
    }
    const oo = o;
    oo.locked = 1;
    this.flying.add(oo);
    const from = oo.pos.clone();
    const sc0 = oo.sc;
    // primeiro mostra a carta grande
    const show = this.toWorld(0.62, 0.42, HAND_Z);
    const showSc = this.worldW(0.62, 0.42, HAND_Z, (0.36 * this.h) / CARD_RATIO / this.w);
    await this.tween(300, (k) => {
      const e = easeOut(k);
      oo.pos.lerpVectors(from, show, e);
      oo.sc = THREE.MathUtils.lerp(sc0, showSc, e);
      oo.rz = THREE.MathUtils.lerp(oo.rz, 0, e);
      oo.fy = THREE.MathUtils.lerp(oo.fy, 0, e);
      oo.rx = TILT;
    });
    await this.wait(380);
    const to = target.pos.clone().sub(this.hudDelta);
    await this.tween(330, (k) => {
      const e = ease(k);
      oo.pos.lerpVectors(show, to, e);
      oo.sc = THREE.MathUtils.lerp(showSc, target.sc * 0.4, e);
      oo.op = 1 - e * 0.8;
    });
    this.flying.delete(oo);
    this.dispose(oo);
    this.burst(target.pos, 0xfff0a0, 14, 0.07);
    this.sync();
  }

  async showAction(uid: number, id: string, owner: number): Promise<void> {
    let o = this.hand.get(uid);
    if (o) this.hand.delete(uid);
    else {
      o = this.makeObj('card', uid, id, owner);
      o.tpos.copy(this.toWorld(0.25, 0.04, HAND_Z - 1));
      o.tsc = 1.5;
      o.tfy = Math.PI;
      this.snap(o);
    }
    const n = this.actions.push(o) - 1;
    o.locked = 1;
    const from = o.pos.clone();
    const sc0 = o.sc;
    const fy0 = o.fy;
    // a ação fica de lado enquanto você escolhe o alvo (no centro ela cobria as fileiras)
    const [ax, ay, ah] = this.tall ? [0.885, 0.55, 0.12] : [0.8, 0.43, 0.4];
    // a reação fica um pouco deslocada, por cima da ação que ela interrompeu
    const to = this.toWorld(ax - 0.05 * n, ay + 0.05 * n, HAND_Z + 0.2 * n);
    const tsc = this.worldW(ax, ay, HAND_Z, (ah * this.h) / CARD_RATIO / this.w);
    document.body.classList.add('showcard');
    await this.tween(380, (k) => {
      const e = easeOut(k);
      o!.pos.lerpVectors(from, to, e);
      o!.sc = THREE.MathUtils.lerp(sc0, tsc, e);
      o!.fy = THREE.MathUtils.lerp(fy0, 0, e);
      o!.rz = 0;
      o!.rx = TILT;
    });
    o.glowOn = 1;
    o.glowCol.set(owner === this.me ? 0x5fe0ff : 0xff7a50);
    await this.wait(650);
  }

  async hideAction(uid: number): Promise<void> {
    const i = this.actions.map((a) => a.uid).lastIndexOf(uid);
    if (i < 0) return;
    const [o] = this.actions.splice(i, 1);
    this.flying.add(o);
    const from = o.pos.clone();
    const s = this.pileSpot(o.owner, 'discard');
    const to = this.toWorld(s.sx, s.sy, 0.05);
    const sc0 = o.sc;
    const tsc = this.worldW(s.sx, s.sy, 0.05, (s.ch * this.h) / CARD_RATIO / this.w);
    o.glowOn = 0;
    await this.tween(300, (k) => {
      const e = ease(k);
      o.pos.lerpVectors(from, to, e);
      o.sc = THREE.MathUtils.lerp(sc0, tsc, e);
      o.rx = TILT * (1 - e);
    });
    this.flying.delete(o);
    this.dispose(o);
    if (!this.actions.length) document.body.classList.remove('showcard');
    this.sync();
  }

  /** Cartas em voo fora da mão e da mesa (item indo para o personagem): o quadro a quadro também as move. */
  private flying = new Set<Obj>();

  /** Cartas compradas que ainda esperam em cima do baralho (saem uma por vez). */
  private drawHold = new Set<number>();

  /** Compra: as cartas saem do baralho uma de cada vez e voam para a mão. */
  async animDraw(player: number, n: number, uids: number[] = [], onEach?: () => void): Promise<void> {
    if (player !== this.me || !uids.length) {
      this.sync();
      await this.wait(player === this.me ? 360 + n * 60 : 250 + n * 120);
      return;
    }
    for (const u of uids) this.drawHold.add(u);
    this.sync();
    for (const u of uids) {
      await this.wait(260);
      this.drawHold.delete(u);
      onEach?.();
      this.sync();
    }
    await this.wait(420);
  }

  floatAt(uid: number): { x: number; y: number } | null {
    const o = this.units.get(uid);
    if (!o) return null;
    return this.toScreen(o.pos);
  }

  async lunge(aUid: number, tUid: number, hit: boolean): Promise<void> {
    const a = this.units.get(aUid);
    const t = this.units.get(tUid);
    if (!a || !t) return;
    a.locked = 1;
    const from = a.pos.clone();
    const dir = t.pos.clone().sub(from);
    const mid = from.clone().add(dir.multiplyScalar(0.62));
    const rz0 = a.rz;
    await this.tween(200, (k) => {
      const e = easeOut(k);
      a.pos.lerpVectors(from, mid, e);
      a.pos.z = from.z + Math.sin(k * Math.PI * 0.5) * 1.6;
      a.rz = rz0 + Math.sin(k * Math.PI) * 0.25;
    });
    if (hit) {
      this.burst(t.pos, 0xffc070, 26, 0.14);
      this.slash(t.pos);
      this.shake = 0.22;
      this.knock(t);
    } else this.burst(t.pos, 0x9fb7ff, 8, 0.06);
    await this.tween(260, (k) => {
      const e = ease(k);
      a.pos.lerpVectors(mid, from, e);
      a.pos.z = from.z + (1 - e) * 1.6;
      a.rz = rz0;
    });
    a.locked = 0;
  }

  private knock(t: Obj): void {
    const base = t.tpos.clone();
    t.locked = 1;
    this.tween(260, (k) => {
      t.pos.copy(base);
      t.pos.x += Math.sin(k * 30) * 0.12 * (1 - k);
      t.pos.z = base.z + Math.sin(k * Math.PI) * 0.5;
    }).then(() => (t.locked = 0));
  }

  async projectile(aUid: number, tUid: number, hit: boolean, fire: boolean): Promise<void> {
    const a = this.units.get(aUid);
    const t = this.units.get(tUid);
    if (!a || !t) return;
    const col = fire ? 0xff7a2a : 0x8fd8ff;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: col }));
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: this.shadowTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.rotation.x = TILT;
    orb.add(halo);
    this.scene.add(orb);
    const from = a.pos.clone();
    const to = t.pos.clone();
    if (!hit) to.add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.8, 0));
    await this.tween(520, (k) => {
      orb.position.lerpVectors(from, to, k);
      orb.position.z += Math.sin(k * Math.PI) * 3.2;
      if (Math.random() < 0.7) this.spark(orb.position, col, 0.04, 0.5);
    });
    this.scene.remove(orb);
    if (hit) {
      this.burst(t.pos, col, 30, 0.16);
      this.shake = 0.2;
      this.knock(t);
    }
  }

  async animDeath(uid: number): Promise<void> {
    const o = this.units.get(uid);
    if (!o) return;
    o.dying = true;
    o.locked = 1;
    const p0 = o.pos.clone();
    const sc0 = o.sc;
    const mat = o.front.material as THREE.MeshBasicMaterial;
    await this.tween(650, (k) => {
      o.pos.copy(p0);
      o.pos.z += k * 1.5;
      o.sc = sc0 * (1 + k * 0.15);
      o.op = 1 - k;
      mat.color.setRGB(1, 1 - k * 0.7, 1 - k * 0.8);
      if (Math.random() < 0.8) this.spark(o.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * sc0, (Math.random() - 0.5) * sc0 * 0.8, 0)), 0xff6a2a, 0.06, 0.9);
    });
    this.units.delete(uid);
    this.dispose(o);
    this.sync();
  }

  // ------------------------------------------------------------------ dado de 20 faces

  private diceTex: THREE.Texture | null = null;
  private diceNumTex: THREE.Texture | null = null;

  private makeDie(color: number, glass = false): THREE.Mesh {
    const geo = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
    if (!this.diceTex) {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 1024;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 20; i++) {
        const cx = (i % 5) * 204.8 + 102.4;
        const cy = Math.floor(i / 5) * 256 + 150;
        g.fillStyle = '#1a1008';
        g.font = 'bold 84px Oxanium, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(i + 1), cx, cy);
        if (i === 5 || i === 8) g.fillRect(cx - 26, cy + 40, 52, 6);
      }
      this.diceTex = new THREE.CanvasTexture(c);
      this.diceTex.colorSpace = THREE.SRGBColorSpace;
    }
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let f = 0; f < 20; f++) {
      const u0 = (f % 5) / 5;
      const v0 = 1 - (Math.floor(f / 5) + 1) / 4;
      const cw = 1 / 5;
      const chh = 1 / 4;
      uv.setXY(f * 3, u0 + cw * 0.5, v0 + chh * 0.95);
      uv.setXY(f * 3 + 1, u0 + cw * 0.02, v0 + chh * 0.1);
      uv.setXY(f * 3 + 2, u0 + cw * 0.98, v0 + chh * 0.1);
    }
    uv.needsUpdate = true;
    geo.computeVertexNormals();
    // dado escuro (rubi, safira, ônix…): números dourados acesos por cima da cor
    const dark = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l < 0.45;
    if (dark && !this.diceNumTex) {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 1024;
      const g = c.getContext('2d')!;
      g.fillStyle = '#000';
      g.fillRect(0, 0, 1024, 1024);
      g.fillStyle = '#fff';
      g.font = 'bold 84px Oxanium, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let i = 0; i < 20; i++) {
        const cx = (i % 5) * 204.8 + 102.4;
        const cy = Math.floor(i / 5) * 256 + 150;
        g.fillText(String(i + 1), cx, cy);
        if (i === 5 || i === 8) g.fillRect(cx - 26, cy + 40, 52, 6);
      }
      this.diceNumTex = new THREE.CanvasTexture(c);
    }
    const mat = dark
      ? new THREE.MeshStandardMaterial({ color, emissive: 0xffd98a, emissiveMap: this.diceNumTex, roughness: glass ? 0.12 : 0.35, metalness: 0.2, flatShading: true, transparent: glass, opacity: glass ? 0.82 : 1 })
      : new THREE.MeshStandardMaterial({ map: this.diceTex, color, roughness: glass ? 0.12 : 0.35, metalness: 0.15, flatShading: true, transparent: glass, opacity: glass ? 0.82 : 1 });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 60;
    return m;
  }

  /** Rola um d20 em 3D que para mostrando n. */
  async rollDie(n: number, sx: number, sy: number, color = 0xf2e2c0, ms = 900, glass = false): Promise<THREE.Mesh> {
    const die = this.makeDie(color, glass);
    const size = this.worldW(sx, sy, 4, 0.045);
    die.scale.setScalar(size);
    this.hudGroup.add(die);
    this.dice.push(die);
    // face n-1: normal e orientação final voltada para a câmera
    const geo = die.geometry as THREE.BufferGeometry;
    const pa = geo.getAttribute('position');
    const f = n - 1;
    const a = new THREE.Vector3().fromBufferAttribute(pa, f * 3);
    const b = new THREE.Vector3().fromBufferAttribute(pa, f * 3 + 1);
    const c = new THREE.Vector3().fromBufferAttribute(pa, f * 3 + 2);
    const normal = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    const up = a.clone().sub(b.clone().add(c).multiplyScalar(0.5)).normalize();
    const end = this.toWorld(sx, sy, 4);
    const toCam = this.camera.position.clone().sub(end).normalize();
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const q1 = new THREE.Quaternion().setFromUnitVectors(normal, toCam);
    const upAfter = up.clone().applyQuaternion(q1);
    const proj = camUp.clone().sub(toCam.clone().multiplyScalar(camUp.dot(toCam))).normalize();
    const upProj = upAfter.clone().sub(toCam.clone().multiplyScalar(upAfter.dot(toCam))).normalize();
    const ang = Math.atan2(new THREE.Vector3().crossVectors(upProj, proj).dot(toCam), upProj.dot(proj));
    const q2 = new THREE.Quaternion().setFromAxisAngle(toCam, ang);
    const qEnd = q2.multiply(q1);
    const start = end.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, -3, 3));
    const spin = new THREE.Vector3(Math.random() * 14 + 8, Math.random() * 14 + 8, Math.random() * 10);
    const qSpin = new THREE.Quaternion();
    await this.tween(ms, (k) => {
      const e = easeOut(k);
      die.position.lerpVectors(start, end, e);
      die.position.z += Math.abs(Math.sin(k * Math.PI * 2.5)) * (1 - k) * 2.5;
      qSpin.setFromEuler(new THREE.Euler(spin.x * (1 - e), spin.y * (1 - e), spin.z * (1 - e)));
      die.quaternion.copy(qSpin).slerp(qEnd, Math.min(1, k * 1.6));
    });
    die.quaternion.copy(qEnd);
    const endW = end.clone().add(this.hudDelta);
    if (n === 20) this.burst(endW, 0xffe070, 40, 0.18);
    if (n === 1) this.burst(endW, 0x8a2020, 20, 0.1);
    return die;
  }

  async clearDice(): Promise<void> {
    const ds = this.dice.splice(0);
    await this.tween(220, (k) => ds.forEach((d) => d.scale.multiplyScalar(1 - k * 0.25)));
    for (const d of ds) {
      this.hudGroup.remove(d);
      d.geometry.dispose();
      (d.material as THREE.Material).dispose();
    }
  }

  // ------------------------------------------------------------------ partículas

  spark(p: THREE.Vector3, col: number, speed: number, life: number): void {
    if (this.sparkData.length > 290) this.sparkData.shift();
    this.sparkData.push({
      p: p.clone(),
      v: new THREE.Vector3((Math.random() - 0.5) * speed * 60, (Math.random() - 0.5) * speed * 60, Math.random() * speed * 70),
      life,
      max: life,
      col: new THREE.Color(col),
    });
  }

  burst(p: THREE.Vector3, col: number, n: number, speed: number): void {
    for (let i = 0; i < n; i++) this.spark(p.clone().add(new THREE.Vector3(0, 0, 0.3)), col, speed, 0.5 + Math.random() * 0.4);
  }

  private slash(p: THREE.Vector3): void {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.16), new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(p).add(new THREE.Vector3(0, 0, 0.8));
    m.rotation.z = Math.PI / 4 + (Math.random() - 0.5) * 0.6;
    m.renderOrder = 70;
    this.scene.add(m);
    this.tween(240, (k) => {
      m.scale.set(0.3 + k * 1.2, 1 - k, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    }).then(() => {
      this.scene.remove(m);
      m.geometry.dispose();
    });
  }

  // ------------------------------------------------------------------ vagas na fileira

  showSlots(owner: number, rank: number, count: number): void {
    this.clearSlots();
    const rows = this.rowLayout(owner);
    const th = rows[0]?.th ?? 0.155;
    const mine = owner === this.me;
    const last = rows[rows.length - 1];
    const cy = rows[rank]?.cy ?? (last ? last.cy + (mine ? 1 : -1) * last.th * last.step : mine ? this.board().yc + 0.01 + th / 2 : this.board().yc - 0.01 - th / 2);
    const tw = rows[rank]?.tw ?? (th * this.h) / CARD_RATIO / this.w;
    const xs = rows[rank]?.xs ?? [];
    const z = (rows[rank]?.z ?? 0.05) + 0.02;
    const sorted = [...xs].sort((a, b) => a - b);
    for (let j = 0; j <= count; j++) {
      let sx: number;
      if (!sorted.length) sx = 0.5;
      else if (j === 0) sx = sorted[0] - tw * 0.62;
      else if (j === count) sx = sorted[count - 1] + tw * 0.62;
      else sx = (sorted[j - 1] + sorted[j]) / 2;
      const slotIndex = mine ? j : count - j;
      const p = this.toWorld(sx, cy, z);
      const wsz = this.worldW(sx, cy, z, tw * 0.36);
      const m = new THREE.Mesh(this.cardGeo, new THREE.MeshBasicMaterial({ map: this.glowTex, color: 0x6fe8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.position.copy(p);
      m.scale.set(wsz, wsz * 2.6, 1);
      m.userData.slot = slotIndex;
      m.userData.cardW = this.worldW(sx, cy, z, tw);
      m.userData.sx = sx;
      m.renderOrder = 80;
      this.scene.add(m);
      this.slots.push(m);
    }
  }

  /** Prévia de onde a carta vai entrar: a própria carta, transparente e piscando, naquela vaga. */
  slotGhost: { o: Obj; slot: number } | null = null;
  slotSel: number | null = null;

  previewSlot(slot: number | null, id?: string, owner = this.me): void {
    if (this.slotGhost) {
      this.dispose(this.slotGhost.o);
      this.slotGhost = null;
    }
    // a vaga escolhida fica dourada; as outras continuam azuis
    for (const x of this.slots) (x.material as THREE.MeshBasicMaterial).color.set(x.userData.slot === slot ? 0xffd060 : 0x6fe8ff);
    this.slotSel = slot;
    if (slot === null) return;
    const m = this.slots.find((x) => x.userData.slot === slot);
    if (!m || !id) return;
    const o = this.makeObj('card', -900 - slot, id, owner);
    o.tpos.copy(m.position).setZ(m.position.z + 0.5);
    o.tsc = m.userData.cardW;
    o.trz = owner === this.me ? 0 : Math.PI;
    o.trx = 0;
    o.hud = false;
    this.snap(o);
    o.glowOn = 1;
    o.glowCol.set(0x6fe8ff);
    o.group.renderOrder = 85;
    this.slotGhost = { o, slot };
  }

  clearSlots(): void {
    this.previewSlot(null);
    for (const m of this.slots) {
      this.scene.remove(m);
      (m.material as THREE.Material).dispose();
    }
    this.slots = [];
  }

  // ------------------------------------------------------------------ toque

  pick(cx: number, cy: number): { type: 'hand' | 'unit' | 'item' | 'slot' | 'pile' | 'none'; uid?: number; slot?: number; pile?: { p: number; what: string } } {
    const ndc = new THREE.Vector2((cx / this.w) * 2 - 1, -(cy / this.h) * 2 + 1);
    this.ray.setFromCamera(ndc, this.view);
    if (this.slots.length) {
      const hs = this.ray.intersectObjects(this.slots, false);
      if (hs.length) return { type: 'slot', slot: hs[0].object.userData.slot };
      // vaga mais próxima na horizontal
      let best = -1;
      let bd = 1e9;
      for (const m of this.slots) {
        const s = this.toScreen(m.position);
        const d = Math.hypot(s.x - cx, (s.y - cy) * 0.5);
        if (d < bd) {
          bd = d;
          best = m.userData.slot;
        }
      }
      if (bd < this.w * 0.06) return { type: 'slot', slot: best };
    }
    const handMeshes = [...this.hand.values()].map((o) => o.front);
    const hh = this.ray.intersectObjects(handMeshes, false);
    if (hh.length) {
      const top = hh.reduce((a, b) => (((a.object.parent as THREE.Group).renderOrder > (b.object.parent as THREE.Group).renderOrder ? a : b)));
      return { type: 'hand', uid: (top.object.parent!.userData.obj as Obj).uid };
    }
    // personagens e itens se sobrepõem em camadas: vale o que está por cima
    const um = [...this.units.values()].filter((o) => !o.dying).map((o) => o.front);
    const im = [...this.items.values()].map((o) => o.front);
    const uh = this.ray.intersectObjects([...um, ...im], false);
    if (uh.length) {
      const top = uh.reduce((a, b) => (((a.object.parent as THREE.Group).renderOrder >= (b.object.parent as THREE.Group).renderOrder ? a : b)));
      const o = top.object.parent!.userData.obj as Obj;
      return { type: o.kind === 'tile' ? 'unit' : 'item', uid: o.uid };
    }
    const piles = [...this.piles.deck, ...this.piles.discard.map((o) => o.group)];
    const ph = this.ray.intersectObjects(piles, true);
    if (ph.length) {
      let g: THREE.Object3D | null = ph[0].object;
      while (g && !g.userData.pile) g = g.parent;
      if (g) return { type: 'pile', pile: g.userData.pile };
    }
    return { type: 'none' };
  }

  dragTo(uid: number, cx: number, cy: number): void {
    const o = this.hand.get(uid);
    if (!o) return;
    const sx = cx / this.w;
    const sy = cy / this.h;
    const z = HAND_Z + 1;
    o.tpos.copy(this.toWorld(sx, sy, z));
    o.tsc = this.worldW(sx, sy, z, (0.3 * this.h) / CARD_RATIO / this.w);
    o.trz = 0;
    o.group.renderOrder = 400;
  }

  setGlow(uids: Iterable<number>, color: number, alsoHand = true): void {
    const set = new Set(uids);
    for (const o of this.units.values()) {
      o.glowOn = set.has(o.uid) ? 1 : 0;
      o.glowCol.set(color);
    }
    if (alsoHand)
      for (const o of this.hand.values()) {
        o.glowOn = set.has(o.uid) ? 1 : 0;
        o.glowCol.set(color);
      }
  }

  glowHand(uids: Iterable<number>, color = 0x5fe0ff): void {
    const set = new Set(uids);
    for (const o of this.hand.values()) {
      o.glowOn = set.has(o.uid) ? 1 : 0;
      o.glowCol.set(color);
    }
  }

  clearGlow(): void {
    for (const o of this.units.values()) o.glowOn = 0;
    for (const o of this.hand.values()) o.glowOn = 0;
  }

  // ------------------------------------------------------------------ quadro a quadro

  update(dt: number): void {
    this.time += dt;
    this.updateCamera(dt);
    const keep: Tween[] = [];
    for (const tw of this.tweens) {
      const k = Math.min(1, (this.time - tw.t0) / tw.dur);
      tw.fn(k);
      if (k >= 1) tw.res();
      else keep.push(tw);
    }
    this.tweens = keep;
    const all: Obj[] = [...this.units.values(), ...this.items.values(), ...this.hand.values(), ...this.oppHand, ...this.piles.discard];
    all.push(...this.actions);
    all.push(...this.flying);
    if (this.slotGhost) {
      // carta "fantasma" piscando no lugar escolhido para baixar
      this.slotGhost.o.top = 0.55 + Math.sin(this.time * 6) * 0.3;
      all.push(this.slotGhost.o);
    }
    const kk = 1 - Math.exp(-dt * 10);
    const pulse = 0.65 + Math.sin(this.time * 5) * 0.25;
    for (const o of all) {
      if (!o.locked) {
        o.pos.lerp(o.tpos, kk);
        o.rz += (o.trz - o.rz) * kk;
        o.rx += (o.trx - o.rx) * kk;
        o.fy += (o.tfy - o.fy) * kk;
        o.sc += (o.tsc - o.sc) * kk;
        o.op += (o.top - o.op) * kk;
      }
      o.group.position.copy(o.pos);
      if (o.hud) o.group.position.add(this.hudDelta);
      const L = o.hud ? 1 : 0;
      if (!o.front.layers.isEnabled(L)) for (const m of [o.front, o.back, o.glow, o.shadow]) m?.layers.set(L);
      o.group.rotation.set(o.rx, o.fy, o.rz, 'XYZ');
      o.group.scale.setScalar(o.sc);
      (o.front.material as THREE.MeshBasicMaterial).opacity = o.op;
      if (o.back) (o.back.material as THREE.MeshBasicMaterial).opacity = o.op;
      const gm = o.glow.material as THREE.MeshBasicMaterial;
      const marked = o.kind === 'tile' && o.uid === this.markedUid;
      gm.opacity += ((o.glowOn || marked ? pulse : 0) - gm.opacity) * kk;
      if (marked && !o.glowOn) gm.color.set(0xffffff);
      else gm.color.copy(o.glowCol);
      const lift = Math.max(0, o.pos.z - 0.05);
      const sm = o.shadow.material as THREE.MeshBasicMaterial;
      if (o.kind === 'tile' || (lift < 4 && o.kind === 'card' && !this.actions.includes(o))) {
        // sombra escura e deslocada, como no vídeo: a carta se destaca do fundo
        const onTable = o.kind === 'tile' || this.items.has(o.uid);
        o.shadow.position.set(o.pos.x + o.sc * 0.06 + lift * 0.08, o.pos.y - o.sc * 0.08 + lift * 0.12, 0.001);
        if (o.hud) o.shadow.position.add(this.hudDelta);
        o.shadow.scale.setScalar(o.sc * (onTable ? 1.08 : 1) * (1 + lift * 0.06));
        o.shadow.rotation.z = o.rz;
        sm.opacity = (onTable ? 0.95 : 0.3) * o.op * Math.max(0.3, 1 - lift * 0.08);
      } else sm.opacity = 0;
    }
    // faíscas
    const pos = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.sparks.geometry.getAttribute('color') as THREE.BufferAttribute;
    this.sparkData = this.sparkData.filter((s) => (s.life -= dt) > 0);
    for (let i = 0; i < 300; i++) {
      const s = this.sparkData[i];
      if (s) {
        s.v.z -= dt * 9;
        s.p.addScaledVector(s.v, dt);
        pos.setXYZ(i, s.p.x, s.p.y, s.p.z);
        const a = s.life / s.max;
        col.setXYZ(i, s.col.r * a, s.col.g * a, s.col.b * a);
      } else {
        pos.setXYZ(i, 0, 0, -50);
        col.setXYZ(i, 0, 0, 0);
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    const dp = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < dp.count; i++) {
      let z = dp.getZ(i) + dt * 0.12;
      if (z > 5) z = 0;
      dp.setZ(i, z);
      dp.setX(i, dp.getX(i) + Math.sin(this.time * 0.3 + i) * dt * 0.05);
    }
    dp.needsUpdate = true;
    this.hudGroup.traverse((m) => m.layers.set(1));
    this.onFrame?.();
  }

  // ------------------------------------------------------------------ fundo do Warlord (opção)

  /**
   * Mesa dividida: a metade de cada jogador com a arte do próprio Warlord e uma linha dourada no
   * meio. A ilustração inteira cabe na parte visível da metade (rosto e corpo, sem cortar); o resto
   * da metade fica com a mesma arte desfocada e escura.
   */
  private split: { g: THREE.Group; halves: { id: string; above: boolean; c: HTMLCanvasElement; tex: THREE.CanvasTexture; im: HTMLImageElement | null }[]; sig: string } | null = null;

  setSplitBg(mine: string | null, theirs: string | null): void {
    if (this.split) {
      this.scene.remove(this.split.g);
      this.split.g.traverse((m) => {
        const mm = m as THREE.Mesh;
        if (!mm.isMesh) return;
        mm.geometry.dispose();
        const mat = mm.material as THREE.MeshBasicMaterial;
        mat.map?.dispose();
        mat.dispose();
      });
      this.split = null;
    }
    if (!mine || !theirs) return;
    const g = new THREE.Group();
    const halves = [mine, theirs].map((id, k) => {
      const above = k === 1;
      const c = document.createElement('canvas');
      c.width = 2048;
      c.height = 1024;
      const x = c.getContext('2d')!;
      x.fillStyle = '#140c07';
      x.fillRect(0, 0, c.width, c.height);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(34, 17), new THREE.MeshBasicMaterial({ map: tex }));
      m.position.y = above ? 8.5 : -8.5;
      m.renderOrder = -9;
      g.add(m);
      const h = { id, above, c, tex, im: null as HTMLImageElement | null };
      void loadImage(cardArt(id)).then((im) => {
        if (!im.naturalWidth || this.split?.halves[k] !== h) return;
        h.im = im;
        this.split.sig = '';
        this.placeSplit();
      });
      return h;
    });
    // linha dourada com um brilho suave dos dois lados
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(34, 0.55), new THREE.MeshBasicMaterial({ map: this.glowTex, color: 0xffc860, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.z = 0.001;
    glow.renderOrder = -8;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(34, 0.05), new THREE.MeshBasicMaterial({ color: 0xf0c968 }));
    line.position.z = 0.002;
    line.renderOrder = -7;
    g.add(glow, line);
    g.position.z = -0.006;
    this.scene.add(g);
    this.split = { g, halves, sig: '' };
    this.placeSplit();
  }

  /** A linha fica sempre entre as duas linhas de frente; a arte se reenquadra se a parte visível mudar. */
  private placeSplit(): void {
    if (!this.split || !this.e) return;
    const ly = this.toWorld(0.5, this.board().yc).y;
    this.split.g.position.y = ly;
    // parte visível de cada metade (com a mesa inteira na tela): altura até a borda e largura no meio dela
    const yt = this.toWorld(0.5, 0).y;
    const yb = this.toWorld(0.5, 1).y;
    const vis = (above: boolean) => {
      const h = Math.max(0.5, Math.min(17, above ? yt - ly : ly - yb));
      const ym = above ? ly + h / 2 : ly - h / 2;
      const sy = this.toScreen(new THREE.Vector3(0, ym, 0), true).y / this.h; // pela câmera fixa (mesa inteira)
      const w = Math.min(34, this.toWorld(1, sy).x - this.toWorld(0, sy).x);
      return { w, h };
    };
    const sig = this.split.halves.map((h) => { const v = vis(h.above); return `${v.w.toFixed(1)}x${v.h.toFixed(1)}:${h.im ? 1 : 0}`; }).join('|');
    if (sig === this.split.sig) return;
    this.split.sig = sig;
    for (const h of this.split.halves) if (h.im) this.drawHalf(h.c, h.im, h.above, vis(h.above));
    for (const h of this.split.halves) h.tex.needsUpdate = true;
  }

  private drawHalf(c: HTMLCanvasElement, im: HTMLImageElement, above: boolean, v: { w: number; h: number }): void {
    const x = c.getContext('2d')!;
    const W = c.width;
    const H = c.height;
    const px = W / 34; // pixels por unidade do mundo (o plano é 34 × 17, a tela 2:1)
    // retângulo visível dentro do plano (encostado na linha do meio)
    const rw = v.w * px;
    const rh = v.h * px;
    const rx = (W - rw) / 2;
    const ry = above ? H - rh : 0;
    // fundo: a mesma arte cobrindo tudo, desfocada e escura
    x.save();
    x.filter = 'blur(24px) brightness(0.45)';
    const sc = Math.max(W / im.naturalWidth, H / im.naturalHeight) * 1.1;
    x.drawImage(im, (W - im.naturalWidth * sc) / 2, (H - im.naturalHeight * sc) / 2, im.naturalWidth * sc, im.naturalHeight * sc);
    x.restore();
    // a ilustração inteira na parte visível (cabe pela altura ou pela largura, sem cortar)
    const k = Math.min(rw / im.naturalWidth, rh / im.naturalHeight);
    const dw = im.naturalWidth * k;
    const dh = im.naturalHeight * k;
    const dx = rx + (rw - dw) / 2;
    const dy = ry + (rh - dh) / 2;
    // bordas laterais suaves para emendar com o fundo desfocado
    const o = document.createElement('canvas');
    o.width = Math.max(1, Math.round(dw));
    o.height = Math.max(1, Math.round(dh));
    const og = o.getContext('2d')!;
    og.drawImage(im, 0, 0, o.width, o.height);
    og.globalCompositeOperation = 'destination-in';
    const fade = og.createLinearGradient(0, 0, o.width, 0);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.08, 'rgba(0,0,0,1)');
    fade.addColorStop(0.92, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    og.fillStyle = fade;
    og.fillRect(0, 0, o.width, o.height);
    x.drawImage(o, dx, dy);
    // um véu leve para as cartas continuarem saltando por cima
    x.fillStyle = 'rgba(10,6,3,0.4)';
    x.fillRect(0, 0, W, H);
  }

  // ------------------------------------------------------------------ câmera livre (site)

  /** Câmera fixa de referência e câmera que desenha (com zoom, deslocamento e tremor). */
  private updateCamera(dt: number): void {
    const D = 22;
    const base = new THREE.Vector3(0, -D * Math.sin(TILT), D * Math.cos(TILT));
    const c = this.camCtl;
    const k = 1 - Math.exp(-dt * 14);
    c.zoom += (c.tz - c.zoom) * k;
    c.x += (c.tx - c.x) * k;
    c.y += (c.ty - c.y) * k;
    const v = new THREE.Vector3(c.x, c.y, 0).addScaledVector(base, 1 / c.zoom);
    // o que é preso à tela acompanha a câmera (sem o tremor: ele continua tremendo junto, como antes)
    this.hudDelta.copy(v).sub(base);
    this.hudGroup.position.copy(this.hudDelta);
    if (this.shake > 0.001) {
      v.x += (Math.random() - 0.5) * this.shake;
      v.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-dt * 9);
    }
    this.view.position.copy(v);
    this.view.quaternion.copy(this.camera.quaternion);
    this.view.updateMatrixWorld();
  }

  /** Metade da mesa visível com zoom 1 (x para os lados; y de baixo e de cima). */
  private viewBox(): { x: number; yb: number; yt: number } {
    return { x: this.toWorld(1, 0.5).x, yb: this.toWorld(0.5, 1).y, yt: this.toWorld(0.5, 0).y };
  }

  /** Mantém a câmera dentro da mesa (com zoom 1 vê tudo, como no celular). */
  private clampCam(): void {
    const c = this.camCtl;
    c.tz = THREE.MathUtils.clamp(c.tz, 1, 3.2);
    const b = this.viewBox();
    const f = 1 - 1 / c.tz;
    c.tx = THREE.MathUtils.clamp(c.tx, -b.x * f, b.x * f);
    c.ty = THREE.MathUtils.clamp(c.ty, b.yb * f, b.yt * f);
  }

  /** Zoom pela roda do mouse, mantendo parado o ponto que está sob o cursor. */
  zoomAt(cx: number, cy: number, factor: number): void {
    const c = this.camCtl;
    if (!c.on) return;
    const p = this.toWorldView(cx / this.w, cy / this.h, 0);
    const nz = THREE.MathUtils.clamp(c.tz * factor, 1, 3.2);
    c.tx = p.x - (p.x - c.tx) * (c.tz / nz);
    c.ty = p.y - (p.y - c.ty) * (c.tz / nz);
    c.tz = nz;
    this.clampCam();
  }

  /** Arrasta a mesa (dx, dy em pixels da tela). */
  panBy(dx: number, dy: number): void {
    const c = this.camCtl;
    if (!c.on) return;
    const b = this.viewBox();
    c.tx -= (dx / this.w) * (2 * b.x) / c.tz;
    c.ty += (dy / this.h) * (b.yt - b.yb) / c.tz;
    this.clampCam();
    c.x = c.tx;
    c.y = c.ty;
  }

  /**
   * Enquadramentos prontos: 'eu' (meu exército), 'ele' (exército do oponente), 'centro'
   * (as duas linhas de frente, cartas no dobro do tamanho) e 'tudo' (a mesa inteira).
   */
  focus(where: 'eu' | 'ele' | 'centro' | 'tudo' | 'esquerda' | 'direita'): void {
    const c = this.camCtl;
    if (!c.on) return;
    if (where === 'esquerda' || where === 'direita') {
      const at = this.toWorld(where === 'esquerda' ? 0.11 : 0.89, 0.46);
      c.tz = 2.2;
      c.tx = at.x;
      c.ty = at.y;
      this.clampCam();
      return;
    }
    if (where === 'tudo') {
      c.tz = 1;
      c.tx = 0;
      c.ty = 0;
      return;
    }
    const { yc } = this.board();
    let sy0 = yc - 0.25;
    let sy1 = yc + 0.25;
    if (where !== 'centro') {
      const rows = this.rowLayout(where === 'eu' ? this.me : this.topSeat);
      if (rows.length) {
        sy0 = Math.min(...rows.map((r) => r.top)) - 0.03;
        sy1 = Math.max(...rows.map((r) => r.top + r.th)) + 0.03;
      }
    }
    const z = where === 'centro' ? 2 : THREE.MathUtils.clamp(0.95 / Math.max(0.1, sy1 - sy0), 1, 2.4);
    const mid = this.toWorld(0.5, (sy0 + sy1) / 2);
    c.tz = z;
    c.tx = 0;
    c.ty = mid.y; // o centro da tela fica sobre o alvo
    this.clampCam();
  }

  render(): void {
    this.renderer.clear();
    this.view.layers.set(0);
    this.renderer.render(this.scene, this.view);
    this.renderer.clearDepth();
    this.view.layers.set(1);
    this.renderer.render(this.scene, this.view);
  }

  clearAll(): void {
    document.body.classList.remove('showcard');
    for (const m of this.rankMarks) this.scene.remove(m);
    this.rankMarks = [];
    this.rankSig = '';
    for (const o of [...this.units.values(), ...this.items.values(), ...this.hand.values(), ...this.oppHand, ...this.piles.discard]) this.dispose(o);
    for (const o of this.actions.splice(0)) this.dispose(o);
    for (const o of this.flying) this.dispose(o);
    this.flying.clear();
    this.units.clear();
    this.items.clear();
    this.hand.clear();
    this.oppHand = [];
    this.piles.discard = [];
    for (const g of this.piles.deck) this.hudGroup.remove(g);
    this.piles.deck = [];
    this.clearSlots();
    for (const d of this.dice) this.hudGroup.remove(d);
    this.dice = [];
    this.sparkData = [];
    this.selected = null;
    this.handOpen = false;
    this.discardMarks.clear();
  }

  unitName(uid: number): string {
    const u = this.e.unit(uid);
    return u ? def(u.id).name : '';
  }
}
