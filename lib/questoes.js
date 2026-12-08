// lib/questoes.js — regras puras do PC-MA Trainer, usadas pela função /api/gemini e pelos testes.

export const LETRAS = ["a", "b", "c", "d", "e"];
export const LIMITE_MATERIAL = 90_000; // caracteres de material enviados à IA por pedido

const texto = (v, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// A IA às vezes devolve questão sem alternativa, com letra fora de A–E ou em maiúscula.
// Só passam questões completas; a letra correta é normalizada para minúscula.
export function validarQuestoes(lista) {
  if (!Array.isArray(lista)) return [];
  const boas = [];
  for (const q of lista) {
    if (!q || typeof q !== "object") continue;
    const correta = texto(q.correta, 3)
      .toLowerCase()
      .replace(/[^a-e]/g, "");
    const pergunta = texto(q.pergunta, 4000);
    if (!pergunta || !LETRAS.includes(correta) || correta.length !== 1) continue;
    if (!LETRAS.every((l) => texto(q[l]))) continue;
    const erradas = {};
    for (const l of LETRAS) erradas[l] = texto(q.explicacao_erradas?.[l]);
    boas.push({
      pergunta,
      ...Object.fromEntries(LETRAS.map((l) => [l, texto(q[l])])),
      correta,
      explicacao_correta: texto(q.explicacao_correta, 4000),
      explicacao_erradas: erradas,
      materia: texto(q.materia, 80) || "Geral",
      assunto: texto(q.assunto, 120),
      topico: texto(q.topico, 120),
      dificuldade: texto(q.dificuldade, 20),
    });
  }
  return boas;
}

export function validarFlashcards(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((c) => c && texto(c.pergunta) && texto(c.resposta))
    .map((c) => ({
      pergunta: texto(c.pergunta),
      resposta: texto(c.resposta, 4000),
      materia: texto(c.materia, 80),
      assunto: texto(c.assunto, 120),
    }));
}

// Quantos dias faltam para a prova (0 no dia; negativo depois).
export function diasAte(dataProva, agora = new Date()) {
  return Math.ceil((dataProva - agora) / 86_400_000);
}

// Limite por IP, melhor esforço (cada instância serverless tem a sua memória).
export function criarLimitador({ max = 10, janelaMs = 60_000, maxIps = 5_000 } = {}) {
  const mapa = new Map();
  return (ip, agora = Date.now()) => {
    if (mapa.size > maxIps) for (const [k, e] of mapa) if (agora - e.inicio > janelaMs) mapa.delete(k);
    const e = mapa.get(ip) || { n: 0, inicio: agora };
    if (agora - e.inicio > janelaMs) Object.assign(e, { n: 0, inicio: agora });
    e.n++;
    mapa.set(ip, e);
    return e.n <= max;
  };
}
