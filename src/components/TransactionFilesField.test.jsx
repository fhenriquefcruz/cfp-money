import React, { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import TransactionFilesField from './TransactionFilesField'

function Field() {
  const [files, setFiles] = useState([new File(['a'], 'recibo.pdf')])
  return (
    <TransactionFilesField
      files={files}
      savedCount={0}
      onSelect={() => {}}
      onRemove={(index) => setFiles(files.filter((_, position) => position !== index))}
    />
  )
}

test('remover um arquivo devolve o foco à seleção de arquivos', () => {
  render(<Field />)
  const remove = screen.getByRole('button', { name: 'Remover recibo.pdf' })
  remove.focus()
  fireEvent.click(remove)

  expect(screen.queryByText('recibo.pdf')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Selecionar comprovantes da transação')).toHaveFocus()
})
