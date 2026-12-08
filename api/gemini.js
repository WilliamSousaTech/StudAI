// api/gemini.js — Vercel Serverless Function do PC-MA Trainer.
// Três ações: entender o material, gerar questões A–E e gerar flashcards. A chave fica só aqui.

import { LIMITE_MATERIAL, criarLimitador, validarFlashcards, validarQuestoes } from "../lib/questoes.js";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";
const TIMEOUT_MS = 90_000;
const permitido = criarLimitador({ max: 10, janelaMs: 60_000 }); // gerar 30 questões custa caro

class ErroIA extends Error {}

function clean(text) {
  return String(text || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

export async function ai(prompt, { key = process.env.GEMINI_API_KEY, fetchFn = fetch } = {}) {
  if (!key) throw new ErroIA("GEMINI_API_KEY não configurada na Vercel.");
  let response;
  try {
    response = await fetchFn("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        model: MODEL,
        input: prompt,
        generation_config: { thinking_level: "low", max_output_tokens: 12000 },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    console.error("[gemini] rede/timeout:", e?.name, e?.message);
    throw new ErroIA("A IA demorou demais ou ficou fora do ar. Tente de novo.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    console.error("[gemini]", response.status, data?.error?.message || data?.errors?.[0]?.message);
    throw new ErroIA("A IA não respondeu agora. Tente de novo em instantes.");
  }
  const text =
    data?.output_text ||
    data?.steps
      ?.filter((step) => step.type === "model_output")
      ?.flatMap((step) => step.content || [])
      ?.filter((block) => block.type === "text")
      ?.map((block) => block.text)
      ?.join("\n");
  if (!text) throw new ErroIA("A IA não retornou conteúdo.");
  try {
    return JSON.parse(clean(text));
  } catch {
    throw new ErroIA("A IA retornou uma resposta em formato inválido. Tente novamente.");
  }
}

const BASE = `Você é elaborador de questões para o concurso Oficial Investigador PC-MA 2026. O edital específico usa múltipla escolha com CINCO alternativas A,B,C,D,E e UMA única correta. Não use certo/errado. Crie questões inéditas, sem copiar questões reais. Avalie aplicação, interpretação, distinção entre institutos e raciocínio. Use SOMENTE o material fornecido; não invente leis ou fatos. Distratores devem ser plausíveis. Nunca use todas/nenhuma das anteriores. Distribua as letras corretas de forma equilibrada.`;

const MODOS = new Set(["treino", "simulado", "rapido", "erros", "desafio"]);

export function criarHandler(opcoes = {}) {
  return async function handler(req, res) {
    if (req.method !== "POST") return res.status(405).json({ error: "Método não permitido" });
    const ip = req.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || "?";
    if (!permitido(ip)) return res.status(429).json({ error: "Muitos pedidos. Espere um minuto." });

    let b;
    try {
      b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    } catch {
      return res.status(400).json({ error: "Pedido inválido" });
    }
    const material = String(b.text || "").slice(0, LIMITE_MATERIAL);
    if (material.trim().length < 50)
      return res.status(400).json({ error: "Cole um material com pelo menos 50 caracteres." });

    try {
      if (b.action === "analyze_material") {
        const a = await ai(
          `${BASE}\nLeia primeiro o material. Retorne JSON {"tema":"","resumo":"","topicos":[],"subtopicos":[],"pontos_de_atencao":[],"materias":[]}. MATERIAL:\n${material}`,
          opcoes,
        );
        return res.status(200).json(a);
      }
      if (b.action === "generate_questions") {
        const n = Math.min(30, Math.max(5, Number(b.quantity) || 20));
        const modo = MODOS.has(b.mode) ? b.mode : "treino";
        const erros = Array.isArray(b.errors) ? b.errors.slice(-15) : [];
        const d = await ai(
          `${BASE}\nGere ${n} questões. Modo: ${modo}. Cada item deve conter pergunta,a,b,c,d,e,correta,explicacao_correta,explicacao_erradas{a,b,c,d,e},materia,assunto,topico,dificuldade. Explique individualmente todas as alternativas. MATERIAL:\n${material}\nANÁLISE:${JSON.stringify(b.analysis || {}).slice(0, 5000)}\nERROS:${JSON.stringify(erros).slice(0, 5000)}\nRetorne somente {"questions":[...]}.`,
          opcoes,
        );
        const questions = validarQuestoes(d?.questions);
        if (!questions.length)
          return res.status(502).json({ error: "A IA não gerou questões válidas. Tente de novo." });
        return res.status(200).json({ questions });
      }
      if (b.action === "generate_flashcards") {
        const n = Math.min(25, Math.max(5, Number(b.quantity) || 15));
        const d = await ai(
          `${BASE}\nGere ${n} flashcards de lembrança ativa. Retorne somente {"flashcards":[{"pergunta":"","resposta":"","materia":"","assunto":""}]}. MATERIAL:\n${material}`,
          opcoes,
        );
        const flashcards = validarFlashcards(d?.flashcards || d);
        if (!flashcards.length)
          return res.status(502).json({ error: "A IA não gerou flashcards válidos. Tente de novo." });
        return res.status(200).json({ flashcards });
      }
      return res.status(400).json({ error: "Ação inválida" });
    } catch (e) {
      if (e instanceof ErroIA) return res.status(502).json({ error: e.message });
      console.error("[gemini]", e);
      return res.status(500).json({ error: "Erro interno" });
    }
  };
}

export default criarHandler();
