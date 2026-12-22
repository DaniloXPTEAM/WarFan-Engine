// IA com LLM externo: a jogadora "de torneio". A cada ordem, descreve a mesa ao modelo (com o manual do
// Modo Competitivo como instrução) e pergunta qual ordem jogar. A sugestão da IA avançada vai junto como dica.
// Qualquer falha (sem rede, chave errada, resposta fora do formato) cai na IA avançada, então a partida nunca trava.
// O modelo só escolhe entre as ordens legais que o motor já calculou: não há como burlar as regras.

import { def } from '../engine.ts';
import { deckByKey } from '../cards.ts';
import type { Engine } from '../engine.ts';
import { AIAprendida } from '../ai-aprendida.ts';
import type { Answer, OrderOpt, Req, Unit } from '../types.ts';
import { PROMPT_COMPETITIVO } from './prompt-competitivo.ts';
import { PRINCIPIOS_TORNEIO, planoDoDeck } from './estrategia.ts';

export type LLMProvider = 'gemini' | 'xai' | 'nvidia' | 'groq' | 'openrouter' | 'openai' | 'anthropic' | 'zenmux';

export interface LLMConfig {
  provider: LLMProvider;
  model: string;
  apiKey: string;
  timeoutMs?: number;
  /** Modelo reserva (mesmo provedor): usado se o principal falhar nesta jogada. */
  fallbackModel?: string;
}

const OPENAI_URLS: Record<string, string> = {
  xai: 'https://api.x.ai/v1/chat/completions', // Grok
  nvidia: 'https://integrate.api.nvidia.com/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  openai: 'https://api.openai.com/v1/chat/completions',
  zenmux: 'https://zenmux.ai/api/v1/chat/completions',
};

const REGRAS =
  'Você está jogando Warlord: Saga of the Storm. Vence quem mata o Warlord inimigo. Cada jogador faz uma Ordem por vez, ' +
  'alternando; a unidade que cumpre a ordem fica gasta até o turno seguinte. Só unidades da fileira 1 são alcançadas por golpes ' +
  'corpo a corpo; à distância alcança até a fileira 2. Escolha APENAS entre as ordens numeradas (o motor só lista as legais). ' +
  'Responda somente com o número da ordem escolhida, ou -1 para passar. Nada além do número.';

