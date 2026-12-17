import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  getRoom,
  saveRoomPreferences,
  generateRoomRecommendations,
  getRoomRecommendations,
  type RoomInfo,
  type StoredRoomSession,
} from '../services/movieMatchApi'

const genres = [
  'Action',
  'Aventure',
  'Animation',
  'Enfants',
  'Comédie',
  'Policier',
  'Documentaire',
  'Drame',
  'Fantastique',
  'Film noir',
  'Horreur',
  'IMAX',
  'Musical',
  'Mystère',
  'Romance',
  'Science-fiction',
  'Thriller',
  'Guerre',
  'Western',
]

const genreApiNames: Record<string, string> = {
  Action: 'Action',
  Aventure: 'Adventure',
  Animation: 'Animation',
  Enfants: 'Children',
  Comédie: 'Comedy',
  Policier: 'Crime',
  Documentaire: 'Documentary',
  Drame: 'Drama',
  Fantastique: 'Fantasy',
  'Film noir': 'Film-Noir',
  Horreur: 'Horror',
  IMAX: 'IMAX',
  Musical: 'Musical',
  Mystère: 'Mystery',
  Romance: 'Romance',
  'Science-fiction': 'Sci-Fi',
  Thriller: 'Thriller',
  Guerre: 'War',
  Western: 'Western',
}

