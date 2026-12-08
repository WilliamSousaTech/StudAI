<div align="center">

# StudAI · PC-MA Trainer

**An AI study coach that turns any pasted study text into exam-style multiple-choice questions, with an explanation for every option.**

Built for my own preparation for the Maranhão Civil Police exam (Oficial Investigador, Cebraspe, 6 Dec 2026): 100 questions, five options A–E, one correct answer.

[![CI](https://github.com/WilliamSousaTech/StudAI/actions/workflows/ci.yml/badge.svg)](https://github.com/WilliamSousaTech/StudAI/actions/workflows/ci.yml)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)
![Vercel](https://img.shields.io/badge/Vercel-serverless-000?logo=vercel)
![Gemini](https://img.shields.io/badge/Gemini-Interactions%20API-4285F4?logo=googlegemini&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<img src="docs/treino.webp" alt="PC-MA Trainer: pasted law text, training modes, a generated question answered wrong with the explanation of every option, performance by subject and a list of priority mistakes" width="720">

<sub>Screenshot with a sample question.</sub>

</div>

## What it does

1. **Understand first.** You paste a lesson, a law or a summary; the model returns the theme, topics and points of attention before writing any question.
2. **Six training modes:** adaptive practice, a full mock exam, quick quiz, review of past mistakes, flashcards and a hard challenge.
3. **Every option explained.** Each question comes with why the right answer is right *and* why each of the other four is wrong.
4. **Adaptive.** Your last mistakes are sent back with the next request, so the model targets weak topics; accuracy per subject and the mistake list are kept in the browser (`localStorage`).

The prompt forbids copying real exam questions, "all/none of the above", and any law or fact not in the pasted material.

## Engineering

- **The model's output is never trusted blindly.** [`lib/questoes.js`](lib/questoes.js) drops any question missing an option, with a correct letter outside A–E or without a statement, and normalises answers like `"C)"` to `c`.
- **The API key stays on the server** ([`api/gemini.js`](api/gemini.js)), same-origin only (no open CORS), 10 requests per minute per IP, a 90 s timeout, and errors that never echo upstream details.
- Plain HTML, CSS and JavaScript, no framework and no build step.

```bash
npm test           # validation, rate limit and the handler with a fake model (no network)
npx vercel dev     # needs GEMINI_API_KEY; optional GEMINI_MODEL
```

## Author

**William Sousa** · [GitHub](https://github.com/WilliamSousaTech) · MIT License. Educational project: always check the official exam notice.
