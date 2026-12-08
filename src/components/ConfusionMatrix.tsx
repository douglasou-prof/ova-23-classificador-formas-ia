type ConfusionMatrixProps = {
  labels: string[]
  matrix: number[][]
  correct: number
  total: number
}

export function ConfusionMatrix({ labels, matrix, correct, total }: ConfusionMatrixProps) {
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[300px] border-separate border-spacing-1 text-center text-xs">
          <caption className="mb-1 text-left text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Matriz de confusão · linhas = classe real, colunas = classe prevista
          </caption>
          <thead>
            <tr>
              <th scope="col" className="px-1 py-1 text-[10px] font-black text-slate-500">
                Real ↓ / Previsto →
              </th>
              {labels.map((label) => (
                <th key={`head-${label}`} scope="col" className="px-1 py-1 text-[10px] font-black text-slate-600">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((rowLabel, rowIndex) => (
              <tr key={`row-${rowLabel}`}>
                <th scope="row" className="rounded-lg bg-slate-50 px-2 py-1.5 text-left text-[11px] font-black text-slate-700">
                  {rowLabel}
                </th>
                {labels.map((colLabel, colIndex) => {
                  const value = matrix[rowIndex]?.[colIndex] ?? 0
                  const diagonal = rowIndex === colIndex
                  return (
                    <td
                      key={`cell-${rowLabel}-${colLabel}`}
                      className={`rounded-lg px-2 py-1.5 font-mono text-sm font-black ${
                        diagonal
                          ? value > 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-emerald-50/60 text-emerald-300'
                          : value > 0
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-50 text-slate-300'
                      }`}
                      aria-label={`${value} exemplo(s) de ${rowLabel} previsto(s) como ${colLabel}`}
                    >
                      {value}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="chip bg-emerald-100 text-emerald-800">Acertos: {correct}</span>
        <span className="chip bg-rose-100 text-rose-800">Erros: {total - correct}</span>
        <span className="chip bg-slate-100 text-slate-700">Precisão: {accuracy}%</span>
      </div>
      <p className="mt-1 text-[11px] font-semibold text-slate-500">
        Cada exemplo é testado contra os protótipos das outras imagens (validação "deixe um de fora"), então o modelo não
        pode simplesmente decorar o próprio exemplo.
      </p>
    </div>
  )
}