function PreferencesPage() {
  const navigate = useNavigate()

  const [session] = useState<StoredRoomSession | null>(() => {
    const savedSession = sessionStorage.getItem('movieMatchRoomSession')

    if (!savedSession) return null

    try {
      return JSON.parse(savedSession) as StoredRoomSession
    } catch {
      return null
    }
  })

  const [selectedGenres, setSelectedGenres] = useState<string[]>([])

  const [description, setDescription] = useState('')

  const [saving, setSaving] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [allReady, setAllReady] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const toggleGenre = (genre: string) => {
    setSelectedGenres((currentGenres) =>
      currentGenres.includes(genre)
        ? currentGenres.filter((item) => item !== genre)
        : [...currentGenres, genre],
    )
  }

  const handleSavePreferences = async () => {
    if (!description.trim() && selectedGenres.length === 0) {
      setErrorMessage('Décris tes préférences ou sélectionne au moins un genre.')
      return
    }

    if (!session) {
      setErrorMessage('Session introuvable. Rejoins à nouveau ta room.')
      return
    }

    setSaving(true)
    setErrorMessage('')

    try {
      const apiGenres = selectedGenres.map((genre) => genreApiNames[genre]).filter(Boolean)

      const response = await saveRoomPreferences(
        session.roomCode,
        session.memberToken,
        apiGenres,
        description,
      )

      setAllReady(
        response.members.length >= 2 && response.members.every((member) => member.is_ready),
      )

      setSubmitted(true)
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Impossible d’enregistrer tes préférences.',
      )
    } finally {
      setSaving(false)
    }
  }

  const handleGenerateRecommendations = async () => {
    if (!session || !session.isHost) return

    setGenerating(true)
    setErrorMessage('')

    try {
      const response = await generateRoomRecommendations(session.roomCode, session.memberToken)

      sessionStorage.setItem('movieMatchRecommendations', JSON.stringify(response))

      navigate('/results')
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Impossible de calculer les recommandations.',
      )
    } finally {
      setGenerating(false)
    }
  }

  // Vérifier l'état de la salle après l'enregistrement.
  useEffect(() => {
    if (!submitted || !session) return

    let cancelled = false

    const refreshRoom = async () => {
      try {
        const response: RoomInfo = await getRoom(session.roomCode, session.memberToken)

        if (cancelled) return

        if (response.status === 'results') {
          const recommendations = await getRoomRecommendations(
            session.roomCode,
            session.memberToken,
          )

          if (cancelled) return

          sessionStorage.setItem('movieMatchRecommendations', JSON.stringify(recommendations))

          navigate('/results')
          return
        }

        setAllReady(
          response.members.length >= 2 && response.members.every((member) => member.is_ready),
        )
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Impossible de vérifier la salle.',
          )
        }
      }
    }

    void refreshRoom()

    const intervalId = window.setInterval(() => {
      void refreshRoom()
    }, 3000)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
    }
  }, [submitted, session, navigate])

  if (!session) {
    return (
      <main className="preferences-page">
        <section className="preferences-container">
          <h1>Session introuvable</h1>
          <p>Rejoins une room avant de sélectionner tes préférences.</p>
          <button className="primary-button" onClick={() => navigate('/')}>
            Retour à l'accueil
          </button>
        </section>
      </main>
    )
  }

  if (submitted) {
    return (
      <main className="preferences-page">
        <header className="navbar">
          <button className="logo logo-button" onClick={() => navigate('/')}>
            <span className="logo-icon">M</span>
            <span>MovieMatch</span>
          </button>

          <span className="step">Préférences enregistrées</span>
        </header>

        <section className="preferences-container">
          <div className="preferences-heading">
            <p className="eyebrow">ROOM {session.roomCode}</p>

            <h1>{allReady ? 'Tout le monde est prêt !' : 'Tes préférences sont enregistrées !'}</h1>

            <p>
              {allReady
                ? 'Tous les participants ont terminé leur sélection. Le groupe peut maintenant découvrir ses recommandations.'
                : 'Nous attendons que les autres membres du groupe terminent leur sélection.'}
            </p>

            {allReady && session.isHost && (
              <button
                className="primary-button"
                onClick={handleGenerateRecommendations}
                disabled={generating}
              >
                {generating ? 'Calcul des recommandations…' : 'Trouver notre film'}
              </button>
            )}

            {allReady && !session.isHost && (
              <p className="analysis-status">L'hôte prépare les recommandations…</p>
            )}
          </div>

          <div className="preference-card">
            <div className="preference-content">
              <h2>{session.memberName}</h2>

              <p className="movie-description">Tes préférences ont bien été enregistrées.</p>

              {description.trim() && <p>{description}</p>}

              <div className="genre-list">
                {selectedGenres.map((genre) => (
                  <span className="genre-chip genre-selected" key={genre}>
                    {genre}
                  </span>
                ))}
              </div>

              <p className="analysis-status">
                {allReady
                  ? 'Tous les membres sont prêts.'
                  : 'Vérification automatique toutes les 3 secondes…'}
              </p>
            </div>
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

  return (
    <main className="preferences-page">
      <header className="navbar">
        <button className="logo logo-button" onClick={() => navigate('/')}>
          <span className="logo-icon">M</span>
          <span>MovieMatch</span>
        </button>

        <span className="step">Tes goûts</span>
      </header>

      <section className="preferences-container">
        <div className="preferences-heading">
          <p className="eyebrow">PERSONNALISATION · ROOM {session.roomCode}</p>

          <h1>Quel film aimerais-tu regarder ?</h1>

          <p>
            Décris librement le type de film que tu recherches. Notre intelligence artificielle
            analysera tes envies pour trouver les meilleurs films pour le groupe.
          </p>
        </div>

        <label htmlFor="movie-description">Décris tes préférences cinématographiques</label>

        <textarea
          id="movie-description"
          className="preference-description"
          placeholder="Exemple : Je recherche un film de science-fiction avec une histoire complexe, des mystères et des retournements de situation..."
          value={description}
          maxLength={1000}
          rows={5}
          disabled={saving}
          onChange={(event) => {
            setDescription(event.target.value)
            setErrorMessage('')
          }}
        />

        <p className="analysis-status">{description.length}/1000 caractères</p>

        <p className="analysis-status">Genres supplémentaires (facultatif)</p>

        <div className="genre-list">
          {genres.map((genre) => {
            const isSelected = selectedGenres.includes(genre)

            return (
              <button
                className={`genre-chip ${isSelected ? 'genre-selected' : ''}`}
                key={genre}
                disabled={saving}
                onClick={() => toggleGenre(genre)}
                aria-pressed={isSelected}
              >
                {genre}
              </button>
            )
          })}
        </div>

        {errorMessage && (
          <p role="alert" className="loading-description">
            {errorMessage}
          </p>
        )}

        <button
          className="primary-button"
          onClick={handleSavePreferences}
          disabled={saving || (!description.trim() && selectedGenres.length === 0)}
        >
          {saving ? 'Enregistrement…' : 'Enregistrer mes préférences'}
        </button>

        <p className="privacy-message">
          Tes préférences seront utilisées uniquement pour calculer les recommandations de cette
          room.
        </p>
      </section>
    </main>
  )
}

export default PreferencesPage
