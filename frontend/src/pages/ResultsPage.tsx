import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  getMoviePosterUrl,
  getRoomVoteStatus,
  submitRoomVote,
  type GroupRecommendationResponse,
  type RoomVoteStatus,
  type StoredRoomSession,
  type MovieRecommendation,
} from '../services/movieMatchApi'

const posterColors = ['blue', 'orange', 'green']

function readSavedData<T>(key: string): T | null {
  const saved = sessionStorage.getItem(key)

  if (!saved) return null

  try {
    return JSON.parse(saved) as T
  } catch {
    return null
  }
}

function ResultsPage() {
  const navigate = useNavigate()

  const [response] = useState<GroupRecommendationResponse | null>(() =>
    readSavedData<GroupRecommendationResponse>('movieMatchRecommendations'),
  )

  const [session] = useState<StoredRoomSession | null>(() =>
    readSavedData<StoredRoomSession>('movieMatchRoomSession'),
  )

  const [voteStatus, setVoteStatus] = useState<RoomVoteStatus | null>(null)
  const [myVoteMovieId, setMyVoteMovieId] = useState<number | null>(null)
  const [submittingMovieId, setSubmittingMovieId] = useState<number | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  const recommendations = response?.recommendations ?? []

  // Vérifier régulièrement l'avancement des votes.
  useEffect(() => {
    if (!session) return

    let cancelled = false

    const refreshVotes = async () => {
      try {
        const status = await getRoomVoteStatus(session.roomCode, session.memberToken)

        if (cancelled) return

        setVoteStatus(status)

        if (status.result) {
          sessionStorage.setItem('movieMatchFinalResult', JSON.stringify(status.result))
          navigate('/final-choice')
          return
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Impossible de récupérer les votes.',
          )
        }
      }
    }

    refreshVotes()

    const intervalId = window.setInterval(refreshVotes, 3000)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
    }
  }, [session, navigate])

  // Enregistrer le choix du participant dans le backend.
  const handleVote = async (movie: MovieRecommendation) => {
    if (!session || voteStatus?.all_voted) return

    setSubmittingMovieId(movie.movieId)
    setErrorMessage('')

    try {
      const status = await submitRoomVote(session.roomCode, session.memberToken, movie.movieId)

      setVoteStatus(status)
      setMyVoteMovieId(movie.movieId)

      if (status.result) {
        sessionStorage.setItem('movieMatchFinalResult', JSON.stringify(status.result))
        navigate('/final-choice')
        return
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Impossible d’enregistrer ton vote.')
    } finally {
      setSubmittingMovieId(null)
    }
  }

  if (!response || recommendations.length === 0 || !session) {
    return (
      <main className="results-page">
        <header className="navbar">
          <button className="logo logo-button" onClick={() => navigate('/')}>
            <span className="logo-icon">M</span>
            <span>MovieMatch</span>
          </button>
        </header>

        <section className="results-container">
          <h1>Résultats indisponibles</h1>
          <p>Les recommandations ou la session sont introuvables. Rejoins à nouveau ta room.</p>
          <button className="primary-button" onClick={() => navigate('/')}>
            Retour à l'accueil
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="results-page">
      <header className="navbar">
        <button className="logo logo-button" onClick={() => navigate('/')}>
          <span className="logo-icon">M</span>
          <span>MovieMatch</span>
        </button>

        <span className="step">Résultats et votes</span>
      </header>

      <section className="results-container">
        <div className="results-heading">
          <p className="eyebrow">RECOMMANDATIONS RÉELLES</p>

          <h1>Vos meilleurs matchs</h1>

          <p>Choisissez chacun le film que vous préférez parmi les recommandations du groupe.</p>
        </div>

        <div className="results-layout">
          <div className="recommendation-list">
            {recommendations.map((movie, index) => {
              const formattedGenres = movie.genres.replaceAll('|', ' · ')
              const posterUrl = getMoviePosterUrl(movie.poster_path)
              const hasVotedForMovie = myVoteMovieId === movie.movieId

              return (
                <article
                  className={`recommendation-card ${index === 0 ? 'best-recommendation' : ''}`}
                  key={movie.movieId}
                >
                  <div
                    className={`recommendation-poster poster-${
                      posterColors[index % posterColors.length]
                    }`}
                    style={
                      posterUrl
                        ? {
                            backgroundImage: `url("${posterUrl}")`,
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                          }
                        : undefined
                    }
                  >
                    <span className="match-score">
                      Score : {Number(movie.group_match_percentage).toFixed(1)}/100
                    </span>

                    <div>
                      <strong>{movie.title.toUpperCase()}</strong>
                      <span>{formattedGenres}</span>
                    </div>
                  </div>

                  <div className="recommendation-content">
                    <h2>{index === 0 ? 'Meilleur classement' : 'Autre recommandation'}</h2>

                    <p>
                      Note moyenne : {movie.rating_mean.toFixed(1)}/5 sur {movie.rating_count}{' '}
                      évaluations.
                    </p>

                    {movie.overview?.trim() && (
                      <p className="recommendation-overview">{movie.overview}</p>
                    )}

                    {movie.member_explanations && (
                      <div className="movie-explanations">
                        <h3>Pourquoi ce film pour chacun ?</h3>

                        {response.members.map((memberName) => {
                          const explanation = movie.member_explanations?.[memberName]
                          const score = movie[`preference_${memberName}`]

                          if (!explanation) return null

                          return (
                            <div className="member-explanation" key={memberName}>
                              <strong>{memberName}</strong>

                              {typeof score === 'number' && (
                                <span>Compatibilite : {score}/100</span>
                              )}

                              <p>{explanation.explanation}</p>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    <button
                      className={hasVotedForMovie ? 'primary-button' : 'secondary-button'}
                      disabled={submittingMovieId !== null || voteStatus?.all_voted === true}
                      onClick={() => handleVote(movie)}
                    >
                      {submittingMovieId === movie.movieId
                        ? 'Enregistrement…'
                        : hasVotedForMovie
                          ? 'Ton vote enregistré'
                          : myVoteMovieId !== null
                            ? 'Changer mon vote'
                            : 'Voter pour ce film'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>

          <aside className="compromise-card">
            <h2>Vote du groupe</h2>

            <p>
              Chaque participant choisit son film préféré. Le film ayant le plus de voix sera
              sélectionné.
            </p>

            <div className="card-separator" />

            <h3>
              Avancement : {voteStatus?.votes_received ?? 0}/
              {(voteStatus?.member_count ?? session) ? voteStatus?.member_count : 0} votes
            </h3>

            <div className="member-score-list">
              {voteStatus?.members.map((member) => (
                <div className="member-score" key={member.id}>
                  <div className="member-score-heading">
                    <span>{member.name}</span>
                    <strong>{member.has_voted ? 'A voté' : 'En attente'}</strong>
                  </div>
                </div>
              ))}
            </div>

            {voteStatus?.all_voted && (
              <p className="analysis-status">
                Tous les votes sont enregistrés. Le résultat final est prêt !
              </p>
            )}

            {myVoteMovieId !== null && !voteStatus?.all_voted && (
              <p className="analysis-status">
                Ton vote est enregistré. Tu peux encore le modifier avant la fin du vote.
              </p>
            )}
          </aside>
        </div>

        {errorMessage && (
          <p role="alert" className="loading-description">
            {errorMessage}
          </p>
        )}
      </section>
    </main>
  )
}

export default ResultsPage