/** Faz a pergunta ao provedor e devolve o texto da resposta. */
export async function consultar(cfg: LLMConfig, sistema: string, usuario: string): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), cfg.timeoutMs ?? 15000);
  try {
    let url: string;
    let init: RequestInit;
    if (cfg.provider === 'gemini') {
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
      init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema }] },
          contents: [{ role: 'user', parts: [{ text: usuario }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 64, thinkingConfig: { thinkingBudget: 0 } },
        }),
      };
    } else if (cfg.provider === 'anthropic') {
      url = 'https://api.anthropic.com/v1/messages';
      init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: cfg.model, max_tokens: 16, temperature: 0.2, system: sistema, messages: [{ role: 'user', content: usuario }] }),
      };
    } else {
      url = OPENAI_URLS[cfg.provider];
      init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({ model: cfg.model, max_tokens: 600, temperature: 0.2, messages: [{ role: 'system', content: sistema }, { role: 'user', content: usuario }] }),
      };
    }
    const r = await fetch(url, { ...init, signal: ctl.signal });
    if (!r.ok) {
      let msg = '';
      try { const j: any = await r.json(); msg = String(j?.error?.message ?? j?.error ?? j?.detail ?? '').slice(0, 140); } catch { /* sem corpo */ }
      const causa = r.status === 401 || r.status === 403 || /api key|key not valid|invalid.*key/i.test(msg) ? 'chave recusada' : r.status === 404 ? 'modelo não encontrado' : r.status === 429 ? 'limite de uso' : 'erro do servidor';
      throw new Error(`${causa} (HTTP ${r.status}${msg ? ': ' + msg : ''})`);
    }
    const j: any = await r.json();
    if (cfg.provider === 'gemini') return String(j.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
    if (cfg.provider === 'anthropic') return String(j.content?.[0]?.text ?? '');
    return String(j.choices?.[0]?.message?.content ?? '');
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw new Error('sem resposta a tempo');
    if (err instanceof TypeError) throw new Error('sem conexão com a internet (ou bloqueio do navegador)');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Primeiro número inteiro da resposta, se for uma ordem válida (ou -1 = passar). */
export function lerEscolha(texto: string, n: number): number | undefined {
  const m = texto.match(/-?\d+/);
  if (!m) return undefined;
  const i = Number(m[0]);
  return i >= -1 && i < n ? i : undefined;
}

export class LLMAIPlayer extends AIAprendida {
  private falhas = 0;
  private ativo = true;
  /** Avisa a interface: 'ok' (LLM respondendo) ou 'fallback' (LLM indisponível, jogando com a IA avançada). */
  onStatus: (s: 'ok' | 'fallback', detalhe?: string) => void = () => {};
  private ultimo: 'ok' | 'fallback' | '' = '';
  private avisar(s: 'ok' | 'fallback', d?: string) { if (s !== this.ultimo) { this.ultimo = s; this.onStatus(s, d); } }

  constructor(e: Engine, me: number, private cfg: LLMConfig, private pergunta: typeof consultar = consultar) {
    super(e, me);
  }

  async answer(req: Req): Promise<Answer> {
    if (req.kind !== 'order' || !this.ativo || req.orders.length < 2) return super.answer(req);
    const dica = (await super.answer(req)) as number;
    try {
      const perguntar = async (cfg: LLMConfig) => {
        const resposta = await this.pergunta(cfg, this.sistema(), this.descrever(req.orders, dica));
        const r = lerEscolha(resposta, req.orders.length);
        if (r === undefined) throw new Error('resposta fora do formato');
        return r;
      };
      let i: number;
      try {
        i = await perguntar(this.cfg);
      } catch (e1) {
        if (!this.cfg.fallbackModel) throw e1;
        i = await perguntar({ ...this.cfg, model: this.cfg.fallbackModel });
      }
      this.falhas = 0;
      this.avisar('ok');
      return i;
    } catch (err) {
      console.warn('[LLMAI] usando a IA avançada nesta jogada:', err instanceof Error ? err.message : err);
      if (++this.falhas >= 3) this.ativo = false; // 3 falhas seguidas: desiste do LLM nesta partida
      this.avisar('fallback', err instanceof Error ? err.message : String(err));
      return dica;
    }
  }

  private sistemaCache = '';
  /** Instrução fixa da partida: prompt competitivo + princípios de torneio + plano do seu deck e do deck inimigo. */
  private sistema(): string {
    if (this.sistemaCache) return this.sistemaCache;
    const plano = (p: number) => {
      const pl = this.e.s.players[p];
      const w = def(deckByKey(pl.deckKey).warlord);
      return planoDoDeck(pl.deckKey, w.name, w.text ?? '');
    };
    this.sistemaCache =
      `${PROMPT_COMPETITIVO}\n\n${PRINCIPIOS_TORNEIO}\n\nSEU DECK: ${plano(this.me)}\n\nDECK DO OPONENTE (o que esperar e como enfrentar): ${plano(1 - this.me)}\n\n${REGRAS}`;
    return this.sistemaCache;
  }

  private unidade(u: Unit): string {
    const e = this.e;
    const itens = u.items.map((i) => def(i.id).name).join(', ');
    return `${e.name(u)} (nv ${e.level(u)}, PV ${Math.max(0, e.hp(u) - u.wounds)}/${e.hp(u)}, CA ${e.ac(u)}, ${u.orient}${u.warlord ? ', WARLORD' : ''}${itens ? `, itens: ${itens}` : ''})`;
  }

  private descrever(orders: OrderOpt[], dica: number): string {
    const e = this.e;
    const linhas = [`Turno ${e.s.turn}. Você é o jogador ${this.me + 1}.`];
    for (const p of [this.me, 1 - this.me]) {
      linhas.push(p === this.me ? 'SEU EXÉRCITO:' : 'EXÉRCITO INIMIGO:');
      e.s.players[p].ranks.forEach((row, r) => row.length && linhas.push(`  Fileira ${r + 1}: ${row.map((u) => this.unidade(u)).join(' | ')}`));
    }
    linhas.push(`Sua mão: ${e.s.players[this.me].hand.map((c) => `${def(c.id).name} (nv ${def(c.id).level})`).join(', ') || 'vazia'}.`);
    linhas.push('ORDENS POSSÍVEIS:');
    orders.forEach((o, i) => linhas.push(`  ${i}: ${o.label}`));
    linhas.push(`Dica da IA avançada: ${dica < 0 ? '-1 (passar)' : dica}.`);
    linhas.push('Qual ordem? Responda só o número (ou -1 para passar).');
    return linhas.join('\n');
  }
}
