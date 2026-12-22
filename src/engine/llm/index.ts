// IA com LLM (4º tipo de oponente): integração opcional, só com internet e chave do jogador.
// Os 3 bots nativos (fácil, normal, avançado) ficam em ../ai-fabrica.ts e funcionam sem internet.

import type { LLMConfig, LLMProvider } from './llm-ai.ts';
export type { LLMProvider, LLMConfig } from './llm-ai.ts';

/** Provedores aceitos, com o modelo sugerido (editável pelo jogador) e onde pegar a chave. */
export const PROVEDORES: { key: LLMProvider; nome: string; modelo: string; url: string }[] = [
  { key: 'gemini', nome: 'Google Gemini', modelo: 'gemini-3.1-flash-lite', url: 'https://aistudio.google.com/apikey' },
  { key: 'xai', nome: 'Grok (xAI)', modelo: 'grok-3-mini', url: 'https://console.x.ai' },
  { key: 'nvidia', nome: 'NVIDIA', modelo: 'qwen/qwen4-35b-a3b', url: 'https://build.nvidia.com' },
  { key: 'groq', nome: 'Groq', modelo: 'llama-3.3-70b-versatile', url: 'https://console.groq.com/keys' },
  { key: 'openrouter', nome: 'OpenRouter', modelo: 'meta-llama/llama-3.3-70b-instruct', url: 'https://openrouter.ai/keys' },
  { key: 'openai', nome: 'OpenAI', modelo: 'gpt-4o-mini', url: 'https://platform.openai.com/api-keys' },
  { key: 'zenmux', nome: 'ZenMux', modelo: 'deepseek/deepseek-v4.1-flash', url: 'https://zenmux.ai' },
  { key: 'anthropic', nome: 'Anthropic (Claude)', modelo: 'claude-haiku-4-5', url: 'https://console.anthropic.com/keys' },
];

/** Modelo reserva da NVIDIA. */
const RESERVA_NVIDIA = 'poolside/laguna-xs-2.1';

/** Lê provedor, modelo e chave do perfil (chaves e modelos guardados por provedor). */
export function configDoPerfil(profile: any, provider?: string, apiKey?: string): LLMConfig | null {
  const p = (provider || profile.llmProvider || 'nvidia') as LLMProvider;
  const info = PROVEDORES.find((x) => x.key === p) ?? PROVEDORES[0];
  const key = (apiKey ?? profile.llmKeys?.[p] ?? '').trim();
  if (!key) return null;
  const cfg: LLMConfig = { provider: info.key, model: (profile.llmModels?.[p] || info.modelo).trim(), apiKey: key };
  // NVIDIA: o reserva é o Laguna se o Qwen estiver indisponível.
  if (info.key === 'nvidia' && cfg.model !== RESERVA_NVIDIA) cfg.fallbackModel = RESERVA_NVIDIA;
  return cfg;
}

/** Cria a IA com LLM se houver chave; senão devolve null (quem chama usa o bot avançado). */
export async function createLLMAIPlayerIfConfigured(engine: any, playerIndex: number, profile: any): Promise<any | null> {
  const cfg = configDoPerfil(profile);
  if (!cfg) return null;
  const { LLMAIPlayer } = await import('./llm-ai.ts');
  return new LLMAIPlayer(engine, playerIndex, cfg);
}

/** Testa chave + modelo com uma pergunta mínima. Devolve o motivo real se falhar. */
export async function testLLMConnection(profile: any, provider: string, apiKey: string): Promise<{ ok: boolean; erro?: string; modelo?: string }> {
  const cfg = configDoPerfil(profile, provider, apiKey);
  if (!cfg) return { ok: false, erro: 'Cole a chave primeiro.' };
  const { consultar, lerEscolha } = await import('./llm-ai.ts');
  try {
    const r = await consultar({ ...cfg, timeoutMs: 20000 }, 'Responda apenas com o número 0.', 'Responda 0.');
    return lerEscolha(r, 1) === 0 ? { ok: true, modelo: cfg.model } : { ok: false, erro: 'A chave funcionou, mas o modelo respondeu fora do formato.', modelo: cfg.model };
  } catch (err) {
    return { ok: false, erro: err instanceof Error ? err.message : String(err), modelo: cfg.model };
  }
}
