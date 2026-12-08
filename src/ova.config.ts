export type OvaConfig = {
  numero: number
  slug: string
  titulo: string
  tituloCurto: string
  subtitulo: string
  disciplina: string
  disciplinasVinculadas: string[]
  descricao: string
  objetivos: string[]
  publico: string
  categoria: string
  autor: {
    nome: string
    cargo: string
    instituicao: string
    campus: string
  }
  ano: number
  licencaConteudo: string
  licencaCodigo: string
  repoUrl: string
}

export const ovaConfig: OvaConfig = {
  numero: 23,
  slug: "ova-23-classificador-formas-ia",
  titulo: "Treinador Visual de Padrões (Como a IA Aprende)",
  tituloCurto: "Como a IA Aprende",
  subtitulo: "Desenhe exemplos, treine um classificador e teste as previsões.",
  disciplina: "Inteligência Artificial",
  disciplinasVinculadas: ["Inteligência Artificial", "Programação"],
  descricao:
    "Canvas de desenho em que o estudante cria exemplos de formas simples, treina um classificador leve em JavaScript puro e testa novas previsões com barra de confiança.",
  objetivos: [
    "Compreender que modelos aprendem a partir de exemplos.",
    "Relacionar quantidade e qualidade dos dados à precisão.",
    "Interpretar uma medida de confiança do modelo.",
    "Reconhecer limitações e vieses de classificadores simples.",
  ],
  publico: 'Estudantes de 14 a 17 anos (Ensino Médio Técnico)',
  categoria: 'Produção Didático-Tecnológica / Objeto Virtual de Aprendizagem (OVA)',
  autor: {
    nome: "Douglas Barbosa Sousa",
    cargo: "Docente EBTT",
    instituicao: "Instituto Federal do Paraná (IFPR)",
    campus: "Campus Assis Chateaubriand",
  },
  ano: 2026,
  licencaConteudo: 'Creative Commons CC BY-NC-SA 4.0',
  licencaCodigo: 'MIT',
  repoUrl: "https://github.com/douglasou-prof/ova-23-classificador-formas-ia",
}
