# Banca do Portfólio · TEDPRO

Apoio ao **avaliador convidado** nas bancas do TCC-Portfólio da Especialização TEDPRO (IFSC), para os trabalhos em que o professor **não é o orientador**. Basta colar os links dos Padlets.

## O que faz

1. **Banca (noite):** cole os links dos Padlets, um por linha, na ordem de apresentação (nome e orientador opcionais na mesma linha: `Nome ; link ; orientador`). O app divide em Bloco 1 e Bloco 2 (ajustável) e processa um estudante por vez.
2. **Leitura do Padlet** (público, sem conta paga): seções e posts de cada P, PDFs anexados e documentos públicos do Google ligados nos posts (Docs, Slides, PDFs no Drive). Vídeos, áudios, imagens e o Gem ficam listados para ver/ouvir.
3. **Conferências automáticas (sem IA):** Ps presentes; itens esperados (roteiro, vídeo, plano, roteiro + podcast, link do Gem, PDF do relato); pergunta-desafio; P6 para a Biblioteca (resumo, palavras-chave, referências); documentos privados; vocabulário do desafio em cada P (indício de foco).
4. **Análise para a banca (IA, OpenAI ou Claude):** desafio, síntese e veredito; fio condutor P1→P6 com coerência; 10 verificações cruzadas; nota sugerida pela rubrica oficial (C2 a C7; C1 e C8 só ao vivo) com evidências e o que observar; pontos fortes, fragilidades (essenciais × menores), contradições entre as Ps; 6 a 8 perguntas por prioridade (por que perguntar e o que uma boa resposta traz); **fala sugerida de ~2 min** (nome, reconhecimento, ponto essencial, pergunta); alertas para levar ao orientador/coordenação **antes** da banca.
5. **Ao vivo:** ficha com a rubrica oficial (sugestão pré-marcada), perguntas feitas, anotações e salvamento automático; total de 10.
6. **Roteiro dos blocos:** as falas e perguntas na ordem de apresentação, com o tempo de cada estudante dentro dos 10 minutos do bloco. Imprimível.

As orientações do tutorial da coordenação estão no prompt (ex.: ausência de aplicação não reduz nota; P6 é o que vai para a Biblioteca).

Padlet privado? Peça ao Claude para ler com o conector do Padlet e cole o JSON em "Importar a leitura".

## Rodar localmente

```bash
npm install
npm test
ANTHROPIC_API_KEY=... npm start
```

## Variáveis

Veja `.env.example`: `APP_PASSWORD`, `DATABASE_URL` (Neon), `GITHUB_DATA_TOKEN` (escrita no `banca-portfolio-tedpro-dados`), ao menos uma chave de IA. Recomendado `ANTHROPIC_MODEL=claude-sonnet-5-5`. O backup no GitHub não guarda o texto integral dos documentos (refaz-se relendo o Padlet).

Prof. Rogério Gonçalves Bittencourt · IFSC
