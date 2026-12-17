import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { requestGroupRecommendations } from '../services/movieMatchApi'

const members = [
  { name: 'Hiba', initial: 'H', color: 'purple' },
  { name: 'Dyhia', initial: 'D', color: 'pink' },
  { name: 'Fatou', initial: 'F', color: 'blue' },
]

function LoadingPage() {
  const navigate = useNavigate()
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    let navigationTimer: number | undefined

    const loadRecommendations = async () => {
      try {
        const savedGenres = sessionStorage.getItem('movieMatchUserGenres')

        if (!savedGenres) {
          throw new Error('Aucune préférence enregistrée. Recommence la sélection.')
        }

        const hibaGenres = JSON.parse(savedGenres) as string[]

        const response = await requestGroupRecommendations(
          [
            {
              name: 'Hiba',
              preferred_genres: hibaGenres,
            },
            {
              name: 'Dyhia',
              preferred_genres: ['Comedy', 'Romance', 'Thriller'],
            },
            {
              name: 'Fatou',
              preferred_genres: ['Action', 'Sci-Fi', 'Adventure'],
            },
          ],
          3,
        )

        if (cancelled) {
          return
        }

        sessionStorage.setItem('movieMatchRecommendations', JSON.stringify(response))

        navigationTimer = window.setTimeout(() => {
          navigate('/results')
        }, 900)
      } catch (error) {
        if (cancelled) {
          return
        }

        const message = error instanceof Error ? error.message : 'Une erreur inconnue est survenue.'

        setErrorMessage(message)
      }
    }

    loadRecommendations()

    return () => {
      cancelled = true

      if (navigationTimer !== undefined) {
        window.clearTimeout(navigationTimer)
      }
    }
  }, [navigate])

  return (
    <main className="loading-page">
      <header className="navbar">
        <button className="logo logo-button" onClick={() => navigate('/')}>
          <span className="logo-icon">M</span>
          <span>MovieMatch</span>
        </button>

        <span className="step">Analyse</span>
      </header>

      <section className="loading-content">
        <p className="eyebrow">RECOMMANDATION DE GROUPE</p>

        <h1>
          {errorMessage ? 'Impossible de calculer les recommandations' : 'On cherche votre match…'}
        </h1>

        <p className="loading-description">
          {errorMessage ||
            'Nous comparons les goûts du groupe pour trouver un compromis, pas seulement une moyenne.'}
        </p>

        {!errorMessage && (
          <>
            <div className="score-loader">
              <div className="score-loader-content">
                <strong>IA</strong>
                <span>en cours</span>
              </div>
            </div>

            <div className="loading-members">
              {members.map((member) => (
                <div className="loading-member" key={member.name}>
                  <span className={`avatar avatar-${member.color}`}>{member.initial}</span>

                  <span>{member.name}</span>
                </div>
              ))}
            </div>

            <p className="analysis-status">Préférences en cours d’analyse</p>
          </>
        )}

        {errorMessage && (
          <button className="primary-button" onClick={() => navigate('/preferences')}>
            Revenir aux préférences
          </button>
        )}
      </section>
    </main>
  )
}

export default LoadingPage
