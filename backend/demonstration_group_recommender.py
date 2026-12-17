from pathlib import Path

from backend.group_recommender import GroupMovieRecommender
from backend.recommender import MovieRecommender

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = PROJECT_ROOT / "data" / "raw"


def main() -> None:
    individual_recommender = MovieRecommender(
        movies_file=DATA_DIR / "movies.csv",
        ratings_file=DATA_DIR / "ratings.csv",
    )

    group_recommender = GroupMovieRecommender(recommender=individual_recommender)

    members = {
        "Hiba": [
            "Thriller",
            "Mystery",
            "Sci-Fi",
        ],
        "Dyhia": [
            "Comedy",
            "Romance",
            "Thriller",
        ],
        "Fatou": [
            "Action",
            "Sci-Fi",
            "Adventure",
        ],
    }

    print("=" * 80)
    print("TEST DE LA RECOMMANDATION DE GROUPE")
    print("=" * 80)

    print("\nPréférences des membres :")

    for member_name, genres in members.items():
        print(f"- {member_name} : {', '.join(genres)}")

    recommendations = group_recommender.recommend(
        members=members,
        number_of_results=10,
    )

    print("\nMeilleurs compromis pour le groupe :")
    print(recommendations.to_string(index=False))

    print("\nTest de groupe terminé avec succès.")


if __name__ == "__main__":
    main()
