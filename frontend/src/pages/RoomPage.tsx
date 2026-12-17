import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import {
  getRoom,
  startRoom,
  type RoomInfo,
  type StoredRoomSession,
} from '../services/movieMatchApi'

function RoomPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const roomCode = (searchParams.get('code') || '').toUpperCase()

  const [room, setRoom] = useState<RoomInfo | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [session, setSession] = useState<StoredRoomSession | null>(null)

  useEffect(() => {
    let cancelled = false

    const loadRoom = async () => {
      try {
        const savedSession = sessionStorage.getItem('movieMatchRoomSession')

        if (!savedSession || !roomCode) {
          navigate('/')
          return
        }

        const parsedSession = JSON.parse(savedSession) as StoredRoomSession

        if (parsedSession.roomCode !== roomCode || !parsedSession.memberToken) {
          navigate('/')
          return
        }

        if (!cancelled) {
          setSession(parsedSession)
        }

        const response = await getRoom(roomCode, parsedSession.memberToken)

        if (cancelled) return

        setRoom(response)
        setErrorMessage('')

        if (response.status === 'collecting_preferences') {
          navigate('/preferences')
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error ? error.message : 'Impossible de charger cette salle.',
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadRoom()

    const intervalId = window.setInterval(loadRoom, 5000)

    return () => {
      cancelled = true

      if (intervalId !== undefined) {
        window.clearInterval(intervalId)
      }
    }
  }, [roomCode, navigate])

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode)
      alert('Code copié !')
    } catch {
      setErrorMessage('Impossible de copier le code.')
    }
  }

  const handleStart = async () => {
    if (!session) return

    setStarting(true)
    setErrorMessage('')

    try {
      await startRoom(roomCode, session.memberToken)
      navigate('/preferences')
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Impossible de démarrer la sélection.',
      )
    } finally {
      setStarting(false)
    }
  }

  if (loading) {
    return (
      <main className="room-page">
        <section className="room-container">
          <h1>Chargement de votre salle…</h1>
        </section>
      </main>
    )
  }

  if (!room) {
    return (
      <main className="room-page">
        <section className="room-container">
          <h1>Impossible d'accéder à cette salle</h1>
          <p>{errorMessage}</p>
          <button className="primary-button" onClick={() => navigate('/')}>
            Retour à l'accueil
          </button>
        </section>
      </main>
    )
  }

  const isHost = session?.isHost ?? false

  return (
    <main className="room-page">
      <header className="navbar">
        <button className="logo logo-button" onClick={() => navigate('/')}>
          <span className="logo-icon">M</span>
          <span>MovieMatch</span>
        </button>

        <span className="step">Salle d'attente</span>
      </header>

      <section className="room-container">
        <div className="room-heading">
          <p className="eyebrow">VOTRE GROUPE</p>

          <h1>{room.name}</h1>

          <p>Invitez vos amis avec votre code et préparez votre soirée cinéma.</p>
        </div>

        <div className="room-grid">
          <section className="room-card">
            <p className="card-label">CODE DE LA ROOM</p>

            <div className="room-code-row">
              <strong>{room.code}</strong>

              <button className="secondary-button" onClick={copyRoomCode}>
                Copier le code
              </button>
            </div>

            <div className="card-separator" />

            <h2>
              {room.member_count} / {room.max_members} membres connectés
            </h2>

            <div className="member-list">
              {room.members.map((member, index) => (
                <div className="member" key={member.id}>
                  <span
                    className={`avatar avatar-${['purple', 'pink', 'blue', 'green'][index % 4]}`}
                  >
                    {member.name.charAt(0).toUpperCase()}
                  </span>

                  <span className="member-name">
                    {member.name}
                    {member.id === session?.memberId ? ' (Vous)' : ''}
                  </span>

                  <span
                    className={
                      member.is_host ? 'member-status host-status' : 'member-status ready-status'
                    }
                  >
                    {member.is_host ? 'Hôte' : member.is_ready ? 'Prêt' : 'En attente'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="room-card start-card">
            <h2>Tout le monde est là ?</h2>

            <p>
              Chaque membre pourra sélectionner ses genres préférés avant le calcul des
              recommandations.
            </p>

            <div className="room-details">
              <span>≈ 2 min</span>
              <span>{room.member_count} membres</span>
              <span>Privé</span>
            </div>

            {isHost ? (
              <button
                className="primary-button"
                onClick={handleStart}
                disabled={starting || room.member_count < 2}
              >
                {starting
                  ? 'Démarrage…'
                  : room.member_count < 2
                    ? 'En attente des participants'
                    : 'Commencer la sélection'}
              </button>
            ) : (
              <p className="analysis-status">En attente du démarrage par l'hôte…</p>
            )}

            <small>
              {isHost ? 'Seul l’hôte peut démarrer' : 'L’hôte contrôle le démarrage de la salle'}
            </small>
          </section>
        </div>

        {errorMessage && (
          <p className="loading-description" role="alert">
            {errorMessage}
          </p>
        )}

        <p className="privacy-message">
          La salle est temporaire. Les préférences de cette session ne sont pas conservées après sa
          suppression.
        </p>
      </section>
    </main>
  )
}

export default RoomPage
