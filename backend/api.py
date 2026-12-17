import json
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from backend.group_recommender import GroupMovieRecommender
from backend.recommender import MovieRecommender
from backend.room_store import room_store

PROJECT_ROOT = Path(__file__).resolve().parents[1]

DATA_DIR = Path(
    os.getenv(
        "MOVIELENS_DATA_DIR",  # Sur Azure : utilisation du chemin défini dans la variable d'environnement MOVIELENS_DATA_DIR.
        str(
            PROJECT_ROOT / "data" / "raw"
        ),  # Sur ton ordinateur : utilisation de data/raw par défaut.
    )
)

ENRICHED_MOVIES_FILE = PROJECT_ROOT / "data" / "processed" / ("movies_enriched_with_synopsis.csv")

MOVIES_FILE = Path(
    os.getenv(
        "MOVIELENS_MOVIES_FILE",
        str(ENRICHED_MOVIES_FILE if ENRICHED_MOVIES_FILE.is_file() else DATA_DIR / "movies.csv"),
    )
)

app = FastAPI(
    title="MovieMatch API",
    description="API de recommandation de films pour les groupes.",
    version="0.2.0",
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        *[
            origin.strip()
            for origin in os.getenv("ALLOWED_ORIGINS", "").split(",")
            if origin.strip()
        ],
    ],
    allow_origin_regex=r"https://.*\.app\.github\.dev",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class MemberPreferences(BaseModel):
    name: str = Field(min_length=1)
    preferred_genres: list[str] = Field(min_length=1)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()
        # Refuser les noms constitués uniquement d'espace
        if not value:
            raise ValueError("Le nom du membre ne peut pas être vide.")

        return value


class GroupRecommendationRequest(BaseModel):
    members: list[MemberPreferences] = Field(min_length=2)
    number_of_results: int = Field(default=10, ge=1, le=50)


################################################################################################################################################
# En local, MovieMatch utilisera automatiquement movies_enriched_with_synopsis.csv.

# Sur Azure, nous pourrons configurer MOVIELENS_MOVIES_FILE avec le chemin du fichier enrichi.

# Et si le fichier enrichi n'est pas disponible, le moteur conserve la possibilité de fonctionner avec le MovieLens original.

individual_recommender = MovieRecommender(
    movies_file=MOVIES_FILE,
    ratings_file=DATA_DIR / "ratings.csv",
)

group_recommender = GroupMovieRecommender(recommender=individual_recommender)


class RoomRequest(BaseModel):
    name: str = Field(min_length=1, max_length=40)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Le nom ne peut pas être vide.")
        return value


class RoomPreferencesRequest(BaseModel):
    preferred_genres: list[str] = Field(default_factory=list)
    description: str | None = Field(default=None, max_length=1000)


class RoomVoteRequest(BaseModel):
    movie_id: int = Field(gt=0)


@app.get("/")
def root() -> dict[str, str]:
    return {
        "message": "Bienvenue sur MovieMatch API",
    }


@app.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "MovieMatch API",
    }


@app.get("/genres")
def genres() -> dict[str, list[str]]:
    return {
        "genres": individual_recommender.available_genres(),
    }


