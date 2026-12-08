import { test } from "node:test";
import assert from "node:assert/strict";
import { validarQuestoes, validarFlashcards, diasAte, criarLimitador } from "../lib/questoes.js";
import { criarHandler } from "../api/gemini.js";

const boa = {
  pergunta: "Qual é o prazo?", a: "1 dia", b: "2 dias", c: "3 dias", d: "4 dias", e: "5 dias",
  correta: "C", explicacao_correta: "Porque sim.", explicacao_erradas: { a: "não" }, materia: "Penal",
};

test("questões incompletas ou com letra inválida são descartadas", () => {
  const r = validarQuestoes([boa, { ...boa, e: "" }, { ...boa, correta: "F" }, { ...boa, pergunta: "" }, null, "x"]);
  assert.equal(r.length, 1);
  assert.equal(r[0].correta, "c");
  assert.equal(r[0].explicacao_erradas.b, "");
  assert.deepEqual(validarQuestoes(undefined), []);
});

test("aceita letra correta escrita como 'C)' ou ' d '", () => {
  assert.equal(validarQuestoes([{ ...boa, correta: "C)" }])[0].correta, "c");
  assert.equal(validarQuestoes([{ ...boa, correta: " d " }])[0].correta, "d");
  assert.equal(validarQuestoes([{ ...boa, correta: "ab" }]).length, 0);
});

test("flashcards sem resposta saem", () => {
  assert.equal(validarFlashcards([{ pergunta: "p", resposta: "r" }, { pergunta: "p" }]).length, 1);
});

test("dias até a prova", () => {
  const prova = new Date("2026-12-06T08:00:00-03:00");
  assert.equal(diasAte(prova, new Date("2026-12-04T08:00:00-03:00")), 2);
  assert.ok(diasAte(prova, new Date("2026-12-07T08:00:00-03:00")) < 0);
});

test("limitador por IP", () => {
  const ok = criarLimitador({ max: 2, janelaMs: 1000 });
  assert.deepEqual([ok("x", 0), ok("x", 0), ok("x", 0), ok("y", 0), ok("x", 2000)], [true, true, false, true, true]);
});

function chamar(handler, body, method = "POST") {
  return new Promise((resolve) => {
    const res = { status(c) { this.c = c; return this; }, json(o) { resolve({ c: this.c, o }); } };
    handler({ method, body, headers: { "x-forwarded-for": String(Math.random()) }, socket: {} }, res);
  });
}

const material = "Art. 1º Texto de lei de exemplo com mais de cinquenta caracteres para o teste.";
const respostaIA = (obj) => async () => ({ ok: true, json: async () => ({ output_text: JSON.stringify(obj) }) });

test("handler: gera e valida questões com a IA falsa", async () => {
  const h = criarHandler({ key: "k", fetchFn: respostaIA({ questions: [boa, { pergunta: "ruim" }] }) });
  const r = await chamar(h, { action: "generate_questions", text: material, quantity: 5 });
  assert.equal(r.c, 200);
  assert.equal(r.o.questions.length, 1);
});

test("handler: nenhuma questão válida vira 502; material curto 400; GET 405; sem chave 502", async () => {
  const h = criarHandler({ key: "k", fetchFn: respostaIA({ questions: [{ pergunta: "ruim" }] }) });
  assert.equal((await chamar(h, { action: "generate_questions", text: material })).c, 502);
  assert.equal((await chamar(h, { action: "generate_questions", text: "curto" })).c, 400);
  assert.equal((await chamar(h, {}, "GET")).c, 405);
  const semChave = criarHandler({ key: "" });
  assert.equal((await chamar(semChave, { action: "analyze_material", text: material })).c, 502);
});

test("handler: timeout ou erro da IA não vaza detalhe", async () => {
  const caiu = criarHandler({ key: "k", fetchFn: async () => { throw new Error("socket hang up token=SEGREDO"); } });
  const r = await chamar(caiu, { action: "analyze_material", text: material });
  assert.equal(r.c, 502);
  assert.ok(!JSON.stringify(r.o).includes("SEGREDO"));
});
