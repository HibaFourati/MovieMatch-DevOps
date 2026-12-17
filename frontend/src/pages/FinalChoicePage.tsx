import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  closeRoom,
  getMoviePosterUrl,
  getRoom,
  getRoomVoteStatus,
  type RoomInfo,
  type RoomFinalResult,
  type RoomVoteStatus,
  type StoredRoomSession,
  type GroupRecommendationResponse,
} from '../services/movieMatchApi'

const memberColors = ['purple', 'pink', 'blue', 'green']

function readStored<T>(key: string): T | null {
  const saved = sessionStorage.getItem(key)

  if (!saved) return null

  try {
    return JSON.parse(saved) as T
  } catch {
    return null
  }
}

function FinalChoicePage() {
  const navigate = useNavigate()

  const [session] = useState<StoredRoomSession | null>(() =>
    readStored<StoredRoomSession>('movieMatchRoomSession'),
  )

  const [room, setRoom] = useState<RoomInfo | null>(null)
  const [voteStatus, setVoteStatus] = useState<RoomVoteStatus | null>(null)
  const [finalResult, setFinalResult] = useState<RoomFinalResult | null>(null)
  const [loading, setLoading] = useState(Boolean(session))
  const [errorMessage, setErrorMessage] = useState(
    session ? '' : 'Session introuvable. Rejoins une nouvelle room.',
  )

  const [recommendationCount] = useState(() => {
    const saved = readStored<GroupRecommendationResponse>('movieMatchRecommendations')

    return saved?.recommendation_count ?? 0
  })

  // Récupérer le véritable résultat partagé depuis FastAPI.
  useEffect(() => {
    if (!session) return

    let cancelled = false
    let finished = false

    const refreshResult = async () => {
      if (finished) return

      try {
        const [roomResponse, voteResponse] = await Promise.all([
          getRoom(session.roomCode, session.memberToken),
          getRoomVoteStatus(session.roomCode, session.memberToken),
        ])

        if (cancelled) return

        setRoom(roomResponse)
        setVoteStatus(voteResponse)
        setErrorMessage('')

        if (voteResponse.result) {
          setFinalResult(voteResponse.result)

          sessionStorage.setItem('movieMatchFinalResult', JSON.stringify(voteResponse.result))

          finished = true

          if (intervalId !== undefined) {
            window.clearInterval(intervalId)
          }
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Impossible de récupérer le résultat final.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void refreshResult()

    const intervalId = window.setInterval(() => {
      void refreshResult()
    }, 3000)

    return () => {
      cancelled = true

      if (intervalId !== undefined) {
        window.clearInterval(intervalId)
      }
    }
  }, [session])

  const startNewEvening = async () => {
    if (session?.isHost) {
      try {
        await closeRoom(session.roomCode, session.memberToken)
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Impossible de fermer la salle.')
        return
      }
    }

    sessionStorage.removeItem('movieMatchRoomSession')
    sessionStorage.removeItem('movieMatchRecommendations')
    sessionStorage.removeItem('movieMatchFinalResult')

    navigate('/')
  }

  if (loading) {
    return (
      <main className="final-page">
        <section className="final-container">
          <h1>Chargement du résultat…</h1>
          <p>Nous récupérons le choix de votre groupe.</p>
        </section>
      </main>
    )
  }

  if (!session || !room) {
    return (
      <main className="final-page">
        <section className="final-container">
          <h1>Résultat indisponible</h1>
          <p>{errorMessage || 'Impossible de retrouver cette session.'}</p>

          <button className="primary-button" onClick={() => navigate('/')}>
            Retour à l'accueil
          </button>
        </section>
      </main>
    )
  }

  if (!finalResult) {
    return (
      <main className="final-page">
        <header className="navbar">
          <button className="logo logo-button" onClick={() => navigate('/')}>
            <span className="logo-icon">M</span>
            <span>MovieMatch</span>
          </button>
        </header>

        <section className="final-container">
          <div className="final-heading">
            <p className="eyebrow">VOTE DU GROUPE</p>
            <h1>Le vote est en cours…</h1>
            <p>
              {voteStatus?.votes_received ?? 0} / {voteStatus?.member_count ?? room.member_count}{' '}
              participants ont voté.
            </p>
          </div>

          {errorMessage && (
            <p role="alert" className="loading-description">
              {errorMessage}
            </p>
          )}

          <button className="secondary-button" onClick={() => navigate('/results')}>
            Retour aux recommandations
          </button>
        </section>
      </main>
    )
  }

  const movie = finalResult.movie
  const posterUrl = getMoviePosterUrl(movie.poster_path)
  const score = Number(movie.group_match_percentage)
  const hasValidScore = Number.isFinite(score)
  const formattedGenres = movie.genres.replaceAll('|', ' · ')
  const yearMatch = movie.title.match(/\((\d{4})\)$/)
  const displayTitle = movie.title.replace(/\s+\(\d{4}\)$/, '')
  const year = yearMatch?.[1]

  return (
    <main className="final-page">
      <header className="navbar">
        <button className="logo logo-button" onClick={() => navigate('/')}>
          <span className="logo-icon">M</span>
          <span>MovieMatch</span>
        </button>

        <span className="step">Choix final</span>
      </header>

      <section className="final-container">
        <div className="final-heading">
          <p className="eyebrow">FILM SÉLECTIONNÉ PAR LE GROUPE</p>

          <h1>C’est un match !</h1>

          <p>Votre groupe a choisi son film par vote collectif.</p>
        </div>

        <div className="final-layout">
          <section className="chosen-movie-card">
            <div
              className="chosen-poster poster-blue"
              style={
                posterUrl
                  ? {
                      backgroundImage: `linear-gradient(to top, rgba(5,7,14,0.96), rgba(5,7,14,0.05) 75%), url("${posterUrl}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }
                  : undefined
              }
            >
              <div>
                <strong>{displayTitle.toUpperCase()}</strong>
                <span>
                  {year ? `${year} · ` : ''}
                  {formattedGenres}
                </span>
              </div>
            </div>

            <div className="chosen-movie-content">
              <h2>{displayTitle}</h2>

              <p className="chosen-score">
                {finalResult.votes} / {finalResult.total_votes} voix
              </p>

              <p className="chosen-description">
                {movie.overview?.trim() || 'Synopsis non disponible pour ce film.'}
              </p>

              {hasValidScore && (
                <>
                  <p className="card-label">SCORE DU MOTEUR DE RECOMMANDATION</p>

                  <p className="chosen-score">{score.toFixed(1)} / 100</p>

                  <p className="final-note">
                    Ce score sert à classer les recommandations. Il ne représente pas une
                    probabilité que le groupe apprécie le film.
                  </p>
                </>
              )}

              <p className="card-label">PARTICIPANTS</p>

              <div className="voter-list">
                {room.members.map((member, index) => (
                  <span
                    className={`avatar avatar-${memberColors[index % memberColors.length]}`}
                    key={member.id}
                    title={member.name}
                  >
                    {member.name.charAt(0).toUpperCase()}
                  </span>
                ))}
              </div>

              <p className="chosen-description">
                {room.members.map((member) => member.name).join(', ')}
              </p>
            </div>
          </section>

          <aside className="evening-summary">
            <h2>Votre soirée</h2>
            <p>{room.name}</p>

            <div className="card-separator" />

            <div className="summary-stat">
              <strong>{room.member_count}</strong>
              <span>membres</span>
            </div>

            <div className="summary-stat">
              <strong>{recommendationCount}</strong>
              <span>films recommandés</span>
            </div>

            <div className="summary-stat">
              <strong>
                {finalResult.votes}/{finalResult.total_votes}
              </strong>
              <span>voix pour le film gagnant</span>
            </div>

            <button className="secondary-button" onClick={startNewEvening}>
              Nouvelle soirée
            </button>
          </aside>
        </div>

        {errorMessage && (
          <p role="alert" className="loading-description">
            {errorMessage}
          </p>
        )}

        <p className="final-note">Merci d'avoir choisi votre film avec MovieMatch !</p>
      </section>
    </main>
  )
}

export default FinalChoicePage
