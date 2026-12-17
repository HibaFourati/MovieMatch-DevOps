from math import log1p
from pathlib import Path

import pandas as pd
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.preprocessing import MultiLabelBinarizer


class MovieRecommender:
    """Moteur de recommandation basé sur les genres et les évaluations."""

    def __init__(self, movies_file: Path, ratings_file: Path) -> None:
        self.movies = pd.read_csv(movies_file)
        self.ratings = pd.read_csv(ratings_file)

        self.movies["genre_list"] = self.movies["genres"].apply(lambda genres: genres.split("|"))

        self.genre_encoder = MultiLabelBinarizer()

        self.genre_matrix = self.genre_encoder.fit_transform(self.movies["genre_list"])

        self._add_rating_statistics()

    def _add_rating_statistics(self) -> None:
        """Ajoute les statistiques d’évaluation de chaque film."""

        global_mean = self.ratings["rating"].mean()

        statistics = (
            self.ratings.groupby("movieId")["rating"]
            .agg(rating_mean="mean", rating_count="count")
            .reset_index()
        )

        self.movies = self.movies.merge(
            statistics,
            on="movieId",
            how="left",
        )

        self.movies["rating_mean"] = self.movies["rating_mean"].fillna(global_mean)

        self.movies["rating_count"] = self.movies["rating_count"].fillna(0)

        # Moyenne pondérée : évite de favoriser un film ayant peu de notes
        minimum_votes = 10

        vote_count = self.movies["rating_count"]
        vote_average = self.movies["rating_mean"]

        self.movies["weighted_rating"] = (
            vote_count / (vote_count + minimum_votes)
        ) * vote_average + (minimum_votes / (vote_count + minimum_votes)) * global_mean

    def available_genres(self) -> list[str]:
        """Retourne la liste des genres disponibles."""

        return sorted(self.genre_encoder.classes_.tolist())

    def recommend(
        self,
        preferred_genres: list[str],
        number_of_results: int = 10,
        minimum_ratings: int = 10,
    ) -> pd.DataFrame:
        """Recommande des films selon les préférences de l’utilisateur."""

        if not preferred_genres:
            raise ValueError("Sélectionne au moins un genre.")

        available = set(self.genre_encoder.classes_)
        unknown_genres = set(preferred_genres) - available

        if unknown_genres:
            raise ValueError("Genres inconnus : " + ", ".join(sorted(unknown_genres)))

        user_profile = self.genre_encoder.transform([preferred_genres])

        similarities = cosine_similarity(
            self.genre_matrix,
            user_profile,
        ).flatten()

        results = self.movies.copy()
        results["similarity"] = similarities

        maximum_count = results["rating_count"].max()

        if maximum_count > 0:
            maximum_log = log1p(maximum_count)

            results["popularity"] = results["rating_count"].apply(
                lambda count: log1p(count) / maximum_log
            )
        else:
            results["popularity"] = 0

        results["quality"] = results["weighted_rating"] / 5

        # 70 % goûts, 20 % qualité et 10 % popularité
        results["recommendation_score"] = (
            results["similarity"] * 0.70 + results["quality"] * 0.20 + results["popularity"] * 0.10
        )

        results = results[
            (results["similarity"] > 0) & (results["rating_count"] >= minimum_ratings)
        ]

        results = results.sort_values(
            by="recommendation_score",
            ascending=False,
        ).head(number_of_results)

        results["match_percentage"] = (results["recommendation_score"] * 100).round(1)

        return results[
            [
                "movieId",
                "title",
                "genres",
                "rating_mean",
                "rating_count",
                "match_percentage",
            ]
        ].reset_index(drop=True)
