from math import log1p

import pandas as pd
from sklearn.metrics.pairwise import cosine_similarity

from backend.recommender import MovieRecommender


class GroupMovieRecommender:
    """Recommandation de films pour plusieurs membres."""

    def __init__(self, recommender: MovieRecommender) -> None:
        self.recommender = recommender

    def explain_movie(
        self,
        movie_genres: str,
        preferred_genres: list[str],
    ) -> dict:
        film_genres = set(movie_genres.split("|"))
        member_genres = set(preferred_genres)
        matching_genres = sorted(film_genres & member_genres)

        return {
            "matching_genres": matching_genres,
            "explanation": (
                f"Genres correspondants : {', '.join(matching_genres)}."
                if matching_genres
                else "Aucun genre prefere ne correspond directement a ce film."
            ),
        }

    def recommend(
        self,
        members: dict[str, list[str]],
        number_of_results: int = 10,
        minimum_ratings: int = 10,
    ) -> pd.DataFrame:
        """Recommande les meilleurs compromis pour un groupe."""

        # Vérifier le nombre de recommandations demandé
        if type(number_of_results) is not int or number_of_results <= 0:
            raise ValueError("Le nombre de recommandations doit être un entier positif.")

        # Vérifier le nombre minimal d'évaluations
        if type(minimum_ratings) is not int or minimum_ratings < 0:
            raise ValueError("Le nombre minimum d'évaluations doit être un entier positif ou nul.")

        if len(members) < 2:
            raise ValueError("Une recommandation de groupe nécessite au moins deux membres.")

        results = self.recommender.movies.copy()
        available_genres = set(self.recommender.genre_encoder.classes_)

        member_columns: list[str] = []

        for member_name, preferred_genres in members.items():
            if not isinstance(preferred_genres, list) or not preferred_genres:
                raise ValueError(f"{member_name} doit fournir une liste de genres non vide.")

            if not all(isinstance(genre, str) for genre in preferred_genres):
                raise ValueError(
                    f"Les genres de {member_name} doivent être des chaînes de caractères."
                )

            unknown_genres = set(preferred_genres) - available_genres

            if unknown_genres:
                raise ValueError(
                    f"Genres inconnus pour {member_name} : " + ", ".join(sorted(unknown_genres))
                )

            member_profile = self.recommender.genre_encoder.transform([preferred_genres])

            member_similarity = cosine_similarity(
                self.recommender.genre_matrix,
                member_profile,
            ).flatten()

            column_name = f"preference_{member_name}"
            results[column_name] = member_similarity
            member_columns.append(column_name)

        # Satisfaction moyenne de tous les membres
        results["average_preference"] = results[member_columns].mean(axis=1)

        # Satisfaction de la personne la moins satisfaite
        results["minimum_preference"] = results[member_columns].min(axis=1)

        # 70 % moyenne du groupe + 30 % membre le moins satisfait
        results["group_preference"] = (
            results["average_preference"] * 0.70 + results["minimum_preference"] * 0.30
        )

        maximum_count = results["rating_count"].max()

        if maximum_count > 0:
            maximum_log = log1p(maximum_count)

            results["popularity"] = results["rating_count"].apply(
                lambda count: log1p(count) / maximum_log
            )
        else:
            results["popularity"] = 0

        results["quality"] = results["weighted_rating"] / 5

        # 75 % préférences du groupe, 15 % qualité, 10 % popularité
        results["group_score"] = (
            results["group_preference"] * 0.75
            + results["quality"] * 0.15
            + results["popularity"] * 0.10
        )

        results = results[
            (results["group_preference"] > 0) & (results["rating_count"] >= minimum_ratings)
        ]

        results = results.sort_values(
            by="group_score",
            ascending=False,
        ).head(number_of_results)

        results["group_match_percentage"] = (results["group_score"] * 100).round(1)

        # Transformer les scores individuels en pourcentages
        for column_name in member_columns:
            results[column_name] = (results[column_name] * 100).round(1)

        # Generate explanations for each recommended movie and member
        results["member_explanations"] = [
            {
                member_name: self.explain_movie(genres, preferred_genres)
                for member_name, preferred_genres in members.items()
            }
            for genres in results["genres"]
        ]

        metadata_columns = [
            column for column in ("tmdbId", "overview", "poster_path") if column in results.columns
        ]

        selected_columns = [
            "movieId",
            "title",
            "genres",
            "rating_mean",
            "rating_count",
            "group_match_percentage",
            *member_columns,
            *metadata_columns,
            "member_explanations",
        ]

        return results[selected_columns].reset_index(drop=True)
