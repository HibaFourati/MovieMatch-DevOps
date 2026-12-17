import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  createRoom as createRoomApi,
  joinRoom as joinRoomApi,
  type RoomSessionResponse,
  type StoredRoomSession,
} from '../services/movieMatchApi'

function saveRoomSession(response: RoomSessionResponse, memberName: string, isHost: boolean) {
  const member = response.room.members.find(
    (item) => item.name.toLowerCase() === memberName.trim().toLowerCase(),
  )

  if (!member) {
    throw new Error('Impossible de retrouver le participant dans la salle.')
  }

  const session: StoredRoomSession = {
    roomCode: response.room.code,
    memberToken: response.member_token,
    memberId: member.id,
    memberName: member.name,
    isHost,
  }

  sessionStorage.setItem('movieMatchRoomSession', JSON.stringify(session))
}

function HomePage() {
  const [roomCode, setRoomCode] = useState('')
  const [memberName, setMemberName] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const navigate = useNavigate()

  const createRoom = async () => {
    const name = memberName.trim()

    if (!name) {
      setErrorMessage('Entre ton pseudonyme avant de créer une room.')
      return
    }

    setLoading(true)
    setErrorMessage('')

    try {
      const response = await createRoomApi(name)

      saveRoomSession(response, name, true)

      navigate(`/room?code=${encodeURIComponent(response.room.code)}`)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Impossible de créer la room.')
    } finally {
      setLoading(false)
    }
  }

  const joinRoom = async () => {
    const name = memberName.trim()
    const code = roomCode.trim().toUpperCase()

    if (!name) {
      setErrorMessage('Entre ton pseudonyme avant de rejoindre.')
      return
    }

    if (code.length !== 6) {
      setErrorMessage('Le code de la room doit contenir 6 caractères.')
      return
    }

    setLoading(true)
    setErrorMessage('')

    try {
      const response = await joinRoomApi(code, name)

      saveRoomSession(response, name, false)

      navigate(`/room?code=${encodeURIComponent(response.room.code)}`)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Impossible de rejoindre la room.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="home">
      <header className="navbar">
        <a className="logo" href="/">
          <span className="logo-icon">M</span>
          <span>MovieMatch</span>
        </a>

        <span className="step">Accueil</span>
      </header>

      <section className="hero">
        <div className="hero-content">
          <p className="eyebrow">VOTRE PROCHAINE SOIRÉE FILM</p>

          <h1>
            Le bon film.
            <br />
            <span>Pour tout le monde.</span>
          </h1>

          <p className="description">
            Fini les longues minutes à chercher. Créez une room, combinez vos goûts et trouvez le
            film qui met tout votre groupe d’accord.
          </p>

          <div className="join-form">
            <input
              type="text"
              placeholder="Ton prénom ou pseudonyme"
              value={memberName}
              maxLength={40}
              aria-label="Ton prénom ou pseudonyme"
              disabled={loading}
              onChange={(event) => {
                setMemberName(event.target.value)
                setErrorMessage('')
              }}
            />
          </div>

          <button
            className="primary-button"
            onClick={createRoom}
            disabled={loading || !memberName.trim()}
          >
            {loading ? 'Création en cours…' : 'Créer une room'}
          </button>

          <p className="separator">ou rejoindre avec un code</p>

          <div className="join-form">
            <input
              type="text"
              placeholder="Ex. AB12CD"
              value={roomCode}
              maxLength={6}
              aria-label="Code de la room"
              disabled={loading}
              onChange={(event) => {
                setRoomCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                setErrorMessage('')
              }}
            />

            <button
              className="secondary-button"
              onClick={joinRoom}
              disabled={loading || !memberName.trim() || roomCode.length !== 6}
            >
              {loading ? 'Connexion…' : 'Rejoindre'}
            </button>
          </div>

          {errorMessage && (
            <p className="description" role="alert">
              {errorMessage}
            </p>
          )}
        </div>

        <div className="movie-showcase">
          <article className="movie-card movie-card-blue">
            <div>
              <h2>THE MATRIX (1999)</h2>
              <p>Action · Sci-Fi · Thriller</p>
            </div>
          </article>

          <article className="movie-card movie-card-orange">
            <div>
              <h2>JURASSIC PARK (1993)</h2>
              <p>Action · Adventure · Sci-Fi · Thriller</p>
            </div>
          </article>

          <article className="movie-card movie-card-green">
            <div>
              <h2>STAR WARS (1977)</h2>
              <p>Action · Adventure · Sci-Fi</p>
            </div>
          </article>

          <p className="showcase-text">Des goûts différents. Un seul match.</p>
        </div>
      </section>
    </main>
  )
}

export default HomePage
