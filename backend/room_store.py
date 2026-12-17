import os
import secrets
import time
from datetime import UTC, datetime
from threading import RLock, Thread
from uuid import uuid4

ROOM_TTL_SECONDS = int(os.getenv("ROOM_TTL_SECONDS", "3600"))
CLEANUP_INTERVAL_SECONDS = 30
MAX_ROOM_MEMBERS = 8
CODE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class RoomStore:
    def __init__(self):
        self.rooms = {}
        self.lock = RLock()

        # Suppression périodique des rooms expirées.
        Thread(
            target=self._cleanup_loop,
            daemon=True,
            name="room-cleanup",
        ).start()

    def _cleanup_expired(self):
        now = time.monotonic()

        expired_codes = [
            code
            for code, room in self.rooms.items()
            if now - room["last_activity"] >= ROOM_TTL_SECONDS
        ]

        for code in expired_codes:
            del self.rooms[code]

    def _cleanup_loop(self):
        while True:
            time.sleep(CLEANUP_INTERVAL_SECONDS)

            with self.lock:
                self._cleanup_expired()

    @staticmethod
    def _validate_name(name):
        name = name.strip()

        if not name or len(name) > 40:
            raise ValueError("Le nom doit contenir entre 1 et 40 caractères.")

        return name

    def _generate_code(self):
        for _ in range(100):
            code = "".join(secrets.choice(CODE_CHARACTERS) for _ in range(6))

            if code not in self.rooms:
                return code

        raise RuntimeError("Impossible de générer un code de salle.")

    def _get_room(self, code):
        self._cleanup_expired()
        room = self.rooms.get(code.upper().strip())

        if room is None:
            raise ValueError("Salle introuvable ou expirée.")

        return room

    @staticmethod
    def _get_member(room, token):
        if not token:
            raise ValueError("Identifiant de session manquant.")

        member = next(
            (
                item
                for item in room["members"]
                if secrets.compare_digest(item["session_token"], token)
            ),
            None,
        )

        if member is None:
            raise ValueError("Participant non reconnu.")

        return member

    @staticmethod
    def _public_room(room):
        return {
            "code": room["code"],
            "name": room["name"],
            "status": room["status"],
            "created_at": room["created_at"],
            "member_count": len(room["members"]),
            "max_members": MAX_ROOM_MEMBERS,
            "members": [
                {
                    "id": member["id"],
                    "name": member["name"],
                    "is_host": member["is_host"],
                    "is_ready": member["is_ready"],
                }
                for member in room["members"]
            ],
        }

    def create_room(self, host_name):
        host_name = self._validate_name(host_name)

        with self.lock:
            self._cleanup_expired()

            code = self._generate_code()
            token = secrets.token_urlsafe(32)

            host = {
                "id": uuid4().hex,
                "name": host_name,
                "session_token": token,
                "is_host": True,
                "is_ready": False,
                "preferred_genres": None,
                "description": None,
            }

            room = {
                "code": code,
                "name": "Movie Night",
                "status": "waiting",
                "created_at": datetime.now(UTC).isoformat(),
                "last_activity": time.monotonic(),
                "members": [host],
                "recommendations": None,
                "votes": {},
                "final_result": None,
            }

            self.rooms[code] = room

            return {
                "room": self._public_room(room),
                "member_token": token,
            }

    def join_room(self, code, member_name):
        member_name = self._validate_name(member_name)

        with self.lock:
            room = self._get_room(code)

            if room["status"] != "waiting":
                raise ValueError("Cette salle n'accepte plus de participants.")

            if len(room["members"]) >= MAX_ROOM_MEMBERS:
                raise ValueError("Cette salle est complète.")

            if any(
                member["name"].casefold() == member_name.casefold() for member in room["members"]
            ):
                raise ValueError("Ce pseudonyme est déjà utilisé dans cette salle.")

            token = secrets.token_urlsafe(32)

            room["members"].append(
                {
                    "id": uuid4().hex,
                    "name": member_name,
                    "session_token": token,
                    "is_host": False,
                    "is_ready": False,
                    "preferred_genres": None,
                    "description": None,
                }
            )

            room["last_activity"] = time.monotonic()

            return {
                "room": self._public_room(room),
                "member_token": token,
            }

    def get_room(self, code, member_token):
        with self.lock:
            room = self._get_room(code)
            self._get_member(room, member_token)

            # Une consultation automatique du lobby ne prolonge
            # pas la durée de vie de la room.
            return self._public_room(room)

    def start_preferences(self, code, member_token):
        with self.lock:
            room = self._get_room(code)
            member = self._get_member(room, member_token)

            if not member["is_host"]:
                raise ValueError("Seul l'hôte peut démarrer la sélection.")

            if len(room["members"]) < 2:
                raise ValueError("Il faut au moins deux participants.")

            if room["status"] != "waiting":
                raise ValueError("La sélection a déjà commencé.")

            room["status"] = "collecting_preferences"
            room["last_activity"] = time.monotonic()

            return self._public_room(room)

    def save_preferences(
        self,
        code,
        member_token,
        genres=None,
        description=None,
    ):
        if genres is not None and not isinstance(genres, list):
            raise ValueError("Les genres doivent être une liste.")

        clean_genres = list(
            dict.fromkeys(
                genre.strip()
                for genre in (genres or [])
                if isinstance(genre, str) and genre.strip()
            )
        )

        if description is not None and not isinstance(description, str):
            raise ValueError("La description doit être du texte.")

        clean_description = description.strip() if description else ""

        if len(clean_description) > 1000:
            raise ValueError("La description ne doit pas dépasser 1000 caractères.")

        if not clean_genres and not clean_description:
            raise ValueError("Saisis une description ou sélectionne au moins un genre.")

        with self.lock:
            room = self._get_room(code)
            member = self._get_member(room, member_token)

            if room["status"] not in (
                "waiting",
                "collecting_preferences",
            ):
                raise ValueError("La sélection des préférences est terminée.")

            member["preferred_genres"] = clean_genres
            member["description"] = clean_description or None
            member["is_ready"] = True

            room["last_activity"] = time.monotonic()

            return self._public_room(room)

    def get_recommendation_members(self, code, member_token):
        with self.lock:
            room = self._get_room(code)
            member = self._get_member(room, member_token)

            if not member["is_host"]:
                raise ValueError("Seul l'hôte peut lancer les recommandations.")

            if len(room["members"]) < 2:
                raise ValueError("Il faut au moins deux participants.")

            if any(
                not item.get("preferred_genres") and not item.get("description")
                for item in room["members"]
            ):
                raise ValueError("Tous les membres doivent enregistrer leurs préférences.")

            room["last_activity"] = time.monotonic()

            return [
                {
                    "name": item["name"],
                    "preferred_genres": item.get("preferred_genres") or [],
                    "description": item.get("description"),
                }
                for item in room["members"]
            ]

    def save_recommendations(
        self,
        code,
        member_token,
        recommendations,
    ):
        with self.lock:
            room = self._get_room(code)
            member = self._get_member(room, member_token)

            if not member["is_host"]:
                raise ValueError("Seul l'hôte peut calculer les recommandations.")

            if room["status"] != "collecting_preferences":
                raise ValueError("La sélection des préférences n'est pas en cours.")

            if any(
                not item.get("preferred_genres") and not item.get("description")
                for item in room["members"]
            ):
                raise ValueError("Tous les membres doivent enregistrer leurs préférences.")

            room["recommendations"] = recommendations
            room["status"] = "results"
            room["last_activity"] = time.monotonic()

            return recommendations

    def get_recommendations(self, code, member_token):
        with self.lock:
            room = self._get_room(code)
            self._get_member(room, member_token)

            if room["status"] != "results":
                raise ValueError("Les recommandations ne sont pas encore disponibles.")

            return room["recommendations"]

    @staticmethod
    def _build_vote_status(room):
        votes = room.get("votes", {})
        all_voted = room["status"] == "final"

        return {
            "status": room["status"],
            "votes_received": len(votes),
            "member_count": len(room["members"]),
            "all_voted": all_voted,
            "members": [
                {
                    "id": member["id"],
                    "name": member["name"],
                    "has_voted": member["id"] in votes,
                }
                for member in room["members"]
            ],
            "result": room.get("final_result"),
        }

    def submit_vote(self, code, member_token, movie_id):
        with self.lock:
            room = self._get_room(code)
            member = self._get_member(room, member_token)

            if room["status"] == "final":
                raise ValueError("Le vote est déjà terminé.")

            if room["status"] not in ("results", "voting"):
                raise ValueError("Les recommandations ne sont pas disponibles.")

            candidates = room["recommendations"]["recommendations"]

            selected_movie = next(
                (movie for movie in candidates if int(movie["movieId"]) == movie_id),
                None,
            )

            if selected_movie is None:
                raise ValueError("Ce film ne fait pas partie des recommandations.")

            room.setdefault("votes", {})[member["id"]] = movie_id
            room["status"] = "voting"
            room["last_activity"] = time.monotonic()

            if len(room["votes"]) == len(room["members"]):
                vote_counts = {}

                for voted_movie_id in room["votes"].values():
                    vote_counts[voted_movie_id] = vote_counts.get(voted_movie_id, 0) + 1

                # En cas d'égalité, le classement initial du moteur
                # de recommandation sert de départage.
                ranking = {int(movie["movieId"]): index for index, movie in enumerate(candidates)}

                winner_id = max(
                    vote_counts,
                    key=lambda movie_id: (
                        vote_counts[movie_id],
                        -ranking.get(movie_id, 999999),
                    ),
                )

                winner_movie = next(
                    movie for movie in candidates if int(movie["movieId"]) == winner_id
                )

                room["final_result"] = {
                    "movie": winner_movie,
                    "votes": vote_counts[winner_id],
                    "total_votes": len(room["votes"]),
                    "vote_counts": vote_counts,
                }

                room["status"] = "final"

            return self._build_vote_status(room)

    def get_vote_status(self, code, member_token):
        with self.lock:
            room = self._get_room(code)
            self._get_member(room, member_token)

            if room["status"] not in ("results", "voting", "final"):
                raise ValueError("Le vote n'est pas encore disponible.")

            return self._build_vote_status(room)

    def close_room(self, code, member_token):
        with self.lock:
            room = self._get_room(code)
            member = self._get_member(room, member_token)

            if not member["is_host"]:
                raise ValueError("Seul l'hôte peut fermer la salle.")

            del self.rooms[room["code"]]

            return {"message": "Salle supprimée."}


room_store = RoomStore()
