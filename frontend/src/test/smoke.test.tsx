import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import AboutPage from '@/pages/AboutPage'

describe('AboutPage', () => {
  it('renders platform name and key message', () => {
    const qc = new QueryClient()
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AboutPage />
        </MemoryRouter>
      </QueryClientProvider>
    )
    expect(screen.getByText(/Smarter communities/i)).toBeInTheDocument()
    expect(screen.getByText(/CivicPulse is an independent/i)).toBeInTheDocument()
  })
})
