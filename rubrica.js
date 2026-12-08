// Rubrica oficial da banca do Portfólio TEDPRO 2026 (Tutorial do Avaliador de Portfólio).
// "aoVivo": critério que só se avalia durante a apresentação (o app não sugere nota, só o que observar).
const CRITERIOS = [
  {
    id: 'C1', nome: 'Organização e tempo de apresentação', p: '', aoVivo: true,
    niveis: [
      { pontos: 0, texto: 'Extrapolou os 10 minutos ou apresentou as etapas sem uma organização que permitisse acompanhar o trabalho.' },
      { pontos: 0.5, texto: 'Cumpriu o tempo, mas apresentou as etapas de forma desequilibrada ou com pouca organização.' },
      { pontos: 1, texto: 'Cumpriu o tempo e apresentou uma sequência organizada, utilizando o Padlet para situar as etapas e as produções.' }
    ]
  },
  {
    id: 'C2', nome: 'Definição e contextualização do desafio', p: 'P1',
    niveis: [
      { pontos: 0, texto: 'Não explicou o desafio ou não permitiu identificar seu público e contexto.' },
      { pontos: 0.5, texto: 'Apresentou o desafio, mas explicou parcialmente o público, o contexto, os motivos da escolha ou o que pretende alcançar.' },
      { pontos: 1, texto: 'Apresentou a pergunta-desafio, o público e o contexto, justificando sua escolha e explicando a relação com as tecnologias digitais e a transformação pretendida.' }
    ]
  },
  {
    id: 'C3', nome: 'Roteiro e vídeo de apresentação do desafio', p: 'P2',
    niveis: [
      { pontos: 0, texto: 'Não apresentou informações sobre o roteiro e o vídeo ou não explicou sua proposta.' },
      { pontos: 0.5, texto: 'Apresentou o roteiro e o vídeo, mas explicou superficialmente como organizou a comunicação do desafio ou o que aprendeu na produção.' },
      { pontos: 1, texto: 'Explicou como organizou o roteiro e o vídeo para comunicar o desafio, sua descoberta, o contexto, o público e as duas ideias de solução, destacando escolhas e aprendizagens da produção.' }
    ]
  },
  {
    id: 'C4', nome: 'Planejamento da proposta formativa', p: 'P3',
    niveis: [
      { pontos: 0, texto: 'Não apresentou a proposta formativa ou não explicou sua relação com o desafio.' },
      { pontos: 1, texto: 'Apresentou a proposta, mas explicou parcialmente a articulação entre público, objetivos, conteúdos, estratégias, recursos e avaliação, ou a dinâmica das atividades.' },
      { pontos: 2, texto: 'Explicou uma proposta coerente com o desafio, articulando público, objetivos, conteúdos, metodologias, tecnologias e avaliação. Sintetizou a dinâmica das atividades, considerando espaços, tempos e papéis de estudantes e professor.' }
    ]
  },
  {
    id: 'C5', nome: 'Podcast relacionado ao desafio', p: 'P4',
    niveis: [
      { pontos: 0, texto: 'Não apresentou informações suficientes para compreender o podcast e sua relação com o desafio.' },
      { pontos: 0.5, texto: 'Apresentou o podcast, mas explicou superficialmente as escolhas de estilo, o roteiro, a produção ou sua contribuição esperada.' },
      { pontos: 1, texto: 'Explicou a proposta do podcast, a adequação do estilo e do conteúdo ao público, o planejamento pelo roteiro, as aprendizagens da produção e sua contribuição esperada para o desafio.' }
    ]
  },
  {
    id: 'C6', nome: 'Mediação com agente de IA', p: 'P5',
    niveis: [
      { pontos: 0, texto: 'Não explicou a finalidade do agente ou seu funcionamento.' },
      { pontos: 0.5, texto: 'Apresentou o agente e a demanda escolhida, mas explicou parcialmente sua configuração, as fontes, os testes ou os limites de sua contribuição.' },
      { pontos: 1, texto: 'Explicou a demanda específica atendida pelo agente, o público, as principais instruções e fontes. Apresentou uma síntese dos testes realizados, dos resultados e dos ajustes realizados ou previstos, reconhecendo suas contribuições e limites.' }
    ]
  },
  {
    id: 'C7', nome: 'Relato de experiência e integração do portfólio', p: 'P6',
    niveis: [
      { pontos: 0, texto: 'Não apresentou reflexão sobre o percurso ou não estabeleceu relações entre as etapas do portfólio.' },
      { pontos: 1, texto: 'Relatou as produções e algumas aprendizagens, mas analisou superficialmente as dificuldades, as competências desenvolvidas ou as possibilidades de continuidade.' },
      { pontos: 2, texto: 'Apresentou uma reflexão consistente sobre o percurso, articulando as etapas no Padlet, as pesquisas e escolhas, as aprendizagens, as dificuldades e as competências desenvolvidas. Reconheceu limites das produções e indicou melhorias ou próximos passos.' }
    ]
  },
  {
    id: 'C8', nome: 'Clareza e domínio do trabalho', p: '', aoVivo: true,
    niveis: [
      { pontos: 0, texto: 'As explicações dificultaram a compreensão do trabalho e das escolhas realizadas.' },
      { pontos: 0.5, texto: 'Comunicou as principais ideias, mas apresentou lacunas ao justificar escolhas ou relacionar as produções ao desafio.' },
      { pontos: 1, texto: 'Comunicou as ideias com clareza, justificou as escolhas e demonstrou compreensão da relação entre desafio, público, proposta formativa e recursos produzidos.' }
    ]
  }
];
CRITERIOS.forEach((c) => { c.max = Math.max(...c.niveis.map((n) => n.pontos)); });
const TOTAL = CRITERIOS.reduce((s, c) => s + c.max, 0); // 10

// Orientações da coordenação que mudam a leitura do avaliador.
const ORIENTACOES = [
  'O portfólio tem 6 entregas: P1 documento escrito da definição do desafio; P2 roteiro + vídeo de apresentação do desafio; P3 plano de formação baseado em ensino híbrido; P4 podcast; P5 agente de IA usando GEM (Gemini); P6 relato de experiência.',
  'Não é obrigatória a aplicação da proposta formativa ou dos recursos com o público-alvo. A ausência de aplicação NÃO reduz a pontuação: avaliam-se o planejamento, as produções, as justificativas e suas contribuições potenciais.',
  'Os testes do agente feitos pelo próprio estudante na P5 contam; não se exige aplicação com público externo.',
  'Na P6, os resultados podem se referir às produções, às aprendizagens e às competências desenvolvidas. Não se exige comprovação de impacto no público.',
  'O estudante apresenta em 10 minutos, com trechos ou imagens das produções; não precisa reproduzir vídeos, áudios ou documentos inteiros.',
  'Só o PDF da P6 vai para a Biblioteca (o PDF do Padlet não vai): a P6 é a entrega mais relevante e deve ter título, resumo e palavras-chave corretamente definidos.',
  'O avaliador convidado fala no fim de cada bloco, em no máximo 10 minutos somando todos os estudantes do bloco e as respostas deles. Deve chamar cada estudante pelo nome, destacar pelo menos um aspecto positivo de cada um, focar no essencial (não em correções pequenas) e, se não houver melhorias a apontar, fazer uma pergunta sobre algo que gostaria de saber melhor.',
  'Situações problemáticas ou dúvidas devem ser levadas à coordenação ou ao orientador ANTES da banca, para evitar constrangimentos ao vivo.'
];

module.exports = { CRITERIOS, TOTAL, ORIENTACOES };
