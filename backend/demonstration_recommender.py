from pathlib import Path

from backend.recommender import MovieRecommender

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = PROJECT_ROOT / "data" / "raw"


def main() -> None:
    recommender = MovieRecommender(
        movies_file=DATA_DIR / "movies.csv",
        ratings_file=DATA_DIR / "ratings.csv",
    )

    preferred_genres = [
        "Adventure",
        "Sci-Fi",
        "Thriller",
    ]

    print("=" * 70)
    print("TEST DU MOTEUR DE RECOMMANDATION")
    print("=" * 70)

    print("\nGenres sélectionnés :")
    print(", ".join(preferred_genres))

    recommendations = recommender.recommend(
        preferred_genres=preferred_genres,
        number_of_results=10,
    )

    print("\nFilms recommandés :")
    print(recommendations.to_string(index=False))

    print("\nTest terminé avec succès.")


if __name__ == "__main__":
    main()
