// Padlet fictício (formato simples aceito pela importação), usado nos testes e na demonstração.
const sec = (id, titulo) => ({ id, titulo });
const post = (secao, titulo, texto, anexo = '', publicadoEm = '2026-11-20T21:00:00Z') => ({ secao, titulo, texto, anexo, publicadoEm });
const P6 = `Instituto Federal de Santa Catarina
Nome completo: DENISE BOTELHO LAGE
Número de matrícula: 20261400054
Orientador(a):

Prof. Luís Lindner
TÍTULO:
Formação docente para o uso do Canva
no planejamento coletivo
Resumo
Este relato apresenta o percurso de construção de uma proposta de formação docente híbrida para professores dos anos iniciais de uma escola municipal de Florianópolis, voltada ao uso de ferramentas digitais no planejamento pedagógico coletivo. A partir da pergunta-desafio, foram produzidos um vídeo de apresentação, um plano de formação com quatro encontros (dois presenciais e dois online), um podcast com depoimentos de professoras e um agente de IA no Gemini que apoia a montagem de sequências didáticas. O relato discute as escolhas, as dificuldades com o tempo das professoras e as aprendizagens sobre ensino híbrido e curadoria de recursos. Conclui-se que a proposta tem potencial para fortalecer o trabalho colaborativo, desde que haja tempo institucional garantido para o planejamento.
Palavras-chave: formação docente; planejamento coletivo; ensino híbrido; Canva; inteligência artificial.
1 Introdução
A escola onde atuo como supervisora tem 22 professoras dos anos iniciais. O planejamento é individual e pouco compartilhado. ${'O percurso do portfólio articulou desafio, público e produções. '.repeat(30)}
Referências
MORAN, J. Metodologias ativas para uma educação inovadora. Porto Alegre: Penso, 2018.
Declaração de uso de IA: utilizei o ChatGPT para apoio à revisão textual do relato.`;

module.exports = {
  titulo: 'Educação Inovadora',
  descricao: 'TCC do curso de Especialização em Tecnologias para Educação Profissional e Tecnológica (TEDPRO) - IFSC - 2026',
  secoes: [sec('s0', 'Sobre mim'), sec('s1', 'P1 - Seu desafio'), sec('s2', 'P2 - Seu desafio em vídeo'), sec('s3', 'P3 - Proposta Formativa'), sec('s4', 'P4 - Podcast'), sec('s5', 'P5 - Mediação com Agente de IA'), sec('s6', 'P6 - Relato de experiência'), sec('s7', 'Finalização')],
  posts: [
    post('s0', 'Denise Botelho Lage', 'Sou Denise, de Florianópolis/SC, formada em Pedagogia e Supervisora Escolar em uma escola municipal. Gosto muito das tecnologias e busco ampliar minha atuação profissional.'),
    post('s1', 'P1 - Meu desafio', `Pergunta final do desafio: Como podemos usar ferramentas digitais para formação docente e trabalho colaborativo na construção de planejamentos pedagógicos coletivos, em uma Escola Municipal de Florianópolis? O público são as 22 professoras dos anos iniciais. O contexto é uma escola com planejamento individual, sem momentos coletivos. Pretendo transformar a cultura de planejamento, tornando-a colaborativa com apoio de tecnologias digitais. ${'A investigação incluiu conversa com a equipe pedagógica e questionário com as professoras sobre o planejamento. '.repeat(25)}`),
    post('s2', 'P2 - Roteiro do vídeo', `Roteiro do vídeo: abertura com a escola, apresentação do desafio, a descoberta feita no questionário (80% planejam sozinhas), duas ideias de solução: oficinas de Canva e um repositório coletivo no Drive. ${'Cena com depoimento e narração. '.repeat(40)}`),
    post('s2', 'Vídeo', 'Link do vídeo: https://youtu.be/AbCdEf12345'),
    post('s3', 'P3 - Proposta Formativa', `Plano de formação híbrida: quatro encontros, dois presenciais na escola e dois online no Google Meet, com atividades assíncronas no Google Classroom. Objetivos: planejar sequências didáticas coletivamente usando Canva e Drive. Avaliação: portfólio coletivo de planejamentos. Papéis: a supervisora media, as professoras produzem em duplas. ${'Detalhamento das atividades por encontro, tempos e espaços. '.repeat(30)}`),
    post('s4', 'P4 - Podcast', 'PDF do roteiro e o link do Podcast: https://open.spotify.com/episode/4bcDefGhij. Estilo entrevista com duas professoras sobre o planejamento coletivo, 12 minutos.'),
    post('s5', 'P5 - Mediação com Agente de IA', 'Agente "Planeja Junto" no Gemini para ajudar professoras a montar sequências didáticas a partir da BNCC. Link de acesso ao Gem: https://gemini.google.com/gem/1a2b3c4d5e. Testes: fiz 5 testes com pedidos de planejamento de matemática e língua portuguesa; ajustei as instruções para pedir o ano e a habilidade.'),
    post('s6', 'P6 - Relato de experiência', P6),
    post('s7', 'Obrigada!', 'Um resumo de toda a experiência vivida nessa Pós-graduação TEDPRO - IFSC. Agradeço todo o aprendizado.')
  ]
};
