export type MemberPreferences = {
  name: string
  preferred_genres: string[]
}

export type MemberExplanation = {
  matching_genres: string[]
  explanation: string
}

export type MovieRecommendation = {
  movieId: number
  title: string
  genres: string
  rating_mean: number
  rating_count: number
  group_match_percentage: number
  tmdbId?: number | null
  overview?: string | null
  poster_path?: string | null
  member_explanations?: Record<string, MemberExplanation>
  [key: string]: string | number | null | undefined | Record<string, MemberExplanation>
}

export type GroupRecommendationResponse = {
  members: string[]
  recommendation_count: number
  recommendations: MovieRecommendation[]
}

export type RoomMember = {
  id: string
  name: string
  is_host: boolean
  is_ready: boolean
}

export type RoomInfo = {
  code: string
  name: string
  status: string
  created_at: string
  member_count: number
  max_members: number
  members: RoomMember[]
}

export type RoomSessionResponse = {
  room: RoomInfo
  member_token: string
}

export type StoredRoomSession = {
  roomCode: string
  memberToken: string
  memberId: string
  memberName: string
  isHost: boolean
}

const getApiBaseUrl = (): string => {
  // Azure : adresse configurée au moment du build frontend.
  const configuredUrl = import.meta.env.VITE_API_BASE_URL

  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, '')
  }

  const { protocol, hostname } = window.location

  // GitHub Codespaces.
  if (hostname.endsWith('.app.github.dev')) {
    const backendHostname = hostname.replace(/-5173(?=\.app\.github\.dev$)/, '-8000')

    return `${protocol}//${backendHostname}`
  }

  // Développement local.
  return `${protocol}//${hostname}:8000`
}

const apiRequest = async <T>(path: string, options: RequestInit = {}): Promise<T> => {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    },
  })

  if (!response.ok) {
    const errorBody = await response.text()
    let message = errorBody

    try {
      const parsed = JSON.parse(errorBody) as {
        detail?: string
      }

      if (parsed.detail) {
        message = parsed.detail
      }
    } catch {
      // La réponse n'est pas nécessairement au format JSON.
    }

    throw new Error(`Erreur API ${response.status} : ${message}`)
  }

  return response.json() as Promise<T>
}

export const requestGroupRecommendations = async (
  members: MemberPreferences[],
  numberOfResults = 3,
): Promise<GroupRecommendationResponse> => {
  return apiRequest<GroupRecommendationResponse>('/recommendations/group', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      members,
      number_of_results: numberOfResults,
    }),
  })
}

export const createRoom = async (name: string): Promise<RoomSessionResponse> => {
  return apiRequest<RoomSessionResponse>('/rooms', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name }),
  })
}

export const joinRoom = async (code: string, name: string): Promise<RoomSessionResponse> => {
  return apiRequest<RoomSessionResponse>(`/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name }),
  })
}

export const getRoom = async (code: string, sessionToken: string): Promise<RoomInfo> => {
  return apiRequest<RoomInfo>(`/rooms/${encodeURIComponent(code)}`, {
    headers: {
      'X-Session-Token': sessionToken,
    },
  })
}

export const startRoom = async (code: string, sessionToken: string): Promise<RoomInfo> => {
  return apiRequest<RoomInfo>(`/rooms/${encodeURIComponent(code)}/start`, {
    method: 'POST',
    headers: {
      'X-Session-Token': sessionToken,
    },
  })
}

export const saveRoomPreferences = async (
  code: string,
  sessionToken: string,
  preferredGenres: string[] = [],
  description: string = '',
): Promise<RoomInfo> => {
  return apiRequest<RoomInfo>(`/rooms/${encodeURIComponent(code)}/preferences`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Session-Token': sessionToken,
    },
    body: JSON.stringify({
      preferred_genres: preferredGenres,
      description: description.trim() || null,
    }),
  })
}

export const closeRoom = async (
  code: string,
  sessionToken: string,
): Promise<{ message: string }> => {
  return apiRequest<{ message: string }>(`/rooms/${encodeURIComponent(code)}`, {
    method: 'DELETE',
    headers: {
      'X-Session-Token': sessionToken,
    },
  })
}

export const generateRoomRecommendations = async (
  code: string,
  sessionToken: string,
): Promise<GroupRecommendationResponse> => {
  return apiRequest<GroupRecommendationResponse>(
    `/rooms/${encodeURIComponent(code)}/recommendations`,
    {
      method: 'POST',
      headers: {
        'X-Session-Token': sessionToken,
      },
    },
  )
}

export const getRoomRecommendations = async (
  code: string,
  sessionToken: string,
): Promise<GroupRecommendationResponse> => {
  return apiRequest<GroupRecommendationResponse>(
    `/rooms/${encodeURIComponent(code)}/recommendations`,
    {
      headers: {
        'X-Session-Token': sessionToken,
      },
    },
  )
}

export type RoomVoteMember = {
  id: string
  name: string
  has_voted: boolean
}

export type RoomFinalResult = {
  movie: MovieRecommendation
  votes: number
  total_votes: number
  vote_counts: Record<string, number>
}

export type RoomVoteStatus = {
  status: string
  votes_received: number
  member_count: number
  all_voted: boolean
  members: RoomVoteMember[]
  result: RoomFinalResult | null
}

export const submitRoomVote = async (
  code: string,
  sessionToken: string,
  movieId: number,
): Promise<RoomVoteStatus> => {
  return apiRequest<RoomVoteStatus>(`/rooms/${encodeURIComponent(code)}/votes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Session-Token': sessionToken,
    },
    body: JSON.stringify({
      movie_id: movieId,
    }),
  })
}

export const getRoomVoteStatus = async (
  code: string,
  sessionToken: string,
): Promise<RoomVoteStatus> => {
  return apiRequest<RoomVoteStatus>(`/rooms/${encodeURIComponent(code)}/votes`, {
    headers: {
      'X-Session-Token': sessionToken,
    },
  })
}

// ####################### FONCTION POUR RECUPERE LES URL DES IMAGES DES FILMS ##########

export const getMoviePosterUrl = (posterPath?: string | null): string | null => {
  if (!posterPath?.trim()) return null

  const path = posterPath.startsWith('/') ? posterPath : `/${posterPath}`

  return `https://image.tmdb.org/t/p/w500${path}`
}