@app.post("/recommendations/group")
def recommend_for_group(
    request: GroupRecommendationRequest,
) -> dict[str, object]:
    members = {member.name: member.preferred_genres for member in request.members}

    if len(members) != len(request.members):
        raise HTTPException(
            status_code=400,
            detail="Chaque membre doit avoir un nom différent.",
        )

    try:
        recommendations = group_recommender.recommend(
            members=members,
            number_of_results=request.number_of_results,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    recommendation_list = json.loads(recommendations.to_json(orient="records"))

    return {
        "members": list(members.keys()),
        "recommendation_count": len(recommendation_list),
        "recommendations": recommendation_list,
    }


@app.post("/rooms")
def create_room(request: RoomRequest):
    try:
        return room_store.create_room(request.name)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.post("/rooms/{code}/join")
def join_room(code: str, request: RoomRequest):
    try:
        return room_store.join_room(code, request.name)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.get("/rooms/{code}")
def get_room(
    code: str,
    session_token: str = Header(alias="X-Session-Token"),
):
    try:
        return room_store.get_room(code, session_token)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.post("/rooms/{code}/start")
def start_room(
    code: str,
    session_token: str = Header(alias="X-Session-Token"),
):
    try:
        return room_store.start_preferences(code, session_token)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.put("/rooms/{code}/preferences")
def save_room_preferences(
    code: str,
    request: RoomPreferencesRequest,
    session_token: str = Header(alias="X-Session-Token"),
):
    try:
        return room_store.save_preferences(
            code,
            session_token,
            request.preferred_genres,
            request.description,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.delete("/rooms/{code}")
def close_room(
    code: str,
    session_token: str = Header(alias="X-Session-Token"),
):
    try:
        return room_store.close_room(code, session_token)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.post("/rooms/{code}/recommendations")
def generate_room_recommendations(
    code: str,
    session_token: str = Header(alias="X-Session-Token"),
):
    try:
        room_members = room_store.get_recommendation_members(
            code,
            session_token,
        )

        # V2 si au moins un participant utilise une description.
        has_descriptions = any((member.get("description") or "").strip() for member in room_members)

        if has_descriptions:
            ai_members = []

            for member in room_members:
                description = (member.get("description") or "").strip()

                genres = member.get("preferred_genres") or []

                if description and genres:
                    description += "\nGenres supplémentaires : " + ", ".join(genres) + "."

                elif not description and genres:
                    description = (
                        "Je recherche un film dans les genres suivants : " + ", ".join(genres) + "."
                    )

                if not description:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Préférences manquantes pour {member['name']}.",
                    )

                ai_members.append(
                    {
                        "name": member["name"],
                        "description": description,
                    }
                )

            # Appel du microservice IA V2.
            ai_url = os.getenv(
                "MOVIMATCH_AI_URL",
                "http://127.0.0.1:8001",
            ).rstrip("/")

            payload = {
                "members": ai_members,
                "number_of_results": 10,
            }

            ai_request = Request(
                f"{ai_url}/recommendations/group",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )

            try:
                with urlopen(ai_request, timeout=180) as response:
                    result = json.loads(response.read().decode("utf-8"))

            except HTTPError as error:
                raise HTTPException(
                    status_code=502,
                    detail=f"Erreur du service IA : HTTP {error.code}",
                ) from error

            except URLError as error:
                raise HTTPException(
                    status_code=503,
                    detail=f"Service IA indisponible : {error.reason}",
                ) from error

        else:
            # V1 : tous les participants utilisent les genres.
            members = {member["name"]: member["preferred_genres"] for member in room_members}

            recommendations = group_recommender.recommend(
                members=members,
                number_of_results=10,
            )

            recommendation_list = json.loads(recommendations.to_json(orient="records"))

            result = {
                "members": list(members.keys()),
                "recommendation_count": len(recommendation_list),
                "recommendations": recommendation_list,
            }

        return room_store.save_recommendations(
            code,
            session_token,
            result,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error


@app.get("/rooms/{code}/recommendations")
def get_room_recommendations(
    code: str,
    session_token: str = Header(alias="X-Session-Token"),
):
    try:
        return room_store.get_recommendations(
            code,
            session_token,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error


@app.post("/rooms/{code}/votes")
def submit_room_vote(
    code: str,
    request: RoomVoteRequest,
    session_token: str = Header(alias="X-Session-Token"),
):
    try:
        return room_store.submit_vote(
            code,
            session_token,
            request.movie_id,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error


@app.get("/rooms/{code}/votes")
def get_room_vote_status(
    code: str,
    session_token: str = Header(alias="X-Session-Token"),
):
    try:
        return room_store.get_vote_status(
            code,
            session_token,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error
